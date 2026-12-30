#!/usr/bin/env bash
set +x
set -euo pipefail

# ====================== CONFIGURAZIONE FOUNDRY VTT ======================
# Modifica qui i valori e avvia con: bash foundry-headless.sh
# Per un server remoto puoi usare ad esempio https://vtt.example.org/foundry/
PORTA='30000'
URL_FOUNDRY="http://127.0.0.1:${PORTA}"
UTENTE='Assistente GM'     # Nome esatto nella schermata di accesso
ID_MONDO=''                # Facoltativo. Esempio: 'la-mia-campagna'

# Per l'avvio automatico compila UNA delle due righe. Se le lasci entrambe
# vuote, la password viene chiesta all'avvio senza mostrarla a schermo.
FILE_PASSWORD=''           # Consigliato. Esempio: '/home/foundry/.config/vtt/password'
PASSWORD=''                # Solo in una copia privata fuori da Git e da Foundry Data
# ====================== FINE CONFIGURAZIONE =============================

usage() {
    cat <<'HELP'
Uso: bash foundry-headless.sh [--user NOME] [--url URL] [--world ID] [--password-file FILE]
Senza argomenti usa la CONFIGURAZIONE in cima allo script.

  --url             URL di Foundry, anche con prefisso e porta
  --user            Nome esatto nella schermata di accesso del mondo
  --world           ID del mondo atteso (consigliato per l'avvio automatico)
  --password-file   Prima riga di un file privato, ad esempio con permessi 600
                    In alternativa usa FOUNDRY_PASSWORD o il prompt nascosto.

Prerequisiti: Bash, Node.js 22+ e Playwright con Chromium. Installazione una tantum:
  npm install --prefix "$HOME/.local/share/foundry-headless" playwright
  "$HOME/.local/share/foundry-headless/node_modules/.bin/playwright" install --with-deps chromium

Esempi:
  bash foundry-headless.sh --url http://127.0.0.1:31000 --user "Assistente GM"
  bash foundry-headless.sh --url https://vtt.example.org/foundry/ --world campagna \
    --user "Assistente GM" --password-file "$HOME/.config/foundry/password"

Il processo resta in primo piano. Ctrl+C o SIGTERM chiudono Chromium.
HELP
}

while (($#)); do
    [[ "$1" == --help || "$1" == -h ]] && { usage; exit 0; }
    (( $# >= 2 )) || { usage >&2; exit 2; }
    case "$1" in
        --url) URL_FOUNDRY=$2 ;;
        --user) UTENTE=$2 ;;
        --world) ID_MONDO=$2 ;;
        --password-file) FILE_PASSWORD=$2 ;;
        *) usage >&2; exit 2 ;;
    esac
    shift 2
done
[[ -n "$UTENTE" && -n "$URL_FOUNDRY" ]] || { usage >&2; exit 2; }
command -v node >/dev/null || { echo 'Serve Node.js 22 o successivo.' >&2; exit 2; }
(( EUID != 0 )) || { echo 'Avvia Chromium con un utente Linux senza privilegi di root.' >&2; exit 2; }

# La password passa a Node sul descrittore 3, fuori dagli argomenti di processo.
export -n PASSWORD
if [[ -n "$FILE_PASSWORD" ]]; then
    [[ -f "$FILE_PASSWORD" && -r "$FILE_PASSWORD" ]] || { echo 'File password non leggibile.' >&2; exit 2; }
    IFS= read -r PASSWORD < "$FILE_PASSWORD" || [[ -n "$PASSWORD" ]] || { echo 'File password vuoto.' >&2; exit 2; }
    PASSWORD=${PASSWORD%$'\r'}
elif [[ -n "${FOUNDRY_PASSWORD-}" ]]; then
    PASSWORD=$FOUNDRY_PASSWORD
elif [[ -z "$PASSWORD" ]]; then
    [[ -t 0 ]] || { echo 'Usa --password-file oppure FOUNDRY_PASSWORD.' >&2; exit 2; }
    IFS= read -rs -p 'Password Foundry: ' PASSWORD
    printf '\n' >&2
fi
unset FOUNDRY_PASSWORD
[[ -n "$PASSWORD" ]] || { echo 'Password mancante.' >&2; exit 2; }

cd -- "$(dirname -- "$0")"
export NODE_PATH="$HOME/.local/share/foundry-headless/node_modules${NODE_PATH:+:$NODE_PATH}"
exec node --input-type=commonjs - "$URL_FOUNDRY" "$UTENTE" "$ID_MONDO" 3<<<"$PASSWORD" <<'NODE'
const fs = require("node:fs");
const { setTimeout: sleep } = require("node:timers/promises");
const [address, username, expectedWorld] = process.argv.slice(2);
const password = fs.readFileSync(3, "utf8").replace(/\n$/, "");
fs.closeSync(3);

function fail(message) {
    console.error(message);
    process.exit(2);
}
if (Number(process.versions.node.split(".")[0]) < 22) fail("Serve Node.js 22 o successivo.");
let chromium;
try { ({ chromium } = require("playwright")); }
catch { fail("Playwright mancante. Consulta --help per l'installazione."); }

let base;
try { base = new URL(address); }
catch { fail("URL di Foundry non valido."); }
if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash)
    fail("Indica solo l'URL di Foundry, senza credenziali, parametri o frammenti.");
if (base.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
    console.warn("Attenzione: HTTP invia la password in chiaro. Usa HTTPS fuori da localhost.");
base.pathname = base.pathname.replace(/\/(?:game|join)\/?$|\/+$/, "") + "/";
const join = new URL("join", base);
const gameUrl = new URL("game", base);

class Stop extends Error {}
let world = expectedWorld, userId, browser, lastStatus;
const shutdown = new AbortController();
const { signal } = shutdown;
for (const name of ["SIGINT", "SIGTERM"]) process.once(name, () => {
    shutdown.abort();
    browser?.close().catch(() => {});
});
const pause = ms => sleep(ms, undefined, { signal }).catch(() => {});
function status(text) {
    if (text !== lastStatus) console.log(new Date().toISOString(), text);
    lastStatus = text;
}

async function signIn(page) {
    const response = await page.goto(join.href, { waitUntil: "domcontentloaded", timeout: 30000 });
    const current = new URL(page.url());
    if (current.origin !== join.origin) throw new Stop("Origine cambiata. Controlla l'URL di Foundry.");
    if (!response?.ok() || current.pathname !== join.pathname) return false;
    const form = page.locator('form[name="join"]');
    await form.waitFor({ timeout: 15000 });
    await page.waitForFunction(() => globalThis.game?.world?.id && game.users, null, { timeout: 15000 });
    const info = await form.evaluate((form, name) => {
        const options = Array.from(form.elements.userId.options).filter(o => o.label === name && o.value);
        const option = options[0];
        return {
            world: game.world.id, count: options.length, id: option?.value,
            busy: option?.disabled || game.users.get(option?.value)?.active,
            origin: new URL(form.action).origin,
        };
    }, username);
    if (info.origin !== join.origin || (world && world !== info.world))
        throw new Stop("Mondo o destinazione di accesso diversa da quella prevista.");
    if (info.count !== 1 || (userId && userId !== info.id))
        throw new Stop("Utente assente, ambiguo o cambiato. Controlla il nome e il mondo.");
    world = info.world;
    userId = info.id;
    if (info.busy) {
        status("Utente già connesso. Attendo che si liberi.");
        return false;
    }
    await form.locator('select[name="userId"]').selectOption(userId);
    await form.locator('input[name="password"]').fill(password);
    await form.locator('button[name="join"]').click();
    // Never loop on a rejected password.
    try {
        await page.waitForURL(gameUrl.href, { waitUntil: "commit", timeout: 30000 });
    } catch {
        if (!page.isClosed() && new URL(page.url()).pathname === join.pathname)
            throw new Stop("Accesso non riuscito. Controlla le credenziali e il mondo.");
        return false;
    }
    await page.waitForFunction(() => globalThis.game?.ready && game.user, null, { timeout: 150000 });
    return true;
}

async function connected(page) {
    if (page.isClosed() || page.url() !== gameUrl.href) return false;
    const state = await page.evaluate(() => ({
        world: game.world?.id, user: game.user?.id, online: !!game.socket?.connected,
    }));
    if (state.world !== world || state.user !== userId) throw new Stop("Sessione inattesa. Arresto.");
    return state.online;
}

async function run() {
    let delay = 5000;
    while (!signal.aborted) {
        try {
            browser = await chromium.launch({
                headless: true, chromiumSandbox: true, handleSIGINT: false, handleSIGTERM: false,
            });
        } catch {
            throw new Stop("Chromium non si avvia. Controlla installazione, librerie Linux e sandbox con --help.");
        }
        try {
            if (signal.aborted) break;
            const page = await browser.newPage();
            if (await signIn(page)) {
                let failures = 0;
                while (!signal.aborted && browser.isConnected()) {
                    if (await connected(page)) {
                        status("Connesso al mondo " + world + ".");
                        failures = 0;
                        delay = 5000;
                    } else {
                        status("Connessione interrotta. Attendo il recupero di Foundry.");
                        if (++failures >= 4) break;
                    }
                    await pause(5000);
                }
            } else if (!userId) status("In attesa del mondo Foundry.");
        } catch (error) {
            if (error instanceof Stop) throw error;
            // Playwright diagnostics can include form values. Never print the raw exception.
            if (!signal.aborted) status("Sessione non disponibile. Riprovo tra poco.");
        } finally {
            await browser.close().catch(() => {});
        }
        await pause(delay);
        delay = Math.min(delay * 2, 60000);
    }
}
run().catch(error => {
    if (!signal.aborted) fail(error instanceof Stop ? error.message : "Errore durante la sessione Foundry.");
});
NODE
