import { MODULE_ID, translationKey } from "../../../constants.ts";
import { canVisit, isStation } from "../station-access.js";
import { serviceAllowed } from "../service-access.js";
import { quantity, hiddenPileItem } from "../documents.js";
import { unidentified } from "../../identification/index.js";
import { isGroupCarrier } from "../group-storage.js";
import { variant } from "./variant.js";

export const text = (name, args = {}) => game.i18n.format(translationKey("Board." + name), args);
export const handler = (service) => MODULE_ID + "." + service.kind + "Board";
export const field = (service) => service.kind + "Board";
export const state = (service, station) =>
  station.getFlag(MODULE_ID, field(service)) ?? { entries: [], log: [], revision: 0 };
export const now = () => Math.floor(game.time.worldTime);
export const exact = (value) =>
  String(value ?? "")
    .trim()
    .normalize("NFC");

export function visitable(service, station, user = game.user) {
  const kind = service.kind;
  if (
    !isStation(station, kind) ||
    variant(station, kind) !== kind + "-qol" ||
    !serviceAllowed(station, kind, user, false)
  )
    return false;
  const data = game.itempiles.API.getActorFlagData(station);
  return kind === "container"
    ? user.isGM || !(data.closed || data.locked)
    : user.isGM || data.openTimes?.status !== "closed";
}

export function visitor(service, station, actor, token, user = game.user) {
  if (
    !visitable(service, station, user) ||
    (!user.isGM && !token && (station.isToken || station.getFlag(MODULE_ID, "availableOnAllScenes") !== true))
  )
    return false;
  return canVisit(service.kind, station, actor, token, user);
}

// Use actual embedded stacks, never a document supplied by a remote user.
export function goods(actor) {
  return game.itempiles.API.getActorItems(actor).filter(
    (item) =>
      item.parent === actor &&
      !hiddenPileItem(item) &&
      !item.getFlag(MODULE_ID, "pending") &&
      !unidentified(item) &&
      !isGroupCarrier(item) &&
      quantity(item) > 0 &&
      !item.system?.container &&
      !item.system?.containerId &&
      !item.getFlag("item-piles", "item")?.isService,
  );
}

export function matches(item, entry) {
  return exact(item.name) === entry.name && (!entry.itemType || item.type === entry.itemType);
}

export function offers(service, station, actor, board, entries = board.entries) {
  const items = goods(actor);
  let stock;
  const stationItems = () => (stock ??= goods(station));
  return entries
    .filter((entry) => !entry.audience || actor.uuid === entry.audience)
    .map((entry) => {
      const row = {
        id: entry.id,
        title: entry.title,
        mode: entry.mode,
        target: entry.target,
        progress: entry.progress,
        key: entry.key,
        provider: entry.provider,
        options: [],
      };
      const locked = entry.key && !items.some((i) => exact(i.name) === entry.key);
      if (board.pending) return { ...row, reason: "inspect" };
      if (locked) return { ...row, reason: "missingKey" };
      if (entry.mode !== "reward" && entry.progress >= entry.target) return { ...row, reason: "complete" };
      const provider = service.providers.find((p) => p.id === entry.provider);
      if (!provider?.isActivable()) return { ...row, reason: "unavailable" };
      if (entry.available > now())
        return { ...row, reason: "cooldown", hours: Math.ceil((entry.available - now()) / 3600) };
      return { ...row, ...provider.describe({ station, stationItems, actor, items, entry, board }) };
    });
}
