import { translationKey } from "../../../constants.ts";
import { evaluate } from "../core/evaluate.ts";
import { resolve, scheduleOf, merchantPolicy } from "../targets/resolve.js";
import { Controller } from "./controller.ts";
import { EventCache } from "./events.ts";
import { publicHours } from "./public-hours.js";

export const label = (key) => game.i18n.localize(translationKey("ClosingTime." + key));
export { changeHook as changed } from "../../common/service-access.js";
const cache = new EventCache();
let refresh = () => {};
export function onRefresh(callback) {
  refresh = callback;
}
export const controller = new Controller((reason) => {
  if (reason !== "time") cache.clear();
  refresh(reason);
});
export function reconnect(id = controller.selected) {
  cache.clear();
  return controller.select(id);
}
export function decisionFor(doc, action = "visit", user = game.user, details = "none") {
  const { generation, current: p, selected, starting } = controller;
  let revision = 0;
  const result = (status, reasonKey = status) => ({ status, reasonKey, generation, revision });
  if (selected === "off" || (action === "manage" && user?.isGM)) return result("unmanaged");
  try {
    const target = resolve(doc);
    if (!target) return result("unmanaged");
    const data = scheduleOf(target.actor);
    if (!data || data.enabled === false) return result("unmanaged");
    revision = data.revision;
    if (data.schemaVersion !== 1 || data.family !== target.family) return result("unavailable", "remap");
    const policy = merchantPolicy(target);
    if (policy.automatic) return result("unavailable", "conflict");
    if (!p || !p.isActive()) return result(starting ? "pending" : "unavailable");
    const now = p.snapshot();
    let events;
    if (data.rules.some((r) => r.kind === "event")) {
      const capabilities = p.capabilities();
      if (!capabilities.eventKinds.length) return result("unavailable", "broken");
      if (capabilities.visibility !== "public" && !game.user.isGM) return result("unavailable", "broken");
      events = cache.get(p, now, game.user.id + ":" + game.user.role, () => refresh("events"));
      if (!events) return result(events === null ? "unavailable" : "pending");
    }
    const decision = evaluate(data, p, now, events);
    const manual = policy.manual || (target.family === "auctioneer" && target.data.auctioneerClosed && !user?.isGM);
    if (manual && ["open", "closed"].includes(decision.status)) return result("closed", "manual");
    if ((details === "tile" && decision.status === "open") || (details !== "none" && decision.status === "closed")) {
      decision.details = publicHours(data, p, now, events, decision);
    }
    return { ...decision, generation, revision };
  } catch {
    return result("unavailable", "invalid");
  }
}
export const permitted = (decision) => decision.status === "open" || decision.status === "unmanaged";
export function allow(doc, action = "visit", user = game.user, notify = true) {
  const decision = decisionFor(doc, action, user, notify ? "denied" : "none");
  if (permitted(decision)) return true;
  if (notify) {
    const { hours, reason, next } = statusText(decision);
    const message = [hours, reason, next].filter(Boolean).join(" · ");
    globalThis.ui?.notifications?.warn?.(globalThis.foundry?.utils?.escapeHTML?.(message) ?? message);
  }
  return false;
}
export async function authorizeAction(doc, action, context = {}) {
  if (controller.selected === "off") return true;
  const before = resolve(doc);
  if (!allow(doc, action, context.user)) return false;
  if (context.verify && !(await context.verify())) return false;
  const after = resolve(doc);
  return before?.uuid === after?.uuid && before?.type === after?.type && allow(doc, action, context.user);
}
export function tileStatus(doc) {
  return statusText(decisionFor(doc, "visit", game.user, "tile"));
}
function statusText(decision) {
  if (decision.status === "unmanaged") return {};
  return {
    state: decision.status,
    hours: label(decision.status),
    blocked: !permitted(decision),
    ...(decision.reasonKey === "manual" ? { reason: label("manual") } : decision.details),
  };
}
