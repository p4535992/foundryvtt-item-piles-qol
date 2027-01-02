# Item Valuation for D&D 5e

See the [shared field definitions and macro example](../../README.md) and [workbook](../../item-valuation.xlsx).

## Edit a valuation

[2014](dnd5e-2014.csv) and [2024](dnd5e-2024.csv) are independent active catalogs. Edit the file for the item's edition. Verify the name, item type, source ID and sale lot before changing a value. The module never fills a gap from the other edition.

| Item           | 2014 price | 2024 price    | 2014 weight  | 2024 weight  |
| -------------- | ---------- | ------------- | ------------ | ------------ |
| Priest's Pack  | 19 gp      | 33 gp         | 5 lb         | 5 lb         |
| Bag of Holding | 400 gp     | 400 gp        | 15 lb        | 5 lb         |
| Arrow / Arrows | 5 cp each  | 100 cp per 20 | 0.05 lb each | 0.05 lb each |

Use `price_cp` for the price of `price_quantity` units and `weight_lb` for the weight of one unit. If the stored number is zero, use the corresponding `proposed_price_cp` or `proposed_weight_lb` for an estimate. Record the source or house rule in the evidence column. Rebuild and reload the module after editing. These changes affect future previews only.

## Bonus variants

The [2014 index](dnd5e-2014-bonuses.csv) and [2024 index](dnd5e-2024-bonuses.csv) accept both orders of +1 through +4, including a comma before a trailing bonus. The 2014 catalog supplies a direct price of 400 gp and a weight of 3 lb for `Longsword +1`. Its alternate name `+1 Longsword` uses that same record.

When the exact variant lacks a quote, the 2024 Dungeon Master's Guide entries for Weapon, Shield and Wand of the War Mage use uncommon, rare and very rare for +1 through +3. Armor uses rare, very rare and legendary. Add the mundane weapon, armor or shield cost once. For example, the estimates are 400 + 15 = 415 gp for a +1 longsword and 4,000 + 1,500 = 5,500 gp for +1 plate armor. The wand uses the rarity value alone. Ammunition requires a separate lot check. A +4 name has no automatic rarity or price.

## Foundry units

At preview time, the D&D implementation reads `CONFIG.DND5E.currencies`. Each conversion is the number of coins equivalent to one gold piece. The catalog value per coin is 100 divided by that conversion. Standard rates are 1,000 cp per platinum, 100 per gold, 50 per electrum, 10 per silver and 1 per copper. The preferred coin comes from `CONFIG.DND5E.defaultCurrency`, normally `gp`.

Price updates use `system.price.value` and `system.price.denomination`. Weight updates use `system.weight.value` and `system.weight.units`. The item unit takes precedence over the world's metric preference. The implementation uses the game's own `CONFIG.DND5E.weightUnits` rates. With the default game conversions, 3 lb becomes 1.2 kg. A GM can request e.g. `{ denomination: "pp", weightUnit: "kg" }` in the [preview API](../../README.md#native-currencies-and-weights).

## Catalog coverage

| Source file                      | Foundry documents | Name keys | Price proposals | Weight proposals |
| -------------------------------- | ----------------- | --------- | --------------- | ---------------- |
| [dnd5e-2014.csv](dnd5e-2014.csv) | 912               | 851       | 0               | 51               |
| [dnd5e-2024.csv](dnd5e-2024.csv) | 631               | 570       | 13              | 147              |

The snapshot uses the `items`, `tradegoods` and `equipment24` packs of Foundry D&D Fifth Edition 6.1.2. Four records in `equipment24` declare 2014 rules and appear in the 2014 catalog. Use the original compendium reference when available. Otherwise, match the name and type within `system.source.rules`. A missing edition without a known source requires review.

## Evidence and estimates

**Lots.** The 2024 Arrows entry costs 100 cp for 20 arrows and weighs 0.05 lb per arrow. Its unit price is 5 cp. The 2014 Arrow already costs 5 cp per arrow. Only divide when the lot is known. See the [2024 ammunition and equipment tables](https://www.dndbeyond.com/sources/dnd/br-2024/equipment).

- `2024 <rarity>` uses the 2024 magic item table for a specific item. The 13 selected cases use 400 gp for uncommon, 4,000 gp for rare, 40,000 gp for very rare or 200,000 gp for legendary. A suffix such as `+ Shield` adds the named mundane item's price once. **Sentinel Shield** therefore has a proposed price of 410 gp (400 + 10) and keeps its existing 6 lb. Unresolved templates and consumables are excluded from this calculation.
- `2014 gear` and `2024 gear` reference the corresponding edition’s equipment table.
- `item text` means the cited item's own description specifies its weight. `base: Longbow` uses the same edition's longbow as a physical analogue for **Energy Bow**. Carrying capacity, dose volume and the weight of contents do not determine the object's mass.
- `Ryex #N` points to logical record N of `Dati/01_Ryex_Pubblico.csv`, counting the header as record 1. These 192 D&D weight candidates match a normalized name. The extract does not establish the rules edition. Verify the physical variant, packaging and edition before use. For example, record 460 suggests 0.02 lb for **Dust of Disappearance**.

For an unmatched homebrew item, a known base can suggest a weight and a mundane price. In 2014, a single magic rarity can supply a price interval in copper pieces. A null upper bound means the interval is open. An interval needs a GM decision and cannot be applied as a fixed price. In 2024, a qualifying weapon or armor adds its known base cost to the rarity value. The simplified consumable estimate covers potions. Spell scrolls and ammunition need separate handling.

## Source priority

### P0 · Official Foundry compendiums

Use the positive price and weight of the specific item in [Foundry D&D Fifth Edition](https://github.com/foundryvtt/dnd5e) first. The module checks `dnd5e.items`, `dnd5e.tradegoods`, `dnd5e.equipment24` and visible Item packs from `dnd-players-handbook` and `dnd-dungeon-masters-guide`. The source's rules year takes precedence over the pack's default year. Prefer the linked document when several copies exist. The 6.1.2 CSV snapshots supply missing native amounts before any estimate. A recorded compendium quote can differ from a printed rarity range.

### Official rules for missing values

| Scope                                                                        | Reference                                                                  | Role                                                                                                |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [D&D 2014](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment) | Player’s Handbook, ch. 5 · Dungeon Master’s Guide, ch. 7, p. 135 · SRD 5.1 | Start with the listed price, weight and sale quantity. Rarity sets a range for magic items.         |
| [D&D 2024](https://www.dndbeyond.com/sources/dnd/br-2024/magic-items)        | Player’s Handbook, ch. 6 · Dungeon Master’s Guide, ch. 7 · SRD 5.2.1       | Use the 2024 equipment tables, rarity values, base equipment costs and exceptions.                  |
| D&D supplements                                                              | Xanathar’s Guide to Everything · Tasha’s Cauldron of Everything            | Check specific exceptions for the matching supplement. Keep asking prices separate from base value. |

For each remaining gap, check the item's own edition and any explicit exception in the originating book. For homebrew, preserve the author's values first. Keep production cost, asking price and resale value separate.

The 2014 DMG uses ranges by rarity. The [2024 magic item rules](https://www.dndbeyond.com/sources/dnd/br-2024/magic-items) give reference amounts and special rules for consumables, spell scrolls and equipment.

### External references in research order

The IDs match `Dati/Fonti.csv` in the 31 December 2026 offline collection. Rank describes the order of consultation for comparable evidence. The evidence columns identify the sources actually used in this snapshot. Only Ryex supplied external numeric proposals. The remaining external sources inform design and comparison. They are not selectable providers.

The offline collection includes both editions of **Discerning Merchant’s Price Guide** under source 8. Start with `PDF/727668-Discerning_Merchants_Price_Guide_v5.0.pdf` and check `PDF/727668-Discerning_Merchants_Price_Guide_v4.1.pdf` for gaps. The PDFs stay in the research collection.

#### P1 · Core comparisons

| Rank | ID  | Source                                                                                                                      | Edition or material                           | Purpose                                                                              |
| ---- | --- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1    | 8   | Discerning Merchant’s Price Guide                                                                                           | Dave Eisinger, v5.0 (2022), then v4.1 (2020)  | Check 2014 rarity bands. Keep v4.1 for missing entries. Count the two editions once. |
| 2    | 1   | [Ryex’s Item Prices](https://www.patreon.com/ryex/posts/ryexs-item-120934928)                                               | Public PHB and DMG extract                    | Check variant, physical form and power. Matched weights are review candidates.       |
| 3    | 7   | [Pricing Magic Items](https://dumpstatadventures.com/the-gm-is-always-right/pricing-magic-items-2024-dungeon-masters-guide) | Dump Stat Adventures, v12                     | Compare damage, healing, spell levels, AC and permanent effects within one edition.  |
| 4    | 15  | [Eventyr Price List](https://www.uglywyrmling.app/tools/pricelist)                                                          | Eventyr Games and Ugly Wyrmling               | Check conditional quotes and any surcharge on the base item.                         |
| 5    | 11  | [The Inspired Arcana](https://www.patreon.com/TheInspiredArcana/posts/d-d-5-5e-magic-169882233)                             | D&D 2024 sheet and Arcana Unleashed update    | Cross-check 2024 magic items and separate the base cost from the premium.            |
| 6    | 6   | [Dungeon Master Assistance](https://olddungeonmaster.com/2016/12/07/dd-5e-item-weights/)                                    | Item Weights, Weights of Materials and Metals | Check construction, material and occupied volume for unusual weights.                |

#### P2 · Homebrew and mundane equipment

| Rank | ID  | Source                                                                               | Edition or material                      | Purpose                                                                             |
| ---- | --- | ------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------------------- |
| 7    | 9   | [Kibbles’ Crafting](https://kthomebrew.com/s/Crafting-107-compressed.pdf)            | KibblesTasty, v1.0.7, Appendix A, p. 133 | Assess component cost and complexity separately from retail price.                  |
| 8    | 26  | [I Loot the Body](https://www.ilootthebody.com/generators/magic-item-generator.html) | Magic Item Generator, effects CSV        | Compare effect strength and attunement requirements.                                |
| 9    | 25  | [Sif’s Cabinet of Wonders](https://www.gmbinder.com/share/-Nr8XDRbCyfxDvct--T6)      | Magic item categories                    | Find comparable powers with similar restrictions.                                   |
| 10   | 29  | [Pricing Items 5e](https://castguidance.wordpress.com/2021/08/22/pricing-items-5e/)  | Cast Guidance, 2021                      | Assess size, materials, utility and production time.                                |
| 11   | 2   | [City and Wild](https://www.gmbinder.com/share/-M7cms_g-JYmnjQBQaHd)                 | v3.0                                     | Check ordinary goods, natural materials and travel gear.                            |
| 12   | 3   | Traders and Merchants                                                                | Walrock Homebrew, v1.2 (2020)            | Compare mundane goods and furniture. Shop stock counts are separate from lot sizes. |
| 13   | 4   | [Level Up: Advanced 5th Edition](https://a5e.tools/mundane-equipment)                | Adventurer’s Guide and Materials         | Use comparable fantasy gear. Exclude science fiction credits.                       |
| 14   | 10  | [5e Arms and Equipment Guide](https://www.gmbinder.com/share/-LNRhRr33s0QXsw25N38)   | Arms, equipment and vehicles             | Compare mass and construction. Keep capacity separate.                              |
| 15   | 13  | [Equipment Overhaul 5e](https://www.gmbinder.com/share/-NC3Q179oPYP-34AsX5G)         | Mundane equipment tables                 | Compare ordinary tools and accessories.                                             |

#### P3 · Specialist references

| Rank | ID  | Source                                                                                                                                    | Edition or material                             | Purpose                                                         |
| ---- | --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------- |
| 16   | 12  | [Better Magic Item Prices](https://www.patreon.com/confluxcreatures/posts/loot-drop-142279976)                                            | Conflux Creatures, DMG and third-party editions | Cross-check third-party magic items. Treat 1k as 1,000 gp.      |
| 17   | 17  | [Tools of the Realms](https://www.gmbinder.com/share/-LkRXGL7i6zKZoLfR9X8)                                                                | v0.6                                            | Compare prices per unit of a particular metal or material.      |
| 18   | 21  | [Alchemy Items Expanded](https://www.gmbinder.com/share/-MDVFZiTW8dJaDROjAMg)                                                             | Alchemy tables                                  | Check cost per dose, flask or vial.                             |
| 19   | 22  | [Exotic Weapons 5e](https://www.gmbinder.com/share/-M0K8TKBWA_MNe7mpo16)                                                                  | Weapon tables                                   | Distinguish standard and masterwork weapons.                    |
| 20   | 23  | [E-Rock’s Mundane to Magical Goods](https://www.reddit.com/r/dndnext/comments/und552/)                                                    | Wondrous Weapons extract                        | Compare unusual weapons where an ordinary base is insufficient. |
| 21   | 24  | [Adventuring Gear](https://www.5esrd.com/equipment/adventuring-gear/adventuring-gear-by-other-publishers/tribality-com-adventuring-gear/) | Tribality via 5eSRD                             | Check specialist and nautical equipment.                        |
| 22   | 14  | [William O’Law’s Guide](https://www.gmbinder.com/share/-Ol2G-dd7geHS38Z7P6B)                                                              | Public demo                                     | Review ore, fabrication and purchase assumptions.               |
| 23   | 18  | [Crafting System V3](https://www.gmbinder.com/share/-LvO1RgLWiNPKfGxVJ-v)                                                                 | Crafting rules                                  | Check recipe constraints and production complexity.             |
| 24   | 19  | [Sane Magical Prices](https://5emagic.shop/check)                                                                                         | Saidoro and 5eMagic                             | Check outliers. Group repeated prices from derivative lists.    |
| 25   | 16  | [DungeonSports](https://www.dungeonsports.com/pricing-by-book/the-griffons-saddlebag-book-2-item-pricings/)                               | Main list and The Griffon’s Saddlebag, Book 2   | Use for gaps and specialist releases. Check overlap with Sane.  |

#### P4 · Market context and exclusions

| Rank | ID  | Source                                                                               | Edition or material               | Purpose                                                   |
| ---- | --- | ------------------------------------------------------------------------------------ | --------------------------------- | --------------------------------------------------------- |
| 26   | 27  | [Before You Roll](https://beforeyouroll.com/magic-item-prices-5e/)                   | Magic Item Prices 5e              | Keep bargaining and market modifiers outside the catalog. |
| 27   | 28  | [Arcane Eye](https://arcaneeye.com/dnd-magic-item-price-calculator/)                 | Magic Item Price Calculator       | Keep merchant adjustments separate from item value.       |
| 28   | 5   | [The Thieves Guild](https://www.thievesguild.cc/magicitems/)                         | Online reference only             | Supplementary research on shops and harvesting.           |
| 29   | 20  | [Massive D&D Shops List](https://www.reddit.com/r/DMAcademy/comments/x8ogaf/)        | Online reference only             | Shop composition only.                                    |
| 30   | 30  | [Golarion Insider](https://golarion.altervista.org/wiki/Equipaggiamento_di_Golarion) | Pathfinder, online reference only | Excluded from D&D valuation.                              |

### Why the order matters

- For 2014 price checks, **Discerning Merchant** v5.0 placed 62 of 64 shared names within their rarity bands in a preliminary comparison of eight price lists. Name overlap alone cannot validate a variant. Consult v4.1 for gaps, especially Wildemount and Acquisitions Incorporated.
- For weight, prefer an explicit item description, a matching equipment entry or the same physical base. Next consult Ryex, City and Wild, Arms and Equipment, Equipment Overhaul, then comparable A5E gear. Use [material density](https://olddungeonmaster.com/2016/12/06/dd-5e-weights-of-materials/) only when the actual material volume is known.
- Sane and DungeonSports agreed on 238 of 248 common names with comparable fixed prices. Do not count duplicate listings, shop copies or reprints as independent votes. Never average incompatible editions, formulas, bundles or currencies.

## Credits

Dungeons & Dragons references include the [System Reference Documents 5.1 and 5.2.1](https://www.dndbeyond.com/srd) by Wizards of the Coast LLC, available under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The Foundry equipment pack identifies its source book as SRD 5.2. The current rules reference for this research is SRD 5.2.1.

Ryex’s Item Prices supplied the marked weight comparisons. The other guides, spreadsheets and tables are credited to their respective authors above. Source links are for research and may require access to the original publication.
