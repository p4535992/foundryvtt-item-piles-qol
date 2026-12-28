# Beaver’s Crafting

[Beaver’s Crafting](https://foundryvtt.com/packages/beavers-crafting) requires [Beaver’s System Interface](https://github.com/AngryBeaver/beavers-system-interface#supported-systems). Its D&D 5e adapter is built into System Interface 2.8.2. The old separate `bsa-dnd5e` is unnecessary for that release. The crafting module also supports other systems. On D&D 5e the GM gets a shortcut to the visible **D&D 2024 Tool Recipes** pack. [Artificer’s Crafting](https://foundryvtt.com/packages/beavers-artificer-crafting) is optional.

Read an embedded recipe via `recipeOf` and display its native requirements and costs. Station items must be ordinary recipes available in the crafting window. A blueprint on a station never grants knowledge. The adapter also checks `tokenActions` for immediately available actions on the clicked token. After confirmation the [native API](https://github.com/AngryBeaver/beavers-crafting/blob/main/macros.md) receives the crafter and recipe UUIDs, plus the token UUID for a token action. The module chooses how to handle checks, costs and results.

When both inventories contain the recipe, show a single card and use the character’s copy. Match Beaver’s learning rule by comparing document sources and falling back to names if a source is missing. A visible station copy can be used after the personal item is gone. Only ordinary inventory recipes can be deposited. The failure warning describes the module’s ingredient policy. Beaver handles each roll and the fate of each ingredient.

With grouping enabled, the shared sheet pools exact-name ingredient stacks and keeps tool requirements separate. Beaver’s System Interface handles real stack changes through the native recipe UUID. On D&D 5e a failed check can already have spent the required amount before the player continues. Workbench reports the ledger without applying a second debit.

The full window uses the crafting button on the actor tab. The hide option covers that button. Custom sheets must provide the tab for this shortcut to work.

On 5.6.0 the adapter reads the native crafting status, check log and completed item movements for this actor. A failed check can leave a job running. **Continue crafting** uses `craftingsOf` and `rollCheck` for one running job with the matching actor and recipe UUID. It rechecks the job ID and number of checks before rolling. Several matching jobs require the native window. This release offers no public free-form mixing API.
