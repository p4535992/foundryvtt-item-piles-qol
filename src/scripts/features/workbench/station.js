import { MODULE_ID } from "../../constants.ts";
import { editableActor } from "../common/documents.js";
import { serviceAllowed, withinPileRange } from "../common/service-access.js";
import { serviceEnabled } from "../common/feature-settings.js";
import { providers, type } from "./integrations/registry.ts";

const flag = "workbenchProviders";
export function selectionOf(station) {
  const saved = station.getFlag(MODULE_ID, flag);
  if (saved == null || Array.isArray(saved)) return saved;
  return [];
}

export function isStation(station) {
  const data = station?.getFlag?.("item-piles", "data");
  return (
    station?.documentName === "Actor" &&
    !station.pack &&
    data?.enabled &&
    data.type === type &&
    serviceEnabled(type) &&
    foundry.utils.fromUuidSync(station.uuid) === station
  );
}

/** Preserve the Item Piles visit. Recheck a local interaction when switching character or starting work. */
export function canUse(station, actor, token, user = game.user) {
  if (
    !isStation(station) ||
    !actor ||
    !(user === game.user ? actor.isOwner : actor.testUserPermission(user, "OWNER")) ||
    actor.pack ||
    game.itempiles.API.isValidItemPile(actor) ||
    !serviceAllowed(station, type, user, false)
  )
    return false;
  if (!token || user.isGM) return true;
  if (
    token.actor !== station ||
    token.hidden ||
    token.isSecret ||
    !token.object?.visible ||
    token.parent !== canvas.scene
  )
    return false;
  const limit = game.itempiles.API.getActorFlagData(station).distance;
  return (
    !limit ||
    canvas.tokens.placeables.some(
      (t) => t.actor === actor && !t.document.hidden && withinPileRange(t, token.object, limit),
    )
  );
}

export function acceptsDeposits(station) {
  return station.getFlag(MODULE_ID, "workbenchDeposits") === true;
}

export function allowsWithdrawals(station) {
  return station.getFlag(MODULE_ID, "workbenchWithdrawals") === true;
}

/** Existing stations must opt in to each module's experiments. */
export function experimentProviders(station) {
  const ids = station.getFlag(MODULE_ID, "workbenchExperiments");
  return Array.isArray(ids) ? ids : [];
}

/** Recipes always belong to their native modules. */
export async function saveStation(station, enabled, deposits, withdrawals, experiments = []) {
  if (!editableActor(station) || !isStation(station)) return false;
  const ids = providers.filter((p) => enabled.includes(p.id)).map((p) => p.id);
  return !!(await station.update({
    [`flags.${MODULE_ID}.${flag}`]: ids,
    [`flags.${MODULE_ID}.workbenchDeposits`]: deposits === true,
    [`flags.${MODULE_ID}.workbenchWithdrawals`]: withdrawals === true,
    [`flags.${MODULE_ID}.workbenchExperiments`]: ids.filter((id) => experiments.includes(id)),
  }));
}
