import { MODULE_ID } from "../../constants.ts";

/** Item Piles 3.4 checks these exact native types for transactions and locks. */
export const nativeServices = new Set(["merchant", "container"]);
export const interfaceFlag = "serviceInterface";

/** A world actor opts matching tokens into its interface, including unlinked actors on other scenes. */
export function serviceInterface(actor, pileData = actor?.flags?.["item-piles"]?.data) {
  const type = pileData?.type;
  if (!pileData?.enabled || !nativeServices.has(type)) return type;
  const world = actor.isToken ? game.actors.get(actor.id) : actor;
  const worldPile = world?.flags?.["item-piles"]?.data;
  if (!worldPile?.enabled || worldPile.type !== type) return type;
  const variant = world?.flags?.[MODULE_ID]?.[interfaceFlag];
  return variant === type + "-qol" ? variant : type;
}
