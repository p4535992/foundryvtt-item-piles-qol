import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Allow player categories explicitly. A new 5etools type is private by default.
const categories = new Map([
  [2, "Incantesimi"], [3, "Background"], [4, "Oggetti"], [5, "Classi"],
  [6, "Condizioni"], [7, "Talenti"], [8, "Invocazioni"], [9, "Psionica"],
  [10, "Specie"], [22, "Metamagia"], [23, "Manovre"], [29, "Stili di combattimento"],
  [30, "Privilegi di classe"], [32, "Patti"], [34, "Infusioni"], [40, "Sottoclassi"],
  [41, "Privilegi di sottoclasse"], [42, "Azioni"], [43, "Lingue"],
  [47, "Personaggio"], [50, "Abilità"], [51, "Sensi"], [54, "Maestrie"],
]);
function normalize(value) {
  return value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}+]+/gu, " ").trim();
}

function plain(part) {
  if (typeof part === "string")
    return part.replace(/\{@\w+ ([^{}]+)\}/g, (_, tag) => tag.split("|")[0]);
  if (Array.isArray(part)) return part.map(plain).filter(Boolean).join(" ");
  if (!part || typeof part !== "object") return "";
  return [part.name, plain(part.entries ?? part.items ?? part.entry)].filter(Boolean).join(" ");
}

function detailKey(c, name, source) {
  return [c, name, source].join("|").toLowerCase();
}

export function buildLibrary({ x, m }, details = new Map()) {
  const sources = new Map(Object.entries(m.s).map(([name, id]) => [id, name]));
  const rows = [];
  const seen = new Set();
  for (const { c, s, p, n } of x) {
    const category = categories.get(c);
    const source = typeof s === "string" ? s : sources.get(s);
    if (!category || !source || !n) continue;
    const key = detailKey(c, n, source);
    if (seen.has(key)) continue;
    seen.add(key);
    const item = { name: n, category, source, page: Number.isInteger(p) ? p : null, ...details.get(key) };
    const title = normalize(n);
    const keywords = normalize([n, category, source, item.stats, item.preview].join(" "));
    rows.push({ title, keywords, item });
  }
  if (!rows.length) throw new Error("No usable library entries");
  const filters = [...new Set(rows.map(({ item }) => item.category))].sort();
  return {
    size: rows.length,
    search(query, filter = "") {
      const phrase = normalize(query);
      if (phrase.length < 2) return { total: 0, filters, items: [] };
      const terms = phrase.split(" ").slice(0, 10);
      const hits = [];
      for (const { item, title, keywords } of rows) {
        if (filter && item.category !== filter) continue;
        if (!terms.every((word) => keywords.includes(word))) continue;
        const score = title === phrase ? 0 : title.startsWith(phrase) ? 1 :
          title.includes(phrase) ? 2 : terms.every((word) => title.includes(word)) ? 3 :
            terms.some((word) => title.includes(word)) ? 4 : 5;
        hits.push({ score, item });
      }
      hits.sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name, "en"));
      return { total: hits.length, filters, items: hits.slice(0, 24).map(({ item }) => item) };
    },
  };
}

export async function loadLibrary(root) {
  const read = async (file) => JSON.parse(await readFile(join(root, file), "utf8"));
  const details = new Map();
  async function add(path, type, c) {
    const data = await read("data/" + path);
    for (const entry of data[type] ?? []) {
      const { source, name, level, rarity, weight, ac, dmg1, time, duration } = entry;
      const stats = [
        level === 0 ? "Trucchetto" : level ? "Livello " + level : "",
        time?.[0]?.unit && [time[0].number, time[0].unit].join(" "),
        duration?.[0]?.concentration && "Concentrazione",
        rarity && rarity !== "none" && rarity, weight && weight + " lb", ac && "CA " + ac, dmg1,
      ].filter(Boolean).join(" · ");
      const open = !!(entry.srd || entry.srd52);
      const text = open ? plain(entry.entries) : "";
      const preview = text.length > 1200 ? text.slice(0, 1199) + "…" : text;
      details.set(detailKey(c, name, source), { stats, preview });
    }
  }
  for (const file of new Set(Object.values(await read("data/spells/index.json")))) {
    if (!/^[\w.-]+\.json$/.test(file)) throw new Error("Invalid spell filename");
    await add("spells/" + file, "spell", 2);
  }
  for (const args of [
    ["items.json", "item", 4], ["items-base.json", "baseitem", 4],
    ["feats.json", "feat", 7], ["races.json", "race", 10], ["backgrounds.json", "background", 3],
    ["actions.json", "action", 42], ["conditionsdiseases.json", "condition", 6], ["skills.json", "skill", 50],
  ]) await add(...args);
  return buildLibrary(await read("search/index.json"), details);
}
