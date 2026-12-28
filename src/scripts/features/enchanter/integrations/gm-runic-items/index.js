import { gear, itemTab } from "../items.js";
const id = "gm-runic-items";
/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "GM Tools: Upgradable Runic Items",
  icon: "fa-scroll",
  system: "dnd5e",
  version: "1.4.0",
  accepts: (item) => gear(item) && !["natural", "vehicle", "wand"].includes(item.system.type?.value),
  inspect({ item }) {
    return {
      hint: "runeforge",
      slots: [0, 1, 2].map((index) => ({ index, filled: !!item.getFlag(id, "power-" + index) })),
    };
  },
  open: (context) => itemTab(context, "details"),
};
