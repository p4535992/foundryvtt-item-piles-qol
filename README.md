# Item Piles QoL

Item Piles QoL adds optional tools for trading, loot, banking, auctions, shared inventories, crafting and equipment upgrades to Haxxer’s [Item Piles](https://github.com/fantasycalendar/FoundryVTT-ItemPiles) on **Foundry VTT 14**. The interface is available in English and Italian.

## Set up

1. In Foundry’s **Install Module** window, paste the [Item Piles QoL manifest URL](https://github.com/p4535992/foundryvtt-item-piles-qol/releases/latest/download/module.json).
2. In **Manage Modules**, enable **Item Piles 3.4.0+**, its dependencies, the [integration for your game system](https://foundryvtt.com/packages/item-piles) and **Item Piles QoL**.
3. As GM, choose your features in **Configure Settings → Item Piles QoL**. Reload when prompted.

You can host [Item Piles Companion](webapp/README.md), the optional web app for character sheets, merchants and accessible vaults published on **All Scenes**. Download `item-piles-companion.zip` from the [release assets](https://github.com/p4535992/foundryvtt-item-piles-qol/releases), extract it outside Foundry and run `npm start` in the extracted folder with Node.js 24 and npm.

## Features

| Feature                                                       | Game master                                                       | Player                                                                     | Modules integrated                                                                                             |
| ------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Transfers**<br>Move gear, trade and visit services.         | [Set trade controls](wiki/features/transfers.md)                  | [Move or give items](wiki/features/transfers-player.md)                    | [Arms Reach](https://github.com/p4535992/foundryvtt-arms-reach)                                                |
| **Activity logs**<br>Review character and station history.    | [View and export logs](wiki/features/audit-log.md)                | [Pending activity](wiki/features/audit-log.md#when-the-gm-is-away)         | [Item Piles](wiki/features/audit-log.md#existing-item-piles-logs)                                              |
| **Item stacking**<br>Compare items with the same name.        | [Configure stacking](wiki/features/item-stacking.md)              | [Compare stacks](wiki/features/item-stacking.md)                           | [Item Piles and Beaver’s Party Stash](wiki/features/item-stacking.md#integrations-and-limits)                  |
| **Sheet Protection**<br>Lock selected character fields.       | [Lock a character](wiki/features/sheet-protection.md)             | [Play with a lock](wiki/features/sheet-protection.md#playing-with-a-lock)  | [D&D 5e, Tidy5e Sheet, PF2e and Black Flag](wiki/features/sheet-protection.md#supported-sheets)                |
| **External Actor Viewer**<br>Open a mobile character sheet.   | [Share a sheet](wiki/features/external-actor-viewer.md)           | [Browse the sheet](wiki/features/external-actor-viewer.md#use-the-sheet)   | [D&D 5e, Tidy5e, PF2e and Black Flag](wiki/features/external-actor-viewer.md#supported-sheets)                 |
| **Scene Loot**<br>Collect piles and share loot.               | [Distribute loot](wiki/features/scene-loot.md)                    | [Request a share](wiki/features/scene-loot-player.md)                      | —                                                                                                              |
| **Banker QoL**<br>Manage personal vaults.                     | [Set up a bank](wiki/features/bankers.md)                         | [Open a vault](wiki/features/bankers-player.md)                            | [Item Piles Bankers](wiki/features/bankers.md#6-switch-between-bankers-and-banker-qol) (optional)              |
| **Auctioneer QoL**<br>Run auctions and collect winnings.      | [Set house rules](wiki/features/auctioneer.md)                    | [List or bid](wiki/features/auctioneer-player.md)                          | [Item Piles Auctioneer](wiki/features/auctioneer.md#3-switch-between-auctioneer-and-auctioneer-qol) (optional) |
| **RollTable stock**<br>Stock shops, auctions and loot piles.  | [Prepare stock](wiki/features/pile-builder.md)                    | [Find the items](wiki/features/pile-builder-player.md)                     | [Better Roll Tables](https://github.com/p4535992/foundryvtt-better-rolltables)                                 |
| **Universal Merchant**<br>Buy or grant any catalog item.      | [Browse the catalog](wiki/features/universal-merchant.md)         | GM only                                                                    | [Babele](wiki/features/universal-merchant.md#search-in-two-languages) (optional)                               |
| **Merchant view**<br>Browse stock and adjust prices.          | [Set prices](wiki/features/merchant.md)                           | [Buy an item](wiki/features/merchant-player.md)                            | —                                                                                                              |
| **Container view**<br>Control access and take partial stacks. | [Set the lock](wiki/features/container.md)                        | [Take items](wiki/features/container-player.md)                            | —                                                                                                              |
| **Merchant QoL**<br>Publish orders and offers.                | [Set shared targets](wiki/features/merchant-qol.md)               | [Fill an order](wiki/features/merchant-qol.md#trade)                       | Item Piles                                                                                                     |
| **Container QoL**<br>Collect goods and unlock rewards.        | [Set reward sources](wiki/features/container-qol.md)              | [Claim or contribute](wiki/features/container-qol.md#claim-or-contribute)  | [Foundry and Better Rolltables](wiki/features/container-qol.md#reward-sources)                                 |
| **Closing Time**<br>Schedule service hours and exceptions.    | [Set hours](wiki/features/closing-time.md)                        | [Check opening times](wiki/features/closing-time-player.md)                | Foundry or [one of 3 calendars](wiki/features/closing-time.md#calendar-modules-and-recovery)                   |
| **Workbench QoL**<br>Browse recipes and craft at a forge.     | [Set up a forge](wiki/features/workbench.md)                      | [Craft an item](wiki/features/workbench-player.md)                         | [7 crafting modules](wiki/features/workbench.md#what-players-can-use), usable together                         |
| **Enchanter QoL**<br>Enhance existing equipment.              | [Set up an enchanter](wiki/features/enchanter.md)                 | [Enhance an item](wiki/features/enchanter-player.md)                       | [Sockets, essences, levels and runes](wiki/features/enchanter.md#module-support), depending on the system      |
| **Quartermaster QoL**<br>Share supplies and coins.            | [Link group inventories](wiki/features/quartermaster.md)          | [Deposit and withdraw](wiki/features/quartermaster-player.md)              | [Item Piles Vault and Beaver’s Party Stash](wiki/features/quartermaster.md#module-support), usable together    |
| **Identification**<br>Protect unidentified items.             | [Set exceptions](wiki/features/appraiser.md#identification-rules) | [Check item availability](wiki/features/appraiser.md#identification-rules) | [Systems and companion modules](wiki/features/appraiser.md#module-support)                                     |
| **Appraiser QoL**<br>Identify existing items.                 | [Set up an appraiser](wiki/features/appraiser.md)                 | [Request identification](wiki/features/appraiser.md#player)                | [D&D 5e, PF2e and Daggerheart](wiki/features/appraiser.md#module-support)                                      |
| **Composter QoL**<br>Convert items into currency.             | [Set the payout rate](wiki/features/composter.md)                 | [Recycle an item](wiki/features/composter.md#recycle-an-item)              | Item Piles                                                                                                     |

> [!IMPORTANT]
> **Check these versions before updating a world.**
>
> **[Universal Merchant](wiki/verification.md#universal-merchant-and-babele)** was tested with **Item Piles 3.4.0** and **D&D 5e 6.1.2**. The bilingual search check used the **Babele 2.9.1** engine with sample Italian translations and simulated module activation.
>
> **[Closing Time](wiki/features/closing-time-integrations.md#provider-and-service-results)** requires an exact version for external calendars. Choose **Simple Calendar Reborn 2.6.1**, **Calendaria 1.4.14** (requires 3DS:ATLAS, tested at **1.8.0**) or **Simple Timekeeping & Calendar 3.1.0**. Foundry’s built-in calendar works without an extra module.
>
> **[Workbench QoL](wiki/features/workbench-screenshots.md#original-module-windows-rolls-and-chat)** was tested with **Fabricate 1.14.6**, **Beaver’s Crafting 5.6.0**, **Mastercrafted 7.0.5**, **Crafting Core DnD 5e 0.7.3** and **Crafting Table 5e 1.13.3**. Other versions may work. **Crafting System** and **Morelord Craftworks** provide shortcuts only and have no verified build yet.
>
> **[Enchanter QoL](wiki/features/enchanter.md#module-support)** uses **Beaver’s Imbued Gear 1.6.1** with **Looting 2.4.0** and **Crafting 5.6.0**, **SC – Simple Sockets 2.0.29** and **GM Tools 1.4.0** on D&D 5e. The PF2e integrations target **N PF2e Rune Display 1.0.0** and **Runesmith Assistant 1.5.4**. See the guide for the limits of **Upgradable Item Slots** and **SC – Ascendant Items**.
>
> **[Quartermaster QoL](wiki/features/quartermaster.md#module-support)** integrates **Item Piles Vault 3.4.0** and **Beaver’s Party Stash 1.0.1** with **Beaver’s System Interface 2.8.2**. Beaver is optional.
>
> **[Appraiser QoL](wiki/features/appraiser.md#module-support)** was tested with **D&D 5e 6.1.2** and **Item Piles 3.4.0**. The guide records checks for **PF2e 8.7.2** and **Daggerheart Unidentified Items 0.2.0** separately.
>
> **[Merchant QoL](wiki/features/merchant-qol.md)** and **[Container QoL](wiki/features/container-qol.md)** were [tested with Item Piles **3.4.0** and D&D 5e **6.1.2**](wiki/verification.md#merchant-qol-and-container-qol). Both preserve native pile types. Container QoL also delivered a reward through **Better Rolltables 14.0.0**.

## How QoL works with Item Piles

QoL checks access and calls the Item Piles API to move items and update balances. A calendar supplies dates and events. Crafting and enhancement modules handle their own rules, checks and results.

```text
          Players and GMs
                 |
                 v
+----------------------------------+
| Item Piles QoL                   |
|                                  |
| Transfers        Scene Loot      |
| Banker QoL       Auctioneer QoL  |
| RollTable stock  Composter QoL   |
| Merchant view    Container view  |
| Merchant QoL     Container QoL   |
|                                  |      +--------------------------------+
| Universal Merchant (GM only)     | <--> | Babele                         |
| World and compendium items       |      | Original and translated names  |
|                                  |      +--------------------------------+
|                                  |      +--------------------------------+
| Closing Time                     | <--> | External calendar modules      |
| Hours and exceptions             |      | One calendar per world         |
|                                  |      +--------------------------------+
|                                  |      +--------------------------------+
| Workbench QoL                    | <--> | External crafting modules      |
| Recipes and crafting             |      | Several modules per station    |
|                                  |      +--------------------------------+
|                                  |      +--------------------------------+
| Enchanter QoL                    | <--> | External enhancement modules   |
| Owned equipment                  |      | Sockets, runes and levels      |
|                                  |      +--------------------------------+
|                                  |      +--------------------------------+
| Quartermaster QoL                | <--> | Shared inventories             |
| Group supplies and coins         |      | Item Piles Vault, Party Stash  |
|                                  |      +--------------------------------+
|                                  |      +--------------------------------+
| Appraiser QoL                    | <--> | System identification          |
| Identification checks            |      | D&D 5e, PF2e, Daggerheart      |
|                                  |      +--------------------------------+
+----------------------------------+
       | API        ^ Hooks
       v            |
+----------------------------------+
| Item Piles                       |
| Trades, inventories and balances |
+----------------------------------+
```

[Foundry test results](wiki/verification.md#gm-and-player-walkthroughs-in-foundry-14371) · [Development](wiki/development.md) · [Report an issue or request a feature](https://github.com/p4535992/foundryvtt-item-piles-qol/issues)

## Credits

The banking and auction features adapt Haxxer’s [Item Piles Bankers](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Bankers) and [Item Piles Auctioneer](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Auctioneer). The original Transfer Stuff module by playest, Zhell and p4535992 provided the reference workflow. The module template includes work by Derek Fredrickson and the bundled libWrapper shim credits Rui Pinheiro. [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

> **_AI Usage Explanation_**
>
> _Generative AI tools were used to assist with software development, including code generation, refactoring, debugging, documentation, and testing. I have personally reviewed the submitted codebase and can understand, explain, modify, and maintain all included code. No generative AI is used at runtime, and the package does not include AI-generated prepared artwork, audio, rules, lore, or other media._
