import { gear, itemTab } from "../items.js";
const id = "upgradable-items";
/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "Upgradable Item Slots",
  icon: "fa-layer-group",
  system: "dnd5e",
  version: "1.3.1",
  accepts: gear,
  inspect({ item }) {
    const level = Number(item.getFlag(id, "enhanceLvl"));
    return {
      hint: "clusters",
      facts: level >= 1 && level <= 4 ? [String(level)] : [],
      slots: [0, 1, 2].map((index) => ({ index, filled: Number(item.getFlag(id, "cluster" + (index + 1))) > 0 })),
    };
  },
  open: (context) => itemTab(context, "details"),
};
