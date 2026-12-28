import { gear } from "../items.js";
import { textOf } from "../details.js";
import { label } from "../../labels.js";
const id = "sc-ascendant-items";

/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "SC – Ascendant Items",
  icon: "fa-arrow-trend-up",
  system: "dnd5e",
  accepts: gear,
  async inspect({ item, summary }) {
    const levels = game.modules.get(id)?.api?.levels;
    const current = await levels?.getActiveLevel?.(item);
    const facts = [],
      details = [];
    if (Number.isFinite(current?.value)) {
      facts.push(label("level") + " " + current.value);
      if (!summary) {
        const state = await levels.getState?.(item);
        const xp = state?.currentXP ?? state?.currentXp;
        if (Number.isFinite(xp)) facts.push(label("xp") + " " + xp);
        // Never enumerate future snapshots or milestones hidden from the player.
        const next = state?.nextLevel;
        if (next && (game.user.isGM || next.visible === true) && !next.hidden) {
          const needed = next.requiredXP ?? next.requiredXp ?? next.xpRequired;
          if (Number.isFinite(needed)) facts.push(label("next") + " · " + needed + " " + label("xp"));
          if (typeof next.milestone === "string")
            details.push({ name: label("milestone"), detail: textOf(next.milestone) });
        }
      }
    }
    return { hint: "levels", facts, details };
  },
};
