import { gear, itemTab } from "../items.js";
import { installed, textOf } from "../details.js";
let store;
const id = "gm-runic-items";
/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "GM Tools: Upgradable Runic Items",
  icon: "fa-scroll",
  system: "dnd5e",
  version: "1.4.0",
  accepts: (item) => gear(item) && !["natural", "vehicle", "wand"].includes(item.system.type?.value),
  async inspect({ item, summary }) {
    const powers = [0, 1, 2].map((n) => item.getFlag(id, "power-" + n));
    const native = summary
      ? null
      : await (store ??= Promise.all(
          ["rune-store", "rune-defs", "utils"].map((file) =>
            installed(id + "/scripts/" + file + ".js").catch(() => ({})),
          ),
        ).then((parts) => Object.assign({}, ...parts)));
    const canRead = game.user.isGM || item.system.identified === true;
    const slots = powers.map((key, index) => {
      const rune = key && canRead ? native?.getRuneDef?.(key) : null;
      let detail = rune?.description;
      if (detail && native.applyDieTokens && native.getRarityDie && native.computeRunicRarity) {
        detail = native.applyDieTokens(detail, rune.actions, native.getRarityDie(native.computeRunicRarity(item)));
      }
      return { index, filled: !!key, name: rune?.name, detail: textOf(detail) };
    });
    const combo = canRead && powers.every(Boolean) && native?.getActiveComboMerged?.(powers);
    const blocked = game.user.role < Number(game.settings.get(id, "minRoleToEdit"));
    return {
      slots,
      blocked,
      details: combo ? [{ name: combo.name, detail: textOf(combo.description) }] : [],
      hint: "runeforge",
    };
  },
  open: (context) => itemTab(context, "details"),
};
