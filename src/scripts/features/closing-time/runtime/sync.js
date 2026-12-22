import { MODULE_ID } from "../../../constants.ts";
import { transition } from "../core/transitions.ts";
import { identity, scheduleOf } from "../targets/resolve.js";
import { controller, changed, decisionFor, label, onRefresh, reconnect } from "./access.js";
import { indexedToken, manualVisibility, reconcile } from "./effects.js";

const targets = new Map();
const tokens = new Map();
const states = new Map();
let queued = false;
let pendingCause;
let last;
let lastDay;
let subscriptions = [];
function listen(name, callback) {
  subscriptions.push([name, Hooks.on(name, callback)]);
}
function watch() {
  if (controller.selected === "off") {
    for (const [name, id] of subscriptions) Hooks.off(name, id);
    subscriptions = [];
  } else if (!subscriptions.length) observeDocuments();
}
function index(actor) {
  if (!actor) return;
  const id = identity(actor);
  if (scheduleOf(actor)?.enabled) targets.set(id, actor);
  else targets.delete(id);
}
function scan() {
  targets.clear();
  tokens.clear();
  for (const actor of game.actors ?? []) index(actor);
  for (const scene of game.scenes ?? [])
    for (const token of scene.tokens) {
      if (!token.actorLink) index(token.actor);
      if (indexedToken(token)) tokens.set(token.uuid, token);
    }
}
function refresh(cause) {
  if (!pendingCause || cause === "availability" || pendingCause === "time") pendingCause = cause;
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    cause = pendingCause;
    pendingCause = undefined;
    let now;
    try {
      now = controller.current?.snapshot();
    } catch {
      void reconnect();
      return;
    }
    if (cause === "time" && now && last === now.instant) return;
    if (cause === "time") Hooks.callAll(MODULE_ID + ".closingTimeClock");
    last = now?.instant;
    const day = now && JSON.stringify(now.date);
    let dirty = cause !== "time" || day !== lastDay;
    lastDay = day;
    if (cause === "availability") {
      watch();
      scan();
      states.clear();
      if (game.user.isGM && controller.selected !== "off" && !controller.current)
        ui.notifications.warn(label("unavailable"));
    }
    for (const [uuid, actor] of targets) {
      const decision = decisionFor(actor);
      const old = states.get(uuid);
      if (
        old?.status !== decision.status ||
        old?.revision !== decision.revision ||
        old?.winningRuleId !== decision.winningRuleId ||
        old?.reasonKey !== decision.reasonKey
      )
        dirty = true;
      const change = now && transition(uuid, old, decision, now, cause, decision.revision);
      if (change) Hooks.callAll(MODULE_ID + ".closingTimeTransition", change);
      states.set(uuid, decision);
    }
    for (const id of states.keys()) if (!targets.has(id)) states.delete(id);
    if (dirty) {
      Hooks.callAll(changed);
      void reconcile(tokens.values());
    }
  });
}
export function synchronize() {
  onRefresh(refresh);
  scan();
  const id = game.settings.get(MODULE_ID, "closingTimeProvider") || "off";
  if (id !== "off") void reconnect(id);
  else if (tokens.size) void reconcile(tokens.values());
}
function observeDocuments() {
  listen("preUpdateToken", manualVisibility);
  for (const event of [
    "createToken",
    "deleteToken",
    "createScene",
    "deleteScene",
    "createActor",
    "deleteActor",
    "userConnected",
  ]) {
    listen(event, () => {
      scan();
      refresh("documents");
    });
  }
  listen("updateUser", (_user, changes) => {
    if ("role" in changes || "active" in changes) refresh("documents");
  });
  listen("updateToken", (token, changes) => {
    if (!("hidden" in changes || changes.flags || changes.delta || "actorId" in changes || "actorLink" in changes))
      return;
    if (!token.actorLink) index(token.actor);
    else targets.delete(token.uuid);
    if (indexedToken(token)) tokens.set(token.uuid, token);
    else tokens.delete(token.uuid);
    refresh("documents");
  });
  listen("updateActor", (actor, changes) => {
    if (!changes.flags) return;
    index(actor);
    if (!actor.isToken && changes.flags[MODULE_ID]) scan();
    refresh("documents");
  });
  listen("updateSetting", (setting) => {
    if (
      controller.selected === "off" ||
      setting.key === "core.time" ||
      setting.key === MODULE_ID + ".closingTimeProvider"
    )
      return;
    if (setting.key === "core.moduleConfiguration" || /calendar/i.test(setting.key)) void reconnect();
  });
}
