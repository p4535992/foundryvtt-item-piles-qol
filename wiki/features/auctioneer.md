# Auctioneer QoL for the GM

Create a house with its own rules and use its activity log to follow sales. For posting, bidding and claiming items, see the [player guide](auctioneer-player.md).

Use the GM window’s header menu and choose [**Explore log**](audit-log.md#existing-item-piles-logs) to filter events across lots or download the matching results.

**Enable Auctioneer QoL** (`enableAuctioneer`) starts on. To suspend QoL auction houses and archiving, clear it in **Configure Settings → Item Piles QoL** and reload the world. Existing listings keep their expiry dates. Re-enable the feature and reload to use the houses again.

### 1. Configure the auction house

Enable Item Piles on the house actor. In its Item Piles configuration open **Other Settings**, choose **Custom: Auctioneer QoL**, then set the fee, deposit formula and bid visibility. Use **Closed** to control access. Choose **Config Update** to save.

To introduce the auctioneer, write a public story in **Main Settings → Edit Description**. Visitors with access see the actor’s portrait, name and a preview above the listings. The book button opens **Biography** without changing the current tab. Clear the description to hide the header.

The house can let players buy and sell using their [linked bank vaults](bankers.md). Optional item colors from [Rarity Colors](https://foundryvtt.com/packages/rarity-colors) 12.0.2 remain unverified on Foundry 14. That release targets Foundry 12.

![Harbor Exchange’s configuration shows the Auctioneer QoL type, fee, deposit and visibility settings.](../images/screenshots/auctioneer-gm-config.png)

### 2. Review a listing’s history

Open the house as GM and choose **Logs**. Find the item by name, then expand its row. The **Harbor Longsword** example records the opening price and the player’s successive offers. The history identifies the character, amount and time of the event.

![Harbor Exchange’s GM log shows the opening price and bid history for Harbor Longsword.](../images/screenshots/auctioneer-gm-log.png)

### 3. Switch between Auctioneer and Auctioneer QoL

Item Piles QoL opens `auctioneer-qol` actors. The optional [Item Piles Auctioneer](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Auctioneer) module opens `auctioneer` actors. Both types can coexist. Disabling either module preserves the saved type. To keep using the official house after disabling QoL, enable Auctioneer and convert the house first. The [Foundry walkthrough](../verification.md#other-feature-walkthroughs) used the standalone lab build 100.0.0.

Close the house on participating clients and finish any current trade. In **Compendium Packs → Item Piles QoL — Service Transitions**, run **Auctioneer QoL to Auctioneer**, paste its world actor UUID (`Actor.ID`), check the displayed house name and click **Convert**. Open it with official Auctioneer. **Auctioneer to Auctioneer QoL** changes it back. The same actor keeps its inventory, currency, permissions and Item Piles configuration, including house fees and time limits, in both directions.

![The GM enters the world UUID of Harbor Exchange to switch its type to the official Auctioneer.](../images/screenshots/auctioneer-gm-transition.png)

Each module owns the listings, bids, buyouts and claims created in its interface. A switch of type leaves ongoing trades with their original module. To finish a pending claim, switch the house back and open it with that module active. If you used an older macro that moved records, use the module to which those records were moved.
