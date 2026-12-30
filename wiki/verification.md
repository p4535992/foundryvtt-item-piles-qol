# Verification

For locked sheets, partial Vault transfers, mobile input and the planned Docker lab, follow the [browser regression checklist with a persistent GM](browser-regressions.md).

## Svelte migration

Run `npm run check` from a checkout. The production bundle test uses jsdom and simulated Foundry services. It checks startup order, settings updates, inventory filtering, quantities, duplicate submissions, changes of pile, cancellation, and component disposal. The runtime suite also covers permission changes, recovery after a lost commit, and linked token inventories.

## Checks in a Foundry world

1. Enable Item Piles, its system integration and QoL. Open the settings window twice, toggle debug logging, close it and reopen it. Verify the setting persists on the current client.
2. With a GM connected, move partial stacks between owned actors. Apply and clear a name filter, change the destination, cancel once and then confirm. Verify both inventories.
3. Enable Scene Loot and reload. Switch destinations, inspect the removal and currency warnings, and try collecting and splitting with several tokens linked to the same actor.
4. Verify native sheet handling on PF2e and test accepted, declined and interrupted gifts between two player clients with and without a connected GM. Check that recovery does not credit a stack twice.
5. Switch between English and Italian and repeat a review. Check labels, keyboard navigation and closing without confirmation.

## GM and player walkthroughs in Foundry 14.371

### Transfers between owned characters

On 2026-12-29 a player on D&D 5e 6.1.2 with Item Piles 3.4.0 used [Move selection](features/transfers-player.md) with Owner permission on both characters, no GM session and no extra setting. A single selection moved a Silver Blade and one of four Blue Moonstones from Mira to Rowan. The player then sent the blade back from the right panel. Mira finished with the blade and three stones, Rowan with one stone.

### Universal Merchant and Babele

On 2026-12-30, Chromium ran Foundry 14.371 with D&D 5e 6.1.2 and Item Piles 3.4.0. The GM saw [Universal Merchant](features/universal-merchant.md) in both the trade directory and the Actors menu. A player with Owner permission saw neither entry. The catalog contained 4,356 items and mounted 100 initial rows. Thalia bought two ropes for 2 GP, moving from 23 GP and 8 SP to 21 GP and 8 SP. A free torch left that balance unchanged. Both items appeared on the player client.

The bilingual check used Babele 2.9.1’s original translation engine in the GM browser with an in-memory Italian translation source and simulated module activation. It did not install Babele or an Italian language pack in the test world.

1. With a GM and a player connected, open **Request Trade QoL** on both clients. Check the GM-only button and the actor context menu. Select a character with funds.
2. Give **Rope** the translation **Corda da arrampicata** in the equipment pack. Search both names. Verify the four distinct source IDs in this version of D&D 5e. Choose a variant, buy two, and check its source UUID, quantity and the actor’s balance. Grant a torch for free.
3. Import **Moonstone Lantern** translated as **Lanterna di pietraluna**. Refresh the catalog, select **World items**, search both names and grant the world item. Check that the selected world UUID is the same in both searches.
4. For a full installation check, repeat with Babele enabled from world startup and your translation pack. Disable Babele and verify that the original and translated aliases no longer expand searches. Check a masked inventory item and a text RollTable result with multiple matching UUIDs.

### Merchant QoL and Container QoL

On 2026-12-29 a GM and a player used Item Piles 3.4.0 with D&D 5e 6.1.2. The GM selected `merchant-qol` for a native merchant and created a container with `container-qol`. Their saved Item Piles types were `merchant` and `container`.

- **[Orders and offers](features/merchant-qol.md#trade)**. Mira sold two Blue Moonstones for 4 gp and bought one back for 4 gp. The GM kept the two stacks separate. The order counted two deliveries and the offer counted one sale.
- **[Collection and claims](features/container-qol.md#claim-or-contribute)**. Contributing one moonstone unlocked a personal reward of two Emerald Shards. A second reward required a Silver Blade and drew one more shard from a Foundry RollTable. Mira kept the blade and could not claim again. Rowan could still claim his own reward.
- **Native access**. The player opened both native inventories through **Open Item Piles**, then reloaded the client with the QoL script excluded. Item Piles recognized both actors, opened both native windows and retained the goods. The GM client stayed connected. The test did not remove the package from the installation.

In a second lab world, Container QoL delivered one Emerald Shard through Better Rolltables 14.0.0. The GM switched the merchant back to its native view, re-enabled Merchant QoL and reloaded the world with Item Piles QoL disabled. Both native windows opened and the character kept the reward. The lab’s original module configuration was restored.

### Appraiser QoL and unidentified items

With D&D 5e 6.1.2 and Item Piles 3.4.0, the player opened [Appraiser](features/appraiser.md) through Request Trade QoL. The player saw **Tarnished blade** and **Cloudy stone**. The GM declined once, then identified the blade. Enchanter listed no equipment before approval and showed **Silver Blade** afterwards.

Moving two of four unknown stones left two with the sender. The recipient kept a separate identified stone and a new stack of two unknown stones. No stacking comparison appeared. A Beaver’s Crafting 5.6.0 recipe requiring three stones showed **0 / 3** for the sender and disabled confirmation. PF2e 8.7.2 changed a pair of unidentified weapons to identified through its native method with the quantity preserved. QoL was inactive in that PF2e world.

In a second visit the GM changed the requested stack from four stones to three during review. QoL rejected the old approval, then accepted a fresh request and identified all three without moving them. The workbench showed **3 / 3** and enabled confirmation while an unrelated sword remained unidentified. A request using a merchant as the appraisal station was rejected.

With **Appraiser · Require GM approval** on, the GM declined a request for four stones. The stack stayed unidentified. Switching the setting off changed the player’s action to **Identify** in the open window. A merchant in place of the appraiser and an outdated item revision were both rejected. A valid click identified all four stones without a GM dialog. Switching approval back on required the GM to confirm the next item.

### Request Trade QoL and stations

On 2026-12-30 a GM and player tested [Composter QoL](features/composter.md) in Chromium with Foundry 14.371, D&D 5e 6.1.2, Tidy5e 15.2.0 and Item Piles 3.4.0. The unflagged character started locked. Player calls to create an item, change its quantity and price, or delete it left the inventory unchanged. Cancelling preserved the four ropes and 23 gp 8 sp. Recycling two ropes worth 3 gp each at 50% left two ropes and 26 gp 8 sp. Recycling the rest at 100% left 32 gp 8 sp.

The same session excluded a sword with an installed SC gem and restored the rope stack after the GM client vetoed payment. Changing the rate during confirmation invalidated the offer. At 0%, cancelling kept the item and confirming removed it without payment. A native D&D 5e activity consumed one of four herbs. A direct player edit to consume another was blocked. The test exercised Foundry document operations directly, without installing Quick Insert or Omnisearch.

At a D&D 5e station set to 100%, unpriced herbs showed **No price**, **0%** and **Discard without payment**. Cancelling preserved all four herbs. Confirming removed two and left the balance at 23 gp 8 sp. Selecting two priced ropes then paid 6 gp at the station’s full rate.

On Pathfinder 2e 8.7.2 with Item Piles 3.4.0, the first payout created three gold pieces in an empty wallet and left two ropes. The second raised the coin stack to nine and removed the remaining ropes. The player could use two consumables down to the last charge while direct quantity edits and deletion remained blocked. The [browser steps](browser-regressions.md#inventory-lock-and-composter) cover both currency models.

On 2026-12-29 a GM and a player opened Workbench, Enchanter and Quartermaster from [their separate panels](features/transfers-player.md#visit-a-workbench-enchanter-quartermaster-appraiser-or-composter) in D&D 5e with Item Piles 3.4.0. Each service kept the selected character. Only the GM saw **Manage**. Filtering Workbenches left Enchanters visible. Removing the selected forge from all scenes cleared the selection and hid its empty panel. Publishing it again restored the panel without reopening the directory.

With token vision off and a range of one grid space, Mira could use the forge and Rowan could use the enchanter. Switching characters reversed which tile showed **Out of reach**. Hiding the enchanter token removed it for the player while the GM could still see it. Publishing the forge with its linked token on the scene produced one entry marked **All scenes**.

The player transferred two of Mira’s four **Blue Moonstone** items to Rowan and merged them with his one matching item. The stack recorded both origins. A station recipe in Beaver’s Crafting 5.6.0 referenced a third item UUID with the same name. The shared Workbench sheet showed **3 / 3**. Confirming consumed all three stones, produced one **Moonstone Dust** for Rowan and left Mira’s two stones intact.

### Quartermaster QoL

On 2026-12-29 a GM and a player used the isolated D&D 5e lab at `http://127.0.0.1:31088/game` with Item Piles 3.4.0 and Beaver’s System Interface 2.8.2. The browser harness loaded the official Beaver’s Party Stash 1.0.1 bundle into each test client and registered a temporary stash actor. This covered its public API and movement hooks. A permanent installation and first-world initialization were outside this test.

The GM [linked two stores](features/quartermaster.md) and the [player](features/quartermaster-player.md) deposited and withdrew Moonstone and Gold from each. Revoking deposits during confirmation prevented the transfer. Removing membership hid the stash while the Vault stayed available. Both native shortcuts opened, with the original stash template preloaded from the release archive.

The GM collected Amber and Gold into Beaver’s stash and Quartz and Gold into the Vault with Scene Loot. Workbench withdrew two Ember Shards for a Beaver’s Crafting recipe. Enchanter withdrew one for a Simple Sockets slot. The crafting and enhancement confirmations remained separate. The Chromium captures use a 1540 × 980 viewport at 1×.

The D&D 5e walkthroughs used **D&D 5e 6.1.2**, **Item Piles 3.4.0** and [Item Piles for D&D 5e 1.2.0](https://github.com/fantasycalendar/FoundryVTT-ItemPilesDnD5e). Item Piles is QoL’s only direct module dependency. Its dependencies in the test world included [libWrapper 1.13.5.1](https://github.com/ruipin/fvtt-lib-wrapper) and [socketlib 1.1.3](https://github.com/farling42/foundryvtt-socketlib).

### Checking a new integration version

Record the build from the installed manifest, the game system and any dependencies. Test with separate GM and player clients before updating the [feature index](../README.md#features) and the corresponding guide.

- **Closing Time** checks an exact calendar version. Review the [calendar requirements](features/closing-time.md#calendar-modules-and-recovery) and repeat the [service checks](features/closing-time-integrations.md#reproduction-and-limits) at opening, closing and after rewinding the clock. For event calendars, edit a public event while the clock is stopped.
- **Workbench QoL** supports several active modules. Check the [tested builds and dependencies](features/workbench.md#what-players-can-use), compare the [shared recipe sheet and original windows](features/workbench-screenshots.md) and confirm a craft. Verify the selected character, ingredients, rolls and result. For modules that only open an external window, check the selected character there.

### Local 14.0.4 release check

On 2026-12-30 the release verifier checked 78 module files and 14 Companion files with Node.js 24.24.0 and npm 11.21.3. The attached manifest matched the one in `module.zip` byte for byte. All three links in the release notes target existing sections of the audit guide under the 14.0.4 tag.

GM and player clients loaded 41 distinct resources directly from the ZIP in Foundry 14.371 with D&D 5e 6.1.2, Tidy5e 15.2.0 and Item Piles 3.4.0. No module requests failed. The player could write to the character's pending Journal while the GM archive remained private. A new Composter recorded a receipt for two ropes at 50%, worth 3 gp. The GM disabled recording and the setting persisted when the log reopened. The second transaction brought the character's balance from 26 to 29 gp. The station retained one receipt and the GM archive contained both transactions. The test removed the temporary user, actors and Journals.

The [station log regression test](../tests/feature-settings.test.js) filled a station with 200 receipts. After write 201 it retained exactly entries 2 through 201. Item Piles Companion passed nine service tests and five Chromium UI tests. A fresh extraction installed the locked dependencies from the local cache, served the page, script, stylesheet and icon on 127.0.0.1:8787 and opened at 390 × 844 without horizontal overflow. This startup check did not exercise a live web purchase.

### Local 14.0.3 release check

On 2026-12-30 the module passed 273 tests with Node.js 24.24.0 and npm 11.21.3. The release verifier checked 75 module files and 14 Companion files. The attached manifest matched the one in `module.zip` byte for byte. All seven guide links in the generated notes point to the 14.0.3 tag.

GM and player clients loaded 46 distinct resources directly from the ZIP in Foundry 14.371 with D&D 5e 6.1.2, Tidy5e 15.2.0 and Item Piles 3.4.0. The isolated server kept its installed 14.0.0 manifest. The default lock blocked direct inventory edits. Cancelling preserved all four unpriced herbs. Discarding two left the wallet unchanged, then two priced ropes paid 6 gp at the same station. The clients requested no missing module files. Two unrelated icons under Foundry’s `/icons/` path returned 404. The test removed the temporary user and actors.

Item Piles Companion passed nine service tests and five Chromium UI tests. A fresh extraction of `item-piles-companion.zip` installed the locked dependencies from the local cache. The server started with the example configuration on 127.0.0.1:8787. The page, script, stylesheet and icon matched the extracted files. Chromium opened the page at 390 × 844. This startup check did not exercise a live web purchase.

### Local 14.0.2 release check

On 2026-12-29 a GM and a player loaded 40 client files directly from the 14.0.2 release ZIP in Foundry 14.371 with D&D 5e 6.1.2 and Item Piles 3.4.0. The isolated server retained its installed 14.0.0 manifest. The package verifier checked all 63 distribution files, and the standalone 14.0.2 manifest matched the copy in the ZIP byte for byte.

The GM opened the Merchant QoL and Container QoL management windows and checked that both actors retained their native Item Piles types. After the GM disconnected, the player found all four new services in Request Trade QoL, opened Quartermaster and Appraiser and repeated the [two-way inventory transfer](#transfers-between-owned-characters). The final quantities matched and the test removed all six temporary actors.

### Local 14.0.1 release check

On 2026-12-28 a GM and a player loaded the 14.0.1 client files directly from the verified release ZIP in Foundry 14.371 with D&D 5e 6.1.2 and Item Piles 3.4.0. The isolated server retained its installed 14.0.0 manifest. This check covered client behavior. The package verifier checked both copies of the 14.0.1 manifest separately.

The GM opened bank management. The player visited the teller, switched to **Bids** at the auction house, found Beaver’s Crafting at the workbench and inspected a Silver Sword with Simple Sockets at the enchanter. All four services opened their biographies. The secret paragraph appeared only in GM management. The temporary player and five test actors were removed.

### Local 14.0.0 release check

On 2026-12-23, GM and player sessions loaded the client assets directly from the release ZIP in the isolated D&D 5e 6.1.2 world with Item Piles 3.4.0. The installed server manifest stayed in place. The GM searched for `Sword [` and found **Sword [Silver]**. The reserve column displayed **Hidden** for another seller's private reserve.

The GM relisted a test lamp with a 2 gp deposit. The balance dropped from 20 gp to 18 gp. The old listing was marked claimed, one new listing was active, and no payment was pending. Both temporary actors were removed and the original auction list was restored.

### Auction and bank payments

On 2026-12-23 two Chromium sessions ran the local build in an isolated D&D 5e world with Item Piles 3.4.0. The player started with 200 gp. Bidding 65, 70 and 75 gp left 125 gp. Buying out the same listing at 90 gp left 110 gp. The player collected one item. Two concurrent requests for the last vault created one account for the player, with one charge of 10 gp.

On two other lots, the player collected a 20 gp refund after another buyer's instant purchase and a 35 gp refund after missing a 50 gp reserve. The first used **Collect currency** and the second used **Collect all**. The balance returned to 100 gp. A listing disappeared from the open browser when it expired and a subsequent offer was refused.

On the 90 gp sale the seller received 85 gp and 1 ep. The owner's balance increased by 4 gp and 1 ep at GM startup and stayed unchanged on a second load. After the GM disconnected, the player bought a 25 gp lot and collected it on the owned character. With the GM back online the player posted one item for 15 gp and paid a 5 cp deposit.

### Service biographies

On 2026-12-28 a GM and a player used Foundry 14.371 with D&D 5e 6.1.2 in the isolated lab at `http://127.0.0.1:31088/game`. The [teller and biography screenshots](features/bankers-player.md#1-visit-the-teller) are Chromium window captures at 1540 × 980 and 1×. The player opened a public story at the teller, auction house, workbench and enchanter. Updating the description refreshed each header. A secret section stayed out of the player’s preview and full story. The GM could read it in bank management.

### Service hours and feature controls

On 2026-12-22 a GM and a player used the isolated D&D 5e 6.1.2 world at `http://127.0.0.1:31176/game` with Item Piles 3.4.0, its D&D 5e companion 1.2.0, QoL 14.0.0 and Simple Calendar Reborn 2.6.1. The updated screenshots in [the feature guides](../README.md#features) are Chromium window captures from a 1600 × 1080 viewport at 1×. The calendar module's floating window was closed for the captures. The GM checked the schedule editor in both light and dark application themes.

- **Hours.** The merchant preview showed closed at 08:59, open at 09:00 and closed at 18:00. Cancel preserved world time. Saving a bank event advanced the schedule revision. Compare [the selected bank before the festival](features/transfers-player.md#10-visit-a-service-from-another-scene) with [the same bank during the festival](features/closing-time-player.md#2-check-a-selected-service-during-an-event). Editing the public series updated the selected action, bank, vault and auction house without closing the directory. A vault opened from the directory closed when the bank closed.
- **Directory.** The English and Italian QoL labels were checked at widths of 340, 440, 720 and 1080 pixels. The scope badge preceded the lock, with the reason in parentheses after the opening or closing time. Turning off Request Trade QoL closed the directory and restored standard controls while Transfers stayed enabled. Turning off pile preparation left the schedule editor available. The GM disabled and restored the four native view pickers.
- **Inventory and services.** Mira sent Rowan a rope and two rations, then retrieved a rope. Selecting Rowan for the merchant visit charged Rowan 5 gp for one Brass Lantern and left Mira’s money unchanged. The GM locked, unlocked and opened Harbor Supply Chest. Taking two of four seals left two. Opening the bank through the directory and selecting the named account opened Harbor Strongbox.
- **Loot and stock.** The GM collected the Silver Cup into Travel Satchel and split two Trade Goods between Mira and Rowan. The world and compendium draws supplied four ropes and two lanterns to Dockside Cache. Two further native draws produced two auction lots of two lanterns, each listed for one day at 5 gp. Both appeared in the player's auction browser.

### RollTable stock

In D&D 5e 6.1.2, the GM prepared a world merchant with an empty table selection, then used two **Harbor Supplies** tables with different UUIDs to prepare a loot pile. Two world draws and one compendium draw delivered four ropes and two lanterns. A native text row matched a uniquely named world item despite an accent difference. The player opened the pile from the trade directory and saw the delivered quantities. Preparing an unlinked token from its actor sheet changed only the synthetic actor.

With Better Rolltables 14.0.0 active, two draws produced four lanterns. Closing the auction delivery dialog preserved the preview. Adding it to inventory increased the house’s stock, while publishing a separate draw created one four-lantern lot at 5 GP for one day. The player saw the lot in **Browse**. The official Auctioneer ledger kept its prior entries.

### Native service views

On Foundry 14.371 with D&D 5e 6.1.2, Item Piles 3.4.0 and both official service modules enabled, a GM and a player opened the same merchant, container, pile and vault. For each type, the GM changed its world default live. The player could temporarily select a different view. The open GM window followed the default, and closing and reopening the player's window restored it. The player could neither see the four world settings nor save them. The view switches preserved actor identity, inventory, currency, Item Piles flags, ownership and prototype. Existing merchant and container interface markers were ignored. The installed compendium contained the four bank and auction house macros.

With QoL disabled, the same four actors opened in their native Item Piles windows. After re-enabling QoL, the merchant reopened with the saved Item Piles default and the other three reopened with QoL controls.

In a separate player session, a 4 gp lantern cost 5 gp after the GM set customer purchases to 125%. Selling it back at 50% returned 2 gp. The player took two seals from a stack of four. Item Piles split the two remaining seals between two characters. Double-clicking a locked scene token triggered the native rattle and left the inventory closed. After the GM unlocked it, the same double-click opened the inventory. Only the GM saw the price and lock editors.

### Other feature walkthroughs

The GM and a player activated **Locate token** with Enter and verified the map center, zoom and selection after restoring the directory. Moving a selected bank out of range disabled both player actions immediately. A published bank opened from another scene. Pressing Escape inside a filtered panel restored its list, kept keyboard focus and preserved the other panel’s search. The GM scrolled a grid of 38 owned actors. The directory fit at window widths of 340, 440 and 1020 pixels.

In the two-inventory review, Mira selected two stacks and filtered both out. **Clear selection** cleared the checks, returned focus to her filter and enabled Rowan’s side. Both inventories kept their quantities until confirmation. Mira then sent one rope and two rations to Rowan, retrieved one rope and the GM sent two more. Rowan finished with three ropes and four rations.

In the isolated D&D 5e world `qol-directory-visits`, the GM and a player right-clicked scene services and checked the actual canvas center and zoom. A distant token stayed disabled for the player, a hidden shop was absent, and the GM could locate the distant shop. The player chose Rowan Vale while controlling Mira Ashford’s token. Buying a lantern at the scene merchant took 3 gp from Rowan and placed the lantern in Rowan’s inventory. Mira kept her 11 gp.

Both clients opened a published merchant directly with their own selected source. The player visited a native vault and a QoL auction house as Rowan, then purchased a new QoL vault for 2 gp from Rowan’s funds. The vault opened with Rowan as its inventory partner. A locked container stayed closed. The standalone teller and auction house each warned when their character differed from the directory selection.

A trade invitation reached the GM with Rowan as sender, and accepting it through the directory opened the native exchange for both users. Selecting an unlinked token in a separate visit passed its synthetic actor UUID to both the merchant and the native trade prompt.

On 2026-12-19, separate GM and player clients ran the [eight feature walkthroughs](../README.md#features) in the dedicated D&D 5e 6.1.2 world `qol-feature-guides`. Item Piles 3.4.0, its D&D 5e companion 1.2.0 and QoL 14.0.0 were active together with standalone Bankers 1.2.0 and the laboratory’s standalone Auctioneer build 100.0.0.

- **Owned inventories.** A player sent one rope and two rations from Mira Ashford to Rowan Vale using the left panel, then returned one rope using the right panel. Rowan finished with one rope and four rations. The GM then sent two more ropes, bringing his stack to three. An actor owned only by the GM appeared only in the GM’s directory.
- **Active character and panel searches.** The player assigned to Mira switched to Rowan in Owned inventories. A player with only one owned character saw that character selected. The GM selected Mira in Act as. Each grid kept its own search. With 200 additional portraits supplied to the GM window for a display test, its character grid scrolled and a search found the last portrait.
- **Request Trade QoL.** From Mira’s client, the sender chose Rowan and saw the selected character in the invite. Rowan declined one request and accepted a second private request from the incoming invitation. Both clients opened the trade with their respective actors.
- **Sidebar controls.** With the default preference, only the QoL button was visible. Right-clicking Rowan’s actor on Mira’s client selected Rowan in the trade directory. On the GM client, the merchant’s QoL trade action selected Harbor Forge, and **Show To Players** opened the Item Piles recipient chooser. Turning off **Use QoL trade controls** restored both original menu actions and the standard button without a reload. Disabling **Transfers** also restored the originals.
- **Actor icons.** Native merchants, containers, piles and vaults use light blue for scene-only access and amber for all scenes, including vaults linked to a QoL bank. A bank or auction house of a QoL type uses violet or green for those same scopes. All variants share the trade panel for their family. The player's sidebar has no GM badges. Published locked containers and restricted vaults retain their access checks. [Icon table and screenshots](features/transfers.md#6-read-the-icons-in-the-actors-sidebar)
- **Scene directory.** Opening Harbor Forge, Harbor Bank, Harbor Exchange and Expedition Chest from the directory fired Item Piles’ token interaction hook and opened the corresponding window. Searching filtered the tiles. Hiding and revealing a merchant on the GM client removed and restored its tile in the player’s open directory.
- **Actions.** Both roles saw Actions first and a single source grid below. The green source stayed selected while the player changed the orange destination between an online user, a bank and an auction house. Changing the source kept the selected user. Clearing the destination offered Move items and the transfer review let the GM choose the right inventory. Attempts to open another activity from the directory during a transfer, an invitation or a service visit displayed a warning.
- **Range and sight.** Harbor Forge was in range of Mira and greyed out for Rowan. Disabling the directory distance check enabled the tile. The Arms Reach build with `canReachToken` applied a stricter token range without posting warnings during grid refreshes. With token vision active, a wall hid the forge from Rowan’s directory even though Mira could see it on the same player client. Disabling the distance check preserved that sight restriction. The GM could access the forge in each case.
- **Services across scenes.** The GM published Harbor Forge, Harbor Bank and Harbor Exchange from the Actors directory. Each appeared once alongside its linked token. From a different scene without tokens, a player opened all three interfaces. Restoring scene-only availability removed all three entries and their empty categories on the player client.
- **Standalone modules and locks.** Clicking the Old Town Bank and Old Town Exchange tiles opened the standalone modules’ windows alongside the QoL variants. Clicking the locked Dockside Cache fired Item Piles’ rattle hook and kept its inventory closed.
- **Scene Loot.** The GM changed the collection destination from Expedition Chest to Travel Satchel. Dockside Cache emptied into the satchel and Expedition Chest received no Silver Cup. The GM split the satchel between Mira and Rowan. Each received one Trade Goods, and Mira’s open inventory updated on the player client.
- **Public loot preferences.** The GM excluded First Mate before publishing Travel Satchel to chat. Mira requested a Silver Cup and Rowan passed. Their open windows both showed the public answers. The GM awarded one cup to Mira. The source lost one, Mira gained one, and Rowan’s inventory stayed unchanged. Closing the distribution left the remaining loot in the satchel.
- **Dividing a stack by hand.** Starting with five Trail Rations, the GM gave two to Mira. With three left, entering four disabled the delivery button. The GM then gave the remaining three to Rowan. Both players saw both deliveries, their inventories gained two and three respectively, and the source held zero. A separate award transferred two gold to Rowan.
- **Banker QoL.** Original and QoL banks opened separate teller and management windows. The player created Harbor Strongbox under her own account. Its bank and user links resolved to Harbor Bank and the player. A GM confiscation transferred two Customs Seal items to the bank inventory and produced a vault log entry with a quantity of `-2`. The GM also sent Harbor Signet to just the selected vault. The player opened it from the teller and saw the ring. The GM’s right-click menu offered one Confiscate action, which moved the ring to the bank and added its own log entry.
- **Auctioneer QoL.** Listings posted at the standalone Old Town Exchange and QoL Harbor Exchange appeared only in their respective houses. On the player client a bid increase from 65 to 70 gp debited 5 gp. Buying out Healing Draught debited 50 gp. Winnings showed 25 gp starting price, 50 gp buyout and 50 gp winning price. Collecting delivered the item to Rowan. The GM log showed the 60 gp opening price and both bids. The player’s QoL bids and buyouts left the standalone records empty.

## Isolated service data

On Foundry 14.371 with D&D 5e, the GM created a vault through the QoL teller. It had standard Item Piles vault access and its new account link existed only in `flags.item-piles-qol.bankVault`. QoL management listed the account. The same GM used all four compendium macros to switch Harbor Bank and Harbor Exchange to the official types and back. The private flags of all world users and actors matched their original values after each direction. Both existing vaults and all eight QoL auction records were available again after the return.

## Earlier service transition checks

The following checks describe the earlier macro revision, which moved transaction records between providers.

The GM ran all four macros from the packaged compendium on Foundry 14.371 with D&D 5e 6.1.2. Harbor Bank kept its actor ID, both vaults, their owner links, inventory quantities and logs. Harbor Exchange kept all eight auction records across the house actor and world users. The comparison covered complete records in both directions. Old Town Exchange kept its own listing. With QoL off after conversion, the official management window showed Harbor Strongbox and the official auction log showed Harbor Longsword.

A second run started Foundry with both official module directories hidden. The GM opened the QoL bank and auction house, converted them to official types, reloaded, converted them back and reopened the QoL house. With QoL also disabled the saved types and records persisted. On a separate inactive scene, converting a bank and reversing it updated its prototype, its linked token and its unlinked bank token. An independently configured merchant token on the same base actor kept its type.

With QoL disabled and official Bankers active, the GM opened the unconverted bank’s ordinary Item Piles window, accessed its character sheet and changed its type to Banker in Item Piles configuration. The official management window opened both existing vaults. Enabling QoL and running the reverse macro restored the original bank type.

## Earlier checks before the Svelte migration

On 2026-12-17 the development build ran in an isolated Foundry 14.371 world with Item Piles 3.4.0, D&D 5e 6.1.2 and its Item Piles companion 1.2.0.

- A GM opened **Move selection** from the actor sheet and moved two units from each of two stacks in one confirmation. Both inventories reflected the chosen amounts.
- With Transfers disabled, the GM collected six items from a scene pile into another pile, then distributed them to two selected characters. The preview named the two recipients and each received three items.
- Two players owned different actors. After the GM disconnected, the recipient declined a gift of four items. The sender kept all four. A second offer was accepted, leaving all four with the recipient.

The same GM inventory and scene checks passed in a second Foundry 14.371 world, with Pathfinder 2e 8.7.2, Item Piles 3.4.0 and the PF2e/SF2e companion 2.0.0. A separate drop of a two-item stack between character sheets opened the PF2e transfer dialog and moved both units through the system's own workflow.

The automated runtime tests also cover interrupted gifts with an existing receipt, changed quantities between review and confirmation, duplicate clicks and multiple tokens sharing one actor.
