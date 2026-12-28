# Crafting Table 5e

The Foundry package slug is `crafting-table-5e`. The installed module and flag namespace use `crafting-table`. Requires a D&D 5e character.

Inspect visible recipe items on the character. Compare recipe IDs with visible items on the station, then open the [player bench](https://github.com/NylramWhist/crafting-table/blob/main/scripts/public-api.mjs) with the selected actor and focus the recipe if the rendered row exists. The hide option covers the sheet and rail buttons.

**Confirm craft** uses the exported `CraftingBenchApp` from the installed module. The adapter resolves the known recipe by source UUID and recipe ID. It reads the current step with `_prepareSelectedRecipe` and dispatches the corresponding native action without showing the table. The work action adds the default hours shown in the forge. Use **Open in Crafting Table 5e** to change the hours or choose alternatives.

These application methods are version dependent and outside the public v1 API. If the selection cannot be resolved, the methods are missing, the recipe has a monetary cost or there are choices to make, use the native table.

The GM service checks the inventory again when recording work and resolving crafts. For UUID requirements, keep the table’s accepted count and use that UUID for vault withdrawals. With name grouping enabled the sheet also reports extra items with the same name. Tag requirements stay with the native engine.

For work sessions the adapter checks whether the progress changed. During a final action it listens for the table’s resolution and approval hooks for the selected actor and recipe. Some events run only on the GM client. If the player client receives no matching event, check the table or chat for the outcome.

In Crafting Table 1.13.3 a recipe created only on the character can show **Ready to start** and still be refused at the first work session. Keep the original in the world or a compendium and give the character a copy from that source. The module handles work time and the final check.
