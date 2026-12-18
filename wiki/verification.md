# Verification

## Svelte migration

Run `npm run check` from a checkout. The production bundle test uses jsdom and simulated Foundry services. It checks startup order, settings updates, inventory filtering, quantities, duplicate submissions, changes of pile, cancellation, and component disposal. The runtime suite also covers permission changes, recovery after a lost commit, and linked token inventories.

## Checks in a Foundry world

1. Enable Item Piles, its system integration and QoL. Open the settings window twice, toggle debug logging, close it and reopen it. Verify the setting persists on the current client.
2. With a GM connected, move partial stacks between owned actors. Apply and clear a name filter, change the destination, cancel once and then confirm. Verify both inventories.
3. Enable Scene Loot and reload. Switch destinations, inspect the removal and currency warnings, and try collecting and splitting with several tokens linked to the same actor.
4. Verify native sheet handling on PF2e and test accepted, declined and interrupted gifts between two player clients with and without a connected GM. Check that recovery does not credit a stack twice.
5. Switch between English and Italian and repeat a review. Check labels, keyboard navigation and closing without confirmation.

## Earlier checks before the Svelte migration

On 2026-12-17 the development build ran in an isolated Foundry 14.371 world with Item Piles 3.4.0, D&D 5e 6.1.2 and its Item Piles companion 1.2.0.

- A GM opened **Move selection** from the actor sheet and moved two units from each of two stacks in one confirmation. Both inventories reflected the chosen amounts.
- With Transfers disabled, the GM collected six items from a scene pile into another pile, then distributed them to two selected characters. The preview named the two recipients and each received three items.
- Two players owned different actors. After the GM disconnected, the recipient declined a gift of four items. The sender kept all four. A second offer was accepted, leaving all four with the recipient.

The same GM inventory and scene checks passed in a second Foundry 14.371 world, with Pathfinder 2e 8.7.2, Item Piles 3.4.0 and the PF2e/SF2e companion 2.0.0. A separate drop of a two-item stack between character sheets opened the PF2e transfer dialog and moved both units through the system's own workflow.

The automated runtime tests also cover interrupted gifts with an existing receipt, changed quantities between review and confirmation, duplicate clicks and multiple tokens sharing one actor.
