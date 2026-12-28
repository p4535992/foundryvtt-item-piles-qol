# Crafting at Emberfall Forge

These screenshots follow Mira, a test character in a Foundry 14.371 D&D 5e world. The GM enabled five crafting modules at one forge. The recipes are examples created in their own modules. The checks and chat messages come from actual play in the test world.

## Preview an item

The compact sheet shows **Silver sigil** once in **Result**. The materials list still reserves three rows. The example uses Beaver’s Crafting.

![Compact sheet with silver ingots and tools on the left and Silver sigil on the right](../images/screenshots/workbench-compact-sheet.png)

Mira selects the result icon to read its public description before creating it. The preview also shows the sigil’s type, rarity, weight and value. The material and tool icons open the same panel. Press **Esc** to close the preview.

![Read-only preview of the rare Silver sigil weighing 0.5 lb and worth 250 gp](../images/screenshots/workbench-item-preview.png)

## Currency costs in Fabricate

This Fabricate recipe costs **5 gp**. Mira has 12 gp. Fabricate reports **Sufficient funds** and the forge enables **Confirm craft**. The materials panel stays empty because the recipe requires only a payment.

![Fabricate recipe showing a separate currency cost of 5 gp and sufficient funds](../images/screenshots/workbench-currency-available.png)

With 2 gp left on the same character, the sheet updates to **Insufficient funds** and disables confirmation. Fabricate handles the payment when the character crafts.

![The same 5 gp recipe with insufficient funds and a disabled confirmation button](../images/screenshots/workbench-currency-insufficient.png)

## Crafting outcomes

In Beaver’s Crafting, Mira starts Silver sigil with four ingots. The module takes one immediately. **Continue crafting** rolls the next check on the existing job.

![Beaver’s Crafting job in progress with one consumed ingot and Continue crafting](../images/screenshots/workbench-beaver-continue.png)

The GM used different DCs to demonstrate both outcomes. The first attempt failed by 20. Mira still had three ingots. A new attempt succeeded by 8 and left her with two ingots and one sigil.

| Beaver’s Crafting failure                                                                        | Beaver’s Crafting success                                                                                            |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| ![Failed Arcana check and one consumed ingot](../images/screenshots/workbench-beaver-failed.png) | ![Passed check with one ingot consumed and one sigil produced](../images/screenshots/workbench-beaver-succeeded.png) |

Mastercrafted uses the same outcome panel. Cancelling its quantity prompt left all four Moonstones in the inventory. On the next attempt the check failed and Mastercrafted consumed one Moonstone. After the GM lowered the DC, the successful attempt left Mira with two Moonstones and a Runic shield.

| Mastercrafted failure                                                                                                | Mastercrafted success                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![Failed craft with a message about consumed ingredients](../images/screenshots/workbench-mastercrafted-failure.png) | ![Successful Runic shield craft](../images/screenshots/workbench-mastercrafted-success.png) |

## Experiments

The GM enables experiments for Fabricate and Mastercrafted at the same forge. Beaver’s Crafting remains available for regular recipes. The following player example uses a station offering Fabricate Alchemy alone.

![Manage with experimentation enabled for two providers](../images/screenshots/workbench-experiment-settings.png)

Mira starts with three units of Crystal dust and three Moonleaves. Using Crystal dust alone consumed one unit and matched no recipe. She now adds one of each to the mixture. The result stays hidden while she chooses.

![Fabricate Alchemy with available inventory on the left and two selected ingredients on the right](../images/screenshots/workbench-alchemy-chosen.png)

After confirmation, Fabricate creates Silver sigil and teaches Mira the recipe. **Open in Fabricate** shows it in the module’s list of known recipes.

![Successful experiment showing the new Silver sigil and recipe discovery](../images/screenshots/workbench-alchemy-found.png)

## The same workbench sheet in five modules

The earlier captures below show the original title bar. The compact sheet keeps the same material, tool and result panels.

Choose **Craft** to open the recipe in the forge. Materials and tools appear on the left and the result on the right. **3 / 1** means Mira carries three Moonstones and needs one. A quantity on its own is the amount in the recipe. The tools panel stays in the lower left even when empty. Duration and check stay on the lower right, with **0 s** and **DC 0** as defaults.

### Mastercrafted

Runic shield comes from a shared journal. Mira can make up to three shields. **Confirm craft** goes straight to the quantity prompt for the Intelligence check against DC 12. **Open in Mastercrafted** opens the full book.

![Workbench showing Moonstone on the left and Runic shield on the right](../images/screenshots/workbench-view-mastercrafted.png)

### Fabricate

Crystal buckler has a single fixed ingredient. Mira can choose **Confirm craft** at the forge.

![Workbench showing the Moonstone cost, Runic shield result and Fabricate actions](../images/screenshots/workbench-view-fabricate.png)

### Beaver’s Crafting

Silver sigil belongs to the station. The Arcana check appears below the result.

![Workbench showing Silver sigil with the Arcana check and the Beaver’s Crafting actions](../images/screenshots/workbench-view-beavers-crafting.png)

### Crafting Table 5e

Ember tonic requires Alchemist’s Supplies. The four hours come from this recipe. Each confirmation adds the indicated hour of work. Once Mira has worked four hours, the next confirmation starts the final check.

![Workbench with the required tools, Ember tonic, four hours and DC 12](../images/screenshots/workbench-view-crafting-table.png)

### Crafting Core DnD 5e

This version of Ember tonic requires a Moonstone and an Arcana check against DC 12. It is instant.

![Workbench with Moonstone, Ember tonic and an Arcana check](../images/screenshots/workbench-view-dnd5e-crafting-core.png)

## Inventory, bank and stash

This version of Silver sigil uses eight materials. The first tab shows Mira's inventory. Three rows fit at a time, and the remaining ingredients scroll independently.

![Mira's inventory with one of three silver ingots and three missing materials](../images/screenshots/workbench-materials-inventory.png)

**Missing** filters the list to materials Mira lacks. The **Harbor Bank · Strongbox** tab shows two silver ingots. The recipe needs three. Mira can withdraw those two to supplement the one she carries.

![Strongbox at Harbor Bank showing silver, ruby dust and gold leaf](../images/screenshots/workbench-materials-bank.png)

Searching for silver and switching to **Guild stash** shows a single ingot there. The tab change leaves the list height and filters in place.

![Guild stash with one matching silver ingot and space for three rows](../images/screenshots/workbench-materials-stash.png)

## Withdraw missing materials

For this example the GM enabled **Allow material withdrawals** at Emberfall Forge. Each module card lists its installed version and the features offered by its integration.

![Manage showing the withdrawal setting and five tested module versions](../images/screenshots/workbench-provider-status.png)

The test forge has two Beaver’s Crafting recipes. Mira searches for **ingot** and selects **Missing materials**. The search finds Silver sigil by its ingredient.

![Mira finds Silver sigil by entering ingot and filtering by missing materials](../images/screenshots/workbench-search-status.png)

This simpler version of Silver sigil requires three silver ingots. Mira carries one. The half circle beside **Strongbox** means it covers only part of the shortage. **Withdraw 1 item** would still leave her one short.

![Strongbox with one ingot and a partial coverage symbol](../images/screenshots/workbench-withdraw-partial.png)

The check mark beside **Guild stash** means it covers both missing ingots. This example shows source matching with [grouping by name](workbench.md#stack-ingredients-by-name) off. Only the five matching ingots count. With the default setting, the eight imitations with the exact same name also count, for a total of thirteen.

![Guild stash showing five matching ingots and the Withdraw 2 items button](../images/screenshots/workbench-withdraw.png)

Mira chooses **Withdraw 2 items** and checks the proposal. After she confirms, she has three ingots and the stash has three matching ingots left. All eight imitations remain in the stash. Crafting still needs a separate confirmation.

![Confirmation to move two silver ingots from Guild stash to Mira Ashford](../images/screenshots/workbench-confirm-withdraw.png)

## Multiple checks on one recipe

For a second test, the GM gave Runic shield a twenty-minute duration and two checks in Mastercrafted. The workbench lists Intelligence against DC 12 first, followed by Arcana against DC 15. The module handles both rolls.

![Workbench showing two ordered checks and a maximum of three crafts](../images/screenshots/workbench-ordered-checks.png)

## Find a recipe

Mira sees six recipes across five modules. **Craft** opens the shared sheet by default. **Deposit** appears separately for eligible items and journal links. The number beside a book counts its visible entries.

![Player catalog with five books and a Runic shield card offering Deposit and Craft](../images/screenshots/workbench-catalog.png)

## Deposit Runic shield

Runic shield is a page in the Armorer’s Handbook. The chain icon means that the forge will store a link. The dialog identifies the destination and explains who will be able to read it.

![Deposit confirmation for Runic shield at Emberfall Forge](../images/screenshots/workbench-journal-link.png)

After **Confirm deposit**, **At this station** shows two recipes. Runic shield still belongs to its journal. Silver sigil is an item in the station inventory. Both can be selected here.

![Station filter showing Runic shield and Silver sigil with their respective modules](../images/screenshots/workbench-at-station.png)

The GM enables deposits under **Manage → Accept recipes from characters**. To remove an existing link, the GM can select **Unlink** on the recipe card. The journal page stays in place.

![GM settings for five enabled modules with recipe deposits turned on](../images/screenshots/workbench-manage.png)

## Original module windows, rolls and chat

The examples below show what happens after **Open in** or **Confirm craft**. They come from separate attempts in the test world.

### Mastercrafted 7.0.5

Mira chooses **Open in Mastercrafted**. The forge returns to her catalog and Mastercrafted opens the matching page.

![Mastercrafted recipe book showing the Moonstone requirement and Runic shield result](../images/screenshots/workbench-mastercrafted.png)

Mastercrafted asks how many shields to make. For one shield, Mira confirms that the recipe will use one Moonstone.

![Native confirmation showing the material, output and batch size](../images/screenshots/workbench-mastercrafted-confirm.png)

This recipe calls for an Intelligence check against DC 12. Mira rolled 17 with a +3 modifier. Mastercrafted added one shield to her inventory and left her with two Moonstones.

| D&D 5e check                                                                                                                            | Chat result                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| ![Intelligence check for Mira with advantage, normal and disadvantage options](../images/screenshots/workbench-mastercrafted-check.png) | ![Total of 20 and a crafted Runic shield](../images/screenshots/workbench-mastercrafted-result.png) |

### Beaver’s Crafting 5.6.0

For Silver sigil, choose **Craft** and **Confirm craft** at the forge. Beaver’s Crafting asks D&D 5e for an Arcana check. Mira’s total of 10 fell short of DC 12. This recipe allows one attempt, so the module reports a failure.

| D&D 5e check                                                                                           | Chat result                                                                                                                  |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| ![Intelligence and Arcana check with a +3 modifier](../images/screenshots/workbench-beaver-arcana.png) | ![Beaver’s Crafting reports zero of one checks and a failed Silver sigil](../images/screenshots/workbench-beaver-result.png) |

### Fabricate 1.14.6

This simple recipe has no skill check.

**Open in Fabricate** shows the available sources and the shopping list. Here Mira owns two Moonstones.

![Fabricate shows Crystal buckler ready to craft with one of two Moonstones](../images/screenshots/workbench-fabricate.png)

### Crafting Table 5e 1.13.3

Ember tonic requires Alchemist’s Supplies and four hours of work. The duration comes from the Crafting Table recipe. Other recipes can take a different amount of time.

Choose **Open in Crafting Table 5e**, select the work time and choose **Start Crafting**. Once progress reaches 100%, **Finish Craft** opens the final check.

![Ember tonic showing time, tools, DC and the work session controls](../images/screenshots/workbench-crafting-table.png)

Mira rolled 21 against DC 12. Crafting Table reported success in chat.

| D&D 5e check                                                                                     | Chat result                                                                                         |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| ![Ember tonic crafting check with a +3 modifier](../images/screenshots/workbench-table-roll.png) | ![Crafting Table reports success for Ember tonic](../images/screenshots/workbench-table-result.png) |

If Crafting Table says the recipe exists only on the character, ask the GM for a copy sourced from a world item or compendium. This can happen even when the table says **Ready to start**.

### Crafting Core DnD 5e 0.7.3

The other Ember tonic entry has its own time and requirements. This Crafting Core recipe uses a Moonstone and calls for Arcana against DC 12. The shared sheet shows only details allowed by the recipe’s player visibility settings.

**Open in Crafting Core DnD 5e** opens the character sheet’s **Crafting** tab. The tab shows that a failed attempt would cost no materials. Choose **Attempt Craft** to roll. Mira matched the DC exactly and received one tonic.

![Mira’s crafting tab with Ember tonic selected, a ready Moonstone and the final check](../images/screenshots/workbench-crafting-core.png)

| D&D 5e check                                                                | Chat result                                                                                          |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ![Arcana with a +3 modifier](../images/screenshots/workbench-core-roll.png) | ![Final crafting check for Ember tonic against DC 12](../images/screenshots/workbench-core-chat.png) |

[Player guide](workbench-player.md) · [GM setup](workbench.md) · [Capture details](../images/screenshots/workbench-captures.json)
