# Mastercrafted

Mastercrafted 7.0.5 requires Ripper System Abstraction. The [module manifest](https://r2.foundryvtt.com/packages-public/mastercrafted/module-7.0.5.json) defines a recipe [page type](https://foundryvtt.com/article/module-sub-types/) called `mastercrafted.mastercrafted`. Recipe books live in world journals. Access follows the visiting user’s permissions on the book and the page. The selected character supplies the crafting context.

List pages with at least Observer access on both documents. The workbench reads ingredient and product groups from the journal page. A side is shown only when every component on that side is explicitly visible. The first public product supplies the card image. Otherwise the book icon keeps a hidden product’s image private. Journal updates refresh the list.

**Craft** shows the shared workbench layout. Ripper System Abstraction supplies the ordered check labels and DCs. The recipe model supplies duration and maximum crafts.

**Confirm craft** uses the recipe model returned by `RecipeBookApplication.prototype.toRecipe(page)`. It calls `craft` with the selected character, inventory, native ingredient selections and product ID. Mastercrafted prompts for the batch, checks eligibility, rolls and applies the outcome. The adapter does not render a journal page or instantiate a book. The model methods were verified on 7.0.5 and are outside the documented macro API. If the methods are missing, components are hidden or a choice is ambiguous, use **Open in Mastercrafted**.

With `workbenchStackIngredientsByName` on, `maxCraftable` and `craft` can read an in-memory inventory view for fixed ordinary ingredients. It supplies the total and the recipe's source reference for multiple exact-name stacks or a single stack with another origin. Each explicit quantity reduction or deletion from the module is translated into a Foundry batch against the original item IDs after checking ownership, revisions and stock. A roll or outcome notification alone never spends anything. No actor, recipe or item receives a replacement UUID. Ambiguous groups, inputs that are also outputs, tags and resources use the native inventory.

A single mixed stack also needs the inventory view when its document already matches the recipe. A partial debit spends matching lots across the pool before substitutes. For example, if the operator chose the incoming two units and the recipe needs three from the existing five, the remainder keeps two incoming units followed by two existing units.

**Open in Mastercrafted** rechecks the page UUID and opens [the native recipe manager](https://wiki.theripper93.com/premium/mastercrafted) with the selected actor and the recipe name as a search filter. The adapter selects the directory entry matching both book and page IDs when available. If the interface changes or the entry is missing, use the book name to identify the right match. The player confirms quantities and rolls in the native interface.

On 7.0.5 the model call returns before the quantity prompt closes. For a shared-sheet attempt the adapter listens for `mastercraftedCrafted` on the same recipe instance and actor. The module has no dedicated failure hook. The adapter recognizes an explicit cancel action or a new localized failure notification during the matching confirmation dialog. Missing or ambiguous evidence leaves the result unconfirmed. Verify this behavior after module updates.

With **Enable Cauldron** and the station’s experiment option active, **Open in Mastercrafted** launches `API.CauldronApp` for the character. The 7.0.5 API exposes the window but no separate mixture submission method. Selection, consumption and discovery stay in Mastercrafted.

**Deposit** links a visible page to a station that accepts deposits. The active GM checks the caller’s access to the book and page. The forge stores only the module ID and page UUID. Linked pages appear under **At this station** for visitors with access. A GM can choose **Unlink**. Both operations preserve native permissions, recipe data and character inventory.

The hide option covers the Items sidebar and recognized actor header controls. A player test on Foundry 14.371 with Mastercrafted 7.0.5 and Ripper System Abstraction 1.1.2 verified that a restricted page stayed hidden and the player could link a visible page.
