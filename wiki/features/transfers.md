# Transfers for the GM

The GM can move supplies between ordinary actor inventories, including characters belonging to different players. To let a player move supplies directly, give them **Owner** access to both actors and keep a GM connected. [Player guide](transfers-player.md)

### 1. Configure the player list

Open **Configure Settings → Item Piles QoL** and enable **Transfers**. **Use QoL trade controls** is on by default. Players see **Request Trade QoL** in the lower left. Right-clicking an actor offers **Item Piles QoL: Request Trade** where trading is available. For a converted actor, the GM can also choose **Item Piles QoL: Show To Players** and pick the recipients. Turn off **Use QoL trade controls** to restore the original Item Piles menu actions and show both player-list buttons.

![The world setting Use QoL trade controls is enabled.](screenshots/transfers-gm-settings.png)

**Scene token reach in Request Trade QoL** defaults to **Item Piles**, which measures the gap between the character and service tokens in grid spaces. Choose **Item Piles + Arms Reach** to apply its range and elevation rules as well. Install the Arms Reach build with `api.canReachToken` for a silent preview. Without Arms Reach, the directory uses Item Piles. Older Arms Reach builds can still check the click. **Disable the directory distance check** turns off the player preview. Native token opening rules still apply. The GM can use all scene entries.

### 2. Choose an inventory or scene token

Click **Request Trade QoL** below the player list. **Actions** is at the top. In **Act as**, click **Mira Ashford** to give her the green source border. Select **Harbor Bank** under **Banks** to give it the orange destination border. Click **Open bank** or double-click the bank portrait to open it. Choosing a different destination keeps Mira active. The GM can also open hidden tokens such as **Private Warehouse**.

To transfer items between actors, clear the selected destination with the **×** in **Actions**, click **Move items**, and choose **Rowan Vale** as the **Right inventory**.

![Actions above the GM’s Act as grid offers Open bank. Mira Ashford is green and Harbor Bank is orange.](screenshots/transfers-gm-directory.png)

### 3. Open a transfer from a sheet

For a single move, you can open the source actor’s sheet and choose **Move selection** from its header menu. Select the other character in the review.

![The GM’s actor-sheet menu includes Move selection below the sheet and token controls.](screenshots/transfers-gm-menu.png)

### 4. Choose the stacks and direction

To send two ropes from Mira to Rowan, check **Climbing Rope** on the left, enter **2** and click **Move selection**. To retrieve supplies from Rowan, select stacks on the right instead. Item Piles handles stacking according to the active system.

![The GM’s review shows two of Mira’s three ropes selected and Rowan’s inventory alongside.](screenshots/transfers.png)

### 5. Verify the destination

Open Rowan’s **Inventory** tab. He had one rope after the player walkthrough. The GM’s transfer brings the stack to **three ropes** and leaves his four rations in place.

![Rowan’s character sheet after the GM transfer shows three ropes and four rations.](screenshots/transfers-gm-result.png)

### 6. Make a service available from any scene

In the GM’s **Actors** sidebar, look to the right of a converted actor’s name. Coins identify a pile, a box a container, a storefront a merchant, a safe a vault, bank columns a banker and a gavel an auctioneer. The standalone and QoL bank and auction types share their respective symbols. Other extension types use cubes. Hover over the symbol to read the type and scope.

**Blue** means the actor is available through scene tokens. **Amber** means the service is available from every scene. Right-click a world merchant, banker or auctioneer and choose **Item Piles QoL: Make available on all scenes**. Players can now visit that actor without a nearby or visible token. The trade directory lists the world actor once with **All scenes**. Choose **Item Piles QoL: Limit to scene tokens** to restore the blue icon and scene access rules.

![The GM’s Actors sidebar shows pile types and availability beside their names, with the QoL menu open on Harbor Forge.](screenshots/transfers-gm-global.png)

For ordinary drops between sheets, the GM can also change the quantity, stacking and owner-confirmation preferences. [World settings](../../README.md#world-settings)
