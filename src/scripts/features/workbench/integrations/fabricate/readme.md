# Fabricate

Use [Fabricate’s crafting facade](https://github.com/mistersilver-uk/fabricate/blob/v1.14.6/src/bootstrap/craftingFacade.js) for the selected world actor. Ignore redacted entries and a response for a different actor. A native book on the station can mark an existing summary using the book definition for the same crafting system. The only component source passed during listing is the crafter.

Open the native crafting tab through `game.fabricate.api.getFabricateAppClass().show`. Versions that ignore a starting recipe can select the visible row if its control is present. The hide option targets the character’s craft shortcut.

The shared sheet reads the selected recipe through `hydrateCraftingRecipe`. Only an unredacted, available simple recipe with one fixed ingredient set and no tool or essence choices can offer **Confirm craft**. The adapter passes the selected character, source and set to `craftRecipe` with interactive prompts enabled. Use **Open in Fabricate** for other recipes or to choose sources.

If a visible ingredient omits its item UUID, use its component ID in the selected system. With grouping enabled, a missing ID can fall back to a unique exact name in that same system. The native recipe and ingredient set IDs still go to Fabricate. Its inventory service handles split stacks and consumption.

Currency entries appear under **Currency cost**. The adapter reads Fabricate’s affordability flag because the ingredient count can be zero even when the character can pay. A currency issue or insufficient funds blocks confirmation. Fabricate handles payment. Workbench never includes currency in a vault withdrawal.

**Experiment** uses `listAlchemyForActor` for the selected character and each available system. Only owned components enter the shared mixture. After explicit confirmation, `submitAlchemyAttempt` receives the system, the character as the sole source and one component ID per selected unit. The outcome shows a discovery when a single additional recipe becomes visible after a resolved attempt. **Open in Fabricate** opens the Alchemy tab. Discovery, consumption on failure and recipe matching follow the system’s settings.

The workbench reads each physical recipe book’s use limit, exhaustion behavior and learning policy from its definition. It reads the instance counter from `recipeItemUsage.timesUsed`. Depositing a book moves the whole Item through Item Piles, including its flags. Fabricate controls recipe access after the move. A visible summary by itself has no transfer action.
