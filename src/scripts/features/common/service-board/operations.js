import { audit } from "../audit.js";
import { MODULE_ID } from "../../../constants.ts";
import { reportError } from "../../../logger.ts";
import { editableActor } from "../documents.js";
import { serialQueue } from "../gm-requests.js";
import { isStation } from "../station-access.js";
import { field, state, offers, exact, now, visitor, text } from "./data.js";
import { variant } from "./variant.js";
import { unidentified } from "../../identification/index.js";

const queues = new WeakMap();
const copy = (data) => foundry.utils.deepClone(data);
const limit = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const resolve = (id, kind) => {
  if (typeof id !== "string" || !/^(?:Actor|Scene)\./.test(id)) return;
  const doc = foundry.utils.fromUuidSync(id);
  if (doc?.documentName === kind && doc.uuid === id) return doc;
};

async function create(service, board, input) {
  const { mode, target, hours = 0, delay = 0 } = input;
  if (!service.modes.includes(mode) || !target || !limit(target, 10000) || !limit(hours, 87600) || !limit(delay, 87600))
    return;
  if (input.audience && !resolve(input.audience, "Actor")) return;
  const data = {
    id: foundry.utils.randomID(),
    mode,
    target,
    progress: 0,
    key: exact(input.key),
    audience: input.audience || "",
    available: now() + delay * 3600,
  };
  const source = input.source && (await foundry.utils.fromUuid(input.source));
  if (mode !== "reward") {
    if (input.source && (source?.documentName !== "Item" || unidentified(source))) return;
    const name = exact(source?.name ?? input.title);
    if (!name) return;
    return { ...data, provider: "item-piles", name, title: name, itemType: source?.type ?? "" };
  }
  const provider = service.providers.find((p) => p.id === input.provider);
  const title = exact(input.title);
  if (!provider?.isActivable() || provider.id === "item-piles" || !title || source?.parent) return;
  if (provider.id === "item" ? source?.documentName !== "Item" : source?.documentName !== "RollTable" || target > 100)
    return;
  if (input.goal && !board.entries.some((e) => e.id === input.goal && e.mode === "collect")) return;
  return { ...data, provider: provider.id, title, hours, source: source.uuid, goal: input.goal || "", claims: [] };
}

function settle(board, success) {
  const job = board.pending;
  if (success) {
    const entry = board.entries.find((e) => e.id === job.entry);
    if (entry.mode === "reward") {
      entry.claims = entry.claims.filter((c) => c.actor !== job.actor);
      entry.claims.push({ actor: job.actor, time: job.time });
    } else entry.progress += job.amount;
    board.log = [job, ...board.log].slice(0, 30);
  }
  board.pending = null;
}

// Persist intent before touching inventory. If a provider's outcome is uncertain, a GM
// reconciles that operation against the inventory instead of replaying the transfer.
async function process(service, station, request, user) {
  const { action, revision } = request;
  const live = () => state(service, station);
  const board = copy(live());
  if (
    revision !== board.revision ||
    !isStation(station, service.kind) ||
    variant(station, service.kind) === service.kind
  )
    return "changed";
  const save = async () => {
    if (live().revision !== board.revision) throw new Error("Changed service");
    board.revision++;
    await station.setFlag(MODULE_ID, field(service), copy(board));
    if (live().revision !== board.revision) throw new Error("Service update refused");
  };
  if (action !== "perform") {
    if (!user.isGM || !editableActor(station)) return "changed";
    if (board.pending) {
      if (!["record", "release"].includes(action) || board.pending.id !== request.job) return "inspect";
      settle(board, action === "record");
    } else if (action === "disable") {
      await station.unsetFlag(MODULE_ID, "service");
      return "disabled";
    } else if (action === "add") {
      const entry = await create(service, board, request.input);
      if (!entry) return "invalid";
      board.entries.push(entry);
    } else if (action === "remove") {
      if (board.entries.some((e) => e.goal === request.entry)) return "linked";
      board.entries = board.entries.filter((e) => e.id !== request.entry);
    } else return "invalid";
    await save();
    return "saved";
  }
  if (board.pending) return "inspect";
  const actor = resolve(request.actor, "Actor");
  const token = request.token && resolve(request.token, "Token");
  const access = () =>
    game.user === game.users.activeGM &&
    user.active &&
    game.users.get(user.id) === user &&
    (!request.token || (token && token.actor === station && resolve(request.token, "Token") === token)) &&
    !!actor &&
    resolve(request.actor, "Actor") === actor &&
    visitor(service, station, actor, token, user);
  const entry = board.entries.find((e) => e.id === request.entry);
  if (!entry || !access()) return "changed";
  const amount = request.amount;
  const choice = () =>
    offers(service, station, actor, board, [entry])[0]?.options.find(
      (o) =>
        o.item === request.item &&
        o.revision === request.itemRevision &&
        o.cost === request.cost &&
        amount > 0 &&
        limit(amount, o.max),
    );
  const selected = choice();
  if (!selected) return "changed";
  const provider = service.providers.find((p) => p.id === entry.provider);
  const id = foundry.utils.randomID();
  const job = {
    id,
    entry: entry.id,
    actor: actor.uuid,
    user: user.id,
    title: entry.title,
    mode: entry.mode,
    amount: entry.mode === "reward" ? entry.target : amount,
    time: now(),
  };
  board.pending = job;
  await save();
  board.pending = null;
  const valid = () => live().pending?.id === id && live().revision === board.revision && access() && !!choice();
  const success = valid() && (await provider.execute({ station, actor, entry, choice: selected, amount, id, valid }));
  board.pending = job;
  settle(board, success);
  await save();
  const result = success ? "done" : "refused";
  audit(
    actor,
    entry.mode.toUpperCase(),
    { station, provider: entry.provider, interaction: id, item: entry.title, quantity: job.amount, result },
    user,
  );
  return result;
}

export function receive(service, request, { user }) {
  if (!game.user.isGM || game.user !== game.users.activeGM || !user?.active) return "changed";
  const station = resolve(request?.station, "Actor");
  if (!station) return "changed";
  if (!queues.has(station)) queues.set(station, serialQueue());
  return queues.get(station)(async () => {
    try {
      return await process(service, station, request, user);
    } catch (error) {
      reportError(text("error"), error);
      return state(service, station).pending ? "inspect" : "error";
    }
  });
}
