import { MODULE_ID } from "../../constants.ts";

export const vaultLinkFlag = `flags.${MODULE_ID}.bankVault`;

// Older QoL releases and official Bankers stored the same link. Only read that legacy scope.
export function getVaultLink(actor) {
  return actor?.flags?.[MODULE_ID]?.bankVault ?? actor?.flags?.item_piles_bankers;
}
