# Developing Item Piles QoL

The module uses the [Svelte template](https://github.com/p4535992/foundryvtt-module-template-svelte). Vite compiles Svelte 5 and TypeScript together with the existing JavaScript inventory and scene services. Install Item Piles and its system integration in a Foundry VTT 14 test world.

## Developer guides

Start with [local setup](#local-setup), the [project layout](#project-layout) and the [command reference](#development-commands). For installation and instructions by role, see the [project README](../README.md#features).

| Guide                                                                | What it covers                                                       |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [Configuration](configuration.md)                                    | Module identity, build settings and project conventions              |
| [Build tools](../build/README.md)                                    | Local launcher, linking, compendiums and packaging                   |
| [Module API](api/api.md)                                             | Readiness, public methods and macro examples                         |
| [Svelte windows](svelte.md)                                          | Settings, inventory selection, loot previews and cleanup             |
| [Runtime](runtime.md)                                                | Lifecycle, settings, transfer recovery and optional wrappers         |
| [Remote calls](socketlib-migration.md)                               | Migrating socketlib calls to Foundry queries                         |
| [Closing Time integrations](features/closing-time-integrations.md)   | Calendar versions, public events and service access checks           |
| [Workbench integrations](features/workbench.md#what-players-can-use) | Crafting versions, dependencies and recipe access for each module    |
| [Verification](verification.md)                                      | Automated checks and Foundry walkthroughs with GM and player clients |
| [Releasing](releasing.md)                                            | Changelog, tagged artifacts, installation and publication            |
| [Upstream](upstream.md)                                              | Checking for changes to the Svelte template                          |

The guides and screenshots live in `wiki/` in the repository. The release ZIP excludes documentation and developer tools.

## Local setup

Use Node.js from `.nvmrc` and the npm version in the `packageManager` field of `package.json`. From the repository root, install the locked dependencies.

```sh
nvm use
npm ci
```

In a local clone, `npm ci` enables the pre-commit hook that formats staged files with Prettier. Copy `foundryconfig.example.json` to `foundryconfig.json` and set your local paths.

Set `dataPath` to the **Data directory**, such as `/home/example/FoundryVTT/Data`, rather than the parent directory. The link command uses `Data/modules`; the launcher passes the parent to Foundry's `--dataPath` argument.

```json
{
    "dataPath": "/home/example/FoundryVTT/Data",
    "foundryUrl": "http://127.0.0.1:30000",
    "vitePort": 30001,
    "defaultVersion": "14",
    "versions": {
        "14": {
            "entry": "/home/example/foundryvtt-14/main.js",
            "args": []
        }
    }
}
```

`entry` must identify the actual Node entry point in your installation. The launcher uses the current Node executable by default. Add `executable` to select a different Node installation, or specify a desktop executable and omit `entry` to launch the desktop application. A version profile can provide its own `dataPath` to keep test worlds separate. The launcher passes arguments directly to the child process without a shell.

`foundryUrl` is the URL of the running Foundry server. It is used by the Vite proxy. `vitePort` is the local proxy port. These settings do not change Foundry's own listening port; configure Foundry or pass an appropriate argument in the version profile.

```sh
npm run dev
npm run link
npm run foundry -- --version 14
```

The first command builds the module. The second links `dist/item-piles-qol` into `Data/modules/item-piles-qol`. The third starts your configured Foundry installation. Enable the module in a development world.

For client debug logging, open **Configure Settings → Item Piles QoL → Item Piles QoL settings**. The preference applies to the current client.

On Windows, the link command creates a directory junction. Running it again with the same target is harmless. It refuses to replace a real directory or silently repoint an existing link.

## Project layout

- `src/module.ts` imports the stylesheet and installs the [lifecycle hooks](../src/scripts/hooks/index.ts).
- `src/scripts/integrations/index.ts` checks the Item Piles host. The extension relies on `game.itempiles.API` and the `item-piles-ready` event.
- [Transfers](../src/scripts/features/transfers/index.js) and [Scene Loot](../src/scripts/features/scene-loot/index.js) own their permissions, document checks and settings. See [runtime](runtime.md) for the recovery protocol.
- [External Actor Viewer](../src/scripts/features/external-actor-viewer/) owns link handling, responsive styles and native sheet navigation. Keep Item Piles dependencies in `host.js`. Each system adapter supplies a mobile layout in `mobile.scss` and identifies the native controls, profile panel and scrolling containers. The [web preview](../webapp/sheet.mjs) uses the [viewer API](api/api.md#external-actor-viewer) and sends a rendered image with session-specific navigation choices. It never needs a second character model.
- [Svelte components](svelte.md) render the preferences and both interactive reviews. Keep user input in the component and run document mutations through the feature services.
- `src/lang/en.json` and `src/lang/it.json` use the literal root `item-piles-qol`. Update both languages together.
- [Build tools](../build/README.md) check the manifest, package metadata and constants. The output entry remains `module.js` in `dist/item-piles-qol`.

## Development commands

| Command          | Purpose                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`    | Produce a development build with source maps.                                                                                        |
| `npm run watch`  | Rebuild changed code and synchronize static resources.                                                                               |
| `npm run hot`    | Start Vite for local development with a linked module.                                                                               |
| `npm run build`  | Create the production module under `dist/item-piles-qol`.                                                                            |
| `npm run check`  | Run component and TypeScript checks, lint, formatting, declarations, documentation, tests, production build and distribution checks. |
| `npm run types`  | Emit declarations under `.generated/types` for [API consumers](api/api.md).                                                          |
| `npm run docs`   | Generate a local TypeDoc reference.                                                                                                  |
| `npm run format` | Format project files including Svelte components.                                                                                    |

## Build modes

A fresh local installation also needs `npm run pack` to compile the four GM macros from `packs-src/service-transitions`. Subsequent builds preserve the compiled pack. Release preparation compiles it from source.

| Command         | Behavior                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`   | One development build, source maps, readable JavaScript, and a development lock file        |
| `npm run watch` | Development build followed by TypeScript/style rebuilds and static-resource synchronization |
| `npm run hot`   | Local Vite proxy, CSS hot updates, and full-page reloads for runtime/static changes         |
| `npm run stage` | Compact local build with the development lock retained                                      |
| `npm run build` | Compact production build without the development lock                                       |
| `npm run clean` | Remove generated files for this module while preserving live compendium packs               |

`BUILD_MODE` is an explicit compile-time constant. Do not infer the configured build mode from `import.meta.env.DEV`: Vite's `--mode development` and `NODE_ENV` are separate settings.

### Watch mode

```sh
npm run watch
```

Vite rebuilds Svelte, TypeScript and styles. A resource watcher also synchronizes new, changed, and deleted files in `src/lang`, `src/templates`, and `src/assets`, together with `src/module.json`. Reload Foundry after changes.

If you change the module id, stop the watcher, rebuild, and create the new link before restarting. A running watcher refuses to write a new identity into the old module directory.

### Hot mode

Build and link the module once, start Foundry, then run:

```sh
npm run hot
```

Open the Vite URL, normally `http://127.0.0.1:30001`, instead of the direct Foundry URL. Requests outside this module are proxied to Foundry, including its socket connection.

Svelte components and styles support hot updates. Runtime TypeScript, manifest, translation, template, and asset changes reload the page. A full reload recreates the hooks and application state. The dev proxy serves a virtual module entry and stylesheet response, so it does not create dummy files in the repository root.

### Output ownership and custom destinations

Builds use `dist/item-piles-qol`. An ownership marker beside that directory identifies it as generated by this checkout. Cleanup refuses an existing nonempty directory without a matching marker, and it refuses an output directory that is itself a symbolic link.

To build elsewhere:

```sh
npm run build -- --out-root .local-build
```

This produces `.local-build/item-piles-qol`. Existing sibling directories are not cleaned. Every normal build preserves `packs/` inside its managed module directory, including changes made in Foundry. Release preparation uses a separate staging directory so those editable packs are not accidentally packaged.

## Verification and releases

Run `npm run check` and review the [Foundry checks](verification.md). The [release guide](releasing.md) covers manual version selection, packaging and verification. Keep the module ID, stored settings and gift flags stable across upgrades. Record template changes in the [upstream baseline](upstream.md).
