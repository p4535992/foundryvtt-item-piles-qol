# Build and development tools

This directory contains the TypeScript scripts that Node 24 runs directly for local Foundry development, Vite builds, compendiums, and release packaging.

Run `npm run typecheck` to check both the browser and Node projects. Prefer the npm aliases so the command interface remains independent of file placement:

| File              | Command                                                             | Purpose                                                                                       |
| ----------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| clean.ts          | `npm run clean`                                                     | Clean marked module output while preserving live compendiums                                  |
| packs.ts          | `npm run pack` / `npm run unpack`                                   | Compile or extract declared compendiums                                                       |
| link.ts           | `npm run link`                                                      | Link the built module to the configured Foundry Data directory                                |
| foundry.ts        | `npm run foundry -- --version 14`                                   | Start the selected local Foundry installation                                                 |
| upstream.ts       | `npm run upstream:check`                                            | Explicitly compare the reviewed upstream source files                                         |
| check-source.ts   | `npm run lint:json`                                                 | Validate JSON, literal identity constants, three-way version equality, and translation source |
| build.ts          | `npm run build` / `npm run dev` / `npm run watch` / `npm run stage` | Build the module using Vite                                                                   |
| release.ts        | `npm run release:prepare`                                           | Build and package a release in isolated staging                                               |
| check-dist.ts     | `npm run check`                                                     | Check the production distribution using freshly compiled packs in temporary storage           |
| verify-package.ts | `npm run verify:package`                                            | Verify a built module or release archive                                                      |

## Module identity

Edit the [module identity files](../wiki/configuration.md#module-identity) directly. Each `src/lang/*.json` file must have a single root key equal to the manifest ID. The build validates and copies the original translation files unchanged.

## Work with one compendium

Select a pack by its exact name in src/module.json:

```sh
npm run pack -- --pack example-items
npm run unpack -- --pack example-items
```

Without `--pack`, the command processes every declared pack. Unknown names fail before loading the compendium library. Existing output requires `--force`; close Foundry and preserve any edits before replacing it.

Pack sources live in packs-src/&lt;pack-name&gt;/ and compiled databases live in dist/&lt;module-id&gt;/packs/. The tools do not apply game-system-specific migrations, reset document ownership, or normalize authored item names.

## Shared implementation

The commands use `config.ts` for project paths and module metadata. The build reuses `clean.ts` to preserve development compendiums. Release preparation runs `packs.ts` against its own staging directory.

The [project README](../README.md#features) links to the GM and player guides. The [developer guides](../wiki/development.md#developer-guides) cover setup, configuration and verification. Build scripts are excluded from the installed module and its release ZIP.
