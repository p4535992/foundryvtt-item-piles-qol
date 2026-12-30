# Banker QoL for the GM

Use the bank actor to configure accounts, then manage customer vaults from the GM view. Players can visit the teller or open an existing vault. The [player guide](bankers-player.md) covers opening and naming a vault.

**Enable Banker QoL** (`enableBankers`) starts on. To suspend QoL tellers and bank management, clear it in **Configure Settings → Item Piles QoL** and reload the world. The bank actor and its vault links are preserved. Linked vaults remain Item Piles vaults and continue to follow the bank’s [Closing Time](closing-time.md) schedule.

### 1. Configure the bank actor

Open the actor’s Item Piles configuration, enable Item Piles in **Main Settings**, then open **Other Settings**. Set **Item Pile Type** to **Custom: Banker QoL**. Choose the maximum vaults per user, cost formula, vault folder and dimensions. Click **Config Update**. Harbor Bank allows three vaults and charges zero for a new one.

To introduce the banker, use **Main Settings → Edit Description** and save the pile. The teller and management windows show the bank actor’s portrait, name and a short preview. The book button opens **Biography**. Players see the public text. The GM can still read the formatted description in management. An empty description keeps the usual greeting.

The default folder path is `Bank Vaults/@banker.name/@user.name`. Each vault uses the standard Item Piles permissions and [vault view](transfers-player.md#11-read-item-names-in-a-vault).

![Harbor Bank’s Other Settings show the Banker QoL type, a maximum of three vaults and a cost of zero.](../images/screenshots/banker-gm-config.png)

### 2. Manage customer vaults

From the bank management header menu, select [**Explore log**](audit-log.md#existing-item-piles-logs) to review activity across this bank’s Vaults. Select a Vault, user or date range before exporting. A Vault with native logging disabled is excluded.

**Offer materials to Workbench and Enchanter** starts on for every bank and Vault, including existing ones. In bank management, turn it off to exclude all customer accounts from material searches and remote withdrawals. Turning it back on preserves each account’s individual choice. Changes save immediately.

![Harbor Bank offers materials from all eligible accounts by default.](../images/screenshots/banker-offer-materials.png)

To exclude just one account, open its Vault in the QoL view and clear the same checkbox. The GM can also change the setting in the Item Piles configuration of an existing bank or Vault. This leaves ordinary account access, deposits and withdrawals unchanged. Visitors still need the relevant Vault permissions and an open bank.

![The GM can adjust access to Mira’s Chest next to Show item names.](../images/screenshots/vault-offer-materials.png)

Open the banker as a GM with no character assigned. Each row shows the customer’s vault and its available slots. Click a vault’s name to open it, or use its checkbox to select it for a delivery.

![Harbor Bank’s management window lists the Gamemaster’s vault and Mira’s Harbor Strongbox.](../images/screenshots/banker-management.png)

### 3. Deliver an item

Select **Harbor Strongbox** and clear the other vault’s checkbox. Drag **Harbor Signet** into the right pane, set the quantity to one and choose **Send items to vaults**. Check the recipient and click **Confirm**. The player can now see the ring in her vault.

![Only Harbor Strongbox is checked. One Harbor Signet is ready to send and the GM can confirm or cancel.](../images/screenshots/banker-gm-delivery.png)

### 4. Confiscate an item

Click **Harbor Strongbox** to open the vault, then right-click the ring and choose **Confiscate**. Item Piles moves it into the bank actor’s inventory.

![The item menu in the GM’s vault view offers Inspect and Confiscate for the ring.](../images/screenshots/banker-gm-confiscate.png)

### 5. Check the vault log

Open **Logs**. The deposit and confiscation of **Harbor Signet** appear as separate entries. The earlier **Customs Seal** confiscation shows the full stack of two.

![Harbor Strongbox lists the ring’s deposit and confiscation and the earlier confiscation of two Customs Seal items.](../images/screenshots/banker-gm-log.png)

### 6. Switch between Bankers and Banker QoL

Item Piles QoL opens `banker-qol` actors. The optional [Item Piles Bankers](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Bankers) module opens `banker` actors. Both types can coexist. Enabling or disabling a module leaves the saved type intact. To keep using the official teller after disabling QoL, enable Bankers and convert the bank first. The [Foundry walkthrough](../verification.md#other-feature-walkthroughs) used Bankers 1.2.0.

As GM, open **Compendium Packs → Item Piles QoL — Service Transitions**. Run **Banker QoL to Banker**, paste its world actor UUID (`Actor.ID`), check the displayed bank name and click **Convert**. **Banker to Banker QoL** reverses the change. The actor keeps its inventory, currency, permissions and bank configuration. Each vault keeps its Item Piles permissions, contents and logs.

![The GM enters the world UUID of Harbor Bank in the macro that converts a QoL bank to an official banker.](../images/screenshots/banker-gm-transition.png)

New QoL vaults store their bank and customer links in `flags.item-piles-qol.bankVault`. QoL also reads earlier links in `flags.item_piles_bankers`. The official teller lists accounts with official links. A QoL-only vault remains accessible as a standard Item Piles vault.

Disabling QoL leaves an unconverted bank marked `banker-qol`. To switch it with QoL already off, enable official Bankers, open the bank’s ordinary Item Piles window and choose **Configure → Other Settings → Item Pile Type → Banker → Config Update**. Enable QoL again to run the reverse macro.
