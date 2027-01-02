# Item Valuation for Black Flag

[black-flag.csv](black-flag.csv) covers Tales of the Valiant using Foundry Black Flag Roleplaying 3.0.079. See the [shared field definitions and macro example](../../README.md) and [workbook](../../item-valuation.xlsx).

The `items` pack contains 541 physical records after resolving revisions. They form 485 name keys with one proposed price and nine proposed weights. The catalog excludes 21 features and keeps only the latest revision of `S2P7fbMjIrUjNyKI`, **Stone of Controlling Earth Elements**.

## Source priority

| Priority | Source                                                                                                                          | Use                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1        | [Foundry Black Flag Roleplaying](https://github.com/koboldpress/black-flag) and official Kobold Press Item packs                | Prefer the linked item, then other exact matches. Use native CSV amounts for any remaining gaps. |
| 2        | [Black Flag Reference Document](https://koboldpress.com/how-to-design-and-publish-with-black-flag-roleplaying/) by Kobold Press | Check the specific item, its variant and any explicit exception.                                 |
| 3        | [Adventuring gear](https://bfrd.net/equipment/adventuring-gear-and-tools) and [magic items](https://bfrd.net/magic-items)       | Check listed sale quantities, weights, variable prices and base cost additions.                  |
| 4        | Same-system physical base                                                                                                       | Suggest a weight for a custom item and a price for a mundane equivalent where the base is known. |

The module checks `black-flag.items` and visible Item packs from `kp-tov-players-guide`, `kp-tov-players-guide-2` and `kp-tov-game-masters-guide`. A live price can be used alongside a snapshot weight or vice versa. The D&D rarity tables and external D&D price lists do not set Black Flag prices. A custom magic item without a matching quote can still have a useful weight estimate.

## Bonus variants

The [Black Flag bonus index](black-flag-bonuses.csv) recognizes +1 through +4 before or after a name. For example, `+1 Wand of the War Mage` and `Wand of the War Mage +1` both use the compendium entry `Wand of the War Mage, +1`. The catalog supplies distinct prices for grades +1 through +3. For an unpriced variant, a known physical base can suggest a weight. The GM sets the price.

## Foundry units

Black Flag registers currency items in `CONFIG.BlackFlag.currencies`. After registration each rate is the value of one coin in gold pieces. Multiplying by 100 gives the catalog value in copper pieces. The standard currencies are platinum (1,000 cp), gold (100 cp), silver (10 cp) and copper (1 cp). Gold is preferred. Electrum is available only if the world registers it with a valid rate.

The price fields are `system.price.value` and `system.price.denomination`. Weight uses `system.weight.value` and `system.weight.unit`. The implementation reads `CONFIG.BlackFlag.weightUnits` and the world's localization preferences, including the choice of approximate or exact conversions. A GM can request `{ denomination: "sp", weightUnit: "kilogram" }` in the [preview API](../../README.md#native-currencies-and-weights).

Both fields have a step of 0.01. When possible, automatic weight conversion uses a smaller unit to keep the quantity exact. For example, one ball bearing weighs 0.001875 lb, which fits as 0.03 ounce. If required, weight rounds to the nearest hundredth in the chosen unit. An amount that would round to zero cannot be applied. A price must fit exactly. For example, 0.1 cp cannot be saved as 0.001 gp.

## Evidence and units

- `BFRD gear` identifies **Fishing Tackle**. The compendium fields are zero. The gear table gives 1 gp and 4 lb, recorded as proposals of 100 cp and 4 lb.
- `item text` uses the mass stated for the object in its own description. For example, **Rope of Climbing** weighs 3 lb. Carrying capacity is separate.
- `priceless` keeps **Staff of the Magi** without a price proposal. Its native weight of 4 lb is preserved.
- Stored ounces are converted to pounds using 16 ounces per pound. The CSV keeps fractional copper pieces, including 0.1 cp per ball bearing. The Black Flag document model uses `system.weight.unit` for the weight unit.

## Credits

This catalog groups equivalent records and normalizes currency and mass. It includes the Black Flag material credited below.

**ORC notice for the Black Flag material.** Black Flag Roleplaying Reference Document v0.1, © Open Design, LLC d/b/a Kobold Press, as credited by the installed system. The Black Flag material uses the [ORC License](https://www.azoralaw.com/orclicense), Library of Congress TX 9-307-067. All warranties are disclaimed as set forth therein. The underlying SRD 5.1 attribution follows. See [Kobold Press on the Black Flag Reference Document](https://koboldpress.com/how-to-design-and-publish-with-black-flag-roleplaying/).

This work includes material from [System Reference Document 5.1](https://www.dndbeyond.com/srd) by Wizards of the Coast LLC, licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
