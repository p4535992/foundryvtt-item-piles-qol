# Item Piles Companion

An optional Italian web app for Foundry VTT 14. Players choose an active world, sign in with their existing account and open their character sheet or visit the market. The web server runs independently of the Foundry module.

## Start the release

1. Install Node.js 24 with npm. Use an unprivileged account that can run sandboxed Chromium. On minimal Linux hosts, see [Linux prerequisites](#linux-prerequisites).
2. Extract `item-piles-companion.zip` to a new directory outside Foundry's data folder. Open the extracted `item-piles-companion` directory in a terminal.
3. If Foundry runs elsewhere, save `config.example.json` as `config.json` and change the [instance URL](#configure-the-server). The defaults look for Foundry on `http://127.0.0.1:30000/`.
4. Run `npm start` and open [Item Piles Companion](http://127.0.0.1:8787). The first start needs internet access to install the locked dependencies and headless Chromium. Later starts reuse the local installation and browser cache.

Press Ctrl+C to stop. Restart after changing settings. For upgrades, extract the new archive into a fresh folder and bring over only your private configuration. You can keep it outside the app with `npm start -- /etc/foundry-market.json`.

### Linux prerequisites

If Chromium needs additional system libraries, install them once with an administrator's help from the app directory. Run the app itself as an unprivileged user.

```sh
npm ci --omit=dev --ignore-scripts
npx --no-install playwright install-deps chromium
```

## Prepare a world

1. Enable Item Piles, its system integration and Item Piles QoL. Enable **Transfers** and **Enable Request Trade QoL**.
2. In the Actors directory, right-click a merchant or vault, choose **Item Piles QoL: Scene availability** and check **All Scenes**. The quick action **Make available on all scenes** also works. Clearing **All Scenes** withdraws the service from the web and restores the individual scene selection in Foundry.
3. Give the player **Owner** permission on a world actor. Connect a GM or assistant to complete transactions. Without one, players can browse.

The catalog checks the world actor’s `availableOnAllScenes` flag. Selecting every individual scene does not publish on the web. Native merchants and Merchant QoL share the native merchant type. The app also checks vault view permission for the active account and selected character. Linked vaults require the right account and an open bank. The app never evaluates scene distances or token visibility.

## Open a sheet or visit the market

After signing in, choose **Scheda** or **Mercato**. Click the character name on either page to select another character you own.

**Scheda** requests the [mobile sheet](../wiki/features/external-actor-viewer.md) assigned to the character. It shows a read-only view. D&D 5e and Tidy5e have separate layouts, as do PF2e and Black Flag. Tap a shortcut to change the native tab. Tap **Overview** (**Riepilogo**) to show or hide the character summary above the current section. Shortcuts wrap onto additional lines. Tap a supported item, feature or spell name in the image to expand or collapse its native description. Choose **Apri scheda oggetto** on a supported inventory row to inspect the registered item sheet, then **← Personaggio** to return. Use the arrows to scroll a long pane when available.

**Ingrandisci** zooms the image and **Adatta** fits the available width. Use **Aggiorna** to refresh. Character values, equipped indicators and item descriptions come from Foundry. Open the full sheet in Foundry to roll, equip, cast or edit. When the viewer integration is unavailable you can still see the original preview.

Use **Mercato** beside the character’s name on the sheet to visit the market directly. From the market, use **Scheda** beside the name to return to the sheet. Switching pages keeps the selected character, destination and searches. Use **Indietro** or browser Back to return to the previous page.

On desktop, the inventory and balance stay beside the market. On a phone, the character and balance stay at the top and the inventory starts closed. Use the bottom bar to switch between **Scheda**, **Inventario** and **Mercato**. Tap **Inventario** again or **Chiudi** to collapse the inventory.

- Use **Mercanti** or **Depositi** to browse the grid on the right. Switch to the list for a more compact view. Search by name or public description. The cards use the Item Piles portrait, falling back to the actor image. Only the public pile description is shown. Private actor biographies stay in Foundry.
- Open a card for the full description and stock. Matching goods show how many items of the same name and type you already carry. This comparison never merges stacks. A vault shows its inventory and balance in read-only mode. Deposits and withdrawals stay in Foundry.
- Use the arrow above a destination to return to its category. Changing characters rechecks access. If the new character cannot view the selected vault, the directory opens again.

## Configure the server

The `instances` array accepts the same `url`, `label` and `hidden` fields as Signpost. Use the base URL reachable from the web server, including any route prefix. Omit `/join` and `/game`. The app checks each instance’s `/api/status` and caches discovery for ten seconds. An instance can serve one active world at a time. Set the optional `world` to an exact world ID to prevent access when the instance switches campaigns.

```json
{
    "port": 8787,
    "origin": "https://market.example.org",
    "maxSessions": 6,
    "idleMinutes": 15,
    "instances": [
        { "label": "Northern Realms", "url": "http://127.0.0.1:30000/", "world": "northern-realms" },
        { "label": "Friday group", "url": "https://games.example.org/friday/" }
    ]
}
```

For remote players, use a dedicated HTTPS origin. Set `origin` to the exact public scheme, host and optional port, without a trailing slash. Reverse proxy the whole site to `127.0.0.1:8787`, keep the browser's Origin header and allow at least 210 seconds for loading a large world. For example, with Caddy on the same host you can use the following site block.

```caddyfile
market.example.org {
    reverse_proxy 127.0.0.1:8787
}
```

> [!IMPORTANT]
> Run this service only on a trusted host. The server receives the player password and submits it once to the configured Foundry login page. Keep Foundry on loopback or use HTTPS for the upstream connection. Do not log request bodies, passwords or cookies. Disable Playwright debug logging and tracing. Apply login rate limits at the reverse proxy per client IP. The app also limits attempts per connecting address and instance, which may be shared behind a proxy.

## Player sessions and trades

- Enter the exact **Player** or **Trusted Player** name and the world password for that account. Leave it empty for a passwordless user. GM and assistant accounts are excluded. An account already connected to Foundry must log out there first.
- Each player occupies a real Foundry session in a separate, temporary Chromium context on the server. The game page runs the world's modules. Size `maxSessions` for the available memory and CPU. The app keeps the session in memory and sends the browser an opaque HttpOnly cookie. It does not save credentials to disk or retry login.
- Choose a character and a shop. **Compra** lists merchant stock. **Vendi** lists eligible possessions. Use **Aggiorna** to refresh prices, hours and inventories. **Esci** closes the Foundry session. Closing the tab alone leaves it available until the idle timeout.
- Item Piles supplies prices and applies changes through `tradeItems`. Each confirmation uses a single-use quote valid for 60 seconds. The app checks ownership, publication, opening, permissions, availability and price again. Item stacking decisions remain with the operator in Foundry. If the result is uncertain, check the inventory and the GM's dialogs before submitting another order.
- This storefront handles standard, single-item monetary trades of up to 999 units per transaction. Use Foundry for services, custom payments, bundles, containers, unidentified items and Merchant QoL board objectives. Closing Time applies. Native automatic calendar hours that the storefront cannot verify keep the shop closed. Images must come from the configured Foundry origin. Other images use initials.

In a source checkout, run `npm test` for the market rules and HTTP sessions. Run `npm run test:ui` after installing Chromium to exercise the sheet, market navigation and vault access changes in a browser. Both use fixtures and require no live world. The release ZIP omits the development tests.
