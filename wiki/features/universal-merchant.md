# Universal Merchant

The GM can give an item to an actor or spend that actor’s money to buy it. The catalog reads the current world and every visible Item compendium. Opening it creates no shop actor, token or permanent stock. It never appears in the player directory or Item Piles Companion.

## Choose the recipient

1. In **Request Trade QoL**, select a character under **Act as** and click **Universal Merchant**. You can also right-click an actor in the Actors sidebar and choose **Universal Merchant**. The sidebar works independently of the trade directory.
2. Search by name and narrow the results by source or item type. **World items** limits the list to the world’s Items directory. **Show more** reveals another 100 results. Use **Reload indexes** after adding a compendium or importing items. A warning identifies any unreadable packs.
3. Select a row to see its description and check the recipient. Each row represents one UUID. When several items have the same name, type and source, compare their IDs or open the item sheets before deciding.
4. Choose a quantity for stackable items. **Buy** displays the total and debits the recipient through Item Piles. **Give for free** adds a copy without changing the balance. Existing shops and other piles accept free stock through the sidebar.

The GM can disable the tool under **Configure Settings → Item Piles QoL → Enable Universal Merchant**. It starts enabled. The GM check also runs when opening an item and delivering it.

## Prices and stacking

The catalog uses standard unit prices and currencies. Item Piles calculates the payment and change. An unaffordable purchase stays disabled. For unpriced items, bundles and unsupported prices, only the free action is available. The destination system may still refuse an incompatible item.

If [item stacking](item-stacking.md) asks how to handle two variants, complete that choice first. Cancelling leaves the character’s funds untouched. The catalog checks the item and price again before charging. A copy from a compendium keeps its source UUID.

## Search in two languages

With [Babele](https://foundryvtt.com/packages/babele) active, try **Rope** or **Corda**. The catalog displays the alternate name when available. A matching item appears once per UUID even if both names match.

![An Italian search finds four Rope variants in Equipment. Thalia can buy the selected variant for 1 GP or receive it for free.](../images/screenshots/universal-merchant.png)

The [browser check](../verification.md#universal-merchant-and-babele) used Babele 2.9.1 with sample Italian translations. The labels in your catalog depend on your translation packs.

QoL reads Babele’s index names, imported item flags and visible source compendiums. For a manually created world item, a matching name can supply an alternate label when the translation is unambiguous. Babele needs a translation for the item or a known name pair. QoL does not translate arbitrary text.

The [RollTable stock picker](pile-builder.md) also searches both names. A text result still needs exactly one matching Item. Workbench can search visible recipe and material labels using known name pairs. Transfers, Quartermaster and Enchanter can search the alternate names of identified inventory items. Search aliases do not change stacking rules, recipes or the items consumed by providers.
