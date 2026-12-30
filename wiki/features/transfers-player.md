# Transfers for the player

Open **Request Trade QoL** to move supplies between two characters you own, request a trade with another player or visit a service on the current scene or one the GM has made available everywhere. You can move several items in either direction while the GM is offline if you have **Owner** access to both characters. [GM guide](transfers.md)

### 1. Open Request Trade QoL

Expand the player list in the lower left and click **Request Trade QoL**. This is the default entry point. If your GM restores the standard controls, a second button opens the original Item Piles picker.

![The default player list with the Request Trade QoL button.](../images/screenshots/transfers-player-buttons.png)

### 2. Choose the active character and destination

Under **Owned inventories**, click a portrait to choose your source. Your assigned character starts active, with a green border. Select a player or place in another panel for the orange destination. Here Mira is the source and the user Rowan is the destination. Selecting a bank next would move the orange border to that bank and keep Mira active.

To move supplies between two characters you own, leave Mira active, clear any destination with the **×** in **Actions**, and click **Move items**. Choose **Rowan Vale** as the **Right inventory** in the transfer window.

![Actions shows Mira Ashford and the user Rowan. Mira has a green border in Owned inventories, and Rowan has an orange border in Trade with another user.](../images/screenshots/transfers-player-directory.png)

### 3. Send supplies from the left

On Mira’s side, check **Climbing Rope** and **Field Rations**, enter **1** and **2**, then click **Move selection**. Each row shows the quantity available. The filter keeps checked rows selected, including rows outside the current search.

![Mira is sending one rope and two rations to Rowan, whose current supplies appear on the right.](../images/screenshots/transfers-player-review.png)

### 4. Retrieve an item from the right

Both inventories refresh after the move. On Rowan’s side, check **Climbing Rope**, enter **1** and click **Move selection** to send one rope back to Mira. To switch sides before confirming, click **Clear selection** beside the stack count. It clears every check on that side, including stacks hidden by your search.

![One rope is selected on Rowan’s side to return it to Mira.](../images/screenshots/transfers-player-retrieve.png)

### 5. Check the recipient’s sheet

Close the review and open Rowan’s **Inventory** tab. He started with one rope and two rations. After receiving supplies and returning one rope, he has **one rope and four rations**.

![Rowan’s character sheet shows his rope and four field rations after the two moves.](../images/screenshots/transfers-player-result.png)

### 6. Start a move from a character sheet

You can also open an owned character’s header menu and choose **Move selection**. That character becomes the left inventory. Choose the other inventory in the review. The destination can be empty. Use your system’s own sheet for bags and their contents.

For one item, drag it from your character’s inventory onto the other sheet. PF2e and SF2e handle these drops themselves. Your GM can also leave drops to the system and keep **Move selection** available.

![The player’s character sheet menu includes Move selection.](../images/screenshots/transfers-player-menu.png)

### 7. Trade with another player

Select the player under **Trade with another user**, then click **Request trade** in **Actions**. You can also right-click their character in the Actors sidebar and choose **Item Piles QoL: Request Trade** to select the connected player. The invitation uses the green source in **Owned inventories**. To use a different character, cancel and choose that source in the directory. Select **Make this trade private** if desired, then send the request. Opening an incoming invitation through **Review invitation** also uses your green source.

![Mira’s trade request shows Rowan as the recipient and Mira Ashford as her character.](../images/screenshots/transfers-player-native.png)

### 8. Respond to an invitation

The recipient can choose their own character and accept or decline. If the incoming window is behind another sheet, open **Request Trade QoL** and click **Review invitation from Mira** in **Actions**. Accepting opens the Item Piles exchange on both clients.

![Rowan’s invitation identifies Mira and offers the native accept and decline actions.](../images/screenshots/transfers-player-invitation.png)

### 9. Visit a place on the scene

Check the lock below the name. **Closed** can mean the service is outside its regular hours or a special event is in effect. The next change appears when known. A linked vault follows its bank. The status updates in **Actions** while you have a service selected. [Read the availability labels](closing-time-player.md)

Type **Harbor** in the **Banks** search field. The count shows how many banks match. Press **Escape** in that field to clear the search and keep your selections. Select **Harbor Bank** and click **Open bank** in **Actions**, or double-click its image to open the teller. A grey tile marked **Out of reach** becomes available when your active character moves close enough. You can also choose another owned character. With token vision enabled, the directory only lists places the active character can see.

![The Harbor Bank teller opened by clicking the bank image in the player’s scene directory.](../images/screenshots/transfers-player-bank.png)

### 10. Visit a service from another scene

Entries marked **All Scenes** are available on any scene during their opening hours. **This scene** means the GM has published the service on your current scene. Both work without a token. Mira has selected **Harbor Bank**. The bank and its linked vault close at 10:00, when Harbor Exchange opens for the festival. Click **Open bank** in **Actions** to visit the teller. [See the same selection during the festival](closing-time-player.md#2-check-a-selected-service-during-an-event).

![The player has selected Harbor Bank. Actions shows the 10:00 closing time and an enabled Open bank button.](../images/screenshots/transfers-player-global.png)

[Merchant QoL](merchant-qol.md#trade) shares **Merchants** with ordinary shops. [Container QoL](container-qol.md#claim-or-contribute) appears in **Loot and containers**. Choose **Open Item Piles** inside either service to use the ordinary inventory.

#### Visit a workbench, enchanter, quartermaster, appraiser or composter

Select your character in **Owned inventories**, then choose a station. Each panel has its own search field. The button in **Actions** changes with your selection.

| Panel             | Action                  | What opens                                      |
| ----------------- | ----------------------- | ----------------------------------------------- |
| Workbenches       | **Use workbench**       | [Recipes and crafting](workbench-player.md)     |
| Enchanters        | **Use enchanter**       | [Equipment and upgrades](enchanter-player.md)   |
| Group Inventories | **Visit quartermaster** | [Shared inventories](quartermaster-player.md)   |
| Appraisers        | **Visit appraiser**     | [Request identification](appraiser.md#player)   |
| Composters        | **Use composter**       | [Recycle an item](composter.md#recycle-an-item) |

If a panel is missing, check that your character can see a station on the scene. The GM can also [make a station available on all scenes](transfers.md#7-make-a-service-available-from-any-scene). Empty service panels stay hidden.

![Rowan Vale is active and Ironhill Forge is selected. Moonstone Atelier appears under Enchanters and Guild Supplies under Group Inventories.](../images/screenshots/transfers-stations.png)

### 11. Read item names in a vault

Open a vault you can access. Choose **QoL** near the top of the window, then **Show item names** to display labels on the grid. Pick **Default** to follow the GM’s vault preference again. Closing the vault clears your temporary choice.

![A player viewing the named items in Harbor Strongbox.](../images/screenshots/transfers-player-vault-view.png)

### 12. Locate a token or open a published shop

Select a scene service and choose **Locate token** in **Actions** to zoom to it. You can activate the button with **Enter** or right-click the tile as a shortcut. Double-click the minimized title bar to return. Right-click a tile marked **All scenes** to open the service directly, even on a scene without its token.

The character selected in **Owned inventories** pays and receives the goods. Here Rowan Vale is the customer at Harbor Forge while Mira Ashford is the character assigned to the connected player.

![Harbor Forge shows Rowan Vale as the customer for this visit.](../images/screenshots/transfers-player-service-source.png)

### Giving to a different owner

Drop an item onto the other character’s token to start Item Piles’ gift workflow. The [D&D 5e companion](https://github.com/fantasycalendar/FoundryVTT-ItemPilesDnD5e) also supplies an inventory gift action. On supported sheets without a native action, choose **Give to…** in the item menu or item sheet header, or press **Shift + right-click** on the item. These actions follow Item Piles’ gift settings.

For a QoL gift between sheets, the recipient needs Foundry’s **Query Other Users** permission. If the GM allows it, you can complete the gift while the GM is offline.

If a confirmed gift is interrupted, reconnect both owners and open the original item’s sheet. Choose **Resume transfer** in the header menu or a supported item context menu. QoL uses the original recipient and receipt, even if the GM has since disabled Transfers.
