/* global history, location, window, document, URL, fetch, setTimeout, clearTimeout */
const $ = (id) => document.getElementById(id);
const errors = {
  session: "Sessione scaduta o disconnessa. Accedi di nuovo.",
  login: "Accesso non riuscito. Verifica nome, password e ruolo del giocatore.",
  busy: "Account già collegato. Esci dalla sessione aperta prima di riprovare.",
  world: "Il mondo attivo è cambiato. Aggiorna la lista dei mondi.",
  disabled: "Il GM ha disattivato Request Trade QoL in questo mondo.",
  modules: "Questo mondo richiede Item Piles e Item Piles QoL attivi.",
  connection: "Impossibile raggiungere il mondo. Riprova tra poco.",
  gm: "Serve un GM connesso per concludere lo scambio.",
  changed: "Preventivo scaduto o disponibilità cambiata. Aggiorna la bottega e riprova.",
  uncertain: "Esito non confermato. Controlla l’inventario in Foundry prima di ripetere lo scambio.",
  full: "Tutte le sessioni sono occupate. Riprova tra poco.",
  slow: "Troppi tentativi. Attendi un minuto prima di riprovare.",
  retry: "Un altro scambio è in corso. Controlla il catalogo e riprova.",
  origin: "L’indirizzo della webapp non coincide con quello configurato sul server.",
  request: "Richiesta non valida. Aggiorna il catalogo.",
};
let selected,
  catalog,
  direction = "buy",
  token,
  quoteTimer,
  revision = 0,
  committing = false;
let pendingSheet;
async function request(action, body = {}) {
  // A fast Back action may leave a sheet rendering in the player's single Foundry session.
  if (pendingSheet) await pendingSheet.catch(() => {});
  let data;
  try {
    const response = await fetch(
      "/api/" + action,
      action === "worlds"
        ? {}
        : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    );
    if (action === "sheet" && response.ok && response.headers.get("content-type")?.startsWith("image/"))
      return await response.blob();
    data = await response.json();
  } catch {
    throw new Error(action === "confirm" ? "uncertain" : "connection");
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
    image.src = row.img;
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
function showLogin() {
  catalog = null;
  direction = "buy";
  category = "merchant";
  history.replaceState(null, "", location.pathname);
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
function start(data) {
  $("entrance").hidden = true;
  $("session").hidden = false;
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
  if (!catalog) return;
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
  $("login").inert = true;
  $("worlds").replaceChildren(el("p", "Ricerca dei mondi attivi…"));
  try {
    const rows = await request("worlds");
    function choose(row) {
      selected = row;
      $("count").textContent = rows.length;
      $("destination").textContent = row?.label ?? "Scegli un mondo";
      $("login").reset();
      $("login").inert = !row;
      $("worlds").replaceChildren(
        ...rows.map((w) =>
          choice(
            w.label,
            [w.world, w.system?.toUpperCase(), "v" + w.version, w.users + " online"].join(" · "),
            row === w,
            () => choose(w),
          ),
        ),
      );
      if (!row) $("worlds").append(el("p", "Nessun mondo attivo. Riprova tra poco."));
    }
    choose(rows.find((w) => w.id === selected?.id && w.world === selected.world) ?? rows[0]);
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
  if (!selected) return;
  const { username, password } = $("login").elements;
  $("entrance").inert = true;
  message("Accesso a Foundry e caricamento del mondo…");
  try {
    const body = { id: selected.id, world: selected.world, name: username.value.trim(), password: password.value };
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
        catalog.system || "Personaggio",
        r.id === catalog.actor,
        () => {
          $("picker").close();
          if (r.id !== catalog.actor) void refresh({ actor: r.id, direction: "buy" });
        },
        r,
      ),
    ),
  );
  if (!rows.length) $("characters").append(el("p", "Nessuna corrispondenza."));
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
    state.append(el("span", row.open ? "Aperto" : "Chiuso", row.open ? "open" : "closed"), el("span", "→"));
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
          ? "Nessuna corrispondenza."
          : category === "merchant"
            ? "Nessun mercante disponibile su tutte le scene."
            : "Nessun deposito accessibile a questo personaggio su tutte le scene.",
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
      el("p", catalog.contents.length ? "Nessuna corrispondenza." : "Nessun oggetto visibile.", "muted"),
    );
}
$("filterBag").oninput = belongings;
let imageUrl;
let sheetRevision = 0;
function zoom(enlarged) {
  $("zoom").setAttribute("aria-pressed", enlarged);
  $("zoom").textContent = enlarged ? "Adatta" : "Ingrandisci";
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
  items.setAttribute("aria-label", "Apri scheda oggetto");
  items.append(el("option", "Apri scheda oggetto…"));
  items.onchange = () => {
    if (items.selectedIndex > 0) void loadSheet(items.value);
  };
  const extra = el("div");
  for (const entry of controls) {
    if (entry.kind === "summary") {
      const [left, top, width, height] = entry.bounds.map((value) => value * 100 + "%");
      const target = el("button");
      target.setAttribute("aria-label", "Mostra o nascondi la descrizione di " + entry.label);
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
    const button = el("button", entry.kind === "back" ? "← Personaggio" : entry.label, "outline");
    button.onclick = () => loadSheet(entry.token);
    if (entry.kind === "tab" || entry.kind === "profile") {
      entry.group ??= 0;
      if (!groups.has(entry.group)) groups.set(entry.group, el("div"));
      groups.get(entry.group).append(button);
      button.setAttribute("aria-pressed", entry.active);
    } else {
      if (entry.kind === "scroll") button.setAttribute("aria-label", entry.label === "↑" ? "Scorri su" : "Scorri giù");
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
    message("Nessun personaggio disponibile.", "sheetStatus");
    return;
  }
  const current = sheetRevision;
  $("viewTitle").disabled = $("refresh").disabled = true;
  message("Caricamento della scheda di gioco…", "sheetStatus");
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
    message("Sola lettura", "sheetStatus");
  } catch (error) {
    if (current !== sheetRevision) return;
    message("Scheda non disponibile. Riprova con Aggiorna.", "sheetStatus");
    if (!["changed", "sheet"].includes(error.message)) fail(error);
  } finally {
    if (!$("market").inert) $("viewTitle").disabled = $("refresh").disabled = false;
  }
}
function products() {
  const rows = catalog.items.filter((row) => matches(row, "filter"));
  const sell = direction === "sell";
  $("total").textContent = rows.length === 1 ? "1 oggetto" : rows.length + " oggetti";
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
      el("small", row.stock === null ? "Disponibile" : (sell ? "In inventario" : "Disponibilità") + " · " + row.stock),
    );
    if (!sell && row.carried) info.append(el("small", "Già in inventario · " + row.carried, "carried"));
    const button = el("button", sell ? "Vendi" : "Compra", "primary");
    button.disabled = !catalog.gm || !row.max;
    button.onclick = () => order(row);
    const cost = el("div", null, "unit");
    cost.append(el("strong", row.price));
    if (!row.max) cost.append(el("small", sell ? "Fondi del negozio insufficienti" : "Fondi insufficienti"));
    product.append(portrait(row), info, cost, button);
    $("items").append(product);
  }
  if (!rows.length && ($("notice").hidden || (selectedShop()?.open && catalog.actor)))
    $("items").append(
      el(
        "p",
        catalog.items.length
          ? "Nessun oggetto corrisponde alla ricerca."
          : isVault()
            ? "Deposito vuoto."
            : sell
              ? "Non hai oggetti vendibili qui."
              : "Nessun articolo disponibile.",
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
  const name = hero?.name ?? "Nessun personaggio";
  $("heroName").textContent = name;
  for (const id of ["openSheet", "sheet", "navSheet", "navBag", "actor"]) $(id).disabled = !hero;
  const balance = data.wallet.join(" · ") || "0";
  $("wallet").textContent = balance;
  for (const id of ["actor", "viewTitle"]) {
    const info = el("span", null, "heroInfo");
    info.append(el("strong", name), el("small", balance, "mobileWallet"));
    $(id).setAttribute("aria-label", "Cambia personaggio, " + name);
    $(id).setAttribute("aria-description", "Borsello, " + balance);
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
  $("allShops").textContent = isVault() ? "← Tutti i depositi" : "← Tutti i mercanti";
  const story = el("div");
  story.append(el("h2", shop.name));
  if (shop.description) story.append(el("p", shop.description));
  $("profile").replaceChildren(portrait(shop), story);
  $("direction").hidden = isVault();
  $("vaultFunds").hidden = !isVault() || !shop.open;
  $("vaultFunds").textContent = data.vaultFunds.join(" · ") || "0";
  $("title").textContent = isVault() ? "Deposito" : direction === "sell" ? "I tuoi oggetti" : "In vendita";
  $("sell").disabled = !data.canSell;
  $("buy").setAttribute("aria-pressed", direction === "buy");
  $("sell").setAttribute("aria-pressed", direction === "sell");
  message(
    !data.actor
      ? "Non hai personaggi di proprietà disponibili in questo mondo."
      : !shop.open
        ? "Il servizio è chiuso o gli orari non sono verificabili."
        : isVault()
          ? "Per depositare o prelevare apri il deposito in Foundry."
          : !data.gm
            ? errors.gm
            : !data.canSell
              ? "Questa bottega consente solo acquisti."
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
  message("Aggiornamento…");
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
    message(query.shop && !data.shop ? "La destinazione non è più disponibile per questo personaggio." : "");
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
  $("summary").textContent = sell ? "Vendita" : "Acquisto";
  $("product").textContent = item.name;
  $("parties").textContent = selectedActor().name + " · " + selectedShop().name;
  $("costLabel").textContent = sell ? "Ricevi" : "Totale";
  $("confirm").textContent = sell ? "Conferma vendita" : "Conferma acquisto";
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
      message("Inserisci una quantità intera tra 1 e " + item.max + ".", "error");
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
  message("Scambio in corso…", "error");
  const waiting = setTimeout(
    () =>
      message(
        "Attendo Item Piles. Se ci sono pile omonime, il GM potrebbe dover scegliere come gestirle in Foundry.",
        "error",
      ),
    4000,
  );
  try {
    await request("confirm", body);
    clearTimeout(waiting);
    $("order").close();
    if (await refresh()) message(direction === "buy" ? "Acquisto completato." : "Vendita completata.");
  } catch (error) {
    $("order").close();
    fail(error);
  } finally {
    clearTimeout(waiting);
    $("trade").inert = false;
    committing = false;
  }
};

message("Connessione…");
try {
  const data = await request("catalog", { resume: true });
  if (data) start(data);
  else showLogin();
  message();
} catch (error) {
  message();
  showLogin();
  if (error.message !== "session") fail(error);
}
