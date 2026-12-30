import { NameSearch } from "./name-search/name-search.js";
import { babeleLabels, babeleNames } from "./babele.js";

/** Search lightweight world and compendium records, then resolve only the chosen UUID. */
export async function documentSearch(documentName, worldLabel, { allowPartial = false } = {}) {
  const record = (doc, source, uuid, pack) => ({
    name: doc.name,
    img: doc.img,
    type: doc.type,
    source,
    uuid,
    pack: pack?.collection,
    aliases: babeleNames(doc, pack),
  });
  const skipped = [];
  const packs = game.packs.filter((pack) => pack.documentName === documentName && pack.visible);
  const indexes = await Promise.all(
    packs.map(async (pack) => {
      try {
        const index = await pack.getIndex();
        return Array.from(index.values(), (entry) => record(entry, pack.metadata.label, pack.getUuid(entry._id), pack));
      } catch (error) {
        if (!allowPartial) throw error;
        skipped.push(pack.metadata.label);
        return [];
      }
    }),
  );
  const records = Array.from(game.collections.get(documentName).values())
    .filter((doc) => doc.visible !== false)
    .map((doc) => record(doc, worldLabel, doc.uuid));
  for (const index of indexes) for (const row of index) records.push(row);
  // World items created by hand may only share a name with their translated compendium equivalent.
  const alternate = babeleLabels(records);
  if (alternate)
    for (const row of records) {
      if (row.pack || row.aliases.length) continue;
      const alias = alternate(row.name);
      if (alias) row.aliases.push(alias);
    }
  records.sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
  let names;
  const index = () =>
    (names ??= new NameSearch(records, {
      getTags: (entry) => [entry.source],
      getAliases: (entry) => entry.aliases,
    }));
  return {
    skipped,
    browse: (query) => (query.trim() ? index().search(query, { suggestions: true }) : records),
    exact: (name) => index().search(name),
  };
}
