# Transfers for the GM

The GM can move supplies between ordinary actor inventories, including characters belonging to different players. Players with **Owner** access to both actors can move one item or a selection while the GM is offline. [Player guide](transfers-player.md)

With a GM or assistant connected, QoL sends a selection to Item Piles. Otherwise it rechecks both inventories, permissions, quantities and [stack choices](item-stacking.md), then submits the changes together through [Foundry’s document batch](https://foundryvtt.com/api/v14/functions/foundry.documents.modifyBatch.html) as the player. Bags, their contents, reserved items, group stores and piles stay outside this flow. The [gift setting](#world-settings) applies only to gifts between different owners.

### 1. Configure the player list

Open **Configure Settings → Item Piles QoL** and enable **Transfers** and **Enable Request Trade QoL**. Players see **Request Trade QoL** in the lower left. Right-clicking an actor offers **Item Piles QoL: Request Trade** where trading is available. For a converted actor, the GM can also choose **Item Piles QoL: Show To Players** and pick the recipients. [All transfer settings](#world-settings)

Turn off **Use QoL trade controls** to show both player-list buttons and restore the original Item Piles menu actions. Turn off **Enable Request Trade QoL** to remove the QoL directory, sidebar badges and publication actions while keeping sheet transfers. [Closing Time](closing-time.md) continues to apply to scheduled services.

![The GM has enabled Request Trade QoL, Transfers and Use QoL trade controls.](../images/screenshots/transfers-gm-settings.png)

**Scene token reach in Request Trade QoL** defaults to **Item Piles**, which measures the gap between the character and service tokens in grid spaces. Choose **Item Piles + Arms Reach** to apply its range and elevation rules as well. The tested [Arms Reach](https://github.com/p4535992/foundryvtt-arms-reach) 14.0.1 build provides `api.canReachToken` for a silent preview. Without Arms Reach, the directory uses Item Piles. Older Arms Reach builds can still check the click. **Disable the directory distance check** turns off the player preview. Native token opening rules still apply. The GM can use all scene entries.

### 2. Choose an inventory or scene token

Click **Request Trade QoL** below the player list. Type **Mira** in **Act as** and click **Mira Ashford** to give her the green source border. Searching for **Harbor** under **Loot and containers** narrows that panel to one result. Press **Escape** in the field to restore that list. Each panel keeps its own search.

Select **Harbor Bank** to give it the orange destination border. The blue **All scenes** badge comes first, followed by **Open**. **Actions** shows that the bank closes at 10:00. Choose **Open bank** to visit as Mira or double-click the portrait. For a service tied to a scene token, **Locate token** finds it on the map.

To transfer items between actors, clear the selected destination with the **×** in **Actions**, click **Move items**, and choose **Rowan Vale** as the **Right inventory**.

![Actions above the GM’s Act as grid offers Open bank. Mira Ashford is green and Harbor Bank is orange.](../images/screenshots/transfers-gm-directory.png)

### 3. Open a transfer from a sheet

For a single move, you can open the source actor’s sheet and choose **Move selection** from its header menu. Select the other character in the review.

![The GM’s actor-sheet menu includes Move selection below the sheet and token controls.](../images/screenshots/transfers-gm-menu.png)

### 4. Choose the stacks and direction

When names match but sources differ, [review item stacking](item-stacking.md) before confirming. The recipient makes this choice for a gift.

To send two ropes from Mira to Rowan, check **Climbing Rope** on the left, enter **2** and click **Move selection**. To change direction before sending, click **Clear selection** beside the stack count, then select stacks on Rowan’s side. This also clears checks hidden by a search. Item Piles handles stacking according to the active system.

![The GM’s review shows two of Mira’s three ropes selected and Rowan’s inventory alongside.](../images/screenshots/transfers.png)

### 5. Verify the destination

Open Rowan’s **Inventory** tab. He had one rope after the player walkthrough. The GM’s transfer brings the stack to **three ropes** and leaves his four rations in place.

![Rowan’s character sheet after the GM transfer shows three ropes and four rations.](../images/screenshots/transfers-gm-result.png)

### 6. Read the icons in the Actors sidebar

Foundry shows the icon automatically beside each Item Piles actor’s name in the GM’s sidebar. Its shape identifies the category, and its color identifies the variant and availability. Hover over the icon to read both in words.

Each row starts with **scene tokens** (light blue) and **all scenes** (amber). Banks and auction houses have two additional samples for their QoL types, **scene tokens** (violet) and **all scenes** (green).

| Category                          | Sidebar icon                                                | Font Awesome             | Trade panel         |
| --------------------------------- | ----------------------------------------------------------- | ------------------------ | ------------------- |
| Merchant                          | ![Storefront in two colors](../images/icons/merchant.webp)  | `fa-store`               | Merchants           |
| Banker                            | ![Bank columns in four colors](../images/icons/banker.webp) | `fa-building-columns`    | Banks               |
| Auctioneer                        | ![Gavel in four colors](../images/icons/auctioneer.webp)    | `fa-gavel`               | Auction houses      |
| [Workbench](workbench.md)         | Hammer in violet or green                                   | `fa-hammer`              | Workbenches         |
| [Enchanter](enchanter.md)         | Magic wand in violet or green                               | `fa-wand-magic-sparkles` | Enchanters          |
| [Quartermaster](quartermaster.md) | Stacked boxes in violet or green                            | `fa-boxes-stacked`       | Group Inventories   |
| [Appraiser](appraiser.md)         | Magnifying glass in violet or green                         | `fa-magnifying-glass`    | Appraisers          |
| [Composter](composter.md)         | Recycling symbol in violet or green                         | `fa-recycle`             | Composters          |
| Pile                              | ![Coins in two colors](../images/icons/pile.webp)           | `fa-coins`               | Loot and containers |
| Container                         | ![Box in two colors](../images/icons/container.webp)        | `fa-box`                 | Loot and containers |
| Vault                             | ![Safe in two colors](../images/icons/vault.webp)           | `fa-vault`               | Vaults              |

| Variant  | Available through scene tokens | Available on all scenes |
| -------- | ------------------------------ | ----------------------- |
| Standard | Light blue                     | Amber                   |
| QoL      | Violet                         | Green                   |

![Four banks in the GM’s Actors sidebar share the columns icon. Its color indicates the variant and availability.](../images/screenshots/transfers-gm-bank-icons.png)

Banks and auction houses take their color from the registered type. Enabling [Merchant QoL](merchant-qol.md) or [Container QoL](container-qol.md) also selects the QoL colors. Changing only the native view leaves the badge unchanged. Piles and vaults retain standard colors, including vaults created at a QoL bank.

### 7. Make a service available from any scene

Right-click a world merchant, banker, auction house, workbench, enchanter, quartermaster, appraiser, composter, pile, container or vault and choose **Item Piles QoL: Scene availability**. Select individual scenes and save. Request Trade shows **This scene** where the service is published, even without a token.

Check **All Scenes** to publish everywhere. Clear it to resume the same selection. The two quick actions in the actor menu also preserve the list. With neither option selected, access follows the usual scene token rules. Local tokens keep their visibility and range checks outside the selected scenes. A published container keeps its lock and a vault keeps its Item Piles permissions.

Only **All Scenes** includes a merchant or accessible vault in the [optional web app](../../webapp/README.md). Selecting every current scene individually keeps the service inside Foundry.

In **Request Trade QoL**, both variants appear in the same panel. Piles and containers share **Loot and containers**. Merchants, banks, auction houses, workbenches, enchanters, group inventories, appraisers, composters and vaults each have their own panel.

![The GM’s Actors sidebar shows pile types and availability beside their names, with the QoL menu open on Harbor Forge.](../images/screenshots/transfers-gm-global.png)

### 8. Choose a loot pile view

Open a loot pile and choose **QoL** in the title bar to use **Compact list**. Select **Default** to follow the world’s **Default loot pile view** again. The same choice is available to players in an accessible pile.

The GM sets `pileDefaultView` for loot and `vaultDefaultView` for [vaults](transfers-player.md#11-read-item-names-in-a-vault). Both start at **QoL**. The [view settings](merchant.md#native-service-views) work independently of Transfers.

Use **Offer materials to Workbench and Enchanter** in the Vault toolbar or Item Piles configuration to control remote material access. It starts on for every Vault. A [bank-wide restriction](bankers.md#2-manage-customer-vaults) also applies to each of its accounts.

![A GM inspecting Expedition Cache with its compact item list.](../images/screenshots/transfers-gm-pile-view.png)

### 9. Find a service token on the scene

Select a scene service and choose **Locate token**, or right-click its tile. The directory minimizes and the map centers on the token. Double-click the minimized title bar to return to the same selection. The GM can locate distant and hidden tokens.

![The canvas is centered on the Harbor Forge token after the GM right-clicks its tile.](../images/screenshots/transfers-gm-token-zoom.png)

### 10. Visit a published service as a character

Choose a character in **Act as**, then right-click a service marked **All scenes** to open its window. This also works when the service has a token on the current scene. Here the GM is shopping as Mira Ashford.

![The GM opens a published merchant with Mira Ashford as the customer.](../images/screenshots/transfers-gm-service-source.png)

Native merchants, loot inventories and vaults use the green source, as do the QoL teller and auction house. Bank accounts still belong to the connected user. Standalone Bankers uses the user’s assigned character at the teller, although an existing single-vault account can open directly with the selected inventory. Standalone Auctioneer uses the character chosen in its own window. If either provider would use a different inventory, the directory explains how to select a matching character.

## World settings

Open **Configure Settings → Item Piles QoL** as GM. For example, if a system already moves items between sheets, turn off **Handle drops between sheets** and keep **Move selection** available. PF2e and SF2e automatically use their own drop handling.

| Setting                       | Default    | Effect                                                                                           |
| ----------------------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| `enableTransfers`             | On         | Enable transfers. Players can still resume accepted gifts after you turn it off.                 |
| `enableTradeDirectory`        | On         | Add Request Trade QoL while Transfers is active.                                                 |
| `hideStandardTradeButton`     | On         | Replace the standard player-list button and Actor context actions while the directory is active. |
| `sceneInteractionRange`       | Item Piles | Use the pile’s range, add Arms Reach, or turn off the directory distance check.                  |
| `handleSheetDrops`            | On         | Handle ordinary inventory drops between sheets without native moves.                             |
| `bypassConfirmForOwnedActors` | On         | Skip confirmation when moving between two actors you own.                                        |
| `askQuantityOnMove`           | On         | Choose a quantity when moving a stack. Turn off to move the full stack.                          |
| `autoMergeStacks`             | On         | Merge compatible items during individual QoL transfers.                                          |
| `enableGmLessTransfers`       | On         | Allow gifts while the GM is offline.                                                             |
| `excludedItemTypes`           | Empty      | Add comma-separated system item type IDs to the Item Piles exclusions.                           |
| `showNotifications`           | On         | Show transfer requests and outcomes.                                                             |
| `showGiveTo`                  | On         | Enable the inventory gift action and its shortcut on supported sheets.                           |

Item Piles determines which items count as similar and which types to exclude for the active system. Items dragged from the world directory, moves within one actor and interactions with merchants, vaults and piles keep their usual handling.
