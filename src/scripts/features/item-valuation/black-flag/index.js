import equipment from "./data/black-flag.csv?raw";
import bonuses from "./data/black-flag-bonuses.csv?raw";
import { catalog, hasSpecialEffects, physicalBase } from "../catalog.js";
import { rates } from "../units.js";

export const officialPacks = new Map([["black-flag.items", "BFRD"]]);
export const officialModules = new Map([
  ["kp-tov-players-guide", "BFRD"],
  ["kp-tov-players-guide-2", "BFRD"],
  ["kp-tov-game-masters-guide", "BFRD"],
]);
export function sourceEdition() {
  return "BFRD";
}

export const fields = {
  price: { path: "system.price", unitKey: "denomination", unit: "cp" },
  weight: { path: "system.weight", unitKey: "unit", unit: "lb" },
};
export const catalogs = [catalog("black-flag", "BFRD", equipment, fields, bonuses)];

export function settings(item) {
  const config = globalThis.CONFIG?.BlackFlag;
  const localization = game.settings?.get?.("black-flag", "localization");
  const exact = localization?.approximateConversion === false;
  return {
    edition: "BFRD",
    price: {
      restriction: item.system.rarity === "artifact" ? "artifact" : undefined,
      preferred: "gp",
      step: 0.01,
      // After Black Flag registers its currency items the rate is gold pieces per coin.
      rates: rates(config?.currencies, { pp: 1000, gp: 100, sp: 10, cp: 1 }, (c) => c.conversion * 100),
    },
    weight: {
      preferred: localization?.defaultUnit?.("weight") ?? "pound",
      step: 0.01,
      smaller: { pound: "ounce", ton: "pound", kilogram: "gram", megagram: "kilogram" },
      rates: rates(
        config?.weightUnits,
        { pound: 1, ounce: 0.0625, ton: 2000, kilogram: 2.5, gram: 0.0025, megagram: 2500 },
        (u) => (exact ? (u.exactConversion ?? u.conversion) : u.conversion),
      ),
    },
  };
}

// Black Flag prices are item-specific. A magic item's construction can still identify its physical base.
export async function infer(item, table, lookup) {
  const { type, system } = item;
  const base = await physicalBase(table, type, system.type?.base, lookup);
  const magical =
    system.rarity ||
    system.properties?.has?.("magical") ||
    system.properties?.includes?.("magical") ||
    hasSpecialEffects(item);
  return { weight: base?.weight, price: magical ? undefined : base?.price };
}
