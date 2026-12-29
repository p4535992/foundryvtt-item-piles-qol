# Runtime architecture

Foundry VTT 14 loads `module.js` from the built package. The Svelte template provides the TypeScript entry point, settings window, query service, and build tools. The existing JavaScript inventory and scene services retain the QoL document operations and recovery protocol.

## Source layout

| Path                                                         | Responsibility                                                                                |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `src/module.json`                                            | Package identity, compatibility, resource paths, and source version                           |
| `src/module.ts`                                              | Stylesheet import and one call to register lifecycle hooks                                    |
| `src/scripts/constants.ts`                                   | Literal `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION`; derived paths and translation keys |
| `src/scripts/hooks/`                                         | Foundry `init`, `setup`, and Item Piles `item-piles-ready` handlers                           |
| `src/scripts/api.ts`                                         | `ModuleApi`, readiness, status, and settings-window access                                    |
| `src/scripts/module-registry.ts`                             | API attachment and guarded runtime socket alias                                               |
| `src/scripts/socket/module-socket.ts`                        | `ModuleSocket`, backed by native Foundry queries                                              |
| `src/scripts/socket/handlers.ts`                             | Named remote actions and their authorization policies                                         |
| `src/scripts/socket/socketlib-proxy.ts`                      | Opt-in socketlib-style instance methods over the native service                               |
| `src/scripts/settings.ts`                                    | Registration and access for the real client debug setting                                     |
| `src/scripts/handlebars-helpers.ts`                          | Module-scoped template helper registration during init                                        |
| `src/scripts/logger.ts`                                      | Module diagnostics and user-facing error reporting                                            |
| `src/scripts/applications/module-settings.ts`                | `ModuleSettingsApplication`                                                                   |
| `src/scripts/wrappers.ts`                                    | Shared libWrapper registration helper                                                         |
| `src/scripts/lib/libwrapper-shim.ts`                         | Attributed, limited libWrapper fallback                                                       |
| `src/lang/`                                                  | Translation JSON with the manifest ID as the only root key                                    |
| `src/scripts/applications/svelte-application.ts`             | Native ApplicationV2 host for Svelte components                                               |
| `src/scripts/applications/components/module-settings.svelte` | Localized settings component                                                                  |
| `src/scripts/stores/debug.ts`                                | Reactive client preference and listener cleanup                                               |
| `src/scripts/integrations/index.ts`                          | Required Item Piles host checks and ready event                                               |
| `src/styles/module.scss`                                     | Styles scoped using injected `$module-id`                                                     |
| `src/assets/`                                                | Static assets, including the reusable module icon                                             |
| `src/scripts/features/index.js`                              | Registers the optional features, including Workbench and Closing Time                         |
| `src/scripts/features/common/`                               | Shared document checks, quantities, service types, settings, GM queries and payment helpers   |
| `src/scripts/features/closing-time/`                         | Calendar registry, civil date rules, access checks, service editor and token visibility       |
| `src/scripts/features/transfers/`                            | Ownership checks, sheet actions, transfer limits and gift recovery                            |
| `src/scripts/features/scene-loot/`                           | GM toolbar actions and live checks when collecting or splitting loot                          |
| `src/scripts/applications/reviews.ts`                        | Svelte reviews in Foundry dialogs                                                             |

## Identity and generated resources

Only `src/module.json`, `package.json`, and `src/scripts/constants.ts` need manual identity edits. Keep the three versions identical, the package name equal to the module id and `MODULE_ID`, and the manifest title equal to `MODULE_TITLE`. Constants are explicit exported string literals; paths, query names, and localization keys derive from them.

Each translation file uses the current module ID as its only root key. Build, watch and hot mode validate the ID and pass the file through unchanged. Sass receives `$module-id` from Vite, so `.#{$module-id}` scopes the generic `.module-settings` styles. Application class names and template filenames remain generic. See [configuration](configuration.md) for the identity contract.

Release packaging preserves the source version and generates release URLs. The API reports the installed package version, with `MODULE_VERSION` as a development fallback.

## Initialization and readiness

| Stage              | Work                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `init`             | Publish the API, verify the host is active, register preferences and add GM scene controls.                         |
| `setup`            | Read client settings, configure logging and register configured wrappers.                                           |
| `item-piles-ready` | Check the host API, register query actions, enable the socket and sheet handlers, then emit `item-piles-qol.ready`. |

Scene controls register early so Foundry includes them when building the toolbar. Their actions wait for `api.whenReady`. The two inventory reservation hooks use the names exposed by `game.itempiles.hooks.ITEM` with the customary event names as fallbacks. QoL works with existing piles and requires no new pile type.

Foundry does not await promises returned by hook callbacks. The API therefore owns a `whenReady` promise. Add new asynchronous startup work to this sequence before marking the module ready.

After `init`, a macro can open the settings window with the public API.

```js
const api = game.modules.get("item-piles-qol").api;
await api.whenReady;
await api.openSettings();
```

Import `MODULE_ID` from the constants module when writing module source. In a browser console, substitute the literal id from your manifest. Integrations initialized before this module should look up the API from their `ready` hook or observe `MODULE_ID + ".ready"`.

| API member                   | Contract                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| `id`                         | Module id                                                                           |
| `title`                      | Module title                                                                        |
| `version`                    | Installed package version, with the literal source constant as fallback             |
| `ready`                      | Whether initialization completed successfully                                       |
| `status`                     | `initializing`, `ready`, or `failed`                                                |
| `error`                      | Preserved initialization error, or `null`                                           |
| `whenReady`                  | Promise resolving to the API or rejecting with the initialization failure           |
| `open()`                     | Wait for readiness and render the settings application                              |
| `transferItem(item, target)` | Offer a live embedded item to a destination actor. See the [API guide](api/api.md). |
| `openSettings()`             | Alias for `open()`                                                                  |
| `getStatus()`                | Read-only status snapshot                                                           |
| `socket`                     | Canonical `ModuleSocket` service; present from init, inactive until readiness       |

`getStatus()` returns `{ id, title, version, ready, status, socketActive, socketProvider }`. The provider is `"foundry"` while the service is active and `null` otherwise.

Concurrent opening calls share the same in-flight operation and application instance. Rendering failures permit a later opening attempt; initialization failures remain failures for that page session. Startup errors are reported, and the readiness promise retains the original rejection.

## Public socket access

Use **`game.modules.get(MODULE_ID).api.socket`** as the canonical service path. After readiness, while the service is active, the public convenience alias is **`game.modules.get(MODULE_ID).socket`**. Both refer to the same service instance.

```js
const module = game.modules.get(MODULE_ID);
const api = module.api;
await api.whenReady;

const socket = api.socket;
const runtimeAlias = game.modules.get(MODULE_ID).socket;
console.assert(runtimeAlias === socket && socket.active);

const gmStatus = await socket.executeAsGM("getStatus", {}, { timeout: 5000 });
console.log(gmStatus);
```

Foundry's `module.socket` field is also the core manifest flag. The source manifest keeps `"socket": true` as a boolean. The registry helper installs the runtime alias only when it finds an independent writable boolean property and confirms that `module.toObject(true).socket` and `module.toJSON().socket` remain boolean. It restores the original property if serialization changes and refuses unknown accessors.

This guard is a deliberate compatibility check, not evidence of completed Foundry runtime verification. Test the alias and manifest serialization on the actual supported build. The service uses native query APIs; enabling the raw module socket namespace in the manifest does not make raw messages part of this service.

## Native query contract

`ModuleSocket` is an original adapter over [CONFIG.queries](https://foundryvtt.com/api/v14/variables/CONFIG.queries.html), [User.query](https://foundryvtt.com/api/v14/classes/foundry.documents.User.html#query), and [User.queryMany](https://foundryvtt.com/api/v14/classes/foundry.documents.User.html#queryMany). It uses core request handling and timeouts.

Register each action on every client at `item-piles-ready`.

```js
moduleSocket.register(
    "readSummary",
    async (payload, { user }) => ({ requesterId: user.id, requested: payload.label }),
    {
        authorize: (user, payload) => user.active && typeof payload.label === "string",
    },
);
```

The service prefixes the action with `MODULE_ID + "."`. Action names start with a letter and contain only letters, digits, underscores, or hyphens. Duplicate or conflicting registrations are refused. Repeating the same registration is safe only when its handler, policy, and registry entry are unchanged.

The handler receives `(payload, { user })`. The authorization function receives `(user, payload)` and may be asynchronous; it must resolve to exactly `true`. Omitting it permits GM callers only. The base module registers only `getStatus`, with an explicit policy allowing active users to read its status. It registers that operation separately on the native and compatibility interfaces.

The service resolves the caller from core's query context back to the canonical active User in `game.users`. A claimed user id inside the payload never replaces that caller. Feature handlers must still validate operation-specific fields, ownership, and permissions before making changes. The current caller also needs the core [QUERY_USER permission](https://foundryvtt.com/api/v14/variables/CONST.USER_PERMISSIONS.html).

Payloads must be JSON objects or arrays, without cycles or class instances. Return a JSON value from the handler; use `null` when there is no result. Document instances, functions, undefined values, and Error objects are not serializable service results.

| Method                                                         | Behavior                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `executeAsUser(action, userId, payload = {}, options = {})`    | Query one active user and return its result                                       |
| `executeAsGM(action, payload = {}, options = {})`              | Query the one user selected by `game.users.activeGM`; fail when none is available |
| `executeForUsers(action, userIds, payload = {}, options = {})` | Query a unique set of active users; duplicate ids are queried once                |
| `executeForEveryone(action, payload = {}, options = {})`       | Query all active users, including the current user                                |
| `executeForOthers(action, payload = {}, options = {})`         | Query active users other than the current user                                    |

`options.timeout` is a positive finite duration in milliseconds; the service default is 10,000 ms. Self-targeted calls use the same native query path and authorization checks. Unknown or inactive targets fail explicitly.

Multi-user methods return core's `Map<User, PromiseSettledResult>` unchanged. Inspect each outcome:

```js
const results = await api.socket.executeForEveryone("getStatus");
for (const [user, outcome] of results) {
    if (outcome.status === "fulfilled") console.log(user.name, outcome.value);
    else console.warn(user.name, outcome.reason);
}
```

These calls collect settled outcomes; they do not promise socketlib's fire-and-forget broadcast semantics. Errors propagate through core's promises or individual settled results. There are no automatic retries or alternate transports. A timeout is not a safe signal to repeat a write: the remote action may already have run. Define an explicit idempotency policy before adding retries to a mutating feature.

Socketlib remains useful for projects with different compatibility or API requirements. Its [current README](https://github.com/farling42/foundryvtt-socketlib/blob/develop/README.md) recommends considering native queries on Foundry 14+, and its [official package](https://foundryvtt.com/packages/socketlib) declares Foundry 14 compatibility. This starter has no socketlib dependency, fallback, or copied socketlib implementation.

## Opt-in SocketlibProxy

`ModuleSocket.compat` lazily creates and caches a `SocketlibProxy` backed by that service. Register compatibility handlers on every client inside `registerSocketHandlers` during init, then wait for `api.whenReady` before executing them. The starter registers its read-only `getStatus` operation on both interfaces during init, so both share the same readiness and lifetime.

After readiness, **`game.modules.get(MODULE_ID).socket.compat`** and **`game.modules.get(MODULE_ID).api.socket.compat`** refer to the same proxy. Its `active` and `provider` getters reflect the native service. It introduces no independent transport or socketlib readiness event.

The proxy's calls use variadic handler arguments. `executeAsGM` and `executeAsUser` await and return the result; `undefined` results are preserved. The `executeFor*` methods resolve after initiating native fan-out, including self-targeted queries, without awaiting remote handlers. Later failures go to an error reporter, with `logger.error` as the default. Use the unchanged native API when the caller needs per-user settled outcomes or explicit per-call timeout options.

Registration defaults to GM caller authorization. An explicit `authorize(user, ...args)` policy can permit other callers and must resolve to exactly `true`. Ordinary function handlers receive a frozen `this.socketdata.userId` from the canonical core caller; arrow functions retain lexical `this`. QUERY_USER, JSON serialization, native timeouts, and operation-specific permission checks still apply.

The [socketlib migration guide](socketlib-migration.md) lists the supported instance methods, handler-reference lookup, recipient selection, lifecycle helpers, and error behavior. This is an original API adapter, not a replacement for every socketlib integration or its global API.

## Settings application, localization, and styles

`ModuleSettingsApplication` renders its Svelte component inside the content element of Foundry’s `ApplicationV2`. Select **Module settings** from the module's settings panel or call `api.openSettings()`. Both routes use the same window. The [Svelte guide](svelte.md) describes the view store, reactive updates and cleanup.

Debug logging defaults to false and applies only to the current client. The module registers the setting during init and reads saved values from setup onward. The component builds translated labels with `game.i18n.localize` and `translationKey`.

The [Svelte guide](svelte.md) describes the two modal reviews and their cleanup. Single-item quantities and gift consent still use native dialogs.

## Closing Time

The GM chooses one calendar in `closingTimeProvider`. At setup QoL registers cancelable Item Piles hooks before the service modules register their render handlers. Activation starts the selected adapter and indexes enabled schedules. Off removes calendar and document subscriptions and hides the editor and hours. With a calendar selected, the GM can edit hours from Actors and sheet headers independently of Transfers and pile preparation.

The controller serializes provider changes. A generation and an abort signal invalidate pending work. The GM editor submits versioned schedules through `closingTimeSave` to the active GM. It rechecks sender, target, type and revision before writing `flags.item-piles-qol.closingTime`. Public event reads are shared within the current client and date range. Incomplete results suspend access. The Svelte 4 windows use a synchronous hook to consult the same access checks as the main bundle.

The [verification matrix](features/closing-time-integrations.md) records supported public APIs and the limitations of individual operations. [GM guide](features/closing-time.md) · [Player guide](features/closing-time-player.md)

## Item transfers

Each feature in the registry registers its settings during Foundry's `init`. Features that depend on the Item Piles API can also register an activation callback at `item-piles-ready`. Transfers owns the sheet controls, inventory operations and recovery queries. Disabling it still allows a previously accepted offer to finish. [Feature registry](../src/scripts/features/index.js) · [Transfers](../src/scripts/features/transfers/index.js)

An eligible sheet drop or an explicit macro starts a single transfer. Token drops stay with Item Piles. PF2e, SF2e and sheets exposing native actor moves keep their own drop handling. The GM can also turn off QoL sheet drops independently. The item sheet's gift shortcut uses the native Item Piles picker when available.

The owned actor header action **Move selection** opens one review of loose items. On confirmation, the sender checks live ownership, available amounts, exclusions and pending reservations before passing the selection to Item Piles in one GM-backed request. World actors and owned visible scene tokens can be destinations. Linked tokens sharing an inventory appear once. Containers and their contents use the native sheet workflow.

For an owned move with automatic merging and an active GM, the sender calls `game.itempiles.API.transferItems`. With no GM, or when the user requests a separate stack, Foundry 14 batches the target addition and the source decrement or deletion in a single request.

For a gift, the sender broadcasts an opaque `TRANSFER_REQUEST` on the module channel. The selected owner retrieves the offer through a targeted native query. Each decision is matched to the user supplied by Foundry and the sender's active offer. The recipient checks live documents, both owners and the available quantity before displaying the request.

A decline ends a new offer without document writes. On acceptance the sender can delegate a merge to Item Piles if a GM is online. Otherwise the sender reserves the item with a pending flag. The recipient submits one batch containing the inventory credit and a receipt on their User document. A `TRANSFER_COMMIT` query lets the sender verify the receipt and debit the source. The recipient clears the receipt after acknowledgement.

Unanswered requests expire after two minutes. For an interrupted accepted transfer, the original sender can use **Resume transfer** on the item sheet. The source flag retains the transaction ID, destination and quantity across reloads. A matching receipt lets the recipient acknowledge delivery again without adding inventory twice. If the source quantity or permissions changed, the operation reports a conflict for the players to reconcile.

### Which actions belong to Item Piles QoL?

Check the operator's workflow with QoL disabled before adding an action. Include the active system, its Item Piles integration, the user's ownership and the world's settings. Use an existing control when it completes the task. Where a sheet lacks an entry point, open the existing dialog. Where only the operation is exposed, collect the missing input and pass it to the public API.

These workflows use Item Piles 3.4.0.

- **Give an item.** Dropping it onto another player's token already offers the recipient a choice to accept or decline when giving is enabled. The native flow can route between two online owners and commit changes on their respective clients. A GM-less gift alone is therefore already covered. The separate `giveItem(item)` entry point opens a recipient and quantity picker, and the D&D 5e companion already adds this action to the item menu. Use that picker on sheets missing a way to open it. Its public signature takes the item only, so invoking it after a destination was chosen would ask the user to choose again. [Native gift handling](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/API/private-api.js#L2118-L2251) · [Gift API](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/API/api.js#L2816-L2828) · [D&D 5e menu](https://github.com/fantasycalendar/FoundryVTT-ItemPilesDnD5e/blob/1.2.0/dist/versions/2.4.1.js#L193-L205)
- **Negotiate a trade or pay in coins.** The player list opens native trading. Both parties can offer several items and currencies. Adding an item after approval resets the agreement. Pile inventories also support exact currency transfers. These workflows already have player-facing controls. [Trading guide](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/docs/trading.md) · [Pile currency handling](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/stores/item-pile-store.js#L732-L738)
- **Move selected gear between owned sheets.** Check single-item drops on the actual sheet first. PF2e's Foundry 14 sheet already handles quantity, stacking and the destination container. The QoL actor header lets the user select several stacks, choose the amounts and confirm once. Item Piles accepts an array in `transferItems` and sends it through the GM. If no GM is connected, QoL uses Foundry’s document batch for ordinary inventories owned by the same caller. [D&D 5e walkthrough](verification.md#transfers-between-owned-characters). Container contents need the active integration's transfer rules. [PF2e sheet](https://github.com/foundryvtt/pf2e/blob/v14-dev/src/module/actor/sheet/base.ts#L1183-L1224) · [Item Piles transfer API](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/API/api.js#L1574-L1638)
- **Split loot among selected tokens.** A lootable pile can already show **Split All**. Its button uses the default recipients. The Scene Loot tool previews the selected tokens, counts linked tokens sharing one inventory once, and passes the chosen recipients as `targets` to `splitItemPileContents`. Item Piles computes and distributes each share. [Split All button](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/applications/item-pile-inventory-app/item-pile-inventory-shell.svelte#L133-L138) · [Default recipients](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/stores/item-pile-store.js#L750-L752) · [Explicit recipients](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/API/api.js#L1288-L1318)

Ordinary canvas drops pass directly to Item Piles. Its pre-drop and pre-gift hooks protect a reserved QoL item from starting another gift. The D&D 5e companion supplies its own Give action. QoL exposes recovery independently of whether that action is enabled. [UI handlers](../src/scripts/features/transfers/ui.js) · [Native canvas routing](https://github.com/fantasycalendar/FoundryVTT-ItemPiles/blob/3.4.0/src/API/private-api.js#L1904-L1932)

## Scene Loot

[Scene Loot](../src/scripts/features/scene-loot/index.js) registers the two GM token tools at init so Foundry includes them when it constructs the scene toolbar. The world switch defaults to off and takes effect on reload. This feature calls the Item Piles public API directly and uses no transfer settings or QoL socket messages.

The review holds token IDs and their actor UUIDs from the active scene. Confirmation resolves the same tokens again and checks their roles and pile options. Collection omits the destination from the source inventories and calls `combineItemPiles`. Splitting passes the chosen pile and explicit recipients to `splitItemPileContents`. Item Piles applies quantity, currency, sharing and empty-pile cleanup rules.

## Optional libWrapper integration

Closing Time registers a MIXED wrapper for `game.itempiles.API.rattleItemPile` when available. It delegates unchanged while off. Item Piles 3.4.0 ignores the return value of its pre-rattle hook. The other access checks use cancellable hooks or QoL actions.

The adapter selects `globalThis.libWrapper` when available. Its attributed fallback supports basic methods and getters/setters through explicit property paths, preserving the wrapped context and result. It does not promise complete libWrapper priorities, conflict handling, or unregistration. Features needing the full library should declare that dependency.

A successful fallback registration logs a warning once and schedules a localized GM notification after Foundry is ready. An unchanged starter has no fallback registration to warn about. Preserve the Rui Pinheiro attribution and the full notices in the distribution.

## Development reloads

Svelte components and CSS can update through Vite hot replacement. Runtime TypeScript, templates, translations, manifest, and asset changes use full-page reloads so registration and readiness restart coherently. There is no custom runtime HMR protocol or automatic rerender of other modules.

## Runtime smoke test

Use a licensed Foundry installation and a disposable world. Record the exact Foundry build and client roles in [verification](verification.md) before setting `compatibility.verified`.

1. Install the built ZIP or link the build, enable the module, and reload. Confirm clean initialization with a GM and player client.
2. Retrieve `game.modules.get(MODULE_ID).api`, await `whenReady`, and check its identity, ready status, and `getStatus()` snapshot.
3. Confirm that `game.modules.get(MODULE_ID).socket` is the active `api.socket` instance. Check that both `toObject(true).socket` and `toJSON().socket` still equal the manifest's boolean. Exercise Foundry's module management and serialization paths.
4. Open the settings window with both public opening methods. Toggle debug, close, reopen, and reload. Confirm persistence for that client, correct localization, and unchanged global hook debugging.
5. Call `Promise.all([api.open(), api.openSettings()])` and confirm a single application instance and no duplicate listeners.
6. Exercise `getStatus` against one user, the active GM, everyone, and others. Inspect each multi-user outcome. Check behavior with QUERY_USER allowed and denied, no active GM, a disconnected target, and a timeout.
7. For any new mutating action, verify that unauthorized callers are rejected before changes occur, including a payload containing a false caller id. Test its actual feature-specific ownership policy.
8. Change the ID in a test copy’s manifest, package, constants and translation roots, rebuild, and verify translated keys, style scoping, Svelte CSS hashes, API identity, and query names. Test translation/style changes in watch and hot mode.
9. If a feature adds a wrapper, test real libWrapper and each supported fallback scenario explicitly.
10. If using `.compat`, check the same proxy through both public paths, result-returning `getStatus` calls, current-GM selection, and broadcasts with a GM and player. Confirm that awaiting a broadcast does not await any recipient, that failed recipients reach the error reporter, and that canonical caller authorization also applies to self-targets. Follow the migration guide's [runtime checklist](socketlib-migration.md#runtime-validation).

Controlled Node tests do not establish real Foundry socket delivery, caller context, rendering, browser timeouts, multiplayer behavior, or runtime alias compatibility. Complete those checks on the installed package.

## Quartermaster pile type

`features/quartermaster` registers `quartermaster-qol`. Each adapter under `integrations/<module-id>` implements the [provider contract](../src/scripts/features/quartermaster/integrations/types.ts). Register it in `integrations/registry.js` and add a localized provider switch. The station flag `flags.item-piles-qol.quartermaster` stores provider IDs paired with actor UUIDs and the visitor options. The view is rebuilt from the live documents. The native module owns each movement.

`common/group-storage.js` exposes optional material sources and GM collection destinations. Workbench and Enchanter discover them through the shared storage helpers. Scene Loot requests destinations only in Collect mode. The `quartermasterReservation` user query reserves a store on the active GM. It has a separate reservation table from Enchanter. Each line rechecks the station, permissions and stock before the provider runs. A batch stops on the first uncertain result. Completed moves remain in the native inventories.

## Enchanter pile type

`features/enchanter` registers `enchanter-qol` independently of Workbench. Both features use the same station access checks, document sheet helper, confirmation dialog builder and name search. The GM stores the optional note in the Item Piles configuration and the selected module IDs under `flags.item-piles-qol.enchanterProviders`. An absent list enables every compatible module, while an empty list disables all of them. The station stores action choices in `flags.item-piles-qol.enchanterOperations`. The GM can also explicitly change the native `flags.beavers-imbued-gear.forge` flag.

Each adapter in `integrations/<module-id>` supplies the [provider contract](../src/scripts/features/enchanter/integrations/types.ts). Providers use installed manifests for system and dependency checks. Item inspection returns display data and possible actions. Direct actions re-read the item, available actions, material UUID, quantities, ownership and station access before and after confirmation. A local guard suppresses duplicate confirmations. After confirmation the active GM issues an actor reservation to the authenticated owner. It renews every 30 seconds and expires after 90 seconds without renewal. The guard covers direct Enchanter calls while that GM is online. Native windows, other clients acting outside Enchanter and GM failover are outside its scope. The client runs the provider under the visitor’s permissions and releases the reservation in a finally block. Workbench and Enchanter share vault discovery and transfer verification in `common/vault-storage.js`. An Enchanter withdrawal transfers a single reviewed unit from the named vault to the character. The provider owns effects, checks and consumption. Native windows keep their own permissions and target selection. See the [integration matrix](features/enchanter.md#module-support).

## Workbench pile type

`features/workbench` handles `workbench-qol` through the Item Piles pre-render hook. A Svelte 5 window keeps the station, visitor and local token separate. It rechecks access and the selected module before dispatch and reads recipes again before acting on a selection. The window combines independent recipe lists and keys each row by module and native recipe ID. A failed or delayed list leaves other providers available. The display model lives only in the open window. The GM saves `workbenchProviders`, `workbenchDeposits` and `workbenchWithdrawals` under `flags.item-piles-qol`. Item Piles stores the optional `workbenchNote` in its own pile configuration.

The optional `workbenchExperiments` flag stores an array of enabled provider IDs. Missing or empty means no experiments. An adapter may expose a native window only, or an inventory projection and a mixture action. Recheck access, provider, system, components and quantities before submission. The selected character is the sole source. Each provider owns discovery and consumption. The shared sheet keeps the last reported outcome in memory. An absent response leaves the result unknown.

Remote material withdrawal defaults to off. The shared sheet calculates a shortfall for one craft from visible, fixed quantities. It proposes stacks from a single accessible vault. After confirmation, recheck the visit, recipe, GM availability, station setting, vault grants, bank access, stack IDs, revisions and quantities. A single Item Piles `transferItems` call moves the approved quantities. If the returned quantities differ, the player should inspect both inventories. Workbench never retries a transfer automatically.

For a confirmed deposit, resolve the native recipe again and compare the selected physical item’s UUID, revision and usage details. Recheck visit permissions, the station’s deposit setting and compatibility with Item Piles. A single call to `transferItems` moves the document. Item and journal hooks refresh the cards after native changes.

For providers with `canLink`, the active GM processes `workbenchLink` requests in order per station. The handler checks the authenticated sender, character, station settings and native permissions. Each entry in `flags.item-piles-qol.workbenchLinks` holds a provider ID and recipe UUID. Only recipes in the visitor’s own visible list can receive the station badge. Only GMs can unlink entries.

Every [crafting integration](../src/scripts/features/workbench/integrations/types.ts) owns its API checks, player controls and optional read-only recipe projection. Register it in `workbench/integrations/registry.ts`. Declare `capabilities` and record `testedVersion` after verification in Foundry. A client may narrow its capabilities when optional APIs are absent. Version warnings for Workbench are advisory. Keep calls to the external module inside its adapter. [GM and integration guide](features/workbench.md)

The catalog indexes visible names, books, materials, tools and results from each adapter’s synchronous `preview()`. It leaves asynchronous `prepare()` calls for the selected sheet. Only a positive provider response with a start action qualifies for **Craftable**. The catalog, material filter and experimentation picker reuse the local `lib/name-search` index for each visible list. Suggestions never supply document IDs or authorize consumption.

The world setting `workbenchStackIngredientsByName` defaults to true. For ordinary items `matchMaterials` groups exact names within one inventory and prefers matching UUIDs and sources. The recipe retains its native references. Tools, currencies, special requirements and alternatives keep their provider rules. Adapters whose GM service checks sources set `sourceRequired` and preserve the verified quantity. The [Mastercrafted adapter](../src/scripts/features/workbench/integrations/mastercrafted/readme.md) handles split stacks for its inventory argument.

The world setting `workbenchCraftView` selects `workbench` (default) or `native`. The shared Svelte sheet reads an optional `preview()` from the selected row and can await `prepare()` for the current crafting step. Adapters supply visible materials, tools, products, duration and checks as data. For a preview with a `start` action, the window re-reads the recipe, verifies access and compares the current details with the displayed ones before dispatch. **Open in** calls the adapter’s `open` method. On success the sheet closes and the previous catalog filters remain in place.

Workbench and Closing Time have independent registries. Both use `common/module-requirement.ts` to check active dependencies and each installed manifest’s `relationships.systems` during `isActivable()`. The current system must match one declared ID and its minimum and maximum versions. A verified version is informational. An empty list adds no restriction. An adapter can further limit supported system IDs. Closing Time selects one calendar. Workbench keeps all active providers allowed at that station.

## Banker and auctioneer pile types

The two features own separate queues and business rules. Shared settings, service access checks, authenticated GM queries, payment receipts and vault links live in `src/scripts/features/common`. The GM serializes bids and buyouts in `auctioneer/offers.js` and vault purchases in `bankers/purchase.js`. Without a GM, auction offers against owned inventories can only be serialized on the local client. Keep the GM online for competing bids.

The user flags `pendingAuction` and `pendingVault` under `item-piles-qol` record in-flight operations. A confirmed refusal clears the reservation. If a disconnect leaves an uncertain result, compare the recorded actor, lot or vault and amount with the inventories and user flags before reconciling the affected record. Repeating an uncertain debit or delivery can duplicate it.

The house saves `pendingFees` with its archive. A rejected credit is retried at the next GM startup. A receipt still marked `paying` after an interrupted session requires checking the recipient's balance before clearing the receipt. Each new sale records its commission at collection, so later fee changes leave it unchanged.

The feature entries register `banker-qol` and `auctioneer-qol` with the public Item Piles API. They intercept the pre-render hook only for their own type. An actor's pile settings stay in `flags.item-piles.data`. A purchased vault keeps the standard `vault` type. New QoL bank accounts link to it through `flags.item-piles-qol.bankVault`. QoL also reads the older Bankers links for compatibility. QoL replaces the standalone confiscation menu entry only for a QoL bank. A successful confiscation records the transferred item quantities with the action `confiscated` in the standard vault log.

Bid, buyout, auction and selected-actor flags use the original keys under the QoL module ID. Both auctioneer implementations replace whole lists on a User document. Separate namespaces let their writes coexist. The QoL GM processes completed transactions only for QoL auction houses. Original actors keep their type and records.

The source baselines are Bankers `ec7afd2` (the follow-up branch retaining Application V1 and TJSDialog) and Auctioneer `7e0d1de`. The two JavaScript/Svelte feature directories can be compared independently with their upstream projects. The teller, bank management and auction house use Foundry ApplicationV2. Vault naming and auction confirmations use DialogV2. The build workspace under `build/legacy-ui` compiles their Svelte 4 components on the same toolchain as Item Piles. [Bankers review](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Bankers/pull/6) and [Auctioneer review](https://github.com/fantasycalendar/FoundryVTT-ItemPiles-Auctioneer/pull/8)

## Native service views

QoL attaches a view selector after Item Piles renders a merchant, container, pile or vault window. The GM sets each type’s initial view with the world settings `merchantDefaultView`, `containerDefaultView`, `pileDefaultView` and `vaultDefaultView`. Each accepts `qol` (initial value) or `standard`. Choosing a view in the title bar applies to the current user’s open window. Closing the window clears the choice. A changed world default updates windows still following it.

The window uses its actual actor, including synthetic token actors. Item Piles handles access, the recipient, currency, stacking and transaction hooks. The GM’s merchant editor updates only the price percentages that changed. The container editor calls the native open, close, lock or unlock action. Existing actor flags named `serviceInterface` are ignored. When the module is disabled, Item Piles opens its ordinary windows.
