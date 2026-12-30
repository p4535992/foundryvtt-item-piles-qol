import { MODULE_ID } from "../../../constants.ts";
import { getVaultLink } from "../../common/vault-link.js";
import { serviceFamily } from "../../common/native-service.js";
import { families } from "../core/types.ts";

export function actorOf(doc) {
  if (typeof doc === "string") doc = globalThis.fromUuidSync?.(doc);
  return doc?.actor ?? doc;
}
export function identity(actor) {
  return actor.isToken ? actor.token?.uuid : actor.uuid;
}
export const scheduleOf = (actor) => actor?.getFlag?.(MODULE_ID, "closingTime");
export function resolve(doc, followVault = true) {
  let actor = actorOf(doc);
  function flags(a) {
    return a?.flags?.["item-piles"]?.data ?? a?.getFlag?.("item-piles", "data");
  }
  let data = flags(actor);
  if (!data?.enabled) return;
  if (data.type === "vault" && followVault) {
    const link = getVaultLink(actor);
    if (!link?.bankerActorId) return;
    actor = link.bankerUuid ? actorOf(link.bankerUuid) : game.actors.get(link.bankerActorId);
    data = flags(actor);
    if (!data?.enabled || serviceFamily(data.type) !== "banker") return;
  }
  const family = serviceFamily(data.type);
  if (
    !families.includes(family) ||
    ["workbench", "enchanter", "quartermaster", "appraiser", "composter"].includes(data.type)
  )
    return;
  return { actor, family, type: data.type, uuid: identity(actor), data };
}
export function merchantPolicy(target) {
  const times = target.family === "merchant" && target.data.openTimes;
  return {
    automatic: !!(times?.enabled && times.status === "auto"),
    manual: times?.status === "closed",
    host: !!times,
  };
}
