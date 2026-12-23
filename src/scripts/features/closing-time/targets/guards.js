import { allow, controller } from "../runtime/access.js";
import { checkHook } from "../../common/service-access.js";
import { resolve, actorOf } from "./resolve.js";
import { registerWrapper } from "../../../wrappers.ts";

let registered = false;
export function registerGuards(host) {
  if (registered || !host?.hooks?.PILE) return;
  registered = true;
  const h = host.hooks;
  function guard(key, check) {
    if (key)
      Hooks.on(key, (...args) => {
        if (controller.selected !== "off" && !check(...args)) return false;
      });
  }
  guard(
    checkHook,
    (actor, type, user, notify) => resolve(actor)?.type === type && allow(actor, "operate", user, notify),
  );
  const visit = (actor) => allow(actor);
  const render = (actor) =>
    (game.user.isGM && !game.user.character && resolve(actor, false)?.type === "banker-qol") || visit(actor);
  guard(h.PRE_RENDER_INTERFACE, render);
  guard(h.PRE_OPEN_INTERFACE, visit);
  guard(h.PILE.PRE_CLICK, render);
  guard(h.PILE.PRE_DIRECTORY_CLICK, render);
  guard(h.PILE.PRE_OPEN, (actor, _data, source) => allow(actor, source ? "open" : "manage"));
  guard(
    h.PILE.PRE_UPDATE,
    (actor, data, source) =>
      !resolve(actor)?.data.closed || data.closed !== false || allow(actor, source ? "open" : "manage"),
  );
  const pair = (a, b) => allow(a, "transfer") && allow(b, "transfer");
  const transfer = (a, _changes, b) => Array.isArray(a) || pair(a, b);
  guard(h.ITEM?.PRE_CALC_TRADE, pair);
  guard(h.ITEM?.PRE_TRADE, transfer);
  guard(h.ITEM?.PRE_DROP_DETERMINED, pair);
  guard(h.ITEM?.PRE_DROP, pair);
  guard(h.ITEM?.PRE_GIVE, pair);
  for (const group of [h.ITEM, h.CURRENCY, h.ATTRIBUTE]) {
    guard(group?.PRE_TRANSFER, transfer);
    guard(group?.PRE_TRANSFER_ALL, transfer);
  }
  guard(h.PRE_TRANSFER_EVERYTHING, transfer);
  guard(h.PILE.PRE_SPLIT_INVENTORY, (actor, _changes, _targets, userId) =>
    allow(actor, "manage", game.users.get(userId)),
  );
}
export function guardRattle(next, target, ...args) {
  if (controller.selected !== "off" && !allow(actorOf(target), "rattle")) return false;
  return next(target, ...args);
}
export function setupGuards() {
  const host = game.itempiles;
  registerGuards(host);
  if (typeof host?.API?.rattleItemPile === "function")
    registerWrapper("game.itempiles.API.rattleItemPile", guardRattle, "MIXED");
}
