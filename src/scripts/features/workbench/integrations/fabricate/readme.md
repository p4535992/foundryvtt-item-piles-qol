# Fabricate

Use [Fabricate’s crafting facade](https://github.com/mistersilver-uk/fabricate/blob/v1.14.6/src/bootstrap/craftingFacade.js) for the selected world actor. Ignore redacted entries and a response for a different actor. A native book on the station can mark an existing summary using the book definition for the same crafting system. The only component source passed during listing is the crafter.

Open the native crafting tab through `game.fabricate.api.getFabricateAppClass().show`. Versions that ignore a starting recipe can select the visible row if its control is present. The hide option targets the character’s craft shortcut.

The shared sheet reads the selected recipe through `hydrateCraftingRecipe`. Only an unredacted, available simple recipe with one fixed ingredient set and no tool or essence choices can offer **Confirm craft**. The adapter passes the selected character, source and set to `craftRecipe` with interactive prompts enabled. Use **Open in Fabricate** for other recipes or to choose sources.

The workbench reads each physical recipe book’s use limit, exhaustion behavior and learning policy from its definition. It reads the instance counter from `recipeItemUsage.timesUsed`. Depositing a book moves the whole Item through Item Piles, including its flags. Fabricate controls recipe access after the move. A visible summary by itself has no transfer action.
