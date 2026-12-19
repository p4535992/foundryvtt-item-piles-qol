# Banker QoL for the GM

Use the bank actor to configure accounts, then manage customer vaults from the GM view. The [player guide](bankers-player.md) covers opening and naming a vault.

### 1. Configure the bank actor

Open the actor’s Item Piles configuration, enable Item Piles in **Main Settings**, then open **Other Settings**. Set **Item Pile Type** to **Custom: Banker QoL**. Choose the maximum vaults per user, cost formula, vault folder and dimensions. Click **Config Update**. Harbor Bank allows three vaults and charges zero for a new one.

![Harbor Bank’s Other Settings show the Banker QoL type, a maximum of three vaults and a cost of zero.](screenshots/banker-gm-config.png)

### 2. Manage customer vaults

Open the banker as a GM with no character assigned. Each row shows the customer’s vault and its available slots. Click a vault’s name to open it, or use its checkbox to select it for a delivery.

![Harbor Bank’s management window lists the Gamemaster’s vault and Mira’s Harbor Strongbox.](screenshots/banker-management.png)

### 3. Deliver an item

Select **Harbor Strongbox** and clear the other vault’s checkbox. Drag **Harbor Signet** into the right pane, set the quantity to one and choose **Send items to vaults**. Check the recipient and click **Confirm**. The player can now see the ring in her vault.

![Only Harbor Strongbox is checked. One Harbor Signet is ready to send and the GM can confirm or cancel.](screenshots/banker-gm-delivery.png)

### 4. Confiscate an item

Click **Harbor Strongbox** to open the vault, then right-click the ring and choose **Confiscate**. Item Piles moves it into the bank actor’s inventory.

![The item menu in the GM’s vault view offers Inspect and Confiscate for the ring.](screenshots/banker-gm-confiscate.png)

### 5. Check the vault log

Open **Logs**. The deposit and confiscation of **Harbor Signet** appear as separate entries. The earlier **Customs Seal** confiscation shows the full stack of two.

![Harbor Strongbox lists the ring’s deposit and confiscation and the earlier confiscation of two Customs Seal items.](screenshots/banker-gm-log.png)

With standalone Bankers active, choose `banker` for its banks and `banker-qol` for QoL banks. Customer vaults use the Item Piles `vault` type. The bank actor and owner links stay in `flags.item_piles_bankers`.
