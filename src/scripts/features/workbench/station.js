import { MODULE_ID } from "../../constants.ts";
import { editableActor } from "../common/documents.js";
import { canVisit, isStation as checkStation } from "../common/station-access.js";
import { providers, type } from "./integrations/registry.ts";

const flag = "workbenchProviders";
export function selectionOf(station) {
  const saved = station.getFlag(MODULE_ID, flag);
  if (saved == null || Array.isArray(saved)) return saved;
  return [];
}

export const isStation = (station) => checkStation(station, type);
export const canUse = (station, actor, token, user) => canVisit(type, station, actor, token, user);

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
