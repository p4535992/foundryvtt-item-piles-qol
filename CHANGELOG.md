# Changelog

## [Unreleased]

## [14.0.4] - 2026-12-30

### Added

- The [character audit](wiki/features/audit-log.md#character-audit) gives GMs a searchable archive with LOG, CSV and JSON exports. A character's owners can record pending activity while the GM is away. The active GM synchronizes those entries on return.
- [Station logs](wiki/features/audit-log.md#station-log) keep the latest 200 receipts for each Workbench, Enchanter, Quartermaster, Appraiser, Composter, Merchant QoL and Container QoL. Recording starts enabled and GMs can switch it off per station without changing native Item Piles logs.
- GMs can [explore existing merchant, Vault and auction logs](wiki/features/audit-log.md#existing-item-piles-logs), filter by date and action, and review linked Vaults together from Banker QoL.

## [14.0.3] - 2026-12-30

### Added

- [Composter QoL](wiki/features/composter.md) lets players recycle part or all of a stack. The GM sets each station’s payout from 0% to 100%. Items without a price always require confirmation to discard without payment.
- [Universal Merchant](wiki/features/universal-merchant.md) lets GMs search world and compendium items, grant them for free or charge a character the standard Item Piles price.
- With Babele active, QoL name search recognizes original and translated names while preserving each item's UUID.
- [External Actor Viewer](wiki/features/external-actor-viewer.md) adapts the native D&D 5e, Tidy5e, Pathfinder 2e and Black Flag character sheets to small screens. GMs can share a link with the character’s owner.
- [Item Piles Companion](webapp/README.md) ships separately as `item-piles-companion.zip`. Players can sign in to a running world, view a read-only character sheet and trade with merchants or access permitted vaults published on **All Scenes**. Extract the archive and run `npm start` with Node.js 24.

### Changed

- **Upgrade note.** [Sheet Protection](wiki/features/sheet-protection.md) starts enabled. Supported characters without a saved choice start locked, including existing characters. GMs can unlock individual sheets or disable protection in world settings. Inventory protection checks direct item creation, deletion, quantity and price changes.
- [All Scenes](wiki/features/transfers.md#7-make-a-service-available-from-any-scene) preserves the selected scene list. [Always Open](wiki/features/closing-time.md) preserves the station’s schedule and exceptions. Clear either checkbox to resume the saved settings.

### Fixed

- On locked PF2e sheets, **Restrict inventory controls** now protects spellcasting entries and maximum slots while allowing players to cast and recover slots.
- Ordinary stacks can return from a Vault when SC – Simple Sockets adds an empty gem subtype. Items with socket data remain protected by default.
- The mobile viewer keeps the focused field in view when the viewport shrinks and removes the PF2e header background behind text in compact landscape mode.

## [14.0.2] - 2026-12-29

### Added

- [Quartermaster QoL](wiki/features/quartermaster.md) links multiple Item Piles Vaults and Beaver’s Party Stash in one station. Visitors can search for supplies, confirm deposits and withdrawals and check Beaver’s load shares and movements.
- Quartermaster offers materials from eligible linked stores to Workbench and Enchanter by default. GMs can separately enable Scene Loot collection.
- [Appraiser QoL](wiki/features/appraiser.md) lets players request identification without moving items out of their inventory. GM approval is on by default. GMs can allow direct identification in D&D 5e and PF2e. Daggerheart requests open the identification module for the GM.
- [Merchant QoL](wiki/features/merchant-qol.md) adds purchase orders and special offers. [Container QoL](wiki/features/container-qol.md) adds shared collection goals and personal rewards from items or RollTables. Both services preserve the native Item Piles type, so the merchant or chest remains usable when QoL is disabled.
- [Item stacking](wiki/features/item-stacking.md) compares items with the same exact name from different sources. Preview which version to keep or leave the stacks separate. Merging combines compatible module data, tracks quantities by origin and keeps the lower unit price when both prices can be compared.

### Changed

- [Move selection](wiki/features/transfers-player.md) works without a connected GM when the player owns both ordinary inventories. Foundry checks the player’s permissions. Gifts between players keep their separate setting.
- [Unidentified items](wiki/features/appraiser.md#identification-rules) stay separate during stacking. Workbench and Enchanter exclude them by default, with a separate setting for each service.
- [Workbench](wiki/features/workbench.md#stack-ingredients-by-name) checks merged ingredients against provider counts. Mastercrafted spends matching lots first. The shared sheet warns when a provider could use a broader name match and directs the player to the original window.
- GMs can exclude an individual Vault or all accounts at a bank from Workbench and Enchanter. [Material access](wiki/features/bankers.md#2-manage-customer-vaults) starts on for new and existing banks and Vaults.
- Services that require a connected GM or Assistant GM show an immediate warning when neither is available. The player can try again once a GM connects.

## [14.0.1] - 2026-12-28

### Added

- [Workbench QoL](wiki/features/workbench.md) brings recipes from multiple crafting modules into one searchable catalog. Players can see which recipes belong to their character, the station or both. The shared sheet previews materials, tools, results and checks, with a shortcut to the original module.
- [Workbench](wiki/features/workbench-player.md) can group ingredients by exact name across stacks. This is on by default. GMs can turn it off when items with the same name must stay distinct. Recipe deposits and experiments depend on the station and crafting module.
- [Enchanter QoL](wiki/features/enchanter.md) lets players select existing equipment and inspect enhancements from multiple modules together. Players can review slot contents, effects and known risks before confirming supported actions. The original module handles rolls and changes to equipment.
- GMs can enable [material withdrawals](wiki/features/workbench.md#storage-tabs) at individual workbenches and enchanters. Players choose an accessible bank account or vault and confirm the transfer separately from crafting or enhancing.
- The [trade directory](wiki/features/transfers.md) and [Closing Time](wiki/features/closing-time.md) now support workbenches and enchanters. GMs can publish each station across scenes and set its opening hours.
- Bankers, auctioneers, workbenches and enchanters show an optional [biography](wiki/features/bankers-player.md#1-visit-the-teller) with a portrait, name and public Item Piles description.

### Changed

- Closing Time shows installed calendar versions and compatibility issues. An inactive calendar stays visible when it is the saved selection. Calendar, crafting and enhancement integrations check the game systems and versions declared by their modules.

## [14.0.0] - 2026-12-23

### Fixed

- Auctioneer QoL applies the reserve at or above the specified price. Raises and instant purchases credit the bidder's existing offer. A competing buyout, cancellation or unmet reserve leaves the losing player's last offer available for collection.
- The auction window updates on expiry and rechecks the lot before payment. The house collects fees on the winning price, and calendar durations use the calendar's clock units.
- Tied blind bids keep the same winner when the GM archives refunds. Older lots that only have a UUID keep separate archive and log entries.
- Auction searches treat punctuation literally. The reserve column respects the seller's visibility choice when the house allows it.
- Auctioneer QoL checks lot counts and quantities before charging the seller. Relisting records only the new deposit actually paid and rechecks that the lot is still available.
- Banker QoL checks the current owner's vault limit and price on the active GM. Failed payments stop creation. A refused creation returns the charge.
- The installation ZIP includes runtime files, compiled compendiums and license notices. Release notes link to the [guides and screenshots](README.md#features) for the matching version.

### Added

- System-agnostic owned item moves and recipient-confirmed gifts, including GM-less delivery and interrupted transfer recovery.
- Transfers can be enabled independently. An owned actor sheet offers a single review for moving several stacks with an active GM. Pending gifts have a recovery action on the original item sheet.
- Optional Scene Loot tools let the GM collect several scene piles or distribute a pile among selected tokens using Item Piles.
- Ordinary token gifts and supported system sheet moves use native controls. Fallback gift actions open the Item Piles recipient picker. English and Italian localization is included.
- GMs can restore the module’s visible settings to their registered defaults from Configure Settings after confirming the reset.
- GMs can disable Request Trade QoL, pile preparation, Banker QoL and Auctioneer QoL separately. Each native service view also has a **Disable QoL view** option.
- Request Trade QoL shows each scheduled service’s opening status, reason and next verified change. Linked vaults follow their bank. The selected action updates when a service closes or reopens.

- Closing Time adds optional service hours, date exceptions, public calendar events and a GM preview. Select the Foundry world calendar or a supported integration. See the [version and access matrix](wiki/features/closing-time-integrations.md) for limitations on standalone banks and auction houses.
    - Upstream repository [fantasycalendar/FoundryVTT-ItemPiles](https://github.com/fantasycalendar/FoundryVTT-ItemPiles)
    - Related pull requests [#852](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/pull/852), [#870](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/pull/870)
    - Related issues [#810](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/810), [#796](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/796), [#763](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/763), [#566](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/566), [#531](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/531), [#471](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/471), [#399](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/issues/399)

- GMs can prepare an actor as a merchant, Auctioneer QoL house or loot pile from the Actors sidebar or sheet header. Optional stock comes from searchable world and compendium RollTables, with a draw preview and support for Better Rolltables. The GM can publish auction lots with an opening bid and duration.

- Merchants, containers, loot piles and vaults keep their native types. The GM sets a world default per type, and anyone can switch views for one open window. The QoL view offers compact lists, vault item names and GM shortcuts for merchant prices and container access.

- Four GM compendium macros switch a bank or auction house between its QoL and official types on the same actor. Its inventory and Item Piles settings carry over. New QoL vaults store their account links in QoL, and each auction module owns its transaction records.

- Scene Loot shows source and destination cards and lets the GM choose participants before sharing. A public chat distribution collects optional player preferences and records GM awards. The immediate Item Piles split is also available.

- Request Trade QoL in the player list, with two-way inventory transfers between owned actors, native player trade requests and a searchable directory of scene tokens.
- Independent Banker QoL and Auctioneer QoL pile types with player vaults and auction houses using Foundry ApplicationV2 and DialogV2.

### Changed

- Published services show a blue **All scenes** badge before **Open** or **Closed**. The next opening or closing time is followed by the reason in parentheses. Scheduled windows show the view picker beside the hours below the title. The Closing Time editor keeps Save and Cancel visible in both themes.

- Select a scene service and choose **Locate token** or right-click its tile to find it on the map. Right-click a published service to open it. The trade directory labels out-of-reach services and shows the number of matches while searching a panel. Trade invitations, merchant purchases, vault visits and QoL bank and auction transactions use the character selected in the directory.

- The GM’s Actors sidebar uses one Font Awesome icon per category and colors for scene or world availability, with two additional colors for QoL banks and auction houses. Merchants, banks, auction houses, piles, containers and vaults can be published from the sidebar. Both variants share their trade panel.

- All four service macros accept a world actor UUID and show the matched name or validation error before conversion.

- QoL trade controls are now the world default. One setting restores the original Item Piles player-list button and Actors context actions. In the GM’s Actors directory, converted actors show their pile type and whether they are limited to scene tokens or published on all scenes.

- Select a single destination in Request Trade QoL and use the contextual Actions panel, or double-click a destination to perform the same action. The directory checks for an unfinished activity before starting another.
- The Actions panel appears first for both roles. Click a portrait in Owned inventories (player) or Act as (GM) to select the green source. The orange border follows one destination across the other panels. Each grid has its own search field.
- The trade directory now previews token reach and sight for the selected character, supports optional Arms Reach checks, and lets the GM publish individual merchants, banks and auction houses across scenes.
- Player invitations now use the recipient’s portrait and the selected character. The standard trade picker remains on the original Item Piles button.

- Rebuilt settings, inventory selection, and scene loot previews with Svelte 5. The inventory filter keeps checked stacks and quantities when you change the search. **Clear selection** clears all checks on that side so you can switch transfer direction, including when a filter hides the selected stacks.
- Kept the Item Piles readiness hook, transfer API, world preferences, and pending gift receipts.
