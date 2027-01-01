import { setupQol } from "./qol.js";
import { setupDesk } from "./desk.js";
import { setupTable } from "./tabletop.js";
/* global history, location, window, document, URL, fetch, setTimeout, clearTimeout */
const t = (it, en) => document.documentElement.lang === "en" ? en : it;
const $ = (id) => document.getElementById(id);
const errors = {
  session: t("Sessione scaduta o disconnessa. Accedi di nuovo.", "Session expired or disconnected. Sign in again."),
  login: t("Accesso non riuscito. Verifica nome, password e ruolo scelto.", "Sign-in failed. Check your username, password and selected role."),
  busy: t("Account già collegato. Esci dalla sessione aperta prima di riprovare.", "This account is already signed in. Close the other session and try again."),
  world: t("Il mondo attivo è cambiato. Aggiorna la lista dei mondi.", "The active world has changed. Refresh the world list."),
  disabled: t("Il GM ha disattivato Request Trade QoL in questo mondo.", "The GM has disabled Request Trade QoL in this world."),
  modules: t("Questo mondo richiede Item Piles e Item Piles QoL attivi.", "This world requires both Item Piles and Item Piles QoL to be active."),
  connection: t("Impossibile raggiungere il mondo. Riprova tra poco.", "Cannot reach this world. Try again shortly."),
  gm: t("Serve un GM connesso per concludere lo scambio.", "A GM must be online to complete this trade."),
  changed: t("Preventivo scaduto o disponibilità cambiata. Aggiorna la bottega e riprova.", "The quote expired or stock changed. Refresh the shop and try again."),
  uncertain: t("Esito non confermato. Controlla l’inventario in Foundry prima di ripetere lo scambio.", "Trade not confirmed. Check your inventory in Foundry before trying again."),
  full: t("Tutte le sessioni sono occupate. Riprova tra poco.", "All sessions are in use. Try again shortly."),
  slow: t("Troppi tentativi. Attendi un minuto prima di riprovare.", "Too many attempts. Wait a minute before trying again."),
  retry: t("Un altro scambio è in corso. Controlla il catalogo e riprova.", "Another trade is in progress. Check the catalog and try again."),
  origin: t("L’indirizzo della webapp non coincide con quello configurato sul server.", "The web app address does not match the server configuration."),
  request: t("Richiesta non valida. Aggiorna il catalogo.", "Invalid request. Refresh the catalog."),
};
let selected,
  catalog,
  direction = "buy",
  token,
  quoteTimer,
  revision = 0,
  committing = false;
let pendingSheet;
// A dialog can close while the isolated browser is still rendering a frame.
// Wait for completion before using the same session, especially on sign out.
let pendingView;
function request(action, body = {}) {
  const operation = send(action,body);
  if (["scene","npcs","heroSheet","npcSheet","dice","move","combat","deploy"].includes(action)) {
    const clear = () => { if (pendingView === operation) pendingView = null; };
    pendingView = operation;
    operation.then(clear,clear);
  }
  return operation;
}
async function send(action, body) {
  if (pendingView) await pendingView.catch(()=>{});
  // A fast Back action may leave a sheet rendering in the player's single Foundry session.
  if (pendingSheet) await pendingSheet.catch(() => {});
  let data;
  try {
    const response = await fetch(
      "./api/" + action,
      action === "worlds"
        ? {}
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    );
    if (action === "sheet" && response.ok && response.headers.get("content-type")?.startsWith("image/"))
      return await response.blob();
    data = await response.json();
  } catch {
    throw new Error(["grant","confirm"].includes(action) || (action==="qol" && ["click","offer","visit"].includes(body.selection?.op)) ? "uncertain" : "connection");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function message(text = "", id = "status") {
  $(id).hidden = !text;
  $(id).textContent = text;
}
function fail(error) {
  if (["session", "modules", "disabled"].includes(error.message) && catalog) {
    $("order").close();
    showLogin();
  }
  message(errors[error.message] ?? errors.connection, $("order").open ? "error" : "status");
}
function portrait(row) {
  const frame = el("span", row.name.slice(0, 1), "portrait");
  frame.setAttribute("aria-hidden", "true");
  if (row.img) {
    const image = el("img");
    image.alt = "";
    image.onload = () => frame.classList.add("loaded");
    image.loading = "lazy";
    image.addEventListener("error", () => image.remove());
    image.src = row.img.startsWith("/image/") ? "." + row.img : row.img;
    frame.append(image);
  }
  return frame;
}
function choice(title, subtitle, active, select, row) {
  const button = el("button", null, "choice");
  button.setAttribute("aria-pressed", active);
  const info = el("span");
  info.append(el("strong", title), el("small", subtitle));
  button.append(row ? portrait(row) : el("span", "✦", "portrait"), info, el("span", active ? "◆" : "›"));
  button.onclick = select;
  return button;
}
let category = "merchant";
let page = "home";
const desk=setupDesk({$,el,t,request,portrait,fail,getCatalog:()=>catalog,setCatalog:data=>{catalog=data}});
setupTable({$,el,t,request,getCatalog:()=>catalog,fail,showSheet:desk.showSheet});
const library = $("library");
const queryField = $("libraryQuery");
const filter = $("libraryFilter");
let searchTimer;
let lookup = 0;
function resetLibrary() {
  clearTimeout(searchTimer);
  lookup++;
  $("libraryHits").replaceChildren();
  $("libraryCount").textContent = "";
  $("libraryExamples").hidden = false;
  queryField.value = filter.value = "";
}
function queueSearch(delay) {
  clearTimeout(searchTimer);
  const number = ++lookup;
  const query = queryField.value.trim();
  const hits = $("libraryHits");
  const count = $("libraryCount");
  hits.replaceChildren();
  $("libraryExamples").hidden = query.length >= 2;
  count.textContent = query ? "Inserisci almeno due caratteri." : "";
  if (query.length < 2) return;
  count.textContent = "Ricerca in corso…";
  searchTimer = setTimeout(async () => {
    try {
      const result = await request("search", { query, category: filter.value });
      if (number !== lookup || !library.open) return;
      if (filter.options.length === 1) {
        for (const name of result.filters) filter.append(el("option", name));
      }
      count.textContent = !result.total ? "Nessuna voce trovata. Prova un nome inglese o cambia il filtro."
        : result.total > result.items.length ? "Primi " + result.items.length + " di " + result.total + " risultati. Affina la ricerca."
        : result.total === 1 ? "Una voce trovata" : result.total + " risultati";
      for (const item of result.items) {
        const row = el(item.preview ? "details" : "article");
        const summary = el(item.preview ? "summary" : "div");
        const ref = [item.category, item.source, item.page && "p. " + item.page].filter(Boolean).join(" · ");
        summary.append(el("strong", item.name), el("span", ref));
        if (item.stats) summary.append(el("small", item.stats));
        row.append(summary);
        if (item.preview) row.append(el("p", item.preview));
        hits.append(row);
      }
    } catch (error) {
      if (number !== lookup || !library.open) return;
      if (error.message === "session") return fail(error);
      count.textContent = errors[error.message] ?? "Biblioteca non disponibile. Riprova.";
    }
  }, delay);
}
$("openLibrary").onclick = () => {
  library.showModal();
  queryField.focus();
};
$("closeLibrary").onclick = () => library.close();
library.onclose = resetLibrary;
// Chromium otherwise consumes the first Escape to clear a populated search input.
queryField.onkeydown = (event) => {
  if (event.key === "Escape" && !event.isComposing) {
    event.preventDefault();
    library.close();
  }
};
queryField.oninput = () => queueSearch(300);
filter.onchange = () => queueSearch(0);
$("libraryForm").onsubmit = (event) => {
  event.preventDefault();
  queueSearch(0);
};
for (const example of $("libraryExamples").querySelectorAll("button")) {
  example.onclick = () => {
    queryField.value = example.textContent;
    filter.value = "";
    queryField.focus();
    queueSearch(0);
  };
}

const qol=setupQol({$,el,t,request,getCatalog:()=>catalog,fail,refresh:async()=>{
  if(catalog?.role==="gm")desk.render(await request("catalog"));
  else if(catalog)await refresh();
}});
function showLogin() {
  qol.reset();
  library.close();
  resetLibrary();
  $("openLibrary").hidden = true;
  if($("tabletop").open)$("tabletop").close();
  catalog = null;
  $("rewards").hidden = true;
  desk.reset();
  pickRole(null);
  direction = "buy";
  category = "merchant";
  const address = new URL(location.pathname,location.origin);
  for (const key of ["server","world"]) if (target.has(key)) address.searchParams.set(key,target.get(key));
  history.replaceState(null, "", address);
  $("entrance").hidden = false;
  $("picker").close();
  $("order").close();
  resetSheet();
  for (const id of ["session", "home", "viewer", "market", "mobileNav"]) $(id).hidden = true;
  for (const id of [
    "world",
    "identity",
    "heroName",
    "wallet",
    "parties",
    "price",
    "product",
    "notice",
    "error",
    "items",
    "shops",
    "profile",
    "actor",
    "vaultFunds",
    "viewTitle",
    "belongings",
    "characters",
  ])
    $(id).replaceChildren();
  $("actor").removeAttribute("aria-label");
  $("viewTitle").removeAttribute("aria-label");
  for (const id of ["actor", "viewTitle"]) $(id).removeAttribute("aria-description");
  $("login").reset();
  for (const id of ["filterShop", "filterActor", "filterBag", "filter"]) $(id).value = "";
  layout("grid");
  void worlds();
}
let role = null;
const target = new URLSearchParams(location.search);
function pickRole(next) {
  role = next;
  $("login").reset();
  $("login").hidden = !role;
  $("chooseRole").hidden = !!role || !selected;
  if (!selected) {
    $("campaign").hidden=true;
    $("worldPicker").hidden=false;
    return;
  }
  const cover=selected.cover;
  $("activeTitle").textContent = cover?.title || selected.world;
  const deep=target.has("server") && target.has("world");
  $("campaign").hidden = !deep;
  $("worldPicker").hidden = deep;
  $("otherWorld").hidden = !deep;
  if (deep) {
    $("otherWorld").href="./";
    $("panorama").onerror=()=>{ $("panorama").onerror=null; $("panorama").src="./mark.svg"; };
    $("panorama").src=cover?.preview || "./mark.svg";
    $("seal").textContent=cover?.icon || "✧";
    $("edition").textContent=[selected.label, selected.system==="dnd5e"?"D&D 5e":selected.system].join("  ·  ");
    $("storyTitle").textContent=cover?.title || selected.world;
    $("story").textContent=cover?.description || t("La tua avventura inizia qui.","Your adventure starts here.");
  }
  $("who").textContent = role === "gm" ? t("Accesso GM","GM sign-in") : t("Accesso giocatore","Player sign-in");
  if (role) $("login").elements.username.focus();
}
$("asPlayer").onclick = () => pickRole("player");
$("asGM").onclick = () => pickRole("gm");
$("changeRole").onclick = () => { message(); pickRole(null); };

function start(data) {
  $("openLibrary").hidden = !data.library;
  $("entrance").hidden = true;
  $("session").hidden = false;
  if (data.role === "gm") {
    history.replaceState({page:"rewards"},"",location.pathname);
    return desk.render(data);
  }
  category = data.shops.some((s) => s.type === "merchant") || !data.shops.length ? "merchant" : "vault";
  render(data);
  history.replaceState({ page: "home" }, "", location.pathname);
  showPage("home");
}
function setInventory(expanded) {
  $("inventory").classList.toggle("expanded", expanded);
  $("navBag").setAttribute("aria-expanded", expanded && page === "market");
  for (const [id, active] of [
    ["navSheet", page === "viewer"],
    ["navMarket", page === "market" && !expanded],
  ]) {
    if (active) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
}
function showPage(next) {
  page = next;
  message();
  for (const id of ["home", "market", "viewer"]) $(id).hidden = id !== page;
  $("back").hidden = $("refresh").hidden = $("mobileNav").hidden = page === "home";
  setInventory(page !== "home" && $("inventory").classList.contains("expanded"));
  if (page !== "viewer") resetSheet();
  else if (!$("market").inert) void loadSheet();
}
function visit(next) {
  if (page === next) return;
  // Switching back to the previous page must not add another history entry.
  if (history.state?.from === next) return history.back();
  history.pushState({ page: next, from: page }, "", next === "market" ? "#mercato" : "#scheda");
  showPage(next);
  window.scrollTo(0, 0);
}
window.onpopstate = () => {
  if (!catalog || catalog.role === "gm") return;
  $("picker").close();
  if (!committing) $("order").close();
  showPage(history.state?.page ?? "home");
};
$("back").onclick = () => history.back();
$("openMarket").onclick =
  $("toMarket").onclick =
  $("navMarket").onclick =
    () => {
      setInventory(false);
      visit("market");
    };
$("openSheet").onclick = $("sheet").onclick = $("navSheet").onclick = () => visit("viewer");
$("navBag").onclick = () => {
  setInventory(page !== "market" || !$("inventory").classList.contains("expanded"));
  visit("market");
};
$("closeBag").onclick = () => {
  setInventory(false);
  $("navBag").focus({ preventScroll: true });
};
async function worlds() {
  $("reload").disabled = true;
  selected = null;
  pickRole(null);
  $("login").inert = true;
  $("worlds").replaceChildren(el("p", t("Ricerca dei mondi attivi…", "Looking for active worlds…")));
  try {
    const rows = await request("worlds");
    function choose(row) {
      selected = row;
      pickRole(null);
      $("count").textContent = rows.length;
      $("destination").textContent = row?.cover?.title || row?.label || t("Scegli un mondo", "Choose a world");
      $("login").reset();
      $("login").inert = !row;
      $("worlds").replaceChildren(
        ...rows.map((w) =>
          choice(
            w.cover?.title || w.label,
            [w.cover ? w.label : w.world, w.system==="dnd5e" ? "D&D 5e" : w.system?.toUpperCase(), "v" + w.version, w.users + " online"].join(" · "),
            row === w,
            () => choose(w),
          ),
        ),
      );
      if (!row) $("worlds").append(el("p", t("Nessun mondo attivo. Riprova tra poco.", "No active worlds. Try again shortly.")));
    }
    if (target.has("server") || target.has("world")) {
      const match = rows.find(w => w.label === "Foundry " + target.get("server") && w.world === target.get("world"));
      choose(match);
      if (!match) {
        $("worlds").replaceChildren(el("p",t("Il mondo selezionato non è più attivo.","The selected world is no longer active.")));
        selected = null;
      } else {
        $("worlds").replaceChildren(el("p",match.label+" · "+match.world));
        $("count").textContent = "1";
      }
    } else choose(rows.find((w) => w.id === selected?.id && w.world === selected.world) ?? rows[0]);
  } catch (error) {
    $("worlds").replaceChildren();
    fail(error);
  } finally {
    $("reload").disabled = false;
  }
}
$("reload").onclick = () => {
  message();
  void worlds();
};
$("login").onsubmit = async (event) => {
  event.preventDefault();
  if (!selected || !role) return;
  const { username, password } = $("login").elements;
  $("entrance").inert = true;
  message(t("Accesso a Foundry e caricamento del mondo…", "Signing in to Foundry and loading the world…"));
  try {
    const body = { role, id: selected.id, world: selected.world, name: username.value.trim(), password: password.value };
    password.value = "";
    start(await request("login", body));
    message();
  } catch (error) {
    fail(error);
  } finally {
    $("entrance").inert = false;
  }
};
$("leave").onclick = async () => {
  $("leave").disabled = true;
  try {
    await request("logout");
    message();
    showLogin();
  } catch (error) {
    fail(error);
  } finally {
    $("leave").disabled = false;
  }
};

function matches(row, id) {
  return row.name.toLocaleLowerCase().includes($(id).value.trim().toLocaleLowerCase());
}
const selectedActor = () => catalog.actors.find((a) => a.id === catalog.actor);
const selectedShop = () => catalog.shops.find((a) => a.id === catalog.shop);
const isVault = () => selectedShop()?.type === "vault";
function characters() {
  const rows = catalog.actors.filter((r) => matches(r, "filterActor"));
  $("characters").replaceChildren(
    ...rows.map((r) =>
      choice(
        r.name,
        catalog.system || t("Personaggio", "Character"),
        r.id === catalog.actor,
        () => {
          $("picker").close();
          if (r.id !== catalog.actor) void refresh({ actor: r.id, direction: "buy" });
        },
        r,
      ),
    ),
  );
  if (!rows.length) $("characters").append(el("p", t("Nessuna corrispondenza.", "No matches.")));
}
$("actor").onclick = $("viewTitle").onclick = () => {
  $("filterActor").value = "";
  characters();
  $("picker").showModal();
};
$("filterActor").oninput = characters;
$("closePick").onclick = () => $("picker").close();
$("picker").onclose = () => $("characters").replaceChildren();

function layout(mode) {
  for (const id of ["grid", "list"]) $(id).setAttribute("aria-pressed", id === mode);
  $("shops").classList.toggle("list", mode === "list");
}
for (const id of ["grid", "list"]) $(id).onclick = () => layout(id);
for (const id of ["merchant", "vault"])
  $(id).onclick = () => {
    if (id === category) return;
    category = id;
    $("filterShop").value = "";
    directory();
  };
function directory() {
  for (const id of ["merchant", "vault"]) {
    $(id).setAttribute("aria-pressed", id === category);
    $(id + "Count").textContent = catalog.shops.filter((s) => s.type === id).length;
  }
  const query = $("filterShop").value.trim().toLocaleLowerCase();
  const rows = catalog.shops.filter(
    (s) => s.type === category && [s.name, s.description].some((text) => text?.toLocaleLowerCase().includes(query)),
  );
  const cards = rows.map((row) => {
    const button = el("button", null, "service");
    const info = el("span", null, "story");
    info.append(el("strong", row.name));
    if (row.description) info.append(el("span", row.description, "description"));
    const state = el("span", null, "availability");
    state.append(el("span", row.open ? t("Aperto", "Open") : t("Chiuso", "Closed"), row.open ? "open" : "closed"), el("span", "→"));
    button.append(portrait(row), info, state);
    button.onclick = () => refresh({ shop: row.id, direction: "buy" });
    return button;
  });
  $("shops").replaceChildren(...cards);
  if (!rows.length)
    $("shops").append(
      el(
        "p",
        query
          ? t("Nessuna corrispondenza.", "No matches.")
          : category === "merchant"
            ? t("Nessun mercante disponibile su tutte le scene.", "No merchants are available in any scene.")
            : t("Nessun deposito accessibile a questo personaggio su tutte le scene.", "This character cannot access any vaults in any scene."),
        "empty",
      ),
    );
}
$("filterShop").oninput = directory;
$("allShops").onclick = () => {
  direction = "buy";
  message();
  render({ ...catalog, shop: undefined, items: [], vaultFunds: [] });
};
function stockRow(row) {
  const line = el("div", null, "stockRow");
  const info = el("div");
  info.append(el("strong", row.name), el("small", row.label));
  line.append(portrait(row), info, el("strong", "× " + row.stock));
  return line;
}
function belongings() {
  const rows = catalog.contents.filter((item) => matches(item, "filterBag"));
  $("belongings").replaceChildren(...rows.map(stockRow));
  if (!rows.length)
    $("belongings").append(
      el("p", catalog.contents.length ? t("Nessuna corrispondenza.", "No matches.") : t("Nessun oggetto visibile.", "No visible items."), "muted"),
    );
}
$("filterBag").oninput = belongings;
let imageUrl;
let sheetRevision = 0;
function zoom(enlarged) {
  $("zoom").setAttribute("aria-pressed", enlarged);
  $("zoom").textContent = enlarged ? t("Adatta", "Fit to width") : t("Ingrandisci", "Zoom in");
  $("largeSheet").classList.toggle("enlarged", enlarged);
}
$("zoom").onclick = () => zoom(!$("largeSheet").classList.contains("enlarged"));
function resetSheet() {
  sheetRevision++;
  $("sheetSurface")
    .querySelectorAll("button")
    .forEach((button) => button.remove());
  $("sheetControls").replaceChildren();
  $("sheetControls").hidden = true;
  $("largeSheet").hidden = $("zoom").hidden = true;
  $("largeSheet").removeAttribute("src");
  zoom(false);
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = null;
}
function navigation(controls) {
  const nav = $("sheetControls");
  const groups = new Map();
  const items = el("select");
  items.setAttribute("aria-label", t("Apri scheda oggetto", "Open item sheet"));
  items.append(el("option", t("Apri scheda oggetto…", "Open item sheet…")));
  items.onchange = () => {
    if (items.selectedIndex > 0) void loadSheet(items.value);
  };
  const extra = el("div");
  for (const entry of controls) {
    if (entry.kind === "summary") {
      const [left, top, width, height] = entry.bounds.map((value) => value * 100 + "%");
      const target = el("button");
      target.setAttribute("aria-label", t("Mostra o nascondi la descrizione di ", "Show or hide the description for ") + entry.label);
      Object.assign(target.style, { left, top, width, height });
      target.onclick = () => loadSheet(entry.token);
      $("sheetSurface").append(target);
      continue;
    }
    if (entry.kind === "item") {
      const option = el("option", entry.label);
      option.value = entry.token;
      items.append(option);
      continue;
    }
    const button = el("button", entry.kind === "back" ? t("← Personaggio", "← Character") : entry.label, "outline");
    button.onclick = () => loadSheet(entry.token);
    if (entry.kind === "tab" || entry.kind === "profile") {
      entry.group ??= 0;
      if (!groups.has(entry.group)) groups.set(entry.group, el("div"));
      groups.get(entry.group).append(button);
      button.setAttribute("aria-pressed", entry.active);
    } else {
      if (entry.kind === "scroll") button.setAttribute("aria-label", entry.label === "↑" ? t("Scorri su", "Scroll up") : t("Scorri giù", "Scroll down"));
      extra.append(button);
    }
  }
  if (items.options.length > 1) extra.prepend(items);
  nav.append(...groups.values());
  if (extra.children.length) nav.append(extra);
  nav.hidden = !nav.children.length;
}
async function loadSheet(control) {
  const enlarged = control && $("largeSheet").classList.contains("enlarged");
  resetSheet();
  if (!catalog.actor) {
    message(t("Nessun personaggio disponibile.", "No character available."), "sheetStatus");
    return;
  }
  const current = sheetRevision;
  $("viewTitle").disabled = $("refresh").disabled = true;
  message(t("Caricamento della scheda di gioco…", "Loading character sheet…"), "sheetStatus");
  try {
    const task = request("sheet", { actor: catalog.actor, control }).finally(() => {
      if (pendingSheet === task) pendingSheet = null;
    });
    pendingSheet = task;
    const response = await task;
    if (current !== sheetRevision) return;
    let blob = response;
    if (response.image) {
      blob = new window.Blob([Uint8Array.from(window.atob(response.image), (c) => c.charCodeAt(0))], {
        type: "image/png",
      });
      navigation(response.controls);
    }
    imageUrl = URL.createObjectURL(blob);
    $("largeSheet").src = imageUrl;
    $("largeSheet").hidden = $("zoom").hidden = false;
    zoom(!!enlarged);
    message(t("Sola lettura", "Read only"), "sheetStatus");
  } catch (error) {
    if (current !== sheetRevision) return;
    message(t("Scheda non disponibile. Riprova con Aggiorna.", "Sheet unavailable. Select Refresh to try again."), "sheetStatus");
    if (!["changed", "sheet"].includes(error.message)) fail(error);
  } finally {
    if (!$("market").inert) $("viewTitle").disabled = $("refresh").disabled = false;
  }
}
function products() {
  const rows = catalog.items.filter((row) => matches(row, "filter"));
  const sell = direction === "sell";
  $("total").textContent = rows.length === 1 ? t("1 oggetto", "1 item") : rows.length + t(" oggetti", " items");
  $("items").replaceChildren();
  for (const row of rows) {
    if (isVault()) {
      $("items").append(stockRow(row));
      continue;
    }
    const product = el("div", null, "product");
    const info = el("div");
    info.append(
      el("strong", row.name),
      el("small", row.stock === null ? t("Disponibile", "Available") : (sell ? t("In inventario", "In inventory") : t("Disponibilità", "In stock")) + " · " + row.stock),
    );
    if (!sell && row.carried) info.append(el("small", t("Già in inventario · ", "Already in inventory · ") + row.carried, "carried"));
    const button = el("button", sell ? t("Vendi", "Sell") : t("Compra", "Buy"), "primary");
    button.disabled = !catalog.gm || !row.max;
    button.onclick = () => order(row);
    const cost = el("div", null, "unit");
    cost.append(el("strong", row.price));
    if (!row.max) cost.append(el("small", sell ? t("Fondi del negozio insufficienti", "The shop has insufficient funds") : t("Fondi insufficienti", "Insufficient funds")));
    product.append(portrait(row), info, cost, button);
    $("items").append(product);
  }
  if (!rows.length && ($("notice").hidden || (selectedShop()?.open && catalog.actor)))
    $("items").append(
      el(
        "p",
        catalog.items.length
          ? t("Nessun oggetto corrisponde alla ricerca.", "No items match your search.")
          : isVault()
            ? t("Deposito vuoto.", "Empty vault.")
            : sell
              ? t("Non hai oggetti vendibili qui.", "You have no items to sell here.")
              : t("Nessun articolo disponibile.", "No items available."),
        "empty",
      ),
    );
}
function render(data) {
  if (data.actor !== catalog?.actor) $("filterBag").value = "";
  catalog = data;
  $("identity").textContent = data.player;
  $("world").textContent = data.world;
  const hero = selectedActor();
  const name = hero?.name ?? t("Nessun personaggio", "No character");
  $("heroName").textContent = name;
  for (const id of ["openSheet", "sheet", "navSheet", "navBag", "actor"]) $(id).disabled = !hero;
  const balance = data.wallet.join(" · ") || "0";
  $("wallet").textContent = balance;
  for (const id of ["actor", "viewTitle"]) {
    const info = el("span", null, "heroInfo");
    info.append(el("strong", name), el("small", balance, "mobileWallet"));
    $(id).setAttribute("aria-label", t("Cambia personaggio, ", "Switch character, ") + name);
    $(id).setAttribute("aria-description", t("Borsello, ", "Purse, ") + balance);
    $(id).replaceChildren(...(hero ? [portrait(hero)] : []), info, el("span", "▾"));
  }
  belongings();
  const shop = selectedShop();
  $("directory").hidden = !!shop;
  $("store").hidden = !shop;
  if (!shop) {
    for (const id of ["items", "profile", "vaultFunds"]) $(id).replaceChildren();
    directory();
    return;
  }
  $("shops").replaceChildren();
  category = shop.type;
  $("allShops").textContent = isVault() ? t("← Tutti i depositi", "← All vaults") : t("← Tutti i mercanti", "← All merchants");
  const story = el("div");
  story.append(el("h2", shop.name));
  if (shop.description) story.append(el("p", shop.description));
  $("profile").replaceChildren(portrait(shop), story);
  $("direction").hidden = isVault();
  $("vaultFunds").hidden = !isVault() || !shop.open;
  $("vaultFunds").textContent = data.vaultFunds.join(" · ") || "0";
  $("title").textContent = isVault() ? t("Deposito", "Vault") : direction === "sell" ? t("I tuoi oggetti", "Your items") : t("In vendita", "For sale");
  $("sell").disabled = !data.canSell;
  $("buy").setAttribute("aria-pressed", direction === "buy");
  $("sell").setAttribute("aria-pressed", direction === "sell");
  message(
    !data.actor
      ? t("Non hai personaggi di proprietà disponibili in questo mondo.", "You have no available characters in this world.")
      : !shop.open
        ? t("Il servizio è chiuso o gli orari non sono verificabili.", "This location is closed or its hours are unknown.")
        : isVault()
          ? t("Per depositare o prelevare apri il deposito in Foundry.", "Open this vault in Foundry to deposit or withdraw items.")
          : !data.gm
            ? errors.gm
            : !data.canSell
              ? t("Questa bottega consente solo acquisti.", "You can only buy from this shop.")
              : "",
    "notice",
  );
  products();
}
function pick() {
  return { actor: catalog.actor, shop: catalog.shop, direction };
}
async function refresh(changes = {}) {
  $("market").inert = true;
  $("leave").disabled = $("refresh").disabled = $("viewTitle").disabled = true;
  message(t("Aggiornamento…", "Refreshing…"));
  try {
    const query = { ...pick(), ...changes };
    let data = await request("catalog", query);
    if (query.direction === "sell" && data.shop && !data.canSell) {
      query.direction = "buy";
      data = await request("catalog", query);
    }
    direction = data.shop ? query.direction : "buy";
    if (Object.keys(changes).length) $("filter").value = "";
    render(data);
    message(query.shop && !data.shop ? t("La destinazione non è più disponibile per questo personaggio.", "This destination is no longer available to this character.") : "");
    return true;
  } catch (error) {
    fail(error);
    return false;
  } finally {
    $("market").inert = false;
    $("leave").disabled = $("refresh").disabled = $("viewTitle").disabled = false;
    if (page === "viewer" && catalog) void loadSheet();
  }
}
$("refresh").onclick = () => refresh();
$("filter").oninput = products;
for (const tab of ["buy", "sell"]) $(tab).onclick = () => refresh({ direction: tab });

const amount = $("quantity");
function order(item) {
  const sell = direction === "sell";
  $("summary").textContent = sell ? t("Vendita", "Sale") : t("Acquisto", "Purchase");
  $("product").textContent = item.name;
  $("parties").textContent = selectedActor().name + " · " + selectedShop().name;
  $("costLabel").textContent = sell ? t("Ricevi", "You receive") : t("Totale", "Total");
  $("confirm").textContent = sell ? t("Conferma vendita", "Confirm sale") : t("Conferma acquisto", "Confirm purchase");
  amount.max = item.max;
  amount.value = 1;
  function quote(delay = 0) {
    token = null;
    const current = ++revision;
    clearTimeout(quoteTimer);
    $("confirm").disabled = true;
    message("", "error");
    $("price").textContent = "…";
    const quantity = amount.valueAsNumber;
    $("minus").disabled = quantity <= 1;
    $("plus").disabled = quantity >= item.max;
    if (!amount.validity.valid) {
      message(t("Inserisci una quantità intera tra 1 e ", "Enter a whole number between 1 and ") + item.max + ".", "error");
      return;
    }
    quoteTimer = setTimeout(async () => {
      try {
        const result = await request("quote", { ...pick(), item: item.id, quantity });
        if (current !== revision) return;
        const { quote } = result;
        $("product").textContent = quote.name;
        $("parties").textContent = quote.actor + " · " + quote.shop;
        token = result.token;
        $("price").textContent = result.quote.price;
        $("confirm").disabled = false;
      } catch (error) {
        if (current === revision) fail(error);
      }
    }, delay);
  }
  amount.oninput = () => quote(300);
  $("minus").onclick = () => {
    amount.stepDown();
    quote(180);
  };
  $("plus").onclick = () => {
    amount.stepUp();
    quote(180);
  };
  $("order").showModal();
  quote();
}
$("cancel").onclick = () => $("order").close();
$("order").oncancel = (event) => {
  if (committing) event.preventDefault();
};
$("order").onclose = () => {
  clearTimeout(quoteTimer);
  revision++;
  token = null;
};
$("trade").onsubmit = async (event) => {
  event.preventDefault();
  if (!token || committing) return;
  committing = true;
  $("trade").inert = true;
  const body = { token };
  token = null;
  $("confirm").disabled = true;
  message(t("Scambio in corso…", "Trading…"), "error");
  const waiting = setTimeout(
    () =>
      message(
        t("Attendo Item Piles. Se ci sono pile omonime, il GM potrebbe dover scegliere come gestirle in Foundry.", "Waiting for Item Piles. If piles share a name, the GM may need to choose how to handle them in Foundry."),
        "error",
      ),
    4000,
  );
  try {
    await request("confirm", body);
    clearTimeout(waiting);
    $("order").close();
    if (await refresh()) message(direction === "buy" ? t("Acquisto completato.", "Purchase complete.") : t("Vendita completata.", "Sale complete."));
  } catch (error) {
    $("order").close();
    fail(error);
  } finally {
    clearTimeout(waiting);
    $("trade").inert = false;
    committing = false;
  }
};

message(t("Connessione…", "Connecting…"));
try {
  const data = await request("catalog", { resume: true });
  if (data && target.has("world") && data.world !== target.get("world")) {
    start(data);
    message(t("Hai già una sessione. Esci per cambiare mondo.","Sign out of your current session to switch worlds."));
  } else if (data) start(data);
  else showLogin();
  message();
} catch (error) {
  message();
  showLogin();
  if (error.message !== "session") fail(error);
}
