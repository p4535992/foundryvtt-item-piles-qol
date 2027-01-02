import { babeleNames } from "../../lib/babele.js";
import { nameKey } from "./catalog.js";
import { preferences } from "./settings.js";
import { nativeAmount } from "./units.js";

/**
 * @template NativeAmount
 * @typedef {object} ValuationField
 * @property {"review"|"existing"|"protected"|"unknown"|"disabled"} status
 * @property {{value: number, unit?: string}} [previous] Existing numeric amount that would be replaced.
 * @property {number|null} proposed Amount in catalog units.
 * @property {string} [unit] Unit of the proposed amount or range.
 * @property {NativeAmount} [native] Converted amount for the document.
 * @property {string} evidence
 * @property {number} [quantity] Number of units covered by a quoted price.
 * @property {[number, number|null]} [range] Price interval with an optional open upper bound.
 */

/**
 * @typedef {object} ItemValuation
 * @property {"dnd5e"|"black-flag"} systemId
 * @property {"2014"|"2024"|"BFRD"|undefined} edition
 * @property {"source"|"name"|"unmatched"|"ambiguous"|"conflict"} match
 * @property {string} name
 * @property {ValuationField<{value: number, denomination: string}>} price
 * @property {ValuationField<{value: number, unit: string}>} weight
 * @property {(selection: {price?: boolean, weight?: boolean}) => Promise<Item|undefined>} apply Recheck the item and save only the selected proposals.
 */

function identify(item, catalogs, rules) {
  const table = catalogs.find((c) => c.edition === rules);
  const refs = [item.uuid, item._stats?.compendiumSource, item.flags?.core?.sourceId];
  for (const ref of refs) {
    if (typeof ref !== "string") continue;
    const source = catalogs.find((c) => c.sources.has(ref));
    if (!source) continue;
    const row = source.sources.get(ref);
    if ((rules && table !== source) || row.type !== item.type) return { match: "conflict" };
    return { match: "source", table: source, row };
  }
  if (!table) return { match: "ambiguous" };
  const matches = new Set();
  for (const name of [item.name, ...babeleNames(item)]) {
    if (typeof name !== "string") continue;
    const row = table.names.get(nameKey(name));
    if (row?.type === item.type) matches.add(row);
  }
  if (matches.size > 1) return { match: "ambiguous" };
  const [row] = matches;
  return { match: row ? "name" : "unmatched", table, row };
}

function protectedPrice(item) {
  const flags = item.flags?.["item-piles"]?.item;
  return (
    flags?.free ||
    flags?.isService ||
    flags?.notForSale ||
    flags?.disableNormalCost ||
    flags?.prices?.length ||
    flags?.sellPrices?.length ||
    flags?.overheadCost?.length
  );
}

function read(document, path) {
  return path.split(".").reduce((data, key) => data?.[key], document);
}

// Check both the stored and prepared fields, including non-numeric price expressions.
function field(item, key, candidate, spec, settings, requested, policy) {
  if (!policy[key]) return { status: "disabled", proposed: null, evidence: "setting" };
  if (requested !== undefined && !settings.rates.has(requested))
    throw new Error("Unsupported " + key + " unit: " + requested);
  const prepared = read(item, spec.path);
  const stored = read(item._source, spec.path);
  let previous;
  for (const raw of [stored, prepared]) {
    const value = typeof raw === "object" && raw && "value" in raw ? raw.value : raw;
    if (value == null || value === 0 || value === "") continue;
    if (!policy.overwrite || !Number.isFinite(value) || value < 0)
      return { status: "existing", proposed: null, evidence: "item" };
    previous ??= { value, unit: raw?.[spec.unitKey] };
  }
  if (key === "price" && protectedPrice(item)) return { status: "protected", proposed: null, evidence: "item-piles" };
  if (settings.restriction) return { status: "unknown", proposed: null, evidence: settings.restriction };
  if (!policy.estimates && candidate?.estimated)
    return { status: "disabled", proposed: null, evidence: "estimates disabled" };
  const { proposed = null, evidence = "unresolved", quantity, range } = candidate ?? {};
  const current = prepared?.[spec.unitKey] ?? stored?.[spec.unitKey];
  const native = nativeAmount(key, proposed, settings, current, requested);
  return {
    status: proposed || range ? "review" : "unknown",
    proposed,
    unit: spec.unit,
    native,
    ...(previous && native ? { previous } : {}),
    evidence,
    ...(quantity ? { quantity } : {}),
    ...(range ? { range: [...range] } : {}),
  };
}

function preview(item, systemId, system, options, policy) {
  const settings = system.settings(item);
  const { table, row, match } = identify(item, system.catalogs, settings.edition);
  const estimate = row ?? (table && policy.homebrew && policy.estimates ? system.infer(item, table) : undefined);
  settings.price.world = policy.denomination;
  settings.weight.world = policy.weightUnit;
  return {
    systemId,
    edition: table?.edition,
    match,
    name: row?.name ?? item.name,
    price: field(item, "price", estimate?.price, system.fields.price, settings.price, options.denomination, policy),
    weight: field(item, "weight", estimate?.weight, system.fields.weight, settings.weight, options.weightUnit, policy),
  };
}

function checkItem(item, systemId, catalogs) {
  if (!game.user?.isGM || game.system.id !== systemId) throw Error("Unavailable");
  if (
    !item?.system ||
    (item.documentName && item.documentName !== "Item") ||
    !catalogs.some((table) => table.types.has(item.type))
  ) {
    throw Error("Expected a physical item");
  }
}

function edits(item, result, selection, fields) {
  const changes = {};
  if (selection?.price === true) {
    const { native, quantity } = result.price;
    const path = game.itempiles?.API?.QUANTITY_FOR_PRICE_ATTRIBUTE;
    const lot = Number((path ? read(item, path) : item.flags?.["item-piles"]?.system?.quantityForPrice) ?? 1);
    if (!native || quantity !== lot) throw Error("Price or sale quantity needs review");
    const { path: price, unitKey } = fields.price;
    changes[price + ".value"] = native.value;
    changes[price + "." + unitKey] = native.denomination;
  }
  if (selection?.weight === true) {
    const { native } = result.weight;
    if (!native) throw Error("Weight needs review");
    const { path, unitKey } = fields.weight;
    changes[path + ".value"] = native.value;
    changes[path + "." + unitKey] = native.unit;
  }
  if (!Object.keys(changes).length) throw Error("Select a proposed price or weight");
  return changes;
}

/**
 * Preview a valuation locally as a GM.
 * @param {Item} item
 * @param {{denomination?: string, weightUnit?: string}} [options] Explicit native output units.
 * @returns {Promise<ItemValuation>}
 */
export async function estimateItem(item, { denomination, weightUnit } = {}) {
  const options = { denomination, weightUnit };
  const systemId = game.system.id;
  if (!game.user?.isGM) throw Error("Unavailable");
  const policy = preferences();
  const system =
    systemId === "dnd5e"
      ? await import("./dnd5e/index.js")
      : systemId === "black-flag"
        ? await import("./black-flag/index.js")
        : null;
  if (!system) throw Error("Unsupported valuation system");
  checkItem(item, systemId, system.catalogs);
  const result = preview(item, systemId, system, options, policy);
  const version = item._stats?.modifiedTime;
  const snapshot = JSON.stringify([policy, result]);
  return {
    ...result,
    /** Recheck the live document before writing only the fields explicitly approved by the GM. */
    async apply(selection) {
      checkItem(item, systemId, system.catalogs);
      const collection = item.parent ? item.parent.items : game.items;
      if (
        item.pack ||
        item.inCompendium ||
        collection?.get(item.id) !== item ||
        !item.canUserModify(game.user, "update") ||
        item._stats?.modifiedTime !== version
      )
        throw Error("Item unavailable or changed");
      const active = preferences();
      const current = preview(item, systemId, system, options, active);
      if (JSON.stringify([active, current]) !== snapshot) throw Error("Item valuation changed");
      return item.update(edits(item, current, selection, system.fields));
    },
  };
}
