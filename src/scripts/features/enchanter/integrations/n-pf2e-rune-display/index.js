import { description, textOf } from "../details.js";

// Resolve just the matching rune stone in the system's visible equipment pack.
async function describe(item, slug, summary) {
  const title = slug[0].toUpperCase() + slug.slice(1);
  const key = item.type === "weapon" ? "PF2E.WeaponPropertyRune." + slug + ".Name" : "PF2E.ArmorPropertyRune" + title;
  const name = game.i18n.has(key)
    ? game.i18n.localize(key)
    : title.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("-", " ");
  const row = { name, applied: true };
  if (summary) return row;
  const pack = game.packs?.get("pf2e.equipment-srd");
  if (pack?.visible) {
    const match = pack.index.find(
      (e) => e.type === "equipment" && [name, title].some((n) => e.name === n || e.name === n + " Rune"),
    );
    if (match) {
      const rune = await pack.getDocument(match._id).catch(() => undefined);
      // PF2e 8.7 marks rune stones by their etching usage. Flaming has only fire and magical traits.
      if (
        rune?.system?.usage?.value?.startsWith("etched-onto-") ||
        rune?.system?.traits?.value?.includes(item.type === "weapon" ? "weapon" : "armor") ||
        rune?.system?.traits?.value?.includes("rune")
      ) {
        return { ...row, img: rune.img, detail: description(rune) };
      }
    }
  }
  const desc = "PF2E.WeaponPropertyRune." + slug + ".Description";
  return {
    ...row,
    detail: item.type === "weapon" && game.i18n.has(desc) ? textOf(game.i18n.localize(desc)) : undefined,
  };
}

/** @type {import("../types.ts").Provider} */
export default {
  id: "n-pf2e-rune-display",
  name: "N PF2e Rune Display",
  icon: "fa-eye",
  system: "pf2e",
  version: "1.0.0",
  accepts: (item) => ["weapon", "armor"].includes(item.type) && Array.isArray(item.system.runes?.property),
  async inspect({ item, summary }) {
    const slugs = item.system.runes.property.filter((s) => typeof s === "string" && s);
    const details = await Promise.all(slugs.map((s) => describe(item, s, summary)));
    return { hint: details.length ? "display" : "noRunes", details };
  },
};
