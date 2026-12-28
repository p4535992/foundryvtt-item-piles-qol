# Crafting Core DnD 5e

Requires `dnd5e` and a character. Read `api.knowledge.knownRecipes` for the character and flag recipes also known by the station. A visit never teaches a recipe.

The shared sheet uses `crafting.prepareRecipeForActor` and respects the separate player visibility switches for ingredients, quantities, output, time, check and DC. Eligible timed recipes with fixed ingredients can use `crafting.requestCraft` with a GM online. The module handles the roll and job.

The GM checks the actual inventory against the learned recipe. For a fixed item reference, the sheet keeps the module’s accepted count. It shows extra same-name stock only when the GM allows players to see quantities and name grouping is on.

**Open in Crafting Core DnD 5e** opens the [character sheet tab](https://github.com/hammer-PvP/Crafting-Core-DnD-5e/blob/main/scripts/services/character-sheet-service.mjs) and selects the recipe. Use the tab for projects, flexible ingredients or signatures. The separate manager is for GMs. The hide option targets the tab link on sheets with the crafting panel.
