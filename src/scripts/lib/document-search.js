import { NameSearch } from "./name-search/name-search.js";

/** Search lightweight world and compendium records, then resolve only the chosen UUID. */
export async function documentSearch(documentName, worldLabel) {
  const record = (doc, source, uuid) => ({ name: doc.name, img: doc.img, source, uuid });
  const records = Array.from(game.collections.get(documentName), (doc) => record(doc, worldLabel, doc.uuid));
  const packs = game.packs.filter((pack) => pack.documentName === documentName && pack.visible);
  const indexes = await Promise.all(
    packs.map(async (pack) =>
      Array.from(await pack.getIndex(), (entry) => record(entry, pack.metadata.label, pack.getUuid(entry._id))),
    ),
  );
  for (const index of indexes) records.push(...index);
  records.sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
  const names = new NameSearch(records, { getTags: (entry) => [entry.source] });
  return {
    browse: (query) => (query.trim() ? names.search(query, { suggestions: true }) : records),
    exact: (name) => names.search(name),
  };
}
