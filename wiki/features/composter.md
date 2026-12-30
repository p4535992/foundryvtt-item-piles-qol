# Composter QoL

The Composter removes items from an owned character and pays that character a percentage of their value. It works with [Sheet protection](sheet-protection.md) enabled. The station keeps no stock and needs no starting funds. A GM must be connected to process requests. No manual GM approval is required.

## Set up the station

1. In **Configure Settings → Item Piles QoL**, leave **Enable Composter QoL** (`enableComposter`) enabled. Reload after changing it.
2. Choose **Composter QoL** (`composter-qol`) in the actor’s Item Piles configuration. Give the station a portrait and a public description.
3. Set **Payout rate** (`composterRate`) to a whole percentage from 0 to 100. Each station starts at **100%**. An invalid rate disables conversion until corrected.
4. Place a token on the scene or [publish the station](transfers.md#7-make-a-service-available-from-any-scene). You can limit visits with [Closing Time](closing-time.md). Give the player ownership of their character.

| Payout rate | Two ropes worth 3 gp each |
| ----------- | ------------------------- |
| 100%        | Receive 6 gp              |
| 50%         | Receive 3 gp              |
| 0%          | Discard both for no money |

Item Piles supplies the monetary price, bundle size and currencies. The Composter applies the percentage to the selected quantity and rounds down once to the smallest supported denomination. For example, three items worth 1 cp each at 50% pay 1 cp in total. Prices payable only in goods or secondary currencies are excluded.

## Recycle an item

1. Open the station or select **Request Trade QoL → Composters → Use composter**. Check the character at the top.
2. Search the inventory, select a stack and enter the quantity. Review **Item value**, **Payout rate** and **You receive**.
3. Choose **Convert to currency** and confirm the permanent removal. Items with no price show **No price** and a payout of 0% even at a 100% station. For any zero payout, including rounding to zero, the action reads **Discard without payment**. Cancelling leaves the inventory and balance unchanged.

![Thalia previews a payout of 3 gp for two ropes at 50%](../images/screenshots/composter.png)

Unequip and identify items first. Remove any gems installed with SC Simple Sockets. The list excludes containers, their contents, currencies, hidden items, pending transfers and goods marked as unavailable for sale. Check other upgrades before confirming. The station does not return components separately.

The active GM checks ownership, station access, price, quantity and the item revision again before processing. If the offer changes, review the new preview. If payment is refused with no change in funds, the Composter attempts to restore the stack. If the outcome is uncertain, ask the GM to check the inventory and balance before another attempt.

See the [browser regression steps](../browser-regressions.md#inventory-lock-and-composter) for a repeatable GM and player check.
