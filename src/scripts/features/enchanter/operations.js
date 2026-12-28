import { MODULE_ID } from "../../constants.ts";

export const selection = (station) => station.getFlag(MODULE_ID, "enchanterProviders");
export const operations = (p) => [
  ...(p.actions ?? []),
  ...(p.accepts ? ["sheet"] : []),
  ...(p.itemTool ? [p.itemTool] : []),
  ...(p.tools ?? []),
  ...(p.materials ? ["withdraw"] : []),
];
export const keyFor = (p, op) => p.id + "." + op;
/** Preserve the defaults of existing stations when new capabilities become available. */
export function permits(station, p, op) {
  const policy = station.getFlag(MODULE_ID, "enchanterOperations");
  const value = policy?.[p.id]?.[op];
  return operations(p).includes(op) && (typeof value === "boolean" ? value : !["repairGem", "withdraw"].includes(op));
}
export function policyFor(station, providers, selected) {
  const current = station.getFlag(MODULE_ID, "enchanterOperations");
  const result = {};
  for (const p of providers) {
    result[p.id] = Object.fromEntries(operations(p).map((op) => [op, selected.includes(keyFor(p, op))]));
  }
  return { ...current, ...result };
}
