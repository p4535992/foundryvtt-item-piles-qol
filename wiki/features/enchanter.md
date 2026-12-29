# Enchanter QoL for GMs

An **Enchanter QoL** pile (`enchanter-qol`) lets visitors improve equipment they already own. A single sword can have sockets managed by different modules. Each module reads and changes only its own enhancements. The [Workbench](workbench.md) can stay disabled.

[Identification rules](appraiser.md#identification-rules) exclude unknown equipment and upgrade materials by default. A GM can change **Enchanter · Allow unidentified items** independently of the Workbench.

## Set up an enchanter

1. Enable Item Piles, its system integration, QoL and the enhancement modules you use. Enable their required dependencies.
2. In **Configure Settings → Item Piles QoL**, leave **Enable Enchanter QoL** on. Reload after changing this switch. Each active integration has its own world switch. The switch controls availability in Enchanter and leaves the original module’s interface and permissions intact.
3. In the actor’s Item Piles configuration, choose **Enchanter QoL**. Add a short note under **Enchanter instructions**.
4. Open **Manage** at the station. Review the installed versions and availability, check the services to offer and choose **Save modules**. New stations offer all enabled compatible modules. Saving an empty selection disables all services here. The station keeps its selection across world setting changes.
5. Place a token on the scene or [publish the station on all scenes](transfers.md). [Closing Time](closing-time.md) can restrict visits. To change the note or interaction distance, use **Manage → Configure pile**.

Use **Main Settings → Edit Description** in the pile configuration to introduce the enchanter. Visitors see the actor’s portrait, name and a short preview. The book button opens the full public text under **Biography**. **Enchanter instructions** remain visible separately.

![Station settings with one entry for Beaver’s Imbued Gear and its dependencies](../images/screenshots/enchanter-gm.png)

## Choose the services at each station

The GM can exclude [banks and individual Vaults](bankers.md#2-manage-customer-vaults) from the material tabs. **Offer materials to Workbench and Enchanter** starts on. Each enchanter still needs **Withdraw one** enabled for the relevant module.

Under **Manage**, select the modules and the actions each one offers. For example, a jeweler might allow insertion and extraction, while another station only repairs gems. **Open sheet** and **Crafting** control the shortcuts in this window. A module window opened by any other route keeps its own rules. Changing station settings refreshes open visits.

| Setting                    | Default   | Effect                                                                                                                                                                                             |
| -------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Withdraw one**           | Off       | Show named tabs for matching materials in accessible vaults and bank accounts. Allow one confirmed withdrawal at a time through Item Piles. A second confirmation is required to enhance the item. |
| **Repair gem**             | Off       | Expose broken gems in the character’s equipment list. The Simple Sockets repair API is free and has no check. Leave this off if repairs require payment or a native recipe.                        |
| **Mark as a Beaver forge** | Unchanged | Set the Imbued Gear forge flag on this actor when you change the checkbox. Beaver can also recognize a forge by name. Its own proximity checks still apply.                                        |
| Other listed actions       | On        | Offer the operation only when the module and user permissions allow it. Turn off **Imbue** to require the native recipe workflow at this station.                                                  |

For shared characters the active GM coordinates direct actions. Players need the Foundry permission to query users. With no GM online, a sole active owner can still enhance local equipment. Vault transfers require an active GM. Native dialogs and actions outside Enchanter remain under the external module’s control.

The [Quartermaster](quartermaster.md#other-features) can offer Beaver’s Party Stash to members when **Withdraw one** is enabled. Beaver moves the selected material to the character. The player then chooses whether to enhance the item.

## Module support

The reference versions below identify the integrations to recheck after updates. The station checks active modules, declared game systems, dependency versions and the API methods required for direct actions. A change to a module’s sheets or API can require an adapter update.

| Module                                                                                                 | Reference         | What visitors can do                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Beaver’s Imbued Gear](https://github.com/AngryBeaver/beavers-imbued-gear/releases/tag/v1.6.1)         | 1.6.1 · D&D 5e    | Choose an empty socket and a compatible essence or magical trophy. **Imbue** uses one item directly without a recipe or roll. **Open sheet** leads to the item’s sockets. **Crafting** opens the character’s native recipe picker for other operations. |
| [SC – Simple Sockets](https://github.com/Shattered-Codex/sc-simple-sockets/releases/tag/v2.0.29)       | 2.0.29 · D&D 5e   | Inspect sockets, insert and remove gems, and optionally repair a broken gem. Users with permission can also add a socket. Simple Sockets handles checks, breakage, consumption and effects. The item sheet has its other controls.                      |
| [GM Tools: Upgradable Runic Items](https://github.com/ElemorSeru/gm-runic-items)                       | 1.4.0 · D&D 5e    | Inspect visible power runes, their effects and the active combo. Open **Details** for the Runeforge controls allowed by the module.                                                                                                                     |
| [Upgradable Item Slots](https://github.com/ElemorSeru/upgradable-items)                                | 1.3.1 · legacy    | The manifest targets Foundry 12 and D&D 5e 4.3.0–4.999. The level, cluster summary and sheet shortcut stay unavailable on D&D 5e 6. No Foundry 14 validation.                                                                                           |
| [SC – Ascendant Items](https://wiki.shattered-codex.com/modules/sc-ascendant-items)                    | D&D 5e · untested | Reads the active level, XP and visible progress when the API exposes them. Opens the item sheet. Progression and level changes stay in Ascendant Items. The premium module was unavailable for a live test.                                             |
| [N PF2e Rune Display](https://github.com/N-FVTT-mod/n-pf2e-rune-display)                               | 1.0.0 · PF2e      | Read property runes, inspect matching rune stones from the visible system pack and open the item sheet for details. This is a display integration.                                                                                                      |
| [PF2e Runesmith Assistant](https://github.com/ChasarooniZ/pf2e-runesmith-assistant/releases/tag/1.5.4) | 1.5.4 · PF2e      | See etched and traced rune counts. Open the native **Etch or trace** or **Invoke runes** dialog with the selected character’s token. Select the target inside the module. Requires socketlib.                                                           |

### Beaver’s dependencies

**Beaver’s Crafting** is a dependency of Imbued Gear. One Enchanter switch covers the integration and its **Crafting** shortcut. The separate Workbench setting for Crafting only affects the forge.

Imbued Gear 1.6.1 requires [Beaver’s Looting 2.4.0](https://github.com/AngryBeaver/beavers-looting/releases/tag/v2.4.0), which requires Crafting 5.5.0 or later. The D&D 5e 6.1.2 lab used [Crafting 5.6.0](https://github.com/AngryBeaver/beavers-crafting/releases/tag/v5.6.0) and [System Interface 2.8.2](https://github.com/AngryBeaver/beavers-system-interface/releases/tag/v2.8.2). Installing Crafting alone adds no Enchanter service. The **Mark as a Beaver forge** option uses Imbued Gear’s own flag. Check the recognition message in the item card after saving.

## Verify the setup

After upgrading Simple Sockets or GM Tools, check the displayed DC, gem concealment, rune descriptions and combo against the native sheet. These previews use optional read helpers from the installed modules. Missing helpers can limit details. The module still performs its own final validation.

Give a test character a weapon with an empty socket and a compatible essence or gem. Open the station as its owner and follow the [player guide](enchanter-player.md). Check that cancelling leaves the inventory intact, then confirm and check the same weapon and the quantity spent. Disable one module under **Manage** and check that the other cards remain usable. Use a test world when changing the module versions.
