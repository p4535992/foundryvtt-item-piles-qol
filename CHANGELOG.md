# Changelog

## [Unreleased]

### Added

- Merchant QoL and Container QoL add a compact list, GM price and access controls, and four manual switching macros. Each keeps its native Item Piles type and stores the interface choice on the world actor.

- Four GM compendium macros switch a bank or auction house between its QoL and official types on the same actor. Its inventory and Item Piles settings carry over. New QoL vaults store their account links in QoL, and each auction module owns its transaction records.

- Scene Loot shows source and destination cards and lets the GM choose participants before sharing. A public chat distribution collects optional player preferences and records GM awards. The immediate Item Piles split is also available.

- Request Trade QoL in the player list, with two-way inventory transfers between owned actors, native player trade requests and a searchable directory of scene tokens.
- Independent Banker QoL and Auctioneer QoL pile types with player vaults and auction houses using Foundry ApplicationV2 and DialogV2.

### Changed

- All eight service macros accept a world actor UUID and show the matched name or validation error before conversion.

- QoL trade controls are now the world default. One setting restores the original Item Piles player-list button and Actors context actions. In the GM’s Actors directory, converted actors show their pile type and whether they are limited to scene tokens or published on all scenes.

- Select a single destination in Request Trade QoL and use the contextual Actions panel, or double-click a destination to perform the same action. The directory checks for an unfinished activity before starting another.
- The Actions panel appears first for both roles. Click a portrait in Owned inventories (player) or Act as (GM) to select the green source. The orange border follows one destination across the other panels. Each grid has its own search field.
- The trade directory now previews token reach and sight for the selected character, supports optional Arms Reach checks, and lets the GM publish individual merchants, banks and auction houses across scenes.
- Player invitations now use the recipient’s portrait and the selected character. The standard trade picker remains on the original Item Piles button.

- Rebuilt settings, inventory selection, and scene loot previews with Svelte 5. The inventory filter keeps checked stacks and quantities when you change the search.
- Kept the Item Piles readiness hook, transfer API, world preferences, and pending gift receipts.

## [14.0.0] - 2026-12-17

### Added

- System-agnostic owned item moves and recipient-confirmed gifts, including GM-less delivery and interrupted transfer recovery.
- Transfers can be enabled independently. An owned actor sheet offers a single review for moving several stacks with an active GM. Pending gifts have a recovery action on the original item sheet.
- Optional Scene Loot tools let the GM collect several scene piles or distribute a pile among selected tokens using Item Piles.
- Ordinary token gifts and supported system sheet moves use native controls. Fallback gift actions open the Item Piles recipient picker. English and Italian localization is included.
- GMs can restore the module’s visible settings to their registered defaults from Configure Settings after confirming the reset.
