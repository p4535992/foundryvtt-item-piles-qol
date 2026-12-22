# Documentation

All project guides live in this wiki/ directory alongside the src/ and build/ directories in the repository.

## Feature guides

| Feature         | Game master                                                        | Player                                                                      |
| --------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Closing Time    | [Set opening hours and event exceptions](features/closing-time.md) | [Read service hours and reopening times](features/closing-time-player.md)   |
| Transfers       | [Configure trade and move supplies](features/transfers.md)         | [Trade, move supplies and visit scene tokens](features/transfers-player.md) |
| Scene Loot      | [Collect piles and distribute loot](features/scene-loot.md)        | [Share preferences and check deliveries](features/scene-loot-player.md)     |
| Banker QoL      | [Configure a bank and manage customer vaults](features/bankers.md) | [Open, name and revisit a vault](features/bankers-player.md)                |
| Auctioneer QoL  | [Configure a house and inspect its log](features/auctioneer.md)    | [List, bid, buy out and collect](features/auctioneer-player.md)             |
| RollTable stock | [Prepare actors and draw stock](features/pile-builder.md)          | [Browse the resulting loot and auctions](features/pile-builder-player.md)   |
| Merchant view   | [Set customer prices](features/merchant.md)                        | [Browse stock and buy an item](features/merchant-player.md)                 |
| Container view  | [Manage the lid and lock](features/container.md)                   | [Take part of a stack](features/container-player.md)                        |

## Developer guides

| Guide                                                          | What it covers                                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [Configuration](configuration.md)                              | Module metadata, local Foundry configuration, build settings, and project conventions      |
| [Development](development.md)                                  | Source and output layout, development builds, linking, the local launcher, and compendiums |
| [Module API](api/api.md)                                       | Public methods, readiness, remote calls, and examples for macros and integrations          |
| [Svelte windows](svelte.md)                                    | Settings, inventory selection, loot previews, and cleanup                                  |
| [Runtime](runtime.md)                                          | Lifecycle, settings, public API, optional wrappers, and Foundry smoke tests                |
| [Calendar integrations](features/closing-time-integrations.md) | Verified versions, provider capabilities and limits of service access checks               |
| [Releasing](releasing.md)                                      | Changelog preparation, exact-tag artifacts, release descriptions, and installation         |
| [Upstream](upstream.md)                                        | Checking for changes in the template used to create your module                            |

See the [project README](../README.md) for installation and usage. For local setup, start with the [development guide](development.md#local-setup) and its [command reference](development.md#development-commands).

The [build tools reference](../build/README.md) covers packaging and the local tooling. See [verification](verification.md) for automated release checks and Foundry runtime validation requirements.

The documentation directory is copied into built modules. Developer utilities remain repository tools and are excluded from the installed package.
