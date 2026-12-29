/** Native D&D 5e state. Only the GM handling the request changes an embedded item. */
export default {
  id: "dnd5e",
  isActivable: (item) => game.system?.id === "dnd5e" && typeof item.update === "function",
  matches: (item) => item.system?.identified === false,
  mask: (item) => ({
    name: item.system.unidentified?.name,
    description: item.system.unidentified?.description ?? item.system.description?.unidentified,
  }),
  identify: (item) => item.update({ "system.identified": true }),
};
