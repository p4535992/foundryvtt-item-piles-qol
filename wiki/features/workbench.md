# Workbench QoL for GMs

A forge is an Item Piles actor with the type **Workbench QoL** (`workbench-qol`). Visitors choose their character and see one searchable list across the station’s enabled modules. Selecting a recipe opens the shared sheet by default. We prioritize multisystem support for **Fabricate**, **Beaver’s Crafting** and **Mastercrafted**. The module you choose owns the recipe, ingredients, rolls, time and result.

[Identification rules](appraiser.md#identification-rules) exclude unknown ingredients and tools by default. A GM can change **Workbench · Allow unidentified items** independently of the Enchanter.

## Set up a forge

1. Enable Item Piles, its system integration, QoL and at least one [crafting module](#what-players-can-use) with its dependencies. **Configure Settings → Item Piles QoL → Enable Workbench QoL** (`enableWorkbench`) starts on. Reload the world after changing it.
2. In the actor’s Item Piles configuration, select **Workbench QoL**. Add **Workbench instructions** if you want to tell visitors what the station provides.
3. Open the forge and choose **Manage**. Check any number of modules and choose **Save station**. A new forge offers all compatible, enabled modules. Saving an empty selection closes every crafting method at that station. A saved selection can include a module you plan to install later.
4. Use **Station inventory** to open the actor sheet and add native items. For example, on D&D 5e, open **D&D 2024 Tool Recipes** under Beaver’s Crafting and drag a recipe onto the station actor. A player can review its requirements and start it with their own character.
5. Place a token on the scene or publish the actor on all scenes in the [trade directory](transfers.md). [Closing Time](closing-time.md) can restrict visits. A crafting window or project already opened in another module remains under that module’s control.

Use **Main Settings → Edit Description** in the pile configuration to tell the forge’s story. The header shows a preview next to the actor’s portrait and name. The book button opens the full public text under **Biography**. **Workbench instructions** remain visible separately.

**Manage** counts enabled and available modules at this station. Each card lists the integration’s capabilities and shows whether the installed version matches the tested build. A version warning is advisory. Individual recipes can still require the module’s own controls. Expand **Unavailable modules** to check dependencies, the game system and saved preferences. Use **Refresh** after changes to external recipes.

## Choose the crafting view

Under **Configure Settings → Item Piles QoL → Workbench · Crafting view** (`workbenchCraftView`), choose the default for everyone in the world. New worlds use the shared sheet.

- **Shared workbench sheet** shows materials above tools on the left. The result, duration and checks appear on the right. **Confirm craft** is always in the same position. It is enabled for supported steps in Beaver’s Crafting, fixed recipes in Mastercrafted and Fabricate, eligible timed Crafting Core recipes and simple work sessions or rolls in Crafting Table. **Open in** opens the selected module and returns the forge to the catalog.
- **Original module workflow** skips the shared sheet. Beaver’s Crafting still requires confirmation. Other recipe cards open the appropriate native interface.

The shared sheet only shows details the adapter can safely read. Projects, optional materials and custom choices can require the original interface. Neither view changes the recipe, its duration, the check or the result. For example, the four hours in the Crafting Table screenshot come from that module’s default recipe.

### Crafting outcomes

The [outcome panel](workbench-screenshots.md#crafting-outcomes) reports the last attempt on the shared sheet. Detail depends on the provider. Beaver’s Crafting can report individual checks and item movements. Mastercrafted can report a failed craft and whether ingredients were consumed. Other modules may report just a state. If the result is uncertain, check the module and chat before starting another craft.

### Item previews

Players can [preview a material, tool or result](workbench-screenshots.md#preview-an-item) without owning it. The forge follows the module’s item reference when available. With only a name, it looks for an exact match in the selected character’s inventory, then in visible world items and finally in visible compendium indexes. An ambiguous match stops the lookup. The preview requires Observer access for the description and omits secret sections. Grant access only to items visitors should be able to read.

## Enable experiments

Experiments start off at each station. Open **Manage**, turn on **Allow experimentation**, choose **Experiment** on the desired module cards and save. The character sees [Experiment](workbench-player.md#experiment-with-materials) beside the recipe catalog when at least one enabled system is available. You can enable several at once.

- **Fabricate 1.14.6** needs an enabled Alchemy system with an enabled recipe. The shared sheet accepts components from the selected character. Configure learning and consumption in Fabricate. The original workflow opens its Alchemy tab.
- **Mastercrafted 7.0.5** needs **Enable Cauldron** in its own settings. **Open in Mastercrafted** opens the Cauldron for the selected character. Players choose and mix the ingredients in that window.
- **Beaver’s Crafting 5.6.0** supports crafting and learning from native recipes. Its public API provides no equivalent free-form mixture action.

Workbench saves which modules can offer experiments at this station. Each provider controls discoveries, ingredients and costs. Disabling experiments here leaves the module’s own controls unchanged.

## Stack ingredients by name

**Configure Settings → Item Piles QoL → Stack ingredients on workbench by name** (`workbenchStackIngredientsByName`) starts on for the world. The shared sheet adds up visible stacks with exactly the same name within each inventory, even when they came from different compendiums. Case, accents and numbers matter. A character with two stacks of two Moonstones can supply three Moonstones for a single craft.

Turn this off when two items with the same name should stay distinct, such as genuine and imitation gems. Workbench then checks UUIDs and recorded sources first. It uses a name alone only for an unambiguous match without a conflicting source. The setting leaves each module’s own interface and matching rules unchanged.

**Confirm craft** rechecks the selected recipe in its original module. [Physical stacking](item-stacking.md) is optional. A merged stack counts once, even if its history lists several origins. For example, a character merges two Moonstones with five from a different source. Fabricate spends three, then Beaver’s Crafting spends another three. Both recipes see the same inventory and one Moonstone remains.

| Provider             | How the shared sheet checks a merged stack                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mastercrafted        | For fixed item costs, Workbench supplies the recipe reference in memory. An explicit deduction spends matching quantities across all stacks first, then other units with the exact name. The remaining units keep their original order. |
| Beaver’s Crafting    | Beaver’s System Interface checks the exact-name items against its component rules, including the item type. Beaver handles consumption.                                                                                                 |
| Fabricate            | Fabricate checks the selected system’s component and handles consumption. Version 1.14.6 still supports matching by name as a deprecated fallback. A pending recovery in Fabricate needs GM review.                                     |
| Crafting Table 5e    | Name-based ingredients can use the merged stack. UUID and tag requirements follow the table’s own rules.                                                                                                                                |
| Crafting Core DnD 5e | Legacy references can match by name. Exact definitions and base items follow Crafting Core’s checks.                                                                                                                                    |

If a module accepts fewer units, the sheet shows the accepted quantity and notes the extra same-name stock. If its name matching would count more units than the exact-name inventory, **Confirm craft** is unavailable. Use **Open in** to review the provider’s selection. For example, a module may treat “Moonstone” and “moonstone” as the same ingredient. Crafting System and Morelord Craftworks handle the entire process in their own windows.

## Storage tabs

**Offer materials to Workbench and Enchanter** starts on for Vaults and banks. The GM can exclude [a bank or an individual account](bankers.md#2-manage-customer-vaults). This also hides its material counts and cancels pending withdrawal proposals.

The [Quartermaster](quartermaster.md#other-features) can add Beaver’s Party Stash as a named source for party members. The character must still withdraw the ingredients before crafting. Existing Item Piles vaults appear once, even when linked at several stations.

The forge lists matching materials from world Item Piles vaults, including shared stashes and accounts linked to a banker. It uses the current user's access or the selected character's grant to view and withdraw items. The GM's administrative privileges alone do not add every player's vault. A bank account must belong to the current user and its bank must be available. The list excludes hidden items, vault expanders in use, pending transfers and currencies.

By default the tabs show quantities and mark vaults that cover all or part of the missing fixed materials. To let visitors retrieve materials remotely, select **Manage → Allow material withdrawals → Save station** at each forge where you want this option. It requires the shared sheet and an online GM. Enable it only where visitors should be able to withdraw items without travelling to the vault.

Each vault uses the [world’s ingredient setting](#stack-ingredients-by-name). Withdrawal proposals use matching sources first, then eligible stacks with the same name. The transfer uses the original item IDs.

The player chooses one vault and confirms a transfer to the selected character for one craft. With withdrawals enabled, the tab symbols count only transferable units. The proposal skips tools, alternative ingredients, currency, unknown or fractional amounts, containers and their contents. The crafting module still decides which items qualify and when to consume them. [See the player example](workbench-screenshots.md#withdraw-missing-materials).

## What players can use

> [!IMPORTANT]
> The versions below were [tested together at one forge](workbench-screenshots.md#original-module-windows-rolls-and-chat) in Foundry 14.371 with D&D 5e 6.1.2. Workbench checks the active modules, their dependencies, their declared game systems and their available interfaces. It does not require these exact crafting versions. After an update, check recipe visibility and a craft as a player before relying on the new version.

Beaver’s Crafting used **Beaver’s System Interface 2.8.2**, which includes its D&D 5e adapter. Mastercrafted used **Ripper System Abstraction 1.1.2**. The Crafting Core, Crafting Table and Morelord integrations require D&D 5e. Morelord also needs Morelord Core and socketlib.

| Module                                                                                                  | Build tested | What the forge opens                        | What appears in the forge                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Fabricate](../../src/scripts/features/workbench/integrations/fabricate/readme.md)                      | 1.14.6       | Crafting window for the character           | Visible recipes with system and category. A matching book on the station highlights entries the player can already see.                                     |
| [Beaver’s Crafting](../../src/scripts/features/workbench/integrations/beavers-crafting/readme.md)       | 5.6.0        | Crafting window or a confirmed native craft | Shared station recipes, character recipes and eligible actions on the clicked token. A shared recipe still requires its tools, materials and proficiencies. |
| [Mastercrafted](../../src/scripts/features/workbench/integrations/mastercrafted/readme.md)              | 7.0.5        | Recipe books for the character              | Visitors need Observer access to both book and page. Linked recipes appear under **At this station**.                                                       |
| [Crafting Core DnD 5e](../../src/scripts/features/workbench/integrations/dnd5e-crafting-core/readme.md) | 0.7.3        | Character’s crafting tab                    | Known recipes, with matches known by the station marked first.                                                                                              |
| [Crafting Table 5e](../../src/scripts/features/workbench/integrations/crafting-table-5e/readme.md)      | 1.13.3       | Player’s crafting table                     | Visible recipe items on the character, with matching station recipes marked first.                                                                          |
| [Crafting System](../../src/scripts/features/workbench/integrations/crafting-system/readme.md)          | Unverified   | Character sheet                             | Use the module’s menu there. This integration provides sheet access only.                                                                                   |
| [Morelord Craftworks](../../src/scripts/features/workbench/integrations/morelord-craftworks/readme.md)  | Unverified   | Recipe browser                              | Craftworks lists recipes for the selected crafter.                                                                                                          |

**All recipes** lists the visible recipes for the selected character and user, with station matches first. Identically named recipes retain their module and book. Each module loads independently.

**Recipe books** shows the total visible recipes per module before filtering. Select a book to search its entries inside the forge. **Back** restores the previous filters. A separate button beside the title opens the full module. Books marked **Browse in module** have no list API, so they show no count. A failed list has its own warning. A count of zero means the module returned no visible recipes.

**At this station** means the forge has a corresponding native recipe, book, journal link or token action. For modules that require a character to know a recipe, stocking the forge preserves that restriction. QoL builds the list in memory each time. It never grants knowledge, copies recipes to the character or draws ingredients from station stock.

## Accept recipe deposits

Open **Manage**, select **Accept recipes from characters** and save. This starts off for each station. A GM must be connected to process deposits. The confirmation dialog explains what the station will receive.

[See the GM controls and the player’s deposit dialog](workbench-screenshots.md#deposit-runic-shield)

For **Mastercrafted**, a deposit links the original journal page. To offer a recipe to all visitors, give those users Observer access to both its journal and page in Foundry. A GM can choose **Unlink** on the card even after disabling deposits. Removing the link leaves the original recipe and permissions intact.

For ordinary Beaver recipes, physical Fabricate books and visible Crafting Table 5e recipe items, a deposit moves the item to **Station inventory**. The item must be transferable by Item Piles. Stacks, containers, their contents, items reserved for another transfer and possible merges are excluded. Knowledge, token actions and Beaver blueprints have no deposit action.

A Fabricate book moves with all its recipes and existing counters. The character may lose access to every recipe granted by that book. Fabricate and Crafting Table 5e still require native access for each visitor. To share an ordinary Beaver recipe, place it on the forge and enable Beaver’s Crafting at that station.

The cards distinguish the character, station, both and shared journals. **Character and station** uses the character’s recipe when both inventories match. The module handles skill checks, consumable recipes, failure penalties, time and rewards. The forge never rerolls a check or restores a spent item.

## Choose who sees the shortcuts

In **Configure Settings → Item Piles QoL**, the GM sees settings for active crafting modules. **Workbench · [module]** (`workbench-<module ID>`) starts on for each module. You can enable several at once. **Manage** narrows the selection for an individual station.

Where the adapter recognizes a shortcut, two extra options are available for that module. **Hide shortcuts for players** (`workbench-hide-<module ID>`) and **Hide shortcuts for GMs** (`workbench-hide-gm-<module ID>`) both start off. Check either or both. For example, hide the player shortcut for Beaver’s Crafting while keeping it available to GMs and leaving Fabricate unchanged. Save the settings to apply them to connected clients.

QoL uses CSS to hide recognized controls for the selected roles while the integration is active. Disabling the integration restores its shortcuts and retains both preferences. Custom sheets may use different controls. Native crafting windows, macros and permissions remain available. Use the crafting module’s own permissions to enforce access.

[Player guide](workbench-player.md) · [Screenshots and rolls](workbench-screenshots.md) · [Runtime](../runtime.md#workbench-pile-type)
