import { gear } from "../items.js";
const id = "sc-ascendant-items";
/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "SC – Ascendant Items",
  icon: "fa-arrow-trend-up",
  system: "dnd5e",
  accepts: gear,
  async inspect({ item }) {
    const level = await game.modules.get(id)?.api?.levels?.getActiveLevel?.(item);
    return { hint: "levels", facts: Number.isFinite(level?.value) ? [String(level.value)] : [] };
  },
};
