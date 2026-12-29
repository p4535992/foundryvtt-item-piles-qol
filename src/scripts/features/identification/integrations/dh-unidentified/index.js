const id = "dh-unidentified";
const api = () => game.modules.get(id)?.api;
/** The module owns the roll, audience and reveal. Retain the saved mask if it is temporarily disabled. */
export default {
  id,
  isActivable: () =>
    game.system?.id === "daggerheart" && game.modules.get(id)?.active && typeof api()?.Identify?.Open === "function",
  matches: (item) => item.flags?.[id]?.identified === false,
  mask(item) {
    const flags = item.flags[id];
    const display = globalThis.game?.modules?.get(id)?.active && api();
    // Display helpers can return real fields for incomplete masks. Require an explicit alias.
    return {
      name: flags.maskedName && (display?.getDisplayName?.(item) ?? flags.maskedName),
      img: flags.maskedImg && (display?.getDisplayImg?.(item) ?? flags.maskedImg),
      description: flags.maskedDescription,
    };
  },
  open: () => api().Identify.Open(),
};
