# Merchant view for the GM

For purchase orders and special offers, enable [Merchant QoL](merchant-qol.md) on the actor. The view selector below works independently.

Enable the merchant’s activity log in Item Piles, then click [**Explore log**](audit-log.md#existing-item-piles-logs) in the QoL view to review or export purchases, sales and stock changes.

Start with a world actor configured as an Item Piles **Merchant**. Its inventory, currency, opening hours and price rules stay on that actor. The [player guide](merchant-player.md) follows a purchase.

### 1. Choose the world default

In **Configure Settings → Item Piles QoL**, choose **Default merchant view** (`merchantDefaultView`) and save. The initial setting is **QoL**. Choose **Item Piles** to start with the standard window and let players switch to the compact list. **Disable QoL view** removes the picker and extra controls for everyone.

![The GM can set the initial view separately for each native service.](../images/screenshots/merchant-gm-transition.png)

### 2. Set customer prices

Open the merchant and click **Edit prices**. The first percentage applies when a customer buys from the merchant. The second applies when a customer sells to it. In this example a customer buying a 4 gp lantern pays 5 gp at 125%, before any item or character modifiers. Click **Apply**. Item Piles uses the new base percentages for subsequent trades.

![The GM sets customer purchases to 125 percent and sales to 50 percent at Harbor Forge.](../images/screenshots/merchant-gm-prices.png)

## Native service views

The GM chooses a separate default for merchants, [containers](container.md), [loot piles](transfers.md#8-choose-a-loot-pile-view) and [vaults](transfers-player.md#11-read-item-names-in-a-vault). All four start with **QoL**. Merchants, containers and piles offer a compact list. Vaults can show item names in the grid.

Choose **Item Piles**, **QoL** or **Default** at the top of an open window. When a service displays hours, the picker sits beside them below the title. **Default** restores the GM’s choice. Closing the window clears your temporary selection.

The actor keeps its native type and opens normally if QoL is disabled. Item Piles handles stock, prices, locks, permissions and sharing. [Closing Time](closing-time.md) works with any view.
