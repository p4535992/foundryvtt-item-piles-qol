import type { ProviderDefinition } from "../core/types.ts";
import { foundryNative } from "./foundry-native/index.ts";
import simpleCalendar from "./simple-calendar/index.ts";
import simpleCalendarReborn from "./simple-calendar-reborn/index.ts";
import calendaria from "./calendaria/index.ts";
import simpleTimekeeping from "./simple-timekeeping/index.ts";

/** Validate provider IDs and freeze the selection catalog. */
export function registry<const T extends Record<string, ProviderDefinition>>(entries: T) {
  for (const id of Object.keys(entries)) {
    if (!/^[a-z][a-z0-9-]*$/.test(id) || id === "off") throw Error("Invalid provider id");
  }
  return Object.freeze(entries);
}
/** Add a definition without replacing an existing provider. */
export function extendRegistry<T extends Record<string, ProviderDefinition>>(
  entries: T,
  id: string,
  definition: ProviderDefinition,
) {
  if (Object.hasOwn(entries, id)) throw Error("Duplicate provider id");
  return registry({ ...entries, [id]: definition });
}
export const providerRegistry = registry({
  "foundry-native": foundryNative,
  "simple-calendar": simpleCalendar,
  "simple-calendar-reborn": simpleCalendarReborn,
  calendaria: calendaria,
  "simple-timekeeping": simpleTimekeeping,
} satisfies Record<string, ProviderDefinition>);
