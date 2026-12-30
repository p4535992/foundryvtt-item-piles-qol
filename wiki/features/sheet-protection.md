# Sheet Protection

A GM can lock individual characters during play. Owners keep their Foundry permissions. The lock applies to every player who opens that character, including its owner. GMs and Assistant GMs can still make changes.

## Lock a character

1. Open **Configure Settings → Item Piles QoL** and check **Sheet Protection**. It starts enabled. An explicitly saved world setting still applies.
2. Select the categories to protect for all locked characters. They start enabled.
3. Supported characters without a saved choice start locked, including existing characters. Click **Unlock sheet for players** in the header to grant an exception. Click **Lock sheet for players** to protect the character again. The system’s edit mode switch is a separate control.

On Tidy5e, use the padlock beside the three dots at the top right. Hover over the icon to see the next action.

| GM before locking                                                                                       | GM after locking                                                                                      |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [![Lock sheet for players](../images/lock-sheet/gm-unlocked.png)](../images/lock-sheet/gm-unlocked.png) | [![Unlock sheet for players](../images/lock-sheet/gm-locked.png)](../images/lock-sheet/gm-locked.png) |

Players see a lock indicator in the same position. Only a GM can use it to unlock the sheet.

![Player sees the Sheet locked by the GM indicator on Thalia’s sheet](../images/lock-sheet/player-locked.png)

The lock is saved on the world actor. Unlinked tokens follow their base character. Item Piles, party stashes, NPCs and compendium entries are excluded. Turning the feature off suspends all saved locks. Turning it back on restores them.

| Setting                          | What the lock covers                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Protect ability scores           | Ability scores and supported attribute boosts                                                                                   |
| Protect skills and proficiencies | Training, ranks and proficiencies                                                                                               |
| Protect character level          | Level fields, class progression and class creation or removal                                                                   |
| Protect experience               | Experience points                                                                                                               |
| Protect currency                 | Direct changes to balances or embedded coin items                                                                               |
| Protect maximum HP               | Maximum HP fields and overrides                                                                                                 |
| Lock sheet edit mode             | The switch into edit mode on sheets that provide it                                                                             |
| Restrict inventory controls      | Direct item creation, deletion, stack quantity, price, name and type changes, plus sheet drops from world items and compendiums |

To allow a field that the system shows only in edit mode, disable both **Lock sheet edit mode** and the relevant category. A system or another module may still impose its own restrictions.

On **Pathfinder 2e**, **Restrict inventory controls** also locks spellcasting entry creation, editing and removal. Players can read the maximum slots for each rank, spend or recover slots and prepare spells. The GM can still change the maximum. To let the player change the configuration, unlock the character or turn off this category.

## Playing with a lock

A locked character shows a lock indicator in the header. Players can roll, spend spell slots and charges, use ordinary consumables, equip gear, prepare eligible spells and change current or temporary HP. Ask a GM to make a protected change or unlock the character. A blocked update is cancelled as a whole, including any other fields submitted with it.

Use Item Piles for purchases and transfers. To remove an item, visit a [Composter](composter.md#recycle-an-item). The active GM verifies the request and applies the inventory and currency changes.

Search shortcuts such as Quick Insert or Omnisearch may still appear. The checks run on the character and its embedded items, regardless of which window initiated the normal Foundry write. The lock is a client-side play aid. It leaves Foundry ownership unchanged and cannot veto writes that a separate module performs as a GM or outside the standard hooks. A provider that writes extra items directly as a player may need GM intervention.

## Supported sheets

The following versions were checked on Foundry VTT 14.371 with Item Piles 3.4.0. Sheet Protection checks the active system and the sheet selected for each character. It does not pin these versions.

| System                                    | Sheet                           | Money               |
| ----------------------------------------- | ------------------------------- | ------------------- |
| D&D 5e 6.1.2                              | Standard character sheet        | Actor currency      |
| D&D 5e 6.1.2                              | Tidy5e Sheet 15.2.0 when active | Actor currency      |
| Pathfinder 2e 8.7.2                       | Standard character sheet        | Coin treasure items |
| Tales of the Valiant / Black Flag 3.0.079 | Standard PC sheet               | Currency items      |

The feature works independently of Lawful Sheets and Lock The Sheets! It leaves other modules’ settings unchanged. Other sheets on a supported system can still encounter the document checks on a locked character, even if they have no lock button.

### Viewing items with inventory restrictions

The three-dot menu on D&D 5e and Tidy5e keeps **View** and play actions such as equipping, preparing and adding favorites. Editing, duplicating and deleting items are hidden. The original item window remains available for reading and switching tabs. SC – Simple Sockets displays its own gems and empty slots. Use an [Enchanter](enchanter.md) station for insertion and removal when the GM offers these services. Turning off **Restrict inventory controls** restores the regular item window.

The [mobile sheet](external-actor-viewer-controls.md) uses the same restrictions. Open the three-dot menu and select **View** to inspect the weapon or its sockets.

| Player menu                                                                                                                                       | Read-only weapon                                                                                                                                | SC – Simple Sockets                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [![Tidy5e inventory menu with View and play actions](../images/lock-sheet/tidy-inventory-menu.png)](../images/lock-sheet/tidy-inventory-menu.png) | [![Weapon description with edit controls hidden](../images/lock-sheet/tidy-weapon-readonly.png)](../images/lock-sheet/tidy-weapon-readonly.png) | [![One ruby and one empty socket](../images/lock-sheet/tidy-sockets.png)](../images/lock-sheet/tidy-sockets.png) |

## Scope

This is a client-side editing aid. [Foundry runs document pre-update hooks on the initiating client](https://foundryvtt.com/api/v14/functions/hookEvents.preUpdateDocument.html). The lock does not add a server permission or replace ownership. Inventory controls cover the supported character sheets. Individual item editors and third-party workflows may have additional controls. Disabling or uninstalling Item Piles QoL leaves the character’s data and ownership usable.
