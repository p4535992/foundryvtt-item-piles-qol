# Craft at a workbench

1. Open a forge token or choose **Use workbench** under **Workbenches** in the trade directory.
2. Check **Craft as**. Choose a character you own. Move that character within reach for a local visit.
3. Browse **All recipes**. Recipes associated with this forge appear first. Choose **At this station** to see just those entries. Search by recipe, ingredient, tool, product, module or book and narrow the results with **All statuses**.
4. To browse just one module, select it under **Recipe books**. The number beside each module counts the recipes you can see there. Search within the book or choose **At this station**. **Back** restores your previous search and the choice of books.
5. Check the module and book, especially when two entries have the same title. Choose **Craft** to open the [shared recipe sheet](workbench-screenshots.md). Read materials in the top left panel and tools below it. An empty tools panel means the recipe lists no visible tools. On the right, check the quantity produced per craft, the duration and each required roll. The defaults are **0 s** and **DC 0** when the module supplies no value. Where available, **3 / 1** means you have three and need one. The module checks the exact requirements.
6. Choose **Confirm craft** when available, or **Open in** followed by the module name for its own controls. For a fixed Mastercrafted recipe, **Max. crafts** shows the available batch size. **Confirm craft** goes straight to the module’s quantity prompt. In Crafting Table, check how many hours the next confirmation will add. Once the work is complete, confirm again for the final roll. If the button is disabled, open the module to check requirements or select alternatives. **Open in** returns the forge to your book and search. **Back** returns there without starting a craft.

The GM can choose the original workflow for the world. In that mode **Craft** goes straight to the module, with a separate confirmation for Beaver’s Crafting. The crafting module sets the time for each recipe. The four hours shown for Ember tonic in Crafting Table are specific to that recipe.

**Craftable** means the module reports that you can start. **Check requirements** means it needs more information. A missing material or tool takes priority over that reminder. **In progress** appears when the module reports work already underway. For **Requires module** or books marked **Browse in module**, use the button next to the book’s title. Use **Refresh** after your recipes or supplies change.

For simple Fabricate recipes, [**Currency cost**](workbench-screenshots.md#currency-costs-in-fabricate) shows the price and whether you can pay. **Insufficient funds** blocks confirmation. If you see **Currency unavailable**, ask the GM to check the currency setup. Fabricate handles payment. Coins never enter a material withdrawal.

## Read the outcome

After **Confirm craft**, check the [outcome panel](workbench-screenshots.md#crafting-outcomes). It can show checks, the margin above or below the target, items consumed and items produced. One missed check can still leave a craft in progress. The **Result** panel always describes the recipe. Check the outcome to see what happened on this attempt.

**Continue crafting** advances a single existing Beaver’s Crafting job. For multiple jobs using the same recipe, use **Open in Beaver’s Crafting** to choose one. **Try again** starts a fresh attempt and can spend materials again. If the result is unclear or awaiting a GM, check chat and the original module first.

## Experiment with materials

When enabled, choose **Experiment** above **Recipe books**. If several systems are available, choose one from the menu. Switching systems clears your mixture.

1. In [Fabricate Alchemy](workbench-screenshots.md#experiments), search your character’s materials. Click a component or drag it to the mixture. Use **+** and **−** to adjust the amount. The left column shows what remains available.
2. Choose **Experiment** to review your selection. **Cancel** returns to editing. **Confirm experiment** submits it. A combination that matches no recipe can still use up ingredients.
3. Check the outcome. A newly revealed recipe may appear here. **Open in Fabricate** opens Alchemy for this character. Prepare the mixture again if you switch to the module before confirming.

For Mastercrafted, choose **Open in Mastercrafted** to select ingredients in the Cauldron. In the original workflow all experiments use the module’s own controls.

## Preview an item

Select the icon of a material, tool or result to open a [read-only preview](workbench-screenshots.md#preview-an-item). You can inspect a result before you own it. Press **Esc**, click outside the panel or use its close button to return to the recipe. Opening a preview never spends materials or starts a craft.

The panel shows the name, icon and any public description the forge can read. For identified items it also shows type, rarity, weight and value when available. If the source is private, missing or ambiguous, the description can be unavailable. When a recipe and its only result share a name, look for it in **Result**. The top bar keeps distinct recipe names and book details.

## Find materials

Search accepts typos, accents and words in a different order in the recipe list, material filter and experiment picker. Choosing a suggestion keeps the original recipe and module. Long recipe and experiment lists show 100 results at a time. Use **Show more** to keep browsing or search the whole list straight away.

By default, two stacks named **Silver ingot** count together even if they came from different books. **Silver ingot +1** stays separate. Your GM can [turn off grouping by name](workbench.md#stack-ingredients-by-name). If a module requires a specific source, the fraction shows how many items qualify. A note below the name shows the total you carry with that name.

The materials list reserves three rows. Scroll inside the list for longer recipes. With four or more entries, type a material name or choose **Missing** to see what the character lacks. The number counts known shortages. A choice counts as missing only when every option is short.

The first tab shows your character. Other tabs show accessible Item Piles vaults that contain matching materials. Each bank tab includes the bank and vault names. With several vaults, use the arrow menu to jump to one. The search and **Missing** filter follow you between tabs.

Each tab compares that location alone with the recipe requirement. The symbols next to vault names account for what you already carry. A check mark means that vault can cover all missing fixed materials for one craft. A half circle means it covers some. Tools, alternative ingredients and currency do not count toward the symbols.

If your GM has enabled remote withdrawals and is online, you can [collect missing materials from the shared sheet](workbench-screenshots.md#withdraw-missing-materials).

1. Select a vault. The button counts individual units for one craft, including materials hidden by your search. For example, **Withdraw 2 items** can mean two silver ingots.
2. Check the source, character and quantities. The forge uses the recipe’s item references and skips ambiguous name matches. **Still needed** lists fixed amounts that the vault cannot supply. Choose **Confirm withdrawal** or **Cancel**.
3. Check your inventory. Choose another tab if you need more, then use **Confirm craft** when ready. Withdrawing leaves the recipe untouched. The crafting module checks whether the items qualify.

Collect tools, alternative ingredients and items in containers manually. If the stock or access changes, review the proposal again. If a transfer is uncertain, check both inventories before trying again.

## Leave a recipe at the station

Each card shows **Character**, **Station**, **Character and station** or **Shared journal**. If both have the recipe, the forge uses your character’s entry. The hammer marks a station match. A shared journal follows your access to the book and page.

If the GM allows deposits, select **Deposit** on the right of an eligible recipe. Check the destination in the dialog. **Cancel** or close the dialog to leave everything unchanged.

- **Mastercrafted** uses a chain icon. **Confirm deposit** links the page to the forge. It appears under **At this station** for visitors who already have access to the book and page. The original stays in the journal. Only a GM can remove the link.
- **Inventory items** use a box icon. **Confirm deposit** moves the item from your inventory to the station. A book moves as a whole, including its other recipes and remaining uses. You may lose access. Ask the GM to return a deposited item.

Check any warnings about remaining uses and failure costs. The crafting module determines whether a roll consumes ingredients or destroys the item. A deposit by itself does not spend a use or teach a recipe to other characters.

[See the crafting windows, rolls and chat results](workbench-screenshots.md) · [GM guide and module support](workbench.md)
