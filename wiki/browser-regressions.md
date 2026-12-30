# Browser regression checks with a persistent GM

Use this checklist when bringing up the Docker lab and after changing a system or module version. The original runs used local Foundry and two Chromium sessions. The Docker and reconnection steps below are for the next lab run.

## Prepare each world

1. Use a disposable world for each system. Record the QoL build, Foundry, Item Piles, system, browser and active module versions. The reference setup used Foundry 14.371 and Item Piles 3.4.0 with the appropriate system integration. Enable **Sheet Protection**, **Restrict inventory controls** and **External Actor Viewer · Mobile view**. Keep the other protection categories enabled.
2. Keep a single GM logged in for the whole scenario. In Docker, the [headless browser helper](foundry-headless.sh) can run in a separate container with Bash, Node, Playwright and Chromium. Start it after the world is running. Use the actual service name, world ID and mounted password file. For example, from the checkout root in the browser container run the following command.

    ```sh
    bash wiki/foundry-headless.sh --url http://foundry:30000 --world qa-pf2e \
      --user "Lab GM" --password-file /run/secrets/foundry-gm
    ```

3. Use a second, isolated browser context with a **Player** account and **Owner** access to one test character. Set it as the assigned character. Check that its sheet starts locked without a saved flag and that the expected GM is active. For checks requiring GM interaction, use the test runner's GM browser in place of the unattended helper. Never log in twice as the same user.
4. Save the initial state. After every operation wait for both clients to agree. When the GM is unattended, use a fresh player login to confirm persistence and inspect the GM session log. Capture the precise action, before and after values, viewport, screenshot and any console errors. Count items across all matching stacks and check both inventories. A notification alone is insufficient.

## Character audit and station logs

1. Enable the [character audit](features/audit-log.md). Use one GM and two owners of a shared character. Check for one pending Journal with both owners. Add a second character for one player and expect a separate Journal. Neither player should see the GM archive in the directory.
2. Open **QoL station log** on a fresh Composter and verify that recording is on. Recycle two ropes worth 3 gp each at 50%. Check for one local receipt with quantity 2, payout 3 gp and the initiating player. Filter the GM archive by character and `COMPOST`. Expect one `GM_VERIFIED` row. Download LOG and check the prefix `item-piles-qol|`. Turn recording off, reopen the station and repeat the transaction. Expect the same single receipt and two archive entries. Verify that clearing the station log preserves the archive.
3. Enable native merchant and vault logging. Buy an item and deposit it into the vault. Check the original logs and the `GM_OBSERVED` actions in the audit. Repeat after disabling the character audit and reloading. The station and native logs should still work.
4. Pause the persistent GM client, leaving the world running. Attempt a blocked item deletion and money edit as a player. Check for two pending pages. Resume the GM and wait for both pages to be archived once as `PLAYER_REPORTED`. Reconnect a second time and check for duplicates.
5. Remove one character owner using Foundry’s ownership dialog. Verify that only the remaining owner can add a pending page. In a separate run, start with no GM and no pending Journal. After a blocked action, keep the same browser session and reconnect the GM. Check that the cached entry arrives once.

## Native log viewer

1. Enable merchant activity and Vault logging. With two separate logins, have a player buy an item and deposit it in the Vault. As GM, choose **Explore log** from each QoL view. Check item, user, quantity, merchant price and direction. Disable merchant logging while the viewer is open. The viewer should close.
2. Link two identically named Vaults to one Banker QoL actor. Show only user names in one Vault and only characters in the other. Use **Explore log** in the bank management header menu. Search for an item containing `[A]`, reset filters and select a single Vault. Verify that its JSON export contains only matching rows and respects the identity setting. Disable logging for that Vault. The selected filter must not silently expand to other accounts.
3. As GM, open an Auctioneer QoL house with a listing and a bid. Compare the header menu’s **Explore log** rows with the **Logs** tab. Check the original data remains unchanged after filtering and exporting.

## Inventory lock and Composter

1. As a player, try creating and deleting items directly and from an external search shortcut. Also change a stack quantity and price. Check both inventories after each attempt. The GM can unlock just this character, refresh and lock it again. Try a native consumable and spending its last use.
2. Publish a [Composter](features/composter.md) on all scenes. Give the player four ropes worth 3 gp each and a starting balance of 23 gp and 8 sp. At 50%, cancel a conversion of two ropes before confirming the same selection. Expect two remaining and 26 gp and 8 sp. Change the rate to 100% and recycle the remaining two. Expect 32 gp and 8 sp.
3. At 0%, verify the explicit warning and cancel. Confirm a second time and check that the item disappears without changing the balance. Check an equipped item, an item with an installed SC gem, a hidden item, an unidentified item, coins and a bag with contents. None should appear.
4. Change the payout rate while the confirmation is open. The old offer must leave both item and balance unchanged. Veto a currency update on the GM client during a test transaction and check that the original quantity returns. Disconnect the GM and check that the action stays disabled until reconnection.
5. On Pathfinder 2e, start with an empty wallet and four ropes worth 3 gp each. Recycle two at 50% and verify that a new stack of three gold pieces appears and only two ropes remain. Recycle the rest at 100%. Check the existing coin stack now contains nine gold pieces and no rope remains. Use a stack of two consumables twice, then check that the final use removed the stack.
6. At a 100% station, select two of four unpriced herbs. Expect **No price**, **0%** and **Discard without payment**. Cancel, then confirm. The four herbs should remain after cancellation and two should remain after confirmation, with no change in funds. Switch to a priced item and check that its payout is still 100%.

## D&D 5e 6.1.2 with Tidy5e 15.2.0

Enable stacking, confirmation, origin tracking and customization protection. Give the player 23 gp and 8 sp. Set up a finite merchant with 100 gp, a piece of chalk worth 2 gp, buy and sell multipliers of 1, and an empty Vault with free space and player access to deposit and withdraw both items and money. Perform transfers as the player. The browser checks used `game.itempiles.API.tradeItems`, `transferCurrencies` and `transferItems`. Repeat through the native windows when checking the buttons.

- **TRADE-1** Attempt to set the character's gold to 999 directly. It stays at 23. Buy the chalk, then sell it back. Character gold follows 23 → 21 → 23 and merchant gold follows 100 → 102 → 100. Only one chalk exists throughout.
- **TRADE-2** Deposit 3 gp and withdraw it. Character gold follows 23 → 20 → 23 and Vault gold follows 0 → 3 → 0. Silver stays at 8.
- **STACK-1** With SC – Simple Sockets 2.0.29 active, start with four units each of ordinary loot, a consumable and a consumable with an empty use limit. For each, deposit two and withdraw two onto the original pile. Expect character/Vault counts 4/0 → 2/2 → 4/0, one final stack, and no stock-change warning. Repeat with two units of loot and two of a consumable, moving each entire stack. Repeat without Simple Sockets after reloading the world.
- **STACK-2** Try two same-name items of different origin. Combine 4 and 1, then choose **Keep separate** for another 1. Expect stacks of 5 and 1. Check both choices with and without the socket module.
- **STACK-3** Check the merge comparison in both directions. An empty SC namespace or just `{ "gemSubtype": null }` on plain items permits merging. A real gem subtype, a configured empty socket, a fitted gem or an unknown SC flag must prevent it. Verify the original socket data remains intact.
- **STACK-4** With Simple Sockets active, unlock the same character and repeat the partial transfer for ordinary loot and a consumable. Both clients must see one pile of four and an empty Vault after each withdrawal. Relock the character before the next case.

## Native mobile sheets

Use Chromium touch emulation with the player's interactive Foundry sheet. At 320 × 568, 844 × 390, 390 × 430 and 390 × 844 check the tab bar for clipping and try **Overview** and **Inventory**. Keep Sheet Protection enabled unless a step says otherwise.

- **PF-1** On PF2e 8.7.2 add a spontaneous arcane entry with a known rank 1 spell and two available slots out of two. In **Spellcasting** the maximum must remain visible and inert. Creation, editing and removal controls must be hidden. From the player browser try updating the entry's `system.slots.slot1.max` to 5 and a nested update to 7. Both clients must still read 2. The GM can set 3. Unlock the character, restore 2 as the player and relock without reloading.
- **PF-2** Move a weapon from **Worn** to **Held 1H** and back. Consume one of two held single-use tonics. Cast the spell once. Expect one tonic and one remaining slot out of two. Roll Acrobatics, rotate with the dialog open, return to portrait and submit. Confirm a roll was posted without requiring a particular die result.
- **PF-3** In the collapsed Inventory type `Lama` in the search box. Shrink 390 × 844 to 390 × 435 while typing. The focused field, text and filter must remain visible. At 844 × 390 the search and proficiency text must sit on the paper background. Expand **Overview** and confirm the native header returns.
- **BF-1** On Black Flag 3.0.079 equip and unequip a weapon. With two first-circle slots, prepare **Shield**, cast it, confirm consumption and unprepare it. Expect one spent slot and one casting message. Open an ability check, rotate to 844 × 390 and back, then roll with advantage.
- **BF-2** On **Main**, focus temporary HP, type 3 and reduce 390 × 844 to 390 × 420 before leaving the field. Its full bounds must fit the viewport, with focus and text preserved. Press Enter, leave the field and restore the height. Temporary HP must be 3.

## Web app and Docker follow-up

- **WEB-1** Run `npm run test:ui` in [webapp](../webapp/README.md) for the browser checks with simulated responses. The mobile cases run with a 390 × 844 viewport and the Chromium touch profiles Pixel 7 (412 × 839) and iPhone 13 (390 × 664). Navigate Sheet → Market → Sheet, open the bag, search for `Anello`, reduce the height to 453 or 359 respectively and verify focus, text and horizontal fit. Check the expandable description and the return from an item to the character. Buy at 320 × 568 and sell in landscape. The confirmation must fit and quote 14 gp for two items at 7 gp. The profiles simulate screen sizes and touch input. They do not test Safari or an operating system keyboard.
- **DOCKER-1** Repeat the trade through the web app with a real world, an **All Scenes** merchant and the persistent GM. Sign the player out of the direct Foundry session first. Confirm the character and merchant balances after a fresh login. Restart the GM browser between transactions, wait for the same GM to become active again and repeat a partial withdrawal. Check that the two units arrive exactly once.
- Restore the initial settings and remove only the test records created for this run. Record any skipped scenario separately from the passed cases.
