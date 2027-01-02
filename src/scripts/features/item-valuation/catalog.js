/** The bundled catalogs contain one record per line, including quoted names such as "Bullets, Firearm". */
function cells(line) {
  const values = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += char;
        i++;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(value);
      value = "";
    } else value += char;
  }
  if (quoted) throw new Error("Unterminated Item Valuation record");
  return [...values, value];
}

export function nameKey(name) {
  return name.normalize("NFKC").replace(/[‘’]/gu, "'").trim().replace(/\s+/gu, " ").toLowerCase();
}

function number(value) {
  if (!value) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Invalid Item Valuation amount");
  return amount;
}

function readRows(csv, columns) {
  const [header, ...lines] = csv.trim().split(/\r?\n/u);
  if (header !== columns.join(",")) throw new Error("Unexpected Item Valuation schema");
  return lines.map((line) => {
    const values = cells(line);
    if (values.length !== columns.length) throw new Error("Invalid Item Valuation column count");
    return Object.fromEntries(columns.map((key, index) => [key, values[index]]));
  });
}

// Index spellings separately so physicalBase still visits each compendium item exactly once.
function bonusIndex(csv, names) {
  const grades = [1, 2, 3, 4];
  const variants = new Map();
  const rows = readRows(csv, [
    "base_name",
    "item_type",
    "family",
    ...grades.flatMap((n) => ["prefix_" + n, "suffix_" + n]),
  ]);
  for (const record of rows) {
    const { base_name: name, item_type: type, family } = record;
    const base = names.get(nameKey(name));
    if (!type || !family || (name && base?.type !== type)) throw Error("Invalid bonus base: " + name);
    for (const grade of grades) {
      const prefix = record["prefix_" + grade];
      const suffix = record["suffix_" + grade];
      const stem = prefix.slice(3);
      if (!stem || !prefix.startsWith("+" + grade + " ") || suffix !== stem + " +" + grade)
        throw Error("Invalid bonus names: " + prefix);
      const keys = [prefix, suffix, stem + ", +" + grade].map(nameKey);
      const direct = keys.map((k) => names.get(k)).filter(Boolean);
      if (direct.length > 1 || (direct.length && direct[0].type !== type) || keys.some((k) => variants.has(k)))
        throw Error("Conflicting bonus names: " + prefix);
      const variant = { type, name: suffix, grade, family, base, row: direct[0] };
      for (const k of keys) variants.set(k, variant);
    }
  }
  return variants;
}

export function catalog(system, edition, csv, { price, weight }, bonuses) {
  const cost = "price_" + price.unit;
  const mass = "weight_" + weight.unit;
  const rows = readRows(csv, [
    "name",
    "name_key",
    "item_type",
    cost,
    mass,
    "price_quantity",
    "proposed_" + cost,
    "proposed_" + mass,
    "price_evidence",
    "weight_evidence",
    "source_refs",
  ]);
  const names = new Map();
  const sources = new Map();
  const types = new Set();
  for (const record of rows) {
    const { name, item_type: type, source_refs: refs } = record;
    const key = nameKey(name);
    if (!key || !type || record.name_key !== key || names.has(key))
      throw new Error("Invalid Item Valuation name: " + name);
    const quantity = number(record.price_quantity);
    if (quantity !== null && (!Number.isSafeInteger(quantity) || quantity < 1))
      throw new Error("Invalid sale quantity for " + name);
    const storedPrice = number(record[cost]);
    const storedWeight = number(record[mass]);
    const row = {
      name,
      type,
      edition,
      uuids: [],
      price: {
        proposed: quantity ? storedPrice || number(record["proposed_" + cost]) : null,
        estimated: !storedPrice && !!record["proposed_" + cost],
        quantity,
        evidence: record.price_evidence,
      },
      weight: {
        proposed: storedWeight || number(record["proposed_" + mass]),
        estimated: !storedWeight && !!record["proposed_" + mass],
        evidence: record.weight_evidence,
      },
    };
    names.set(key, row);
    types.add(type);
    for (const ref of refs.split("|")) {
      const [pack, id] = ref.split(".");
      const uuid = "Compendium." + system + "." + pack + ".Item." + id;
      if (!id || sources.has(uuid)) throw new Error("Invalid Item Valuation source: " + ref);
      row.uuids.push(uuid);
      sources.set(uuid, row);
    }
  }
  return { edition, names, sources, types, bonuses: bonusIndex(bonuses, names) };
}

/** A normal weapon attack alone is compatible with a mundane base item. */
export function hasSpecialEffects(item) {
  const activities = item.system.activities ?? {};
  const entries = activities.values?.() ?? Object.values(activities);
  return Boolean(item.effects?.size || item.effects?.length || [...entries].some((a) => a.type !== "attack"));
}

/** Match a documented base identifier, keeping variant names distinct from their base. */
export async function physicalBase(table, type, id, lookup) {
  if (!id || typeof id !== "string") return;
  const matches = [];
  for (const [key, row] of table.names) {
    if (row.type !== type) continue;
    const base = key.replace(/ armor$/u, "").replaceAll(" ", "");
    if (base === id.toLowerCase()) matches.push(row);
  }
  if (matches.length !== 1) return;
  const [base] = matches;
  const live = await lookup.quote({ table, row: base }, base);
  const evidence = "base: " + base.name;
  return {
    name: base.name,
    price: { ...(live.price ?? base.price), evidence },
    weight: { ...(live.weight ?? base.weight), evidence },
  };
}
