# Auctioneer QoL for the GM

Create a house with its own rules and use its activity log to follow sales. For posting, bidding and claiming items, see the [player guide](auctioneer-player.md).

### 1. Configure the auction house

Enable Item Piles on the house actor. In its Item Piles configuration open **Other Settings**, choose **Custom: Auctioneer QoL**, then set the fee, deposit formula and bid visibility. Use **Closed** to control access. Choose **Config Update** to save.

![Harbor Exchange’s configuration shows the Auctioneer QoL type, fee, deposit and visibility settings.](screenshots/auctioneer-gm-config.png)

### 2. Review a listing’s history

Open the house as GM and choose **Logs**. Find the item by name, then expand its row. The **Harbor Longsword** example records the opening price and the player’s successive offers. The history identifies the character, amount and time of the event.

![Harbor Exchange’s GM log shows the opening price and bid history for Harbor Longsword.](screenshots/auctioneer-gm-log.png)

With standalone Auctioneer active, use `auctioneer` for a standalone house and `auctioneer-qol` for a QoL house. Their auction, bid and buyout records are separate. Keep existing houses on their original type while they have outstanding listings.
