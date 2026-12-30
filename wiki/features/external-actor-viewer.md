# External Actor Viewer

External links and the web app open a mobile version of the character's assigned sheet. D&D 5e has two layouts, one for the standard sheet and one for Tidy5e. Pathfinder 2e and Black Flag each have their own. The viewer uses the native sheet's content and controls, so inventory categories, equipped indicators, item details and actions follow the system. Opening the mobile version leaves the desktop assignment unchanged.

## Share a character

1. Give the player **Owner** access to a supported world character.
2. As GM, open the character sheet and choose **Copy mobile sheet link** from its header menu. Open Foundry at an address the player can reach before copying the link. If the standalone External Actor Viewer module is active, use its existing **Share actor sheet** command instead.
3. The player signs into the running world and opens the link. The link carries the actor and world IDs. It grants no permissions.

**Configure Settings → Item Piles QoL → External Actor Viewer · Mobile view** starts enabled. Switch it off to remove the viewer's adjustments. The selected character sheet and ownership stay unchanged.

## Use the sheet

The character summary sits above the active section. Choose **Inventory**, **Spells** or another native tab to focus on its contents. Choose **Overview** to show or hide the summary while keeping the same tab. Shortcuts wrap to the available width. Extra tabs and long translated names can add another row.

When the visible area shrinks while typing, the mobile view scrolls the active field into view. On Pathfinder 2e, collapsing the summary on a short screen hides the red header background so it stays clear of the search and skill text.

In Foundry, links open the interactive mobile sheet. Choose **Toggle mobile view** in a sheet header to enter or leave this layout from the tabletop. On narrow screens, **1:1** and **Fit** switch between normal size and fitting the sheet to the screen. The native controls still handle rolls, equipping gear, using items and spending resources. [Sheet Protection](sheet-protection.md) and the system's permissions still apply.

Tap an item, feature or spell name to expand its native description in place. Tap again to collapse it. The icon keeps its system action. Use the controls below the name to equip gear or prepare an eligible spell. The three-dot menu keeps the system’s other play actions. The viewer omits the manual **Display in Chat** command. The system still posts roll results as usual. On a locked inventory, **View** opens the original item and its provider tabs in read-only mode.

The [Request Trade web app](../../webapp/README.md) shows a read-only preview rendered by the signed-in player's Foundry client. Tap a section to navigate the original sheet or tap a supported item name in the preview to expand its description. The shortcut bar follows the tabs currently available, including supported sub-tabs. On an inventory tab, use **Apri scheda oggetto** for an available item and **← Personaggio** to return. Use **Ingrandisci** to zoom, **Adatta** to fit or **Aggiorna** for a fresh view. Open Foundry for actions that change a document or roll dice.

The web view sends images and navigation choices. Hidden, pending and unidentified items are excluded from the item picker. The original sheet controls what appears in the image. Custom controls that do not expose a recognized tab or item row remain visible in the preview without a shortcut.

![D&D 5e inventory and item picker on a 390-pixel phone in the Request Trade web app](../images/mobile-sheet/external-actor-viewer.png)

## Supported sheets

The [mobile controls gallery](external-actor-viewer-controls.md) shows the current layout, expanded descriptions and a locked inventory. The earlier [desktop and phone comparisons](external-actor-viewer-screenshots.md) show each layout, including the Tidy5e equipment filter, sidebar, weapon tabs and a 320 px inventory.

| System                                    | Sheet               | Native navigation                     |
| ----------------------------------------- | ------------------- | ------------------------------------- |
| D&D 5e 6.1.2                              | Standard            | Native tab strip and inventory rows   |
| D&D 5e 6.1.2                              | Tidy5e Sheet 15.2.0 | Main and sidebar tab strips           |
| Pathfinder 2e 8.7.2                       | Standard            | Legacy sheet navigation and inventory |
| Black Flag 3.0.079 (Tales of the Valiant) | Standard PC sheet   | Native tab strip and inventory rows   |

The viewer requires no additional touch module. It marks the mobile window for Swipe VTT and keeps its overlapping drawer out of the way while the viewer is open. Other systems retain their original web preview.
