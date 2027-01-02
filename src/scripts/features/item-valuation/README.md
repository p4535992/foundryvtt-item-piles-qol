# Item Valuation

Use the [workbook](item-valuation.xlsx) to compare the original English names. Go to **By name** and select a link to jump to a catalog entry. The snapshots contain 1,906 entries covering 2,084 Foundry documents and 1,158 distinct name keys. The module loads the active system's catalogs and bonus indexes on demand. Each D&D edition has its own files.

| System               | Resources and sources                                     | Active CSV                                                            |
| -------------------- | --------------------------------------------------------- | --------------------------------------------------------------------- |
| D&D 5e               | [D&D source priorities](dnd5e/data/README.md)             | [2014](dnd5e/data/dnd5e-2014.csv) · [2024](dnd5e/data/dnd5e-2024.csv) |
| Tales of the Valiant | [Black Flag source priorities](black-flag/data/README.md) | [Black Flag](black-flag/data/black-flag.csv)                          |

## Which value wins?

Item Valuation checks price and weight separately. It keeps existing item values by default. A GM must explicitly approve any update.

1. Read the matching official Foundry entry for the active system, edition, item type and bonus. Prefer the linked document, then the catalog's document IDs, then exact names in visible official pack indexes. A live amount shows its compendium UUID in `evidence`.
2. For each missing, zero or unusable amount, use the positive native value in the bundled CSV for that edition. This also covers offline or inaccessible packs. The CSV's `native` label identifies a snapshot.
3. If **Allow estimated values** is enabled, consider the CSV proposals. **Estimate homebrew items** also enables system rules for unmatched items and bonus variants. Turning off both options still allows official quotes.

For example, the 2014 compendium lists a +1 longsword at 400 gp. Without a specific 2024 quote the 2024 estimate is 415 gp. A 2024 quote for that exact +1 sword replaces the estimate without adding another 15 gp. A template for several grades cannot supply the finished sword's price.

The module reads visible Item packs only. It never writes to a compendium. Applying a selection repeats the lookup and rejects a changed valuation. Unknown sale lots still require review.

## World settings

As a GM, open **Configure Settings → Item Piles QoL → Item Valuation**, enable the feature and save. These preferences belong to the current world and take effect on the next preview. Enabling the feature does not scan or change documents. The module's reset action restores the defaults below.

| Setting                   | Default   | Effect                                                                                                                  |
| ------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| Enable Item Valuation     | Off       | Allow GM previews and approved updates in this world.                                                                   |
| Estimate missing prices   | On        | Offer a price for an empty or zero field when the sale quantity is known.                                               |
| Estimate missing weights  | On        | Offer the weight of a single inventory unit.                                                                            |
| Estimate homebrew items   | On        | Use the system's base-item and rarity rules for unmatched items. Requires estimated values.                             |
| Preferred currency        | Automatic | Request one of the coins currently registered by the game system.                                                       |
| Preferred weight unit     | Automatic | Choose a native unit for stored weights. The sheet may convert it for display.                                          |
| Allow estimated values    | On        | Include catalog proposals and homebrew estimates. Turn this off to use only amounts recorded in the source compendium.  |
| Overwrite existing values | Off       | Allow a GM to replace a positive numeric value in an enabled field. Check `previous` against `native` before approving. |

Per-call unit options take precedence over the world preferences. If a preferred world coin is no longer available or cannot represent the price exactly, the module uses automatic selection. Invalid explicit requests fail. Neither kind of option bypasses a disabled field. Special Item Piles prices, non-numeric expressions and read-only documents remain protected. After changing a setting, request a fresh preview before applying any values.

## GM macro

The API loads the current system’s catalog locally on demand. Each D&D item has its own edition, so a single world can use both editions. Run this example as a GM with the name of a world item. A preview makes no document changes.

```js
const api = game.modules.get("item-piles-qol").api;
await api.whenReady;
const item = game.items.getName("Sentinel Shield");
const review = await api.estimateItem(item);
console.log(review.edition, review.match, review.price, review.weight);
```

A field with status `existing` or `protected` is preserved. A `review` can offer a positive `proposed` value or a `range`. A `disabled` field is excluded by a world preference. An `unknown` field has no usable estimate. Prices use copper pieces for the indicated `quantity`. Weights use pounds per inventory unit.

After confirming the identity, edition, lot and zero fields, explicitly call `await review.apply({ price: true })`, `await review.apply({ weight: true })` or select both fields. Only fixed positive proposals can be applied. Use an editable world item or actor item. Compendiums are read-only. Request a fresh review after an edit. No estimate runs automatically during a trade or import.

## Native currencies and weights

The CSV keeps the original price and weight amounts independent of the displayed coin and weight unit. Both current systems use copper pieces per sale lot and pounds per inventory unit in their catalogs. The preview includes the catalog amount in `proposed`, its `unit` and the converted value in `native`. Check `review.price.native` and `review.weight.native` before applying a change.

| System            | Default denominations        | Native weight units                                     | Weight field          |
| ----------------- | ---------------------------- | ------------------------------------------------------- | --------------------- |
| D&D 2014 and 2024 | `pp`, `gp`, `ep`, `sp`, `cp` | `lb`, `kg`, `tn`, `Mg`                                  | `system.weight.units` |
| Black Flag        | `pp`, `gp`, `sp`, `cp`       | `pound`, `ounce`, `ton`, `kilogram`, `gram`, `megagram` | `system.weight.unit`  |

Both systems store one denomination per item price. In automatic mode the API first tries the item's selected denomination, then the system preference, then the highest-value available coin that gives an exact whole amount. If necessary it tries a fraction of the smallest coin. For example, a 50 cp blanket with the standard gold preference gives 1 ep in D&D and 5 sp in Black Flag. It never rounds a price to fit a denomination.

For automatic weight selection the API uses the item's prepared unit or the world's preferred unit. Foundry may display the saved amount in the world's measurement system. For example, with the default conversion an imperial world displays 1.2 kg as 3 lb. The preview shows the value to be saved. To request specific units for one preview, supply one or both options. This example uses a D&D world item with empty fields.

```js
const api = game.modules.get("item-piles-qol").api;
await api.whenReady;
const item = game.items.getName("Blanket");
const review = await api.estimateItem(item, { denomination: "sp", weightUnit: "kg" });
console.log(review.price.native, review.weight.native);
```

For Black Flag, use `weightUnit: "kilogram"` for the same target. Explicit options do not change world settings. A request for an unsupported unit or an unrepresentable price fails. A field without a native amount cannot be applied. Changes to the item or to the resulting conversion invalidate the preview.

## Match an item

1. Use the active system and prefer the original compendium reference. For `dnd5e`, `system.source.rules` distinguishes 2014 and 2024. Four documents in `equipment24` declare 2014 and appear in the 2014 file. A source that conflicts with the edition or item type stops the lookup.
2. Without a known source, match the name or a Babele original name against `name_key` and `item_type` in the relevant catalog. Missing editions and competing name matches return `ambiguous`. Preserve bonuses, punctuation, dimensions, quantities and parenthesized variants.
3. Check that a name match really refers to the same item. A homebrew item can share an official name while having different effects. For an unmatched item, the system can use a documented physical base or its own valuation rules. See the system guides for details.
4. Compare price and weight independently. Keep intentional zeros by leaving those fields unselected. An artifact or variable rarity has no price proposal. An incompatible sale quantity prevents a price update.

```js
function nameKey(name) {
    return name.normalize("NFKC").replace(/[‘’]/gu, "'").trim().replace(/\s+/gu, " ").toLowerCase();
}
```

For example, `bag of holding` points to 400 gp and 15 lb in the 2014 snapshot, 400 gp and 5 lb in 2024, and 1,000 gp and 15 lb in Black Flag. These are stored compendium values. A compendium price can reflect an editorial choice.

## Bonus names

The [2014](dnd5e/data/dnd5e-2014-bonuses.csv), [2024](dnd5e/data/dnd5e-2024-bonuses.csv) and [Black Flag](black-flag/data/black-flag-bonuses.csv) indexes pair the names used by Foundry and 5etools. For each grade from +1 to +4, the prefix, suffix and comma forms identify the same variant. For example, `+1 Longsword`, `Longsword +1` and `Longsword, +1` share a quote. A different grade has a separate lookup.

Each row contains the physical `base_name` when known, the Foundry `item_type`, the item `family` and four pairs of `prefix_N` and `suffix_N` names. The index adds spellings without duplicating prices or source IDs. A named variant can retain the source ID of its physical base or its matching 2024 template. A source pointing to another specific grade stops the lookup.

Direct catalog entries keep their own values. For variants without a direct record, enable both homebrew and estimated values to use the system's estimates. The +4 names allow a GM to review the physical weight without assigning a standard price. Unknown grades, multiple bonuses and inconsistent names must be resolved before setting a price.

## Read the CSV files

All files use UTF-8, comma separators, a header row and a decimal point. Use a CSV reader that handles quoted names such as `"Bullets, Firearm"`. Blank fields carry no number. Preserve fractional copper pieces and pounds.

The following columns apply to all three price and weight catalogs. See [how to edit a D&D valuation](dnd5e/data/README.md#edit-a-valuation). Run `npm run build` at the project root after editing a CSV, deploy the updated module and reload Foundry. The Excel workbook is a research snapshot and does not change the module.

| Column                                    | Meaning                                                                                                                             |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `name`, `name_key`                        | Original English display name and normalized search key. Each key occurs once per file.                                             |
| `item_type`                               | Native Foundry item type, scoped to this system.                                                                                    |
| `price_cp`                                | Stored price in copper pieces for the listed sale quantity. One gold piece equals 100 cp.                                           |
| `weight_lb`                               | Stored weight per inventory unit in pounds. Black Flag ounces are divided by 16. Container capacity and contents are excluded.      |
| `price_quantity`                          | Inventory units covered by the price or proposal. Blank means the price or lot needs review. This is separate from inventory count. |
| `proposed_price_cp`, `proposed_weight_lb` | Review candidates for zero fields only. An empty proposal means no estimate was selected.                                           |
| `price_evidence`, `weight_evidence`       | Origin or review status of the proposal, or the status of the stored field when there is no proposal.                               |
| `source_refs`                             | Pipe-separated `pack.documentId` references. Expand each as `Compendium.<system>.<pack>.Item.<documentId>`.                         |

Both systems can initialize a missing field to zero. A zero in this snapshot alone cannot establish that an item is free or weightless. Proposals never replace the stored numbers. Never turn a blank into zero.

**Duplicate names.** Each catalog groups matching copies after verifying name, type, price and weight. Source references retain the original document IDs. An inventory count is independent of the sale quantity. A price for a lot requires a matching Item Piles quantity for price.

## Evidence

`native` identifies a positive value from the corresponding compendium. In the CSV, `review` means the original zero is unresolved. `check lot` preserves a positive price whose sale quantity is uncertain. `out of scope` marks an unarmed strike. `priceless` leaves artifacts or expressly priceless items without a proposed price.

See the per-system references above for the origin of each proposal, the books and comparison lists, credits and exceptions.
