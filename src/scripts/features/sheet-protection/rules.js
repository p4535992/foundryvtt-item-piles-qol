import { MODULE_ID } from "../../constants.ts";

export const lockFlag = "sheetLocked";
// No migration is needed. A GM's explicit unlock survives reloads and world setting changes.
export const isLocked = (actor) => !!actor && actor.getFlag(MODULE_ID, lockFlag) !== false;
const lockPath = "flags." + MODULE_ID + "." + lockFlag;

// Foundry v14's ForcedDeletion has no enumerable keys. Only plain patches can be
// traversed as partial updates. Operators replace a whole branch, including its children.
function partialUpdate(value) {
  if (!value || typeof value !== "object" || value.__$OPERATOR$__) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function* paths(changes, source, prefix = "", removing = false) {
  for (const [key, next] of Object.entries(changes)) {
    const parts = key.split(".");
    const deleted = removing || parts.some((part) => part.startsWith("-="));
    const keys = parts.map((part) => part.replace(/^-=/, ""));
    const path = prefix + keys.join(".");
    const old = keys.reduce((data, name) => data?.[name], source);
    if (!deleted && partialUpdate(next)) {
      yield* paths(next, old, path + ".");
    } else if (deleted || next !== old) {
      yield path;
      if (old && typeof old === "object" && !Array.isArray(old)) {
        yield* paths(old, old, path + ".", true);
      }
    }
  }
}

/** A form may submit unchanged scores together with a real change to current HP. */
export function blocksActor(provider, actor, changes, rules) {
  for (const path of paths(changes, actor._source)) {
    if (path === lockPath || path.startsWith(lockPath + ".")) return true;
    if (
      rules?.inventory &&
      /^(items|type|flags\.item-piles\.data\.(enabled|type)|flags\.beavers-party-stash\.stash)(\.|$)/.test(path)
    )
      return true;
    if (rules && Object.entries(provider.fields).some(([key, pattern]) => rules[key] && pattern.test(path)))
      return true;
  }
  return false;
}

/** Class hit dice, spell slots, ordinary item consumption and equipping must remain usable. */
export function blocksItem(provider, item, changes, rules, allowed = false) {
  if (!rules) return false;
  const coin = provider.isCurrency?.(item);
  const money = rules.currency && coin;
  const progression = rules.level && provider.progression.includes(item.type);
  const inventory = rules.inventory && provider.inventoryFields?.[item.type];
  const restricted = rules.inventory && !coin && !provider.playItems?.includes(item.type);
  if (!changes) return Boolean(money || progression || inventory || (restricted && !allowed));
  for (const path of paths(changes, item._source)) {
    if (inventory && inventory.test(path)) return true;
    if (money && /^(type|system\.(quantity|stackGroup|value|denomination|price))(\.|$)/.test(path)) return true;
    if (progression && /^(type|system\.(levels?|advancement))(\.|$)/.test(path)) return true;
    if (restricted && !allowed && /^system\.quantity(\.|$)/.test(path)) return true;
    if (
      restricted &&
      allowed !== "transfer" &&
      /^(type|name|system\.(price|cost|denomination|stackGroup)|flags\.item-piles\.item)(\.|$)/.test(path)
    )
      return true;
  }
  return false;
}
