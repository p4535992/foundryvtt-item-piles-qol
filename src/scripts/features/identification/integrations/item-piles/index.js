/** Respect Item Piles visibility and exclude reserved transfers from appraisal. */
import { MODULE_ID } from "../../../../constants.ts";
export default {
  id: "item-piles",
  isActivable: () => game.modules.get("item-piles")?.active,
  visible: (item) => !item.getFlag("item-piles", "item")?.hidden && !item.getFlag(MODULE_ID, "pending"),
};
