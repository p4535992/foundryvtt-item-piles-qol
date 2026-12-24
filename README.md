# Item Piles QoL

> [!NOTE]
> Please [report any issues or feature requests here](https://github.com/p4535992/foundryvtt-item-piles-qol/issues)!

Item Piles QoL is an independent **quality-of-life add-on** for Foundry VTT 14 built on Haxxer’s [Item Piles](https://github.com/fantasycalendar/FoundryVTT-ItemPiles). It uses the core module’s inventory and trading tools to help GMs and players move gear and share loot. The banking and auction features adapt two of Haxxer’s companion projects, [Item Piles Bankers](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Bankers) and [Item Piles Auctioneer](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Auctioneer).

> **_AI Usage Explanation_**
>
> _Generative AI tools were used to assist with software development, including code generation, refactoring, debugging, documentation, and testing. I have personally reviewed the submitted codebase and can understand, explain, modify, and maintain all included code. No generative AI is used at runtime, and the package does not include AI-generated prepared artwork, audio, rules, lore, or other media._

## How QoL works with Item Piles

**Every QoL feature is optional.** As GM, you can enable or disable the entire add-on at any time in **Manage Modules**. To turn individual features on or off, open [**Configure Settings → Item Piles QoL**](#world-settings). Reload the world when Foundry prompts you.

**Item Piles QoL** adds a user interface and access checks on top of **Item Piles**. It calls the Item Piles API to carry out actions and listens to Item Piles hooks to check whether an action can proceed.

```text
+---------------------------+   +---------------------------+
|          Players          |   |       Game Masters        |
| Find shops and move gear  |   | Set hours and share loot  |
+---------------------------+   +---------------------------+
              |                               |
              v                               v
+-----------------------------------------------------------+
|                      Item Piles QoL                       |
| Interface    Trade directory, item selection, loot review |
| Checks       Permissions, opening hours, quantities       |
+-----------------------------------------------------------+
                      |               ^
                      | API     Hooks |
                      v               |
+-----------------------------------------------------------+
|                        Item Piles                         |
|     Executes trades, moves items and updates balances     |
+-----------------------------------------------------------+
```

For example, a GM sets a shop's opening hours with **Closing Time**. A player sees **Closed** and the next opening time in **Request Trade**. Once the shop opens, the player can buy an item and Item Piles updates both inventories.

## Features

Choose a guide for your role.

| Feature            | GM guide                                                                            | Player guide                                                                          |
| ------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Transfers**      | [Configure trading and move gear between actors](wiki/features/transfers.md)        | [Move gear, request a trade or visit a service](wiki/features/transfers-player.md)    |
| **Closing Time**   | [Schedule services and preview exceptions](wiki/features/closing-time.md)           | [Check availability](wiki/features/closing-time-player.md)                            |
| **Scene Loot**     | [Collect loot, invite characters and distribute items](wiki/features/scene-loot.md) | [Share preferences and see who received the loot](wiki/features/scene-loot-player.md) |
| **Banker QoL**     | [Set up a bank and manage customer vaults](wiki/features/bankers.md)                | [Open, name and revisit your vault](wiki/features/bankers-player.md)                  |
| **Auctioneer QoL** | [Configure an auction house and inspect its log](wiki/features/auctioneer.md)       | [List an item, bid and collect winnings](wiki/features/auctioneer-player.md)          |
| RollTable stock    | [Prepare a merchant, auction house or loot pile](wiki/features/pile-builder.md)     | [Visit a prepared service](wiki/features/pile-builder-player.md)                      |
| Merchant view      | [Set customer prices](wiki/features/merchant.md)                                    | [Browse stock and buy an item](wiki/features/merchant-player.md)                      |
| Container view     | [Manage the lid and lock](wiki/features/container.md)                               | [Take part of a stack](wiki/features/container-player.md)                             |

## Module integrations and compatibility

> [!IMPORTANT]
> **Item Piles is the only module that QoL requires directly.** Enable its dependencies and the [Item Piles integration for your game system](https://foundryvtt.com/packages/item-piles). You can use **Banker QoL** and **Auctioneer QoL** without either standalone module.
>
> | Module                                                                                      | Version  | Requirement            | Feature                                                                                                   |
> | ------------------------------------------------------------------------------------------- | -------- | ---------------------- | --------------------------------------------------------------------------------------------------------- |
> | [Item Piles](https://github.com/fantasycalendar/FoundryVTT-ItemPiles)                       | 3.4.0+   | **Required**           | All QoL features use its inventory, trade or service APIs.                                                |
> | [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper)                                    | 1.13.5.1 | Required by Item Piles | Lets modules extend Foundry actions, including Closing Time access checks.                                |
> | [socketlib](https://github.com/farling42/foundryvtt-socketlib)                              | 1.1.3    | Required by Item Piles | Handles Item Piles requests between players and the GM.                                                   |
> | [Item Piles for D&D 5e](https://github.com/fantasycalendar/FoundryVTT-ItemPilesDnD5e)       | 1.2.0    | Required for D&D 5e    | Connects D&D 5e inventories and currencies to Item Piles and provides the sheet gift action.              |
> | [Arms Reach](https://github.com/p4535992/foundryvtt-arms-reach)                             | 14.0.1   | Optional               | **Request Trade** can check token distance and elevation in addition to Item Piles range.                 |
> | [Better Roll Tables](https://github.com/p4535992/foundryvtt-better-rolltables)              | 14.0.0   | Optional               | **Pile preparation** uses its item results and quantities. Without it, QoL draws from Foundry RollTables. |
> | [Item Piles Bankers](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Bankers)       | 1.2.0    | Optional               | Opens standalone banks using the `banker` type.                                                           |
> | [Item Piles Auctioneer](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Auctioneer) | 100.0.0  | Optional               | Opens standalone auction houses using the `auctioneer` type.                                              |
>
> **Closing Time** can use Foundry's built-in calendar for hours and date exceptions. Choose one calendar provider in [World settings](#world-settings). For rules triggered by public events, choose **Simple Calendar Reborn** or **Calendaria**.
>
> | Calendar module                                                                             | Version      | Requirement            | Feature                                                                 |
> | ------------------------------------------------------------------------------------------- | ------------ | ---------------------- | ----------------------------------------------------------------------- |
> | [Simple Calendar Reborn](https://foundryvtt.com/packages/foundryvtt-simple-calendar-reborn) | 2.6.1 exact  | Optional               | Hours, dates and public calendar notes, including recurring events.     |
> | [Calendaria](https://foundryvtt.com/packages/calendaria)                                    | 1.4.14 exact | Optional               | Hours, dates, public notes and event categories.                        |
> | [3DS:ATLAS](https://foundryvtt.com/packages/3ds-atlas)                                      | 1.8.0        | Required by Calendaria | Enables the Calendaria provider.                                        |
> | [Simple Timekeeping & Calendar](https://foundryvtt.com/packages/simple-timekeeping)         | 3.1.0 exact  | Optional               | Hours and dates using the system calendar. Event rules are unavailable. |
>
> **Version guide.** `+` marks a minimum and `exact` means Closing Time checks for that specific version. Other table entries show the builds used in the [Foundry tests](wiki/verification.md#gm-and-player-walkthroughs-in-foundry-14371).
>
> **Foundry 14 limits.** Closing Time blocks the original [Simple Calendar](https://github.com/vigoren/foundryvtt-simple-calendar) 2.4.18. Keep it disabled when using Reborn. [Rarity Colors](https://foundryvtt.com/packages/rarity-colors) 12.0.2 targets Foundry 12. Its optional auction item colors are unverified on Foundry 14. [Calendar compatibility and access limits](wiki/features/closing-time-integrations.md)

## Set up

Enable **Item Piles**, the Item Piles integration for your game system and **Item Piles QoL** in the world. For a local installation, see the [development guide](wiki/development.md#local-setup). [Item Piles and system integrations](https://foundryvtt.com/packages/item-piles)

The GM and player walkthroughs were tested in Foundry VTT **14.371** with the **D&D 5e** game system (`dnd5e` **6.1.2**), Item Piles **3.4.0** and the **1.2.0** release of [Item Piles for D&D 5e](https://github.com/fantasycalendar/FoundryVTT-ItemPilesDnD5e). [Foundry test results](wiki/verification.md#gm-and-player-walkthroughs-in-foundry-14371)

## Transfers

- **Service hours.** With [Closing Time](wiki/features/closing-time.md) enabled, a published service shows **All scenes** followed by **Open** or **Closed**. The next line gives the time and reason, such as **Opens at 09:00 (Outside hours)**. Linked vaults follow their bank. Only public calendar entries can supply an event name. [Player examples](wiki/features/closing-time-player.md)
- **Request Trade QoL.** The top **Actions** panel uses the green source and the orange destination. Players choose their source in **Owned inventories** and start as their assigned character. GMs choose theirs in **Act as**. Click one online user or service to select a destination, then use its action or double-click its portrait. To transfer between owned actors, clear any destination, click **Move items**, and choose the other inventory in the transfer window. The GM can restore the standard player-list button and Actor context actions by turning off **Use QoL trade controls**.
- **Find a service on the map.** Choose **Locate token** or right-click a scene service to center the map and minimize the directory. Right-click a service marked **All scenes** to open it with the green source as its customer. Player reach and visibility apply to scene tiles. [GM instructions](wiki/features/transfers.md#9-find-a-service-token-on-the-scene) · [Player instructions](wiki/features/transfers-player.md#12-locate-a-token-or-open-a-published-shop)
- **Places.** Standard and QoL services share the same trade panels. Piles and containers appear together under **Loot and containers**. Distant tokens appear grey for players, and token vision follows the chosen character. The GM’s Actors sidebar uses one icon per category. Standard entries are light blue for scene tokens and amber for all scenes. Banks and auction houses with a QoL type use violet for scene tokens and green for all scenes. Switching a window’s view leaves the icon color unchanged. Right-click a service to change its availability. [Sidebar color guide](wiki/features/transfers.md#6-read-the-icons-in-the-actors-sidebar)
- **Move several items.** The left and right panels show both inventories. Select stacks and quantities on the side they should leave, then confirm. The destination can be empty. A GM can work across actors, and a player needs Owner access to both. This uses Item Piles stacking rules and requires an online GM. The same review is available from **Move selection** in an owned actor sheet’s header. Use the system’s own sheet for bags and their contents.
- **Move one item.** Drag an item from an owned actor onto another sheet. QoL handles ordinary sheet drops where enabled. PF2e and SF2e handle their own drops. If another sheet supplies its own inventory moves, turn off **Handle drops between sheets** and keep the selection tool.
- **Give an item.** Drop it onto a token to use Item Piles. The Item Piles companion for D&D 5e also provides an inventory gift action. On supported sheets without a native gift action, the item menu, item sheet header or **Shift + right-click** can open the Item Piles gift picker. Native actions follow Item Piles settings.
- **Resume a QoL gift.** Reconnect both owners, open the original item’s sheet and choose **Resume transfer** in the header menu. The action also appears in supported item context menus. It uses the original destination and receipt, including after the GM disables Transfers. QoL gifts between sheets can complete without a GM when permitted. The recipient needs Foundry’s **Query Other Users** permission.

Item Piles handles exclusions and item similarity for the active system. Drops from the world Items directory, drops within the same actor and interactions with Item Piles merchants, vaults and piles retain their usual handling.

## Scene Loot

The GM can enable **Scene Loot** in world settings and reload Foundry. Open the **Token Controls** toolbar on the active scene.

- **Collect into one pile.** Select the source piles or containers, click the tool and choose the destination pile. Review the sources, including any that Item Piles may remove when empty. A selected destination is excluded from the sources automatically.
- **Distribute scene loot.** Choose a nonempty pile that allows splitting. Click character portraits to include or exclude recipients. Selecting tokens on the canvas prefills the cards. **Split evenly now** uses the original Item Piles sharing rules.
- **Ask for public preferences.** Publish the pile and invited characters in chat. Players can name the items they want, change their choices or pass. Everyone can view the responses. The GM who published the pile chooses the recipient and quantity for each delivery. A stack of five can go to two characters as two and three, or the GM can leave part of it in the pile. Closing the distribution leaves unassigned loot in place.

Linked tokens that use the same inventory count once. Unlinked tokens keep their individual inventories. Scene Loot works with Transfers disabled and leaves ordinary Item Piles controls available.

## Native service views

In **Configure Settings → Item Piles QoL**, the GM chooses the world’s default view separately for merchants, containers, loot piles and vaults. All four start with **QoL**. Users can choose **Item Piles**, **QoL** or **Default** near the top of the open window. When hours are shown, the picker sits beside them below the title. Closing the window discards the temporary choice. Choose **Disable QoL view** to remove the picker and controls for everyone for that type. Closing Time works independently.

Merchants, containers and piles offer a compact list. Vaults can show item names in their grid. The merchant adds **Edit prices** for the GM, and the container adds **Change access**. Item Piles continues to handle stock, prices, locks, permissions and sharing. These actors use their native types and open normally with QoL disabled. Only banks and auction houses have a separate QoL type.

## Bankers and Auctioneer

In the actor's Item Piles configuration, select **Banker QoL** to offer player vaults or **Auctioneer QoL** to open an auction house. The teller, bank management and auction house use Foundry ApplicationV2 and DialogV2. The standalone Bankers and Auctioneer modules are optional and can register their original types in the same world.

- **Banker QoL** uses standard Item Piles vaults. Configure the cost, size, maximum vault count and folder path on the banker. The default path is `Bank Vaults/@banker.name/@user.name`. A GM without an assigned character opens bank management. Players open the teller or their existing vault.
- **Auctioneer QoL** lets characters list items, bid, buy out and claim winnings. The auctioneer can allow players to use their linked bank vaults.

### Switching between QoL and the official modules

Item Piles is the only module that QoL requires directly. Banks and auction houses keep their saved type when you enable or disable a module.

| Saved type                       | Module that opens its service window                            |
| -------------------------------- | --------------------------------------------------------------- |
| `banker-qol` or `auctioneer-qol` | Item Piles QoL, even if neither official companion is installed |
| `banker`                         | Item Piles Bankers                                              |
| `auctioneer`                     | Item Piles Auctioneer                                           |

If its provider is off, the actor, its inventory and its records remain in the world. Enable the provider again to reopen the service. To switch providers, enable QoL and open **Compendium Packs → Item Piles QoL — Service Transitions** as GM. Choose the macro for the service and direction, paste the world actor UUID (`Actor.ID`), check the displayed name and click **Convert**. To keep using the official interface after disabling QoL, run the conversion first and enable the corresponding official module.

The same actor keeps its inventory, currency, permissions and Item Piles configuration in both directions. QoL stores new vault links under `flags.item-piles-qol.bankVault` and reads the older Bankers links for compatibility. Auction listings, bids, buyouts and claims belong to the module that recorded them. Switch back to that module to resume an outstanding trade. [Bank conversion](wiki/features/bankers.md#6-switch-between-bankers-and-banker-qol) · [Auction house conversion](wiki/features/auctioneer.md#3-switch-between-auctioneer-and-auctioneer-qol)

## World settings

Open **Configure Settings → Item Piles QoL** as GM. Disabling a QoL bank or auction house preserves its actor, vault links, lots and expiry dates. Reload the world after changing either setting. The official companion types remain available if their modules are active.

| Setting                                                                              | Default    | Effect                                                                                                                                  |
| ------------------------------------------------------------------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `enableTransfers`                                                                    | On         | Enable QoL transfers in this world. Previously accepted offers can still be resumed.                                                    |
| `enableTradeDirectory`                                                               | On         | Show Request Trade QoL when Transfers is enabled. Turn off to keep sheet transfers with the standard trade controls.                    |
| `enableBankers`                                                                      | On         | Enable Banker QoL tellers and bank management.                                                                                          |
| `enableAuctioneer`                                                                   | On         | Enable Auctioneer QoL houses and archiving.                                                                                             |
| `enablePileBuilder`                                                                  | On         | Show the GM's pile preparation tools in Actors and sheet headers.                                                                       |
| `merchantDefaultView`, `containerDefaultView`, `pileDefaultView`, `vaultDefaultView` | QoL        | Choose an initial view or disable the QoL controls separately for each type.                                                            |
| `closingTimeProvider`                                                                | Off        | Choose one world calendar for scheduled services. [Supported versions and access limits](wiki/features/closing-time-integrations.md)    |
| `hideStandardTradeButton`                                                            | On         | Hide the native player-list button and replace the standard Item Piles Actor context actions while Request Trade QoL is enabled.        |
| `sceneInteractionRange`                                                              | Item Piles | Use the pile’s grid range, add Arms Reach, or turn off the QoL distance check. Native token interactions still enforce their own rules. |
| `enableSceneLoot`                                                                    | Off        | Add selection-based loot tools to the GM token toolbar after reload.                                                                    |
| `handleSheetDrops`                                                                   | On         | Handle ordinary inventory drops on sheets without recognized native moves.                                                              |
| `bypassConfirmForOwnedActors`                                                        | On         | Skip confirmation when moving between two actors you own.                                                                               |
| `askQuantityOnMove`                                                                  | On         | Choose a quantity when moving a stack. Turn off to move the full stack.                                                                 |
| `autoMergeStacks`                                                                    | On         | Merge compatible items during individual QoL transfers.                                                                                 |
| `enableGmLessTransfers`                                                              | On         | Allow gifts while the GM is offline.                                                                                                    |
| `excludedItemTypes`                                                                  | Empty      | Add comma-separated system item type IDs to the Item Piles exclusions.                                                                  |
| `showNotifications`                                                                  | On         | Show transfer requests and outcomes.                                                                                                    |
| `showGiveTo`                                                                         | On         | Enable the inventory menu action and its shortcut.                                                                                      |

Open **Configure Settings → Item Piles QoL → Item Piles QoL settings** to toggle debug logging for your client. The module includes its Svelte interface and both English and Italian translations. [Macro API](wiki/api/api.md) · [Runtime and recovery](wiki/runtime.md)

## Credits

The original Transfer Stuff module by playest, Zhell and p4535992 provided the reference workflow. The module template includes work by Derek Fredrickson and the bundled libWrapper shim credits Rui Pinheiro. [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
