# Appraiser QoL

## Set up the station

1. Enable **Appraiser QoL** in the module settings and reload the world. In the actor’s Item Piles configuration, choose **Appraiser QoL** (`appraiser-qol`). Give the station a portrait and a public description. The optional **Appraiser instructions** field appears beside its portrait.
2. Place the station on the scene or [make it available on all scenes](transfers.md#7-make-a-service-available-from-any-scene). A [Closing Time](closing-time.md) schedule can limit visits. The **Appraisers** panel in **Request Trade QoL** appears when at least one station is visible.
3. In **Configure Settings → Item Piles QoL**, leave **Appraiser · Require GM approval** on to review each request. Turn it off for immediate identification in D&D 5e and PF2e. The setting applies to all appraisers and updates open windows without a reload. Requests already under review still need a decision.
4. Give the player ownership of their character. Keep a GM connected in both modes. The GM client validates access and runs the provider. The service adds no fee or extra roll.

## Player

Choose your character and **Visit appraiser**. Search by visible name and select an item to read its masked description and stack size. The item stays in your inventory.

- **Request identification** sends the request to the GM. A declined request leaves the item unchanged.
- **Identify** reveals the whole stack immediately when the GM has enabled [direct identification](../images/screenshots/appraiser-automatic.png). You still need access to the station and ownership of the character. If the GM changes modes while you submit, check the new action before trying again.

![The player sees a tarnished blade and a cloudy stone at Alder & Co.](../images/screenshots/appraiser-player.png)

## GM review

The GM sees the caller, character, station, public label, real name and quantity. **Identify** reveals the whole stack in D&D 5e and PF2e. **Cancel** declines. QoL rechecks the owner, item revision, station and access after confirmation. A changed item needs a fresh review.

![The GM can identify the tarnished blade as Silver Blade or cancel.](../images/screenshots/appraiser-gm.png)

For Daggerheart, the GM receives the request details in both modes. **Open identification** opens the module’s GM window. Select the requested item and player there, then choose the trait and difficulty. The provider handles the roll and decides when to reveal the item. Opening the window does not mark the request successful.

## Identification rules

The identification checks work even if you disable Appraiser. They apply to GM and player visits.

- **Workbench** excludes unidentified and misidentified ingredients, tools and recipe items, including stock offered by vaults and shared stores. If a module could spend a protected item with the same name or origin, the shared sheet blocks automatic confirmation. Identify the item or move it to a different inventory. Opening a separate native application leaves its own rules in effect.
- **Enchanter** excludes unknown equipment and upgrade materials. **Workbench · Allow unidentified items** and **Enchanter · Allow unidentified items** are separate world settings. Both default to off. Enabling one may reveal details or allow consumption.
- **Item stacking** keeps unidentified items separate even if their visible names or origins match. The two settings above never grant permission to merge them.

## Module support

| Integration                                                                                         | Role                                                                                                            | Verification                                                                                                  |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| D&D 5e                                                                                              | Native identification and masked name and description. QoL substitutes a neutral portrait.                      | 6.1.2 in Foundry 14.371 with GM and player                                                                    |
| Pathfinder 2e                                                                                       | Reads unidentified and misidentified status and uses the system’s `setIdentificationStatus` method.             | 8.7.2 native method in Foundry, plus an automated adapter check. The station UI was tested on D&D 5e          |
| [Daggerheart Unidentified Items](https://foundryvtt.com/packages/dh-unidentified)                   | Reads the saved mask and opens the GM’s native `Identify.Open()` window.                                        | [0.2.0 API](https://github.com/brunocalado/dh-unidentified/blob/main/scripts/main.js) inspected, no live roll |
| [Item Piles](https://foundryvtt.com/packages/item-piles)                                            | Hosts the station. Hidden items and pending transfers stay out of appraisal.                                    | 3.4.0 in the D&D 5e lab                                                                                       |
| [SC - Item Rarity Colors](https://foundryvtt.com/packages/sc-item-rarity-colors)                    | Companion for D&D 5e styling. The station uses a neutral icon and excludes rarity, independent of sheet styles. | Package documentation only                                                                                    |
| [Gambit’s Identification Inhibitor](https://foundryvtt.com/packages/gambitsIdentificationInhibitor) | Restricts player controls on the sheet. Keep GM approval on to review requests at the station too.              | Package documentation only                                                                                    |

Additional systems that expose a negative identification flag are protected. A station without a compatible reveal method leaves the action unavailable.
