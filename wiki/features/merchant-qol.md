# Merchant QoL

Use **Merchant QoL** for purchase orders and special offers. Keep the existing [Merchant view](merchant.md) for ordinary shopping and price controls.

## Set up a merchant

1. Enable **Merchant QoL** in the module settings and reload if prompted. Right-click a native merchant in **Actors**, choose **Merchant QoL** and confirm **Enable service**. Alternatively select **Merchant QoL** (`merchant-qol`) as the type in Item Piles and save.
2. Keep the merchant under GM control. Set its stock, prices, portrait and public description in Item Piles. Place the merchant on the scene or [allow visits from all scenes](transfers.md#7-make-a-service-available-from-any-scene). Existing [Closing Time](closing-time.md) schedules still apply.
3. In **Manage**, select **Purchase order** to buy supplies from characters or **Special offer** to sell existing stock. Enter an exact item name, or drop an identified item to match its name and type. Case and accents matter. Different compendium UUIDs can qualify.
4. Set the shared target and a delay in game hours. Optionally choose a character or require an identified item by name. The character keeps the required item. **Publish** makes the entry available when its delay expires.

![The GM configures orders and offers for The Scribe.](../images/screenshots/merchant-qol-gm.png)

## Trade

Choose a character and open **Merchants** in Request Trade QoL. Find the entry, select a stack and set a quantity. Review the total before confirming. For example, selling two moonstones at 2 gp each earns 4 gp and advances the shared order by two.

![Mira checks the unit price and progress of an order.](../images/screenshots/merchant-qol-player.png)

Item Piles supplies the price, character modifiers, available funds, inventory and currency exchange. The merchant must accept sales for a purchase order. Use **Open Item Piles** for bundles, alternate payment options and ordinary trades. Only trades made through the entry count toward its target. A special offer uses current stock and prices. It does not reserve goods or prevent a native purchase.

If [Item stacking](item-stacking.md) needs a decision, the GM sees the matching stacks. Wait for the GM to choose a version or keep the stacks separate before starting another trade.

## Recovery and removal

A GM must be connected to process an order. Check **Recent activity** for the last 30 completed operations. If a transaction was interrupted, compare both inventories and balances. **Mark delivered** records progress without moving goods. **Allow retry** clears the pending operation without changing inventories. Use it only after confirming that nothing moved.

For one actor, **Manage → Return to Item Piles** switches off the service and keeps progress for later. Turning off **Enable Merchant QoL** or removing QoL leaves the native `merchant` type, stock and price rules in place. The selector shows **Merchant** after saving because the service choice lives separately at `flags.item-piles-qol.service`. Existing merchants keep their usual view until the GM enables the service on that actor.
