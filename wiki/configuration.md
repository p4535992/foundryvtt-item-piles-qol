# Project configuration

Vite compiles Svelte 5 components, TypeScript and the JavaScript feature services into one Foundry module.

## Module identity

Keep the ID `item-piles-qol` stable so existing worlds can still find their settings, reservations and receipts. Check these values when updating the package.

| File                       | Required identity values                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/module.json`          | `id`, `title`, and `version`, plus module authors and project URLs                                              |
| `package.json`             | `name` matching the module id and `version` matching the manifest, plus package authors and repository metadata |
| `src/scripts/constants.ts` | Explicit exported string literals `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION` matching the manifest       |
| `src/lang/*.json`          | One root key equal to the exact `id` from `src/module.json` in every language                                   |

Keep versions as strict unprefixed SemVer, such as `14.0.0` or `14.0.1-rc.1`. Runtime code imports the constants; build and source checks validate their equality with the JSON metadata. Derived paths, query names, and localization keys must not introduce another hard-coded module identity.

For example, if the manifest sets `"id": "item-piles-qol"`, each language file has this structure.

```json
{
    "item-piles-qol": {
        "Application": {
            "Title": "Module settings"
        }
    }
}
```

Keep each language’s existing keys and translated text when updating the root. Build, watch and hot mode validate the root and preserve the original file bytes. Sass receives the module ID from Vite as `$module-id`.

After editing package metadata, run `npm install --package-lock-only` to refresh `package-lock.json`. Check the result with `npm run check`.

The package entry is `main: "module.js"`, and package license metadata is `"SEE LICENSE IN LICENSE"`. Foundry loads the entry listed in `esmodules`. The distribution includes the [project license](../LICENSE) and the [license notices in the README](../README.md#license).

The source manifest retains its boolean `"socket": true`. The runtime convenience alias at `game.modules.get(MODULE_ID).socket` must not become a manifest value. The native query service is canonically available at `game.modules.get(MODULE_ID).api.socket`; see [runtime](runtime.md) for the guarded alias and serialization checks.

## Component configuration

- `vite.config.ts` loads the Svelte plugin and prefixes component style hashes with the manifest ID. Use `<script lang="ts">` for type annotations.
- `tsconfig.json` includes the Svelte and TypeScript source files. `svelte-check` treats component warnings as failures. The Node tools use `tsconfig.build.json`.
- `eslint.config.js` combines the recommended Svelte rules with the TypeScript parser and Foundry globals.
- `.prettierrc.json` loads `prettier-plugin-svelte`. The pre-commit hook uses this configuration for staged components.

## Formatting conventions

| File type                              | Indentation | Formatter behavior                                                                |
| -------------------------------------- | ----------- | --------------------------------------------------------------------------------- |
| General default                        | 4 spaces    | Preferred print width 120; LF line endings                                        |
| TypeScript, JavaScript, `.mjs`, `.cjs` | 2 spaces    | Prettier with language-specific parsers                                           |
| JSON                                   | 2 spaces    | Prettier's JSON formatter                                                         |
| YAML, `.yml` and `.yaml`               | 2 spaces    | Prettier's YAML formatter                                                         |
| SCSS and CSS                           | 4 spaces    | `scss` parser, with no required formatting pragma                                 |
| HTML                                   | 4 spaces    | `html` parser with whitespace sensitivity set to `ignore`                         |
| Svelte `.svelte`                       | 4 spaces    | Svelte plugin for component markup, TypeScript and CSS                            |
| Handlebars `.hbs`                      | 4 spaces    | Optional `angular` parser convention, with whitespace sensitivity set to `ignore` |

Svelte handles the settings window and both review dialogs. The Handlebars override applies to optional `.hbs` files in derived modules.

`.editorconfig` mirrors the formatting rules. Markdown preserves trailing spaces for intentional line breaks.

Run the separate checks when development dependencies are installed:

```sh
npm run lint
npm run format:check
```

Use `npm run format` to apply formatting and review the resulting diff. Formatting
is handled by Prettier, not duplicated across ESLint spacing, indentation, quote,
semicolon, and line-length rules.

## ESLint environment boundaries

| Scope                                           | Available globals                                                      |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `src/**/*.ts`                                   | Browser and Foundry declarations in tsconfig.json and src/foundry.d.ts |
| `build/`, `tests/`, and root `*.config.*` files | Node globals                                                           |
| `.cjs` files                                    | CommonJS source type; Node globals are scoped to tooling locations     |

The readonly Foundry list is `Hooks`, `game`, `ui`, `foundry`, `CONFIG`, `CONST`,
`canvas`, and `Handlebars`. `BUILD_MODE` is a readonly compile-time value supplied
by the Vite configuration. Add other globals only when the module actually uses
them. Optional integrations can be accessed explicitly through `globalThis`.

Do not add Node globals to a shared configuration block that also matches runtime
source. Flat configuration merges globals, so a later browser block would not
remove `process`, `Buffer`, or `require`. The separate scopes help catch accidental
Node-only code before it reaches Foundry's browser.

ESLint checks `src/scripts/`, including the attributed shim. Isolated runtime tests cover the shim’s behavior.

## Selected semantic rules

The baseline is `@eslint/js` recommended. Existing recommended errors are not
downgraded to warnings by repeating the older configuration's full rule list.

| Rule or group                               | Purpose                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `array-callback-return`                     | Catch missing return values in transformations such as `map`                                             |
| `eqeqeq` with a null exception              | Require strict equality while allowing the intentional `value == null` check for both null and undefined |
| `no-duplicate-imports`                      | Keep imports and re-exports from the same module consistent                                              |
| `no-eval`, `no-implied-eval`, `no-new-func` | Prevent accidental construction/execution of code from strings                                           |
| `no-new-wrappers`                           | Avoid boxed primitive values                                                                             |
| `no-throw-literal`                          | Prefer error objects over literal values                                                                 |
| `no-var`                                    | Use lexical declarations                                                                                 |
| `no-unused-vars`                            | Report unused code while allowing intentionally ignored names prefixed with `_`                          |
| `no-void` with statement use allowed        | Permit deliberate detached operations such as `void promise.catch(...)`                                  |
| `no-console: off`                           | Allow the module logger and command-line utilities to report useful information                          |

The runtime uses the recommended typescript-eslint rules and strict TypeScript checks with the Foundry v14 declarations.

JavaScript syntax uses the standard ESLint parser with `ecmaVersion: "latest"`.

## Git and generated files

`package-lock.json` belongs in version control. It records the dependency graph
used by `npm ci`; it is ignored only by the formatter. Dependencies, generated
module output, release artifacts, temporary release staging, Vite caches, test
fixtures, and coverage output are not source files.

`foundryconfig.json` and environment files can contain personal paths or local
configuration. They are ignored; the example configuration is maintained in the
repository. Editor-local directories and ordinary operating-system files are also
ignored.

`.gitattributes` normalizes text to LF and treats binary media as binary. SVGs stay
text files. Release contents are controlled by the packaging machinery in
`build/`, alongside the developer commands. The project does not use
`export-ignore` to remove its README or other
required package files. Use `npm run check` to validate the production output.
