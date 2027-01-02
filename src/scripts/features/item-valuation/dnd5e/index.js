import legacy from "./data/dnd5e-2014.csv?raw";
import modern from "./data/dnd5e-2024.csv?raw";
import legacyBonuses from "./data/dnd5e-2014-bonuses.csv?raw";
import modernBonuses from "./data/dnd5e-2024-bonuses.csv?raw";
import { catalog, hasSpecialEffects, physicalBase } from "../catalog.js";
import { rates } from "../units.js";

const copperPerGold = 100;
export const officialPacks = new Map([
  ["dnd5e.items", "2014"],
  ["dnd5e.tradegoods", "2014"],
  ["dnd5e.equipment24", "2024"],
]);
export const officialModules = new Map([
  ["dnd-players-handbook", "2024"],
  ["dnd-dungeon-masters-guide", "2024"],
]);
export function sourceEdition(data, fallback) {
  return data.source?.rules || fallback;
}

export const fields = {
  price: { path: "system.price", unitKey: "denomination", unit: "cp" },
  weight: { path: "system.weight", unitKey: "units", unit: "lb" },
};

export const catalogs = [
  catalog("dnd5e", "2014", legacy, fields, legacyBonuses),
  catalog("dnd5e", "2024", modern, fields, modernBonuses),
];
for (const uuid of catalogs[0].sources.keys()) {
  if (catalogs[1].sources.has(uuid)) throw new Error("Conflicting D&D editions for " + uuid);
}

export function settings(item) {
  const config = globalThis.CONFIG?.DND5E;
  const metric = game.settings?.get?.("dnd5e", "metricWeightUnits");
  const scale = metric ? "metric" : "imperial";
  const rarities = [...(item.system.rarities ?? [])];
  const variable = item.system.rarity === "artifact" || rarities.includes("artifact") || rarities.length > 1;
  return {
    edition: item.system.source?.rules,
    price: {
      restriction: variable ? "artifact or variable rarity" : undefined,
      preferred: config?.defaultCurrency ?? "gp",
      // D&D stores the number of coins that make up one gold piece.
      rates: rates(
        config?.currencies,
        { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 },
        (c) => copperPerGold / c.conversion,
      ),
    },
    weight: {
      preferred: config?.defaultUnits?.weight?.[scale] ?? (metric ? "kg" : "lb"),
      rates: rates(config?.weightUnits, { lb: 1, tn: 2000, kg: 2.5, Mg: 2500 }, (u) => u.conversion),
    },
  };
}

// Price references are in gp. The 2014 DMG gives intervals, including an open upper bound.
const legacyRanges = new Map([
  ["common", [50, 100]],
  ["uncommon", [101, 500]],
  ["rare", [501, 5000]],
  ["veryRare", [5001, 50000]],
  ["legendary", [50001, null]],
]);
const modernValues = new Map([
  ["common", 100],
  ["uncommon", 400],
  ["rare", 4000],
  ["veryRare", 40000],
  ["legendary", 200000],
]);

// 2024 DMG grades have different rarities for armor and shields. Ammunition needs a confirmed lot.
export function bonusPrice({ grade, family, base }, edition) {
  const wand = family === "Wand of the War Mage";
  if (edition !== "2024" || grade > 3 || (!wand && !["Weapon", "Shield", "Armor"].includes(family))) return;
  const rarities = family === "Armor" ? ["rare", "veryRare", "legendary"] : ["uncommon", "rare", "veryRare"];
  const rarity = rarities[grade - 1];
  if (!wand && (!base?.price.proposed || base.price.quantity !== 1)) return;
  return {
    proposed: modernValues.get(rarity) * copperPerGold + (wand ? 0 : base.price.proposed),
    quantity: 1,
    estimated: true,
    evidence: "2024 " + rarity + (wand ? "" : " + " + base.name),
  };
}

export async function infer(item, table, lookup) {
  const { type, system } = item;
  const id = system.type?.baseItem;
  const base = await physicalBase(table, type, id === "studded" ? "studdedleather" : id, lookup);
  const rarities = system.rarities ? [...system.rarities] : [];
  const rarity = rarities[0] || system.rarity;
  const subtype = system.type?.value;
  const result = { weight: base?.weight };
  if (rarities.length > 1 || rarity === "artifact" || subtype === "scroll" || subtype === "ammo") return result;
  if (!rarity) {
    if (
      !system.properties?.has?.("mgc") &&
      !system.properties?.includes?.("mgc") &&
      !system.magicalBonus &&
      !hasSpecialEffects(item)
    )
      result.price = base?.price;
    return result;
  }
  const consumable = type === "consumable";
  if (consumable && subtype !== "potion") return result;
  const factor = consumable ? copperPerGold / 2 : copperPerGold;
  if (table.edition === "2014") {
    const range = legacyRanges.get(rarity);
    if (range)
      result.price = {
        range: range.map((value) => (value === null ? null : value * factor)),
        evidence: "2014 " + rarity,
      };
  } else {
    const gp = modernValues.get(rarity);
    const armor = type === "equipment" && ["light", "medium", "heavy", "shield"].includes(subtype);
    if (!gp || ((type === "weapon" || armor || id) && !base?.price.proposed)) return result;
    result.price = {
      proposed: gp * factor + (base?.price.proposed ?? 0),
      quantity: 1,
      evidence: "2024 " + rarity + (consumable ? " potion" : "") + (base ? " + " + base.name : ""),
    };
  }
  return result;
}
