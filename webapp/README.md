# Item Piles Companion

An optional web app for Foundry VTT 14. Players choose an active world, sign in with their existing account and open their character sheet or visit the market. The web server runs independently of the Foundry module.

## Universal Merchant and quick scene

Sign in with a free Game Master account in the active world. D&D 5e transfers require Item Piles and Item Piles QOL, with Universal Merchant enabled. Select a player with an assigned character they own. Check their balances, equipment and hit points or open their actual Foundry sheet for read-only inspection. Navigation depends on the system and module version.

In **Compact view**, search visible world and compendium items. Choose the source, item and quantity. Give transfers an item for free. Buy charges the displayed total to the selected character after confirmation. Coin grants use the currency you choose. Quotes expire after two minutes. If a transfer is interrupted, check the sheet and refresh before retrying. QOL 14.0.4 uses the registered Universal Merchant window as an adapter. Newer builds can provide the same catalog directly through the module API.

Scene shows periodic snapshots of the authenticated user's canvas. Players have a read-only view. GMs can double-click or double-tap a token to open its sheet and drag it to move it in the active world. Actors contains HP and rolls. Compendium lets you search world NPCs and system actor packs. Encounter holds a draft roster, including matches from a 5elibrary JSON export. Review up to 15 opponents before confirming deployment. Deployment imports missing actors and creates visible tokens. Combat controls affect the active encounter, including deletion when ending combat.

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

- Enter the exact **Player** or **Trusted Player** name and the world password for that account. Leave it empty for a passwordless user. For GM tools, select GM and enter a full Game Master account. Assistant GMs cannot use these tools. An account already connected to Foundry must log out there first.
- Each player occupies a real Foundry session in a separate, temporary Chromium context on the server. The game page runs the world's modules. Size `maxSessions` for the available memory and CPU. The app keeps the session in memory and sends the browser an opaque HttpOnly cookie. It does not save credentials to disk or retry login.
- Choose a character and a shop. **Compra** lists merchant stock. **Vendi** lists eligible possessions. Use **Aggiorna** to refresh prices, hours and inventories. **Esci** closes the Foundry session. Closing the tab alone leaves it available until the idle timeout.
- Item Piles supplies prices and applies changes through `tradeItems`. Each confirmation uses a single-use quote valid for 60 seconds. The app checks ownership, publication, opening, permissions, availability and price again. Item stacking decisions remain with the operator in Foundry. If the result is uncertain, check the inventory and the GM's dialogs before submitting another order.
- This storefront handles standard, single-item monetary trades of up to 999 units per transaction. Use Foundry for services, custom payments, bundles, containers, unidentified items and Merchant QoL board objectives. Closing Time applies. Native automatic calendar hours that the storefront cannot verify keep the shop closed. Images must come from the configured Foundry origin. Other images use initials.

In a source checkout, run `npm test` for the market rules and HTTP sessions. Run `npm run test:ui` after installing Chromium to exercise the sheet, market navigation and vault access changes in a browser. Both use fixtures and require no live world. The release ZIP omits the development tests.

## Container deployment and optional library

The container entrypoint is `container.mjs`. Build from this directory using the checked-in Dockerfile. The deployment supplies separate HTTPS values for `COMPANION_ORIGIN` and `FOUNDRY_ORIGIN`, the three `FOUNDRY01_ROUTE_PREFIX` through `FOUNDRY03_ROUTE_PREFIX` values and `MAX_SESSIONS` (default 2). Keep port 8787 behind the dedicated HTTPS reverse proxy. The Docker profile must support sandboxed Chromium as the non-root user.

The separate static listener on port 5175 requires a read-only 5etools site and a read-only pages directory. Publish it on host loopback only. Its site root serves the private 5etools application. The apps path serves trusted additional HTML pages. The public Companion has no route to those files.

Signed-in players can use **Cerca** for local name, category and source searches. The server indexes selected player categories and includes short previews for SRD entries. Results are limited to 24 and the lookup does not mutate trade state. A standalone `npm start` without the library adapter retains its original behavior. Run `npm test` and `npm run test:ui` in this directory to test the session, discovery, search and mobile interface using fixtures.

## Request Trade QOL

Sign in to a world and select **Request Trade QOL**. Choose the actor to act as, then an online user or service and the action offered by the directory. Both participants must be online in the same world. The session bar signals incoming requests. Accept or decline the invitation, then choose an owned item and click **Add to offer** or use the currency action. Check both sides before accepting the deal. For a GM, **Open merchant** starts the world's universal merchant for the selected character. Search the world and compendiums, filter items, review an offer and give or buy it. Close the window to refresh the inventory. **Compact view** keeps the alternative GM catalog available.

Enable Item Piles, Item Piles QOL, transfers and the trade directory, plus the universal merchant for GM use. The original interface runs in the authenticated Foundry browser and follows its language, permissions and settings. The Companion sends the visible window and maps its controls to single-use identifiers. No client-supplied selectors, coordinates or scripts run in the world. The view refreshes periodically while open. Use **100%** to enlarge the dialog on a phone. After a lost connection, check the inventory before repeating a transaction. Third-party dialogs and unsupported gestures may require the full table.

Run `node qol.spec.mjs` with the same Playwright installation as the app to test the window boundary and stale controls in isolation. Use `node merchant.spec.mjs` for the GM interface and `node --test test/*.test.mjs ui.spec.mjs` for the HTTP and player regressions.

## World services

Select **Services** to see a searchable list of the current character’s destinations from Request Trade QOL. Sources and availability come from the live module. Empty categories may need a published actor, a reachable token, opening hours or a GM in the same world. **Request Trade QOL** returns to the original directory. The status bar shows GM availability and the inventory and currency lock settings for supported D&D 5e characters.

Use the native merchant tabs for buying and selling. The row above the window mirrors Auctioneer tabs and the available native view options. Open an auction row to bid or choose an owned item to prepare a listing. The teller checks account eligibility. In a vault, choose an owned item to deposit or tap a cell to request a withdrawal. The Quartermaster manages shared supplies. The Composter, appraisers, workbenches, enchanters and loot use their own rules and dialogs. External module windows can require the full table.

GMs can configure the service on an Item Piles actor and select scene availability in Item Piles QOL or place an accessible token. Leave Lock Sheet, currency protection and inventory protection enabled. A connected relay counts only in its own world. The Companion acts in the current user’s session and never grants relay permissions to a player. Run `node services.spec.mjs` in the same test environment as the other browser checks.
