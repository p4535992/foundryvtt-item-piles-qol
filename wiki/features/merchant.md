# Merchant view for the GM

Start with a world actor configured as an Item Piles **Merchant**. Its inventory, currency, opening hours and price rules stay on that actor. The [player guide](merchant-player.md) follows a purchase.

### 1. Choose the world default

In **Configure Settings → Item Piles QoL**, choose **Default merchant view** and save. **Item Piles** lets players switch to QoL in the window. **Disable QoL view** removes the picker and its controls for everyone. You can set different defaults for containers, loot piles and vaults. [Closing Time](closing-time.md) works with any of these choices.

![The GM can set the initial view separately for each native service.](../images/screenshots/merchant-gm-transition.png)

### 2. Set customer prices

Open the merchant and click **Edit prices**. The first percentage applies when a customer buys from the merchant. The second applies when a customer sells to it. In this example a customer buying a 4 gp lantern pays 5 gp at 125%, before any item or character modifiers. Click **Apply**. Item Piles uses the new base percentages for subsequent trades.

![The GM sets customer purchases to 125 percent and sales to 50 percent at Harbor Forge.](../images/screenshots/merchant-gm-prices.png)

Changing the view applies only to the open window. The next time you open it, it follows the GM’s world default.
