# Prepare an actor from RollTables

The GM can turn an existing actor into a merchant, an Auctioneer QoL house or a loot pile. The actor keeps its inventory and ownership. You can also use the tool on an existing service to add fresh stock. [Player guide](pile-builder-player.md)

**Enable pile preparation** (`enablePileBuilder`) starts on. To hide the preparation tools, clear it in **Configure Settings → Item Piles QoL**. The auction house option is available only when **Enable Auctioneer QoL** is on.

### 1. Convert an actor without drawing stock

Right-click the actor in the Actors sidebar and choose **Item Piles QoL: Prepare actor**. The same action is in the actor sheet’s header menu. Check the portrait and name, leave **Draw stock from RollTables** unchecked, and click the desired type. Here **Merchant** turns Harbor Outfitter into a shop immediately.

To prepare just one unlinked token, open its sheet on the scene. The sidebar action targets the world actor.

![Harbor Outfitter with the Merchant, Auctioneer QoL and Loot pile buttons.](../images/screenshots/builder-gm-convert.png)

### 2. Choose one or more tables

When [Babele is active](universal-merchant.md#search-in-two-languages), search by the original or translated table name. The same rule applies to plain item names in table results. Ambiguous results are skipped.

For a stocked actor, select **Draw stock from RollTables**. Search by name and click a result to add it. The source appears below each name. Here two tables are both called **Harbor Supplies**. The GM chose two draws from the world table and one from the **Harbor Tables** compendium.

![The two selected Harbor Supplies tables show their sources and separate draw counts.](../images/screenshots/builder-gm-tables.png)

### 3. Preview and deliver the results

Click **Draw and preview** to use Foundry RollTables. When [Better Roll Tables](https://github.com/p4535992/foundryvtt-better-rolltables) is active, the button reads **Draw with Better Rolltables** and uses its item results and quantities. The [Foundry walkthrough](../verification.md#rolltable-stock) used version 14.0.0. A preview is an actual draw. A world table configured without replacement can mark results as drawn even if you close the window. Applying the preview uses those same results.

Here the preview contains four ropes and two lanterns. Click **Loot pile** to add them to Dockside Cache. With native Foundry tables, linked Item results resolve by UUID. A plain item name resolves when its normalized name matches exactly one world or compendium item. The preview identifies skipped results and tables that produced no items.

![The Dockside Cache preview contains two rows of two ropes and one row of two lanterns.](../images/screenshots/builder-gm-preview.png)

### 4. Stock an auction house or publish lots

Choose **Auctioneer QoL** from a populated preview. **Add to inventory** keeps the goods on the house actor. To offer them to players immediately, enter the opening bid per lot, select a duration and click **Publish lots**. Each preview row becomes a listing under your GM user, with the house as its seller actor. The whole stack has one opening bid. Here the GM chose **5 GP** for **1 day**. Generating these lots uses the GM’s deposit-free posting option.

![The GM can add the drawn items to the house inventory or publish lots with a five-gold opening bid for one day.](../images/screenshots/builder-gm-auctions.png)
