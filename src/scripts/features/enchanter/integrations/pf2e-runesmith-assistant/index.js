const dialogs = () => game.pf2eRunesmithAssistant?.dialog;
/** @type {import("../types.ts").Provider} */
export default {
  id: "pf2e-runesmith-assistant",
  name: "PF2e Runesmith Assistant",
  icon: "fa-pen-nib",
  system: "pf2e",
  version: "1.5.4",
  ready: () => typeof dialogs()?.openEtchTrace === "function" && typeof dialogs()?.openInvoke === "function",
  benefits(actor) {
    const flags = actor.getFlag("pf2e-runesmith-assistant", "runes");
    return ["etched", "traced"].map((label) => ({
      label,
      names: (flags?.[label] ?? []).flatMap((entry) => {
        const item = actor.items.get(entry.rune?.id);
        return item && item.isIdentified !== false && !item.getFlag("item-piles", "item")?.hidden ? [item.name] : [];
      }),
    }));
  },
  tools: ["etch", "invoke"],
  async launch({ actor, valid }, action) {
    const matches = (globalThis.canvas?.tokens?.placeables ?? []).filter((t) => t.actor === actor && t.visible);
    const controlled = matches.filter((t) => t.controlled);
    const token = controlled.length === 1 ? controlled[0] : matches.length === 1 ? matches[0] : undefined;
    if (!token || !valid()) return false;
    const api = dialogs();
    return action === "etch" ? api.openEtchTrace({ token }) : api.openInvoke({ token });
  },
};
