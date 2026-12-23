# Transfers for the GM

The GM can move supplies between ordinary actor inventories, including characters belonging to different players. To let a player move supplies directly, give them **Owner** access to both actors and keep a GM connected. [Player guide](transfers-player.md)

### 1. Configure the player list

Open **Configure Settings → Item Piles QoL** and enable **Transfers** and **Enable Request Trade QoL**. Players see **Request Trade QoL** in the lower left. Right-clicking an actor offers **Item Piles QoL: Request Trade** where trading is available. For a converted actor, the GM can also choose **Item Piles QoL: Show To Players** and pick the recipients.

Turn off **Use QoL trade controls** to show both player-list buttons and restore the original Item Piles menu actions. Turn off **Enable Request Trade QoL** to remove the QoL directory, sidebar badges and publication actions while keeping sheet transfers. [Closing Time](closing-time.md) continues to apply to scheduled services.

![The GM has enabled Request Trade QoL, Transfers and Use QoL trade controls.](../images/screenshots/transfers-gm-settings.png)

**Scene token reach in Request Trade QoL** defaults to **Item Piles**, which measures the gap between the character and service tokens in grid spaces. Choose **Item Piles + Arms Reach** to apply its range and elevation rules as well. Install the Arms Reach build with `api.canReachToken` for a silent preview. Without Arms Reach, the directory uses Item Piles. Older Arms Reach builds can still check the click. **Disable the directory distance check** turns off the player preview. Native token opening rules still apply. The GM can use all scene entries.

### 2. Choose an inventory or scene token

Click **Request Trade QoL** below the player list. Type **Mira** in **Act as** and click **Mira Ashford** to give her the green source border. Searching for **Harbor** under **Loot and containers** narrows that panel to one result. Press **Escape** in the field to restore that list. Each panel keeps its own search.

Select **Harbor Bank** to give it the orange destination border. The blue **All scenes** badge comes first, followed by **Open**. **Actions** shows that the bank closes at 10:00. Choose **Open bank** to visit as Mira or double-click the portrait. For a service tied to a scene token, **Locate token** finds it on the map.

To transfer items between actors, clear the selected destination with the **×** in **Actions**, click **Move items**, and choose **Rowan Vale** as the **Right inventory**.

![Actions above the GM’s Act as grid offers Open bank. Mira Ashford is green and Harbor Bank is orange.](../images/screenshots/transfers-gm-directory.png)

### 3. Open a transfer from a sheet

For a single move, you can open the source actor’s sheet and choose **Move selection** from its header menu. Select the other character in the review.

![The GM’s actor-sheet menu includes Move selection below the sheet and token controls.](../images/screenshots/transfers-gm-menu.png)

### 4. Choose the stacks and direction

To send two ropes from Mira to Rowan, check **Climbing Rope** on the left, enter **2** and click **Move selection**. To change direction before sending, click **Clear selection** beside the stack count, then select stacks on Rowan’s side. This also clears checks hidden by a search. Item Piles handles stacking according to the active system.

![The GM’s review shows two of Mira’s three ropes selected and Rowan’s inventory alongside.](../images/screenshots/transfers.png)

### 5. Verify the destination

Open Rowan’s **Inventory** tab. He had one rope after the player walkthrough. The GM’s transfer brings the stack to **three ropes** and leaves his four rations in place.

![Rowan’s character sheet after the GM transfer shows three ropes and four rations.](../images/screenshots/transfers-gm-result.png)

### 6. Read the icons in the Actors sidebar

Foundry shows the icon automatically beside each Item Piles actor’s name in the GM’s sidebar. Its shape identifies the category, and its color identifies the variant and availability. Hover over the icon to read both in words.

Each row starts with **scene tokens** (light blue) and **all scenes** (amber). Banks and auction houses have two additional samples for their QoL types, **scene tokens** (violet) and **all scenes** (green).

| Category   | Sidebar icon                                                | Font Awesome          | Trade panel         |
| ---------- | ----------------------------------------------------------- | --------------------- | ------------------- |
| Merchant   | ![Storefront in two colors](../images/icons/merchant.webp)  | `fa-store`            | Merchants           |
| Banker     | ![Bank columns in four colors](../images/icons/banker.webp) | `fa-building-columns` | Banks               |
| Auctioneer | ![Gavel in four colors](../images/icons/auctioneer.webp)    | `fa-gavel`            | Auction houses      |
| Pile       | ![Coins in two colors](../images/icons/pile.webp)           | `fa-coins`            | Loot and containers |
| Container  | ![Box in two colors](../images/icons/container.webp)        | `fa-box`              | Loot and containers |
| Vault      | ![Safe in two colors](../images/icons/vault.webp)           | `fa-vault`            | Vaults              |

| Variant  | Available through scene tokens | Available on all scenes |
| -------- | ------------------------------ | ----------------------- |
| Standard | Light blue                     | Amber                   |
| QoL      | Violet                         | Green                   |

![Four banks in the GM’s Actors sidebar share the columns icon. Its color indicates the variant and availability.](../images/screenshots/transfers-gm-bank-icons.png)

Banks and auction houses take their color from the registered type. Merchants, containers, piles and vaults use their native type in either view. This includes vaults created at a QoL bank. Only changing the actor’s availability changes their sidebar color.

### 7. Make a service available from any scene

Right-click a world merchant, banker, auction house, pile, container or vault and choose **Item Piles QoL: Make available on all scenes**. The trade directory lists the world actor once with **All scenes**. Choose **Item Piles QoL: Limit to scene tokens** to require a scene token again. A published container keeps its lock and a vault keeps its Item Piles access rules.

In **Request Trade QoL**, both variants appear in the same panel. Piles and containers share **Loot and containers**. Merchants, banks, auction houses and vaults each have their own panel.

![The GM’s Actors sidebar shows pile types and availability beside their names, with the QoL menu open on Harbor Forge.](../images/screenshots/transfers-gm-global.png)

For ordinary drops between sheets, the GM can also change the quantity, stacking and owner-confirmation preferences. [World settings](../../README.md#world-settings)

### 8. Choose a loot pile view

Open a loot pile and choose **QoL** in the title bar to use **Compact list**. Select **Default** to follow the world’s **Default loot pile view** again. The same choice is available to players in an accessible pile.

![A GM inspecting Expedition Cache with its compact item list.](../images/screenshots/transfers-gm-pile-view.png)

### 9. Find a service token on the scene

Select a scene service and choose **Locate token**, or right-click its tile. The directory minimizes and the map centers on the token. Double-click the minimized title bar to return to the same selection. The GM can locate distant and hidden tokens.

![The canvas is centered on the Harbor Forge token after the GM right-clicks its tile.](../images/screenshots/transfers-gm-token-zoom.png)

### 10. Visit a published service as a character

Choose a character in **Act as**, then right-click a service marked **All scenes** to open its window. This also works when the service has a token on the current scene. Here the GM is shopping as Mira Ashford.

![The GM opens a published merchant with Mira Ashford as the customer.](../images/screenshots/transfers-gm-service-source.png)

Native merchants, loot inventories and vaults use the green source, as do the QoL teller and auction house. Bank accounts still belong to the connected user. Standalone Bankers uses the user’s assigned character at the teller, although an existing single-vault account can open directly with the selected inventory. Standalone Auctioneer uses the character chosen in its own window. If either provider would use a different inventory, the directory explains how to select a matching character.
