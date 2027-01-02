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

export function catalog(system, edition, csv, { price, weight }) {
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
      sources.set(uuid, row);
    }
  }
  return { edition, names, sources, types };
}

/** A normal weapon attack alone is compatible with a mundane base item. */
export function hasSpecialEffects(item) {
  const activities = item.system.activities ?? {};
  const entries = activities.values?.() ?? Object.values(activities);
  return Boolean(item.effects?.size || item.effects?.length || [...entries].some((a) => a.type !== "attack"));
}

/** Match a documented base identifier, keeping variant names distinct from their base. */
export function physicalBase(table, type, id) {
  if (!id || typeof id !== "string") return;
  const matches = [];
  for (const [key, row] of table.names) {
    if (row.type !== type) continue;
    const base = key.replace(/ armor$/u, "").replaceAll(" ", "");
    if (base === id.toLowerCase()) matches.push(row);
  }
  if (matches.length !== 1) return;
  const [base] = matches;
  const evidence = "base: " + base.name;
  return {
    name: base.name,
    price: { ...base.price, evidence },
    weight: { ...base.weight, evidence },
  };
}
