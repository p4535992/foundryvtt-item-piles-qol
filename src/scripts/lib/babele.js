// Babele 2.9.1 annotates pack indexes and imported documents differently.
// Keep aliases in the search snapshot, never on a Foundry document or in a stack key.
export function babeleActive() {
  return globalThis.game?.modules?.get?.("babele")?.active === true;
}

function original(doc) {
  const flags = doc?.flags?.babele ?? doc?._source?.flags?.babele;
  return doc?.originalName || flags?.originalName || flags?.originalPayload?.name;
}

export function babeleNames(doc, pack) {
  if (!babeleActive()) return [];
  const names = new Set();
  const add = (value) => {
    if (typeof value === "string" && value.trim() && value !== doc.name) names.add(value);
  };
  add(original(doc));
  add(doc._source?.name);
  const source = doc._stats?.compendiumSource ?? doc.flags?.core?.sourceId;
  const ref = !pack && source?.match?.(/^Compendium\.([^.]+\.[^.]+)\.(?:(?:Item|RollTable)\.)?([^.]+)$/);
  if (ref) {
    pack = game.packs.get?.(ref[1]);
    if (!pack?.visible) return [...names];
    const entry = pack.index?.get?.(ref[2]);
    add(entry?.name);
    add(original(entry));
  }
  if (!names.size && pack?.collection && game.babele?.translateField) {
    // Older imports may retain only the native source reference. Pass a detached identity.
    try {
      if (game.babele.translatedCompendiumFor && !game.babele.translatedCompendiumFor(pack.collection)) return [];
      add(
        game.babele.translateField("name", pack.collection, {
          _id: ref?.[2] ?? doc._id,
          name: doc.name,
          type: doc.type,
        }),
      );
    } catch {
      // A custom translation mapping can require data absent from a lightweight index.
    }
  }
  return [...names];
}

/**
 * Some providers expose just a label. Only expand unambiguous pairs in already visible indexes.
 * @param {Iterable<{name:string,aliases:string[]}>} [records] Preloaded document search records.
 * @param {(item: Item) => boolean} [include] Filter world items before reading their names.
 */
export function babeleLabels(records, include) {
  if (!babeleActive()) return;
  const pairs = new Map();
  const link = (a, b) => {
    if (!a || !b || a === b) return;
    const key = a.toLocaleLowerCase();
    pairs.set(key, !pairs.has(key) || pairs.get(key) === b ? b : null);
  };
  const read = (item) => {
    const other = item.aliases?.[0] ?? original(item);
    if (typeof other !== "string" || !item.name) return;
    link(item.name, other);
    link(other, item.name);
  };
  if (records) {
    for (const row of records) read(row);
  } else {
    for (const pack of game.packs?.values?.() ?? []) {
      if (pack.documentName === "Item" && pack.visible) {
        for (const item of pack.index?.values?.() ?? []) read(item);
      }
    }
    for (const item of game.items?.values?.() ?? [])
      if (item.visible !== false && (!include || include(item))) read(item);
  }
  return (name) => pairs.get(name?.toLocaleLowerCase());
}
