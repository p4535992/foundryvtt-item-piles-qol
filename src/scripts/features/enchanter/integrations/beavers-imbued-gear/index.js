import { material, itemTab } from "../items.js";
import { label } from "../../labels.js";
import { sheetControl } from "../../../common/document-sheet.ts";

import { textOf } from "../details.js";

function describe(client, kind, level, flaws = []) {
  return [kind?.describe?.(level), ...flaws.map((f) => client.flawOf?.(f)?.describe)]
    .map(textOf)
    .filter(Boolean)
    .join(" ");
}

function contents(client, entry) {
  if (!entry) return {};
  const { kind, level, flaws, trophy } = entry;
  if (trophy) {
    const t = client.trophies?.find((t) => t.id === trophy);
    return { name: t?.name, img: entry.item?.img, detail: textOf(t?.does) };
  }
  const def = client.kinds.find((k) => k.id === kind);
  if (!def) return {};
  return {
    name: client.essenceName?.(def, level) ?? def.name,
    img: client.essenceItemData?.(def, level)?.img,
    detail: describe(client, def, level, flaws),
  };
}

const id = "beavers-imbued-gear";
const api = () => game.modules.get(id)?.api;

// Display filter for the 1.6 socket tiers. Only imbue resolves a socket and consumes an essence.
const capacity = { faint: 3, strong: 81, mythic: Infinity };
function category(item) {
  const type = item.system.type?.value;
  if (item.type === "weapon" && !["natural", "siege"].includes(type)) return "weapon";
  if (item.type !== "equipment" || ["natural", "vehicle"].includes(type)) return;
  return ["light", "medium", "heavy", "shield"].includes(type) ? "armor" : "gear";
}

/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "Beaver’s Imbued Gear",
  icon: "fa-fire-flame-curved",
  system: "dnd5e",
  version: "1.6.1",
  requires: ["beavers-crafting", "beavers-looting"],
  itemTool: "crafting",
  actions: ["imbue"],
  materials: true,
  stationOption(station, token) {
    return {
      key: "forge",
      path: "flags." + id + ".forge",
      checked: station.getFlag(id, "forge") === true,
      active: !!api()?.isForge?.(station, token),
    };
  },
  open: (context) => itemTab(context, "imbuedSockets"),
  async launch(context) {
    // Crafting handles forge requirements, rolls and all recipe choices.
    const button = await sheetControl(context, ".beavers-crafting.actor-tab button.addCrafting");
    if (!button || button.disabled || !context.valid()) return false;
    button.click();
  },
  ready: () => typeof api()?.socketsOf === "function" && typeof api()?.imbue === "function",
  accepts: (item) => !!category(item) && !item.getFlag(id, "essence"),
  inspect({ item, inventory, summary, station, token }) {
    const client = api();
    const sockets = client.socketsOf(item) ?? [];
    const slots = sockets.map((s, index) => ({
      index,
      filled: !!s.essence,
      label: s.tier,
      ...(!summary && contents(client, s.essence)),
    }));
    const target = category(item);
    const actions = [];
    if (slots.some((s) => !s.filled)) {
      const candidates = [];
      const allowTrophy = !sockets.some((s) => s.essence?.trophy);
      for (const part of inventory) {
        const e = part.getFlag(id, "essence");
        if (!e) {
          const t = allowTrophy && client.trophyOf?.(part);
          if (t && (t.slot === "gear" || t.slot === target))
            candidates.push({ part, worth: client.trophyWorth(t), detail: textOf(t.does) });
          continue;
        }
        const kind = client.kinds.find((k) => k.id === e.kind && k.slot === target && k.levels.includes(e.level));
        if (kind)
          candidates.push({
            part,
            worth: client.worthOf(kind, e.level),
            detail: summary ? undefined : describe(client, kind, e.level, e.flaws),
          });
      }
      for (const slot of slots) {
        if (slot.filled) continue;
        const materials = candidates
          .filter((c) => c.worth <= capacity[slot.label])
          .map((c) => ({ ...material(c.part), detail: c.detail }));
        actions.push({ id: "imbue-" + slot.index, index: slot.index, label: "imbue", materials, warning: "imbueRisk" });
      }
    }
    const details = station && client.isForge?.(station, token) ? [{ name: label("forgeRecognized") }] : [];
    return { slots, actions, details, hint: !slots.length ? "noSockets" : actions.length ? "essences" : "full" };
  },
  async apply({ item }, choice, part) {
    const receipt = await api().imbue(item.uuid, part.uuid, choice.index);
    return receipt?.item === item.uuid ? "success" : "unknown";
  },
};
