# Module API

Macros and other modules can access the API at `game.modules.get(MODULE_ID).api` after Foundry's `init` hook. In a running world, try this in the browser console. Wait for `api.whenReady` before using the Item Piles integration.

```js
const api = game.modules.get("item-piles-qol").api;
await api.whenReady;
console.log(api.getStatus());
await api.openSettings();
```

## Editor support

From a checkout, run `npm ci` and `npm run types`. A JavaScript macro source at the checkout root can use the generated public interface through a JSDoc import.

```js
/** @param {typeof import("./.generated/types/scripts/api.js").moduleApi} api */
export async function inspectModule(api) {
    return (await api.whenReady).getStatus();
}
```

## Readiness and status

- `id`, `title`, and `version` identify the running module.
- `status` starts as `"initializing"` and becomes `"ready"` or `"failed"`. The boolean `ready` is true once initialization succeeds.
- `whenReady` resolves to the API instance on success. If initialization fails, it rejects with the same `Error` exposed by `error`. Before a failure, `error` is `null`.
- `getStatus()` returns a snapshot with `id`, `title`, `version`, `ready`, `status`, `socketActive`, and `socketProvider`. The provider is `"foundry"` while the service is active and `null` otherwise.
- `openSettings()` and its alias `open()` wait for readiness and return a promise for the rendered settings application.

QoL publishes `item-piles-qol.ready` after Item Piles fires `item-piles-ready` and the transfer handlers are installed. A listener receives the initialized API.

```js
Hooks.once("item-piles-qol.ready", (api) => {
    console.log(api.getStatus());
});
```

## External Actor Viewer

Pass a live world character to the [viewer](../features/external-actor-viewer.md). The current user must own that character.

```js
const api = game.modules.get("item-piles-qol").api;
await api.whenReady;
const actor = game.user.character;
if (actor) await api.openMobileSheet(actor);
```

`openMobileSheet(actor)` selects the mobile layout for the actor’s assigned sheet. The web app passes `{ preview: true }` as the second argument to display navigation separately from the rendered sheet. It returns false for unsupported or unavailable characters. `getSheetNavigation(actor, item?)` lists the controls found in the rendered actor sheet or a visible embedded item's sheet. Resolve choices again before applying them. The web client receives an opaque token for each choice. It never supplies selectors, coordinates, roll formulas or document changes.

## Transfer an inventory item

Pass a live embedded Item and the destination Actor to `transferItem`. It waits for readiness, checks ownership and uses the same quantity and consent dialogs as a sheet drop. The promise resolves to true on completion and false on cancellation, decline or an unavailable recipient. A rejected document operation can throw.

```js
const api = game.modules.get("item-piles-qol").api;
const item = game.user.character.items.getName("Rope");
const target = game.actors.getName("Party Mule");
if (item && target) await api.transferItem(item, target);
```

## Convert a bank or auction house

Call `await api.convertService(kind, toQoL)` as GM to open a world actor UUID prompt for `"banker"` or `"auctioneer"`. Pass `true` for the QoL type and `false` for the official type. The prompt shows the matched actor’s name. A completed conversion returns `true`. Cancelling or providing an invalid target returns `false`. Each provider keeps its own records.

Previously imported merchant and container macros still calling this API show a notice pointing to the window’s **View** selector and return `false`. Old actor flags at `flags.item-piles-qol.serviceInterface` are ignored. The GM configures the initial presentation for the four native types in world settings. [Native service views](../features/merchant.md#native-service-views)

## Remote calls

After `await api.whenReady`, use `api.socket` for named calls to other clients. The active service is also available at `game.modules.get(MODULE_ID).socket`. The built-in `getStatus` action returns the receiving client's status snapshot.

```js
const gmStatus = await api.socket.executeAsGM("getStatus", {}, { timeout: 5000 });
console.log(gmStatus);
```

- `executeAsGM(action, payload?, options?)` and `executeAsUser(action, userId, payload?, options?)` return a promise for one recipient's result. The GM call requires an active GM.
- `executeForUsers(action, userIds, payload?, options?)`, `executeForEveryone(action, payload?, options?)`, and `executeForOthers(action, payload?, options?)` return a promise for a map keyed by Foundry user, with a fulfilled or rejected result for each recipient.
- The payload defaults to `{}` and accepts a JSON object or array. Set `options.timeout` in milliseconds to limit how long the caller waits. Remote calls require Foundry's `QUERY_USER` permission and the action's authorization.

See the [runtime guide](../runtime.md) for action registration and authorization, and the [socketlib migration guide](../socketlib-migration.md) for the optional `api.socket.compat` interface.
