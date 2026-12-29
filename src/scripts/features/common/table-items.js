export function stockEntry(value) {
  const item = value.toObject?.() ?? foundry.utils.deepClone(value);
  // Embedded ids belong to the source document, and may collide with unrelated stock.
  delete item._id;
  const path = game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE;
  const quantity = path ? Number(foundry.utils.getProperty(item, path) ?? 1) : 1;
  return { item, quantity: quantity > 0 && Number.isFinite(quantity) ? quantity : 1 };
}

export function hasBetterTables() {
  const brt = game.modules.get("better-rolltables");
  return !!brt?.active && typeof brt.api?.retrieveItemsDataFromRollTableResult === "function";
}

// Keep the caller's choice of provider and text fallback explicit. A reward never guesses an item by label.
export async function tableItems(table, draws, better, search) {
  const entries = [],
    skipped = [];
  if (better) {
    const brt = game.modules.get("better-rolltables");
    const results = await brt.api.retrieveItemsDataFromRollTableResult({
      table,
      options: {
        rollsAmount: draws,
        timesToRoll: draws,
        recursive: true,
        displayChat: false,
        resetTable: false,
        preserveSources: true,
      },
    });
    for (const data of results) entries.push(stockEntry(data));
  } else {
    const { results } = await table.drawMany(draws, { recursive: true, displayChat: false });
    for (const result of results) {
      let doc;
      if (result.documentUuid) doc = await foundry.utils.fromUuid(result.documentUuid, { relative: table });
      else if (search) {
        const label =
          result.name || new DOMParser().parseFromString(result.description || "", "text/html").body.textContent.trim();
        if (label) {
          const items = await search();
          const matches = items.exact(label);
          if (matches.length === 1) doc = await foundry.utils.fromUuid(matches[0].uuid);
        }
      }
      if (doc?.documentName === "Item") entries.push(stockEntry(doc));
      else skipped.push(result.name || table.name);
    }
  }
  return { entries, skipped };
}
