# Item Piles QoL

Move items between character sheets in Foundry VTT 14. Drop an inventory item onto another actor’s sheet or visible token. When you own both actors, the chosen quantity moves immediately. When another player owns the destination, that player sees the item, quantity and actors and can accept or decline.

## Set up

Enable **Item Piles**, the Item Piles integration for your game system and **Item Piles QoL** in the world. For a local installation, run `npm ci` and `npm run build`, then install the resulting `dist/item-piles-qol` directory under Foundry’s `Data/modules`. [Item Piles and system integrations](https://foundryvtt.com/packages/item-piles)

## Transfer an item

- Drag an item from an actor you own. A stack opens a quantity picker. Canceling leaves both inventories intact.
- Use **Give to…** in supported inventory context menus, or **Shift + right-click** an inventory row to choose a visible actor. Token drops also work with synthetic actors.
- For a gift, keep both players connected until the transfer completes. The module prefers the online owner whose assigned character is the target. An accepted gift can complete without a GM. The recipient needs Foundry’s **Query Other Users** permission.
- If a transfer is interrupted, reconnect both players and repeat the drop from the original item onto the same actor. An accepted transfer with a recorded delivery resumes with its original quantity. Leave the source stack intact until completion.

Item Piles handles exclusions and item similarity for the active system. Drops from the world Items directory, drops within the same actor and interactions with Item Piles merchants, vaults and piles retain their usual handling.

## World settings

| Setting                       | Default | Effect                                                                                     |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `bypassConfirmForOwnedActors` | On      | Skip confirmation when moving between two actors you own.                                  |
| `askQuantityOnMove`           | On      | Choose a quantity when moving a stack. Turn off to move the full stack.                    |
| `autoMergeStacks`             | On      | Merge compatible items according to Item Piles rules. Turn off to create a separate stack. |
| `enableGmLessTransfers`       | On      | Allow gifts while the GM is offline.                                                       |
| `excludedItemTypes`           | Empty   | Add comma-separated system item type IDs to the Item Piles exclusions.                     |
| `showNotifications`           | On      | Show transfer requests and outcomes.                                                       |
| `showGiveTo`                  | On      | Enable the inventory menu action and its shortcut.                                         |

English and Italian translations are included. [Macro API](wiki/api/api.md) · [Runtime and recovery](wiki/runtime.md)

## Credits

The original Transfer Stuff module by playest, Zhell and p4535992 provided the reference workflow. The module template includes work by Derek Fredrickson and the bundled libWrapper shim credits Rui Pinheiro. [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
