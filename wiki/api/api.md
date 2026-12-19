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

## Transfer an inventory item

Pass a live embedded Item and the destination Actor to `transferItem`. It waits for readiness, checks ownership and uses the same quantity and consent dialogs as a sheet drop. The promise resolves to true on completion and false on cancellation, decline or an unavailable recipient. A rejected document operation can throw.

```js
const api = game.modules.get("item-piles-qol").api;
const item = game.user.character.items.getName("Rope");
const target = game.actors.getName("Party Mule");
if (item && target) await api.transferItem(item, target);
```

## Switch a service interface

Call `await api.convertService(kind, toQoL)` as GM to open a world actor UUID prompt. Supported values for `kind` are `"banker"`, `"auctioneer"`, `"merchant"` and `"container"`. Pass `true` for QoL and `false` for the original interface. The name appears when the UUID identifies an enabled world actor of the expected source type. Cancellation or an invalid conversion returns `false`. A successful conversion returns `true`.

Merchants and containers retain their native type under `flags.item-piles.data.type`. Their macro sets `flags.item-piles-qol.serviceInterface` to `merchant-qol` or `container-qol`. The reverse macro removes that flag. Matching unlinked tokens use the interface selected on the world actor. Banks and auction houses switch their registered pile type. Each provider keeps its own records.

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
