import { babeleNames } from "../../lib/babele.js";
import { nameKey } from "./catalog.js";

function amount(raw, spec, settings) {
  const rate = settings.rates.get(raw?.[spec.unitKey]);
  if (!rate || !Number.isFinite(raw.value) || raw.value <= 0) return;
  const value = raw.value * rate;
  if (Number.isFinite(value) && value > 0) return value;
}

// Scope the cache to one preview. Applying a proposal must read the source again.
export function officialLookup(system, settings) {
  const packs = new Map();
  for (const pack of game.packs?.values?.() ?? []) {
    if (!pack.visible || pack.documentName !== "Item") continue;
    const collection = pack.collection;
    if (!collection) continue;
    const edition = system.officialPacks.get(collection) ?? system.officialModules.get(collection.split(".")[0]);
    if (edition) packs.set(collection, { pack, edition });
  }
  const documents = new Map();

  async function read(uuid) {
    const ref = uuid?.match?.(/^Compendium\.([^.]+\.[^.]+)\.Item\.([^.]+)$/u);
    const source = ref && packs.get(ref[1]);
    if (!source) return;
    if (documents.has(uuid)) return documents.get(uuid);
    let doc;
    try {
      doc = await source.pack.getDocument(ref[2]);
    } catch {
      // A pack may have become unavailable since Foundry loaded its index.
    }
    let result;
    const data = doc?._source?.system ?? doc?.system;
    if (data && doc.name) {
      const catalog = system.catalogs.find((table) => table.sources.has(uuid));
      const edition = system.sourceEdition(data, catalog?.edition ?? source.edition);
      result = { doc, data, edition, pack: source.pack };
    }
    documents.set(uuid, result);
    return result;
  }

  async function quote({ table, row, bonus, linked, sourceName }, item) {
    const result = {};
    if (!table || !packs.size) return result;
    const names = row ? [row.name] : sourceName ? [sourceName] : [item.name, ...babeleNames(item)];
    const keys = new Set(names.filter((name) => typeof name === "string").map(nameKey));
    const matches = (entry, pack) =>
      entry.type === item.type &&
      [entry.name, ...babeleNames(entry, pack)].some((name) => {
        if (typeof name !== "string") return false;
        const key = nameKey(name);
        return bonus ? table.bonuses.get(key) === bonus : keys.has(key);
      });

    // A linked document wins, followed by the snapshot IDs and exact matches in visible indexes.
    // A mundane base or a multi-grade template is never a quote for a specific bonus.
    async function consider(uuid) {
      const source = await read(uuid);
      if (!source || source.edition !== table.edition || source.doc.type !== item.type) return;
      if (!(row && table.sources.get(uuid) === row) && !matches(source.doc, source.pack)) return;
      const { data, doc } = source;
      const evidence = "compendium: " + uuid;
      const price = amount(data.price, system.fields.price, settings.price);
      const weight = amount(data.weight, system.fields.weight, settings.weight);
      const lot = doc.flags?.["item-piles"]?.system?.quantityForPrice ?? data.price?.per ?? row?.price.quantity ?? 1;
      if (price && row?.price.quantity !== null && Number.isSafeInteger(lot) && lot > 0)
        result.price ??= { proposed: price, quantity: lot, evidence };
      if (weight) result.weight ??= { proposed: weight, evidence };
      if (result.price || result.weight) result.match ??= uuid === linked ? "source" : "name";
    }

    const tried = new Set();
    for (const uuid of [linked, ...(row?.uuids ?? [])]) {
      if (!uuid || tried.has(uuid)) continue;
      tried.add(uuid);
      await consider(uuid);
      if (result.price && result.weight) return result;
    }
    for (const { pack } of packs.values()) {
      for (const entry of pack.index?.values?.() ?? []) {
        const uuid = "Compendium." + pack.collection + ".Item." + entry._id;
        if (tried.has(uuid) || !matches(entry, pack)) continue;
        await consider(uuid);
        if (result.price && result.weight) return result;
      }
    }
    return result;
  }
  return { read, quote };
}
