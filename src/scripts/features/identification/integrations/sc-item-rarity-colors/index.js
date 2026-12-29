/** SC styles native D&D 5e items. A station uses a neutral icon without reading the raw image. */
export default {
  id: "sc-item-rarity-colors",
  isActivable: () => game.system?.id === "dnd5e" && game.modules?.get("sc-item-rarity-colors")?.active,
  mask: () => ({ img: "icons/svg/mystery-man.svg" }),
};
