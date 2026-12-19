# Transfers for the GM

The GM can move supplies between ordinary actor inventories, including characters belonging to different players. To let a player move supplies directly, give them **Owner** access to both actors and keep a GM connected. [Player guide](transfers-player.md)

### 1. Configure the player list

Open **Configure Settings → Item Piles QoL** and enable **Transfers**. Leave **Hide the standard Request Trade button** unchecked to show both buttons. **Scene token reach in Request Trade QoL** defaults to Item Piles. Choose **Item Piles + Arms Reach** for its additional range and elevation rules, or **Disable the directory distance check**. These options apply to player access to scene tokens. The GM can use all entries.

![QoL world settings with the option to hide the standard trade button.](screenshots/transfers-gm-settings.png)

**Item Piles** measures the gap between the edges of the character and service tokens in grid spaces. **Item Piles + Arms Reach** checks the same range and then applies Arms Reach to that pair of tokens. Install the Arms Reach build with `api.canReachToken` for a silent preview. Without Arms Reach, the directory uses Item Piles. Older Arms Reach builds can still check the click. Turning off the preview leaves the native token’s own opening rules in effect.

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

In the **Actors** directory, right-click a world merchant, banker or auctioneer and choose **QoL: Make available on all scenes**. Players can now visit that actor without a nearby or visible token. The directory shows its world name and portrait with **All scenes**, once for the actor and its linked tokens. Right-click again and choose **QoL: Limit to scene tokens** to restore the default. This also works for the standalone banker and auctioneer types.

![The GM’s Actors directory menu offers to make Harbor Forge available on all scenes.](screenshots/transfers-gm-global.png)

For ordinary drops between sheets, the GM can also change the quantity, stacking and owner-confirmation preferences. [World settings](../../README.md#world-settings)
