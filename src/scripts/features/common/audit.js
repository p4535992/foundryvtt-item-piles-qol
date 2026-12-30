import { MODULE_ID } from "../../constants.ts";
import { logger } from "../../logger.ts";

export const activity = MODULE_ID + ".activity";

// Optional read-only sources, kept separate from notifications about new transactions.
export const historyReaders = new Map();

/** Optional notification. The outcome of a transaction never depends on the audit listener. */
export function audit(actor, action, details, user) {
  try {
    if (details.station?.uuid)
      details = { ...details, station: details.station.name, stationUuid: details.station.uuid };
    globalThis.Hooks?.callAll?.(activity, actor, action, details, user);
  } catch (error) {
    logger.error("Reporting activity", error);
  }
}
