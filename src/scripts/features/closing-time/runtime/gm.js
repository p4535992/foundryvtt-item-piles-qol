import { moduleSocket } from "../../../socket/module-socket.ts";
import { MODULE_ID } from "../../../constants.ts";
import { editableActor } from "../../pile-builder/index.js";
import { validate } from "../core/rules.ts";
import { resolve, scheduleOf, merchantPolicy } from "../targets/resolve.js";
import { controller } from "./access.js";

const queue = new Map();
export function authorized(user) {
  return !!(user?.active && user.isGM && game.user.isGM && game.users.activeGM?.id === game.user.id);
}
export async function saveSchedule({ uuid, type, data, remap }, { user }) {
  const generation = controller.generation;
  const check = () => {
    const actor = fromUuidSync(uuid);
    const target = resolve(actor, false);
    if (
      !authorized(user) ||
      !editableActor(actor) ||
      target?.actor !== actor ||
      target.type !== type ||
      !actor.testUserPermission(user, "OWNER")
    )
      throw Error("denied");
    const previous = scheduleOf(actor);
    if (previous && previous.schemaVersion !== 1) throw Error("schema");
    if ((previous?.revision ?? 0) !== data.revision || generation !== controller.generation) throw Error("revision");
    return { actor, target, previous };
  };
  const { target, previous } = check();
  const p = controller.current;
  let next;
  if (previous && !data.enabled) {
    next = { ...previous, enabled: false };
  } else {
    if (!p?.isActive() || target.family !== data.family) throw Error("unavailable");
    if (data.enabled && merchantPolicy(target).automatic) throw Error("conflict");
    if (
      previous &&
      (previous.family !== data.family ||
        previous.binding?.provider !== p.id ||
        previous.binding?.calendarKey !== p.snapshot().calendarKey) &&
      !remap
    )
      throw Error("remap");
    const events = data.rules.some((r) => r.kind === "event");
    if (events && p.capabilities().visibility !== "public") throw Error("broken");
    const catalog = events ? await p.listSelectors?.(controller.signal) : [];
    validate(data, p, p.snapshot(), catalog);
    next = data;
  }
  const { actor, target: latest } = check();
  if (
    next.enabled &&
    (!p?.isActive() || merchantPolicy(latest).automatic || p.snapshot().calendarKey !== next.binding.calendarKey)
  )
    throw Error("revision");
  await actor.setFlag(MODULE_ID, "closingTime", { ...next, revision: data.revision + 1 });
  return true;
}
export function enqueueSave(request, ctx) {
  if (!authorized(ctx.user)) return Promise.resolve("denied");
  const key = request.uuid;
  const pending = (queue.get(key) ?? Promise.resolve()).then(() => saveSchedule(request, ctx)).catch((e) => e.message);
  queue.set(key, pending);
  return pending.finally(() => {
    if (queue.get(key) === pending) queue.delete(key);
  });
}
export function registerAuthority() {
  moduleSocket.register("closingTimeSave", enqueueSave, { authorize: authorized });
}
export function submit(actor, type, data, remap) {
  const request = { uuid: actor.uuid, type, data: JSON.parse(JSON.stringify(data)), remap };
  return authorized(game.user)
    ? enqueueSave(request, { user: game.user })
    : moduleSocket.executeAsGM("closingTimeSave", request);
}
