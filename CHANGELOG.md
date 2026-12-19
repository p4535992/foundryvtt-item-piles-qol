# Changelog

## [Unreleased]

### Added

- Request Trade QoL in the player list, with two-way inventory transfers between owned actors, native player trade requests and a searchable directory of scene tokens.
- Independent Banker QoL and Auctioneer QoL pile types with player vaults and auction houses using Foundry ApplicationV2 and DialogV2.

### Changed

- Rebuilt settings, inventory selection, and scene loot previews with Svelte 5. The inventory filter keeps checked stacks and quantities when you change the search.
- Kept the Item Piles readiness hook, transfer API, world preferences, and pending gift receipts.

## [14.0.0] - 2026-12-17

### Added

- System-agnostic owned item moves and recipient-confirmed gifts, including GM-less delivery and interrupted transfer recovery.
- Transfers can be enabled independently. An owned actor sheet offers a single review for moving several stacks with an active GM. Pending gifts have a recovery action on the original item sheet.
- Optional Scene Loot tools let the GM collect several scene piles or distribute a pile among selected tokens using Item Piles.
- Ordinary token gifts and supported system sheet moves use native controls. Fallback gift actions open the Item Piles recipient picker. English and Italian localization is included.
- GMs can restore the module’s visible settings to their registered defaults from Configure Settings after confirming the reset.
