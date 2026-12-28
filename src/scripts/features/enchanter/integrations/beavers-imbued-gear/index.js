import { material, itemTab } from "../items.js";
import { sheetControl } from "../../../common/document-sheet.ts";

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
  open: (context) => itemTab(context, "imbuedSockets"),
  async launch(context) {
    // Crafting handles forge requirements, rolls and all recipe choices.
    const button = await sheetControl(context, ".beavers-crafting.actor-tab button.addCrafting");
    if (!button || button.disabled || !context.valid()) return false;
    button.click();
  },
  ready: () => typeof api()?.socketsOf === "function" && typeof api()?.imbue === "function",
  accepts: (item) => !!category(item) && !item.getFlag(id, "essence"),
  inspect({ item, inventory }) {
    const client = api();
    const sockets = client.socketsOf(item) ?? [];
    const slots = sockets.map((s, index) => ({ index, filled: !!s.essence, label: s.tier }));
    const target = category(item);
    const actions = [];
    if (slots.some((s) => !s.filled)) {
      const candidates = [];
      for (const part of inventory) {
        const e = part.getFlag(id, "essence");
        if (!e) continue;
        const kind = client.kinds.find((k) => k.id === e.kind && k.slot === target && k.levels.includes(e.level));
        if (kind) candidates.push({ part, worth: client.worthOf(kind, e.level) });
      }
      for (const slot of slots) {
        if (slot.filled) continue;
        const materials = candidates.filter((c) => c.worth <= capacity[slot.label]).map((c) => material(c.part));
        actions.push({ id: "imbue-" + slot.index, index: slot.index, label: "imbue", materials, warning: "imbueRisk" });
      }
    }
    return { slots, actions, hint: !slots.length ? "noSockets" : actions.length ? "essences" : "full" };
  },
  async apply({ item }, choice, part) {
    const receipt = await api().imbue(item.uuid, part.uuid, choice.index);
    return receipt?.item === item.uuid ? "success" : "unknown";
  },
};
