# Enchanter QoL for GMs

An **Enchanter QoL** pile (`enchanter-qol`) lets visitors improve equipment they already own. A single sword can have sockets managed by different modules. Each module reads and changes only its own enhancements. The [Workbench](workbench.md) can stay disabled.

## Set up an enchanter

1. Enable Item Piles, its system integration, QoL and the enhancement modules you use. Enable their required dependencies.
2. In **Configure Settings → Item Piles QoL**, leave **Enable Enchanter QoL** on. Reload after changing this switch. Each active integration has its own world switch. The switch controls availability in Enchanter and leaves the original module’s interface and permissions intact.
3. In the actor’s Item Piles configuration, choose **Enchanter QoL**. Add a short note under **Enchanter instructions**.
4. Open **Manage** at the station. Review the installed versions and availability, check the services to offer and choose **Save modules**. New stations offer all enabled compatible modules. Saving an empty selection disables all services here. The station keeps its selection across world setting changes.
5. Place a token on the scene or [publish the station on all scenes](transfers.md). [Closing Time](closing-time.md) can restrict visits. To change the note or interaction distance, use **Manage → Configure pile**.

![Station settings with one entry for Beaver’s Imbued Gear and its dependencies](../images/screenshots/enchanter-gm.png)

## Module support

The reference versions below identify the integrations to recheck after updates. The station checks active modules, declared game systems, dependency versions and the API methods required for direct actions. A change to a module’s sheets or API can require an adapter update.

| Module                                                                                                 | Reference         | What visitors can do                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------ | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Beaver’s Imbued Gear](https://github.com/AngryBeaver/beavers-imbued-gear/releases/tag/v1.6.1)         | 1.6.1 · D&D 5e    | Choose an empty socket and a compatible essence. **Imbue** uses one essence directly without a recipe or roll. **Open sheet** leads to the item’s sockets. **Crafting** opens the character’s native recipe picker for other operations. |
| [SC – Simple Sockets](https://github.com/Shattered-Codex/sc-simple-sockets/releases/tag/v2.0.29)       | 2.0.29 · D&D 5e   | Insert and remove gems. Users with permission can also add a socket. Simple Sockets handles checks, breakage, consumption and effects. The item sheet has its other controls.                                                            |
| [GM Tools: Upgradable Runic Items](https://github.com/ElemorSeru/gm-runic-items)                       | 1.4.0 · D&D 5e    | Inspect occupied power slots. Open **Details** for the Runeforge controls allowed by the module.                                                                                                                                         |
| [Upgradable Item Slots](https://github.com/ElemorSeru/upgradable-items)                                | 1.3.1 · legacy    | The manifest targets Foundry 12 and D&D 5e 4.3.0–4.999. The level, cluster summary and sheet shortcut stay unavailable on D&D 5e 6. No Foundry 14 validation.                                                                            |
| [SC – Ascendant Items](https://wiki.shattered-codex.com/modules/sc-ascendant-items)                    | D&D 5e · untested | Reads the active level when available and opens the item sheet. Progression and level changes stay in Ascendant Items. The premium module was unavailable for a live test.                                                               |
| [N PF2e Rune Display](https://github.com/N-FVTT-mod/n-pf2e-rune-display)                               | 1.0.0 · PF2e      | Read property runes and open the item sheet for details. This is a display integration.                                                                                                                                                  |
| [PF2e Runesmith Assistant](https://github.com/ChasarooniZ/pf2e-runesmith-assistant/releases/tag/1.5.4) | 1.5.4 · PF2e      | Open the native **Etch or trace** or **Invoke runes** dialog with the selected character’s token. Select the target inside the module. Requires socketlib.                                                                               |

### Beaver’s dependencies

**Beaver’s Crafting** is a dependency of Imbued Gear. One Enchanter switch covers the integration and its **Crafting** shortcut. The separate Workbench setting for Crafting only affects the forge.

Imbued Gear 1.6.1 requires [Beaver’s Looting 2.4.0](https://github.com/AngryBeaver/beavers-looting/releases/tag/v2.4.0), which requires Crafting 5.5.0 or later. The D&D 5e 6.1.2 lab used [Crafting 5.6.0](https://github.com/AngryBeaver/beavers-crafting/releases/tag/v5.6.0) and [System Interface 2.8.2](https://github.com/AngryBeaver/beavers-system-interface/releases/tag/v2.8.2). Installing Crafting alone adds no Enchanter service. A station does not automatically grant the forge requirements of a Beaver recipe.

## Verify the setup

Give a test character a weapon with an empty socket and a compatible essence or gem. Open the station as its owner and follow the [player guide](enchanter-player.md). Check that cancelling leaves the inventory intact, then confirm and check the same weapon and the quantity spent. Disable one module under **Manage** and check that the other cards remain usable. Use a test world when changing the module versions.
