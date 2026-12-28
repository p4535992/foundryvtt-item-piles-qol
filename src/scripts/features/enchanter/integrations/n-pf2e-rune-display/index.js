/** @type {import("../types.ts").Provider} */
export default {
  id: "n-pf2e-rune-display",
  name: "N PF2e Rune Display",
  icon: "fa-eye",
  system: "pf2e",
  version: "1.0.0",
  accepts: (item) => ["weapon", "armor"].includes(item.type) && Array.isArray(item.system.runes?.property),
  inspect({ item }) {
    const facts = item.system.runes.property.filter(Boolean).map((slug) => {
      const name = slug[0].toUpperCase() + slug.slice(1);
      const key =
        item.type === "weapon" ? "PF2E.WeaponPropertyRune." + slug + ".Name" : "PF2E.ArmorPropertyRune" + name;
      return game.i18n.has(key)
        ? game.i18n.localize(key)
        : name.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("-", " ");
    });
    return { hint: facts.length ? "display" : "noRunes", facts };
  },
};
