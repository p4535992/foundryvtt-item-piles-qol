# Auctioneer QoL for the GM

Create a house with its own rules and use its activity log to follow sales. For posting, bidding and claiming items, see the [player guide](auctioneer-player.md).

To suspend QoL auction houses and archiving, clear **Enable Auctioneer QoL** in **Configure Settings → Item Piles QoL** and reload the world. Existing listings keep their expiry dates. Re-enable the feature and reload to use the houses again.

### 1. Configure the auction house

Enable Item Piles on the house actor. In its Item Piles configuration open **Other Settings**, choose **Custom: Auctioneer QoL**, then set the fee, deposit formula and bid visibility. Use **Closed** to control access. Choose **Config Update** to save.

![Harbor Exchange’s configuration shows the Auctioneer QoL type, fee, deposit and visibility settings.](../images/screenshots/auctioneer-gm-config.png)

### 2. Review a listing’s history

Open the house as GM and choose **Logs**. Find the item by name, then expand its row. The **Harbor Longsword** example records the opening price and the player’s successive offers. The history identifies the character, amount and time of the event.

![Harbor Exchange’s GM log shows the opening price and bid history for Harbor Longsword.](../images/screenshots/auctioneer-gm-log.png)

### 3. Switch between Auctioneer and Auctioneer QoL

Close the house on participating clients and finish any current trade. In **Compendium Packs → Item Piles QoL — Service Transitions**, run **Auctioneer QoL to Auctioneer**, paste its world actor UUID (`Actor.ID`), check the displayed house name and click **Convert**. Open it with official Auctioneer. **Auctioneer to Auctioneer QoL** changes it back. The actor, its inventory and its Item Piles configuration, including house fees and time limits, carry over in both directions.

![The GM enters the world UUID of Harbor Exchange to switch its type to the official Auctioneer.](../images/screenshots/auctioneer-gm-transition.png)

Each module owns the listings, bids, buyouts and claims created in its interface. A switch of type leaves ongoing trades with their original module. To finish a pending claim, switch the house back and open it with that module active. If you used an older macro that moved records, use the module to which those records were moved.
