# Item stacking

## Review a transfer

[Unidentified items](appraiser.md#identification-rules) stay separate during QoL stacking. They never enter the variant comparison, even if names match or automatic merging is enabled.

When items have the same exact name and different origins, click the **Incoming** or **Existing** card. The orange highlight marks your selection. **Incoming** starts selected. **Result** previews the combined quantity and the chosen version’s image, description, weight and rarity where available. Switching cards updates the preview without moving anything.

**The stack always keeps the lower unit price when both prices can be compared.** This applies to either card, to successive merges in a batch and to automatic merges when confirmation is off. QoL uses the currency exchange rates configured in Item Piles. If only one item has a price, the stack keeps it. Zero counts as a price. If the prices cannot be compared, the preview explains that the existing price will stay in effect.

For example, Mira deposits three Moonstones worth 3 gp each into a Vault containing five worth 2 gp each. Selecting **Incoming** keeps Mira’s image. Either choice gives eight Moonstones worth 2 gp each.

![The incoming card is highlighted in orange. The result shows its image and eight Moonstones at the lower price of 2 gp each.](../images/screenshots/item-stacking.png)

Choose **Stack items** to confirm, **Keep separate** to transfer into a new stack, or **Cancel** to stop. Closing the dialog also cancels. A separate stack needs a free space in a Vault. For a batch, each row starts on **Keep separate**. Select a destination and the version to keep for each merge, then choose **Apply choices**.

**Show item differences** expands the price, weight and rarity comparison. GMs can also compare source UUIDs. QoL automatically combines compatible module data with either choice. Conflicting metadata, different types, protected items or a system stacking restriction can prevent a merge.

**SC – Simple Sockets 2.0.29** can leave an empty `gemSubtype` set to `null` on ordinary items after a quantity change. QoL ignores this placeholder when comparing stacks. With customization protection on, real gem subtypes, empty sockets, fitted gems and unknown socket settings still prevent merging.

For a gift through [Transfers](transfers.md), the recipient reviews their own inventory. The sender receives the outcome. For ordinary transfers the operator reviews the destination when they can see it. For operations prepared on the GM client, including some merchant and loot transactions, that client can receive the dialog. A change to the selected stock can require a new review. Separate transactions, including successive Quartermaster movements, can require separate confirmations.

## What happens to the items

The receiving stack keeps its document ID, placement and local management flags. With origin tracking enabled, the chosen source takes priority. In the example above, a later withdrawal of four units takes three incoming and one existing Moonstone if Mira chose **Incoming**. If she chose **Existing**, all four come from the original five. An independent manual increase can clear an outdated history when its source is unknown.

A source reference is a compendium or original document reference when available, otherwise the embedded item UUID. The optional history lives in `flags.item-piles-qol.stack`. It never changes Foundry’s document UUIDs or system statistics. The history describes one quantity shared across all providers.

## World settings

Under **Configure Settings → Item Piles QoL**, all six preferences start enabled.

| Setting                                    | Effect                                                                                                          |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Enable enhanced item stacking              | Use QoL stack reviews for supported inventory operations.                                                       |
| Detect matching items by exact name        | Compare case-sensitive names, including accents and numbers.                                                    |
| Ask before stacking different item sources | When off, a single compatible match uses the incoming version. Ambiguous or incompatible matches stay separate. |
| Preserve original item sources             | Start quantity histories. Existing histories follow partial moves.                                              |
| Show item differences                      | Display the comparison. Turning this off keeps compatibility checks active.                                     |
| Protect enchanted and customized items     | Prevent merges with recognized customizations such as effects, sockets, charges, runes and recipe data.         |

The single-item **Auto-merge** preference in Transfers still allows a separate transfer. [Workbench ingredient matching](workbench.md) has its own switch. You can group materials for crafting while keeping their physical stacks separate.

## Integrations and limits

The adapter uses the transaction methods exposed by Item Piles **3.4.0**. Recheck transfer, add, split, trade, Vault placement and cancellation when updating Item Piles. Inventory actions from Banker, Vault, Scene Loot, Pile Builder, Auctioneer, Workbench, Enchanter and Quartermaster use this integration when they go through an eligible Item Piles transaction. Currencies, container contents, hidden items, reservations and operations that explicitly request a new item are outside the comparison.

[Quartermaster](quartermaster.md) has a separate adapter for Beaver’s Party Stash **1.0.1** using Beaver’s System Interface. Its review is scoped to the visitor’s item move. Party Stash owns removal and logging. Recheck the component handoff when either dependency changes.

Third-party modules that write directly to an actor can bypass the review. Native crafting providers keep control of accepted components, rolls, outputs and failures. QoL does not replace recipes or install provider compendiums.

### Laboratory checks

On Foundry **14.371** with D&D 5e, the Item Piles tests covered cancellation, a partial merge, a separate return transfer and a batch with mixed choices in a Vault. Both cards kept the lower price for 3 gp versus 2 gp and for 15 sp versus 2 gp. A three-way Vault merge also kept the minimum.

For the [Workbench checks](workbench.md#stack-ingredients-by-name), a GM merged two items into five with the same name and different origins. Each recipe cost three units. The checks used Foundry 14.371 and D&D 5e 6.1.2.

| Provider                                     | Observed result                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mastercrafted 7.0.5                          | Two crafts were available. One craft created one item and left four ingredients. When the recipe matched the original five, two units of each origin remained in the chosen order.                                                                               |
| Fabricate 1.14.6 and Beaver’s Crafting 5.6.0 | In a separate world, Fabricate reduced the stack from seven to four. Beaver then reduced it to one. The inventory contained two products and Fabricate no longer offered a third craft.                                                                          |
| Crafting Table 5e 1.13.3                     | Four one-hour sessions and a roll left four ingredients and one product. The shared sheet received no definitive outcome event in this run. Check inventory or chat before repeating an unconfirmed craft. A UUID-only recipe rejected the same-name substitute. |
| Crafting Core DnD 5e 0.7.3                   | A legacy recipe left four ingredients and one product. A different exact definition rejected the substitute.                                                                                                                                                     |

With four more units differing only by capitalization, Fabricate, Crafting Table in name mode and Crafting Core in legacy mode counted eleven. The shared sheet showed seven exact matches and directed the user to the original module for confirmation. Beaver’s System Interface also handled a merge and a separate addition. The full Party Stash deposit and receipt were outside this laboratory run.
