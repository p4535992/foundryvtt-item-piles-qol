# Merchant QoL for the GM

Start with a world actor configured as an Item Piles **Merchant**. Its inventory, currency, opening hours and price rules stay on that actor. The [player guide](merchant-player.md) follows a purchase.

### 1. Enable the merchant interface

Copy the merchant’s document UUID. Open **Compendium Packs → Item Piles QoL — Service Transitions** and run **Merchant to Merchant QoL**. Paste the UUID in the form `Actor.ID`, check the merchant’s name and click **Convert**. A token UUID, a compendium entry or a different pile type produces a message under the field.

![Lantern Market matches the UUID entered in the merchant conversion macro.](screenshots/merchant-gm-transition.png)

### 2. Set customer prices

Open the merchant and click **Edit prices**. The first percentage applies when a customer buys from the merchant. The second applies when a customer sells to it. In this example a customer buying a 4 gp lantern pays 5 gp at 125%, before any item or character modifiers. Click **Apply**. Item Piles uses the new base percentages for subsequent trades.

![The GM sets customer purchases to 125 percent and sales to 50 percent at Lantern Market.](screenshots/merchant-gm-prices.png)

**Switch back.** Run **Merchant QoL to Merchant** with the same UUID. The stock and current prices carry over. Disabling QoL also makes the ordinary Item Piles window available immediately. Re-enabling QoL restores the saved interface choice.
