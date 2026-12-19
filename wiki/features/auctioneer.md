# Auctioneer QoL for the GM

Create a house with its own rules and use its activity log to follow sales. For posting, bidding and claiming items, see the [player guide](auctioneer-player.md).

### 1. Configure the auction house

Enable Item Piles on the house actor. In its Item Piles configuration open **Other Settings**, choose **Custom: Auctioneer QoL**, then set the fee, deposit formula and bid visibility. Use **Closed** to control access. Choose **Config Update** to save.

![Harbor Exchange’s configuration shows the Auctioneer QoL type, fee, deposit and visibility settings.](screenshots/auctioneer-gm-config.png)

### 2. Review a listing’s history

Open the house as GM and choose **Logs**. Find the item by name, then expand its row. The **Harbor Longsword** example records the opening price and the player’s successive offers. The history identifies the character, amount and time of the event.

![Harbor Exchange’s GM log shows the opening price and bid history for Harbor Longsword.](screenshots/auctioneer-gm-log.png)

### 3. Switch between Auctioneer and Auctioneer QoL

Close the house on participating clients and finish any current trade. In **Compendium Packs → Item Piles QoL — Service Transitions**, run **Auctioneer QoL to Auctioneer**, choose the house and click **Convert**. Open it with the official Auctioneer module. **Auctioneer to Auctioneer QoL** reverses the operation. Both directions preserve the house UUID and move its user and archived records, including pending bids, buyouts, claim status and history. Other houses keep their records.

![The GM selects Harbor Exchange to convert the house and its records to the official Auctioneer.](screenshots/auctioneer-gm-transition.png)

Disabling QoL leaves an unconverted house marked `auctioneer-qol`. Enable QoL again to reopen it. If you already changed the type by hand and earlier listings are missing, set the house back to its previous type with that provider enabled, then run the macro for the intended direction. It merges the house’s records and reports a conflict if two versions of the same record differ.
