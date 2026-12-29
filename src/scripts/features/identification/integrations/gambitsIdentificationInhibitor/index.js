/** This module protects player controls. Never try to identify on the player's client. */
export default {
  id: "gambitsIdentificationInhibitor",
  isActivable: () => game.modules.get("gambitsIdentificationInhibitor")?.active,
};
