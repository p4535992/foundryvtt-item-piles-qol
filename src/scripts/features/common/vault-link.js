import { MODULE_ID } from "../../constants.ts";

export const vaultLinkFlag = `flags.${MODULE_ID}.bankVault`;

// Older QoL releases and official Bankers stored the same link. Only read that legacy scope.
export function getVaultLink(actor) {
  return actor?.flags?.[MODULE_ID]?.bankVault ?? actor?.flags?.item_piles_bankers;
}

/** Both the bank and an individual vault may opt out. Existing actors offer materials by default. */
export const offersMaterials = (actor) => actor?.flags?.[MODULE_ID]?.offerMaterials !== false;
export function linkedBank(link) {
  if (link) return link.bankerUuid ? foundry.utils.fromUuidSync(link.bankerUuid) : game.actors.get(link.bankerActorId);
}
