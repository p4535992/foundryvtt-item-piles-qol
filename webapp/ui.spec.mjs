import assert from "node:assert/strict";
import test from "node:test";
import { chromium, devices } from "playwright";
import { createApp } from "./server.mjs";
import { createSheetViewer } from "./sheet.mjs";

test("the web preview opens only the assigned mobile sheet and rechecks item visibility", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent("<section>Hero</section><article hidden>Ring</article>");
  await page.evaluate(() => {
    const heroSheet = { element: globalThis.document.querySelector("section"), close() {} };
    const itemSheet = {
      element: globalThis.document.querySelector("article"),
      render() {
        this.rendered = true;
        this.element.hidden = false;
        heroSheet.element.inert = true;
      },
      close() {
        this.element.hidden = true;
        heroSheet.element.inert = false;
      },
    };
    const item = { id: "ring", sheet: itemSheet };
    const actor = { id: "hero", isOwner: true, sheet: heroSheet };
    const api = {
      openMobileSheet(doc, options) {
        return (heroSheet.rendered = doc === actor && options.preview);
      },
      getSheetNavigation(doc, current) {
        if (doc !== actor || !doc.isOwner || this.hidden) return [];
        if (current === item) return [{ kind: "back", key: "back", label: "Ring", select: () => itemSheet.close() }];
        if (heroSheet.element.inert) return [];
        return [{ kind: "item", key: "item:ring", label: "Ring", select: () => item }];
      },
    };
    globalThis.game = { actors: new Map([[actor.id, actor]]), modules: new Map([["item-piles-qol", { api }]]) };
  });
  const view = createSheetViewer(page);
  const first = await view.preview("hero");
  assert.equal(first.controls[0].kind, "item");
  const { token } = first.controls[0];
  await assert.rejects(view.preview("hero", "item:ring"), /stale/);
  await assert.rejects(view.preview("other", token), /stale/);
  const ring = await view.preview("hero", token);
  assert.equal(ring.controls[0].kind, "back");
  await assert.rejects(view.preview("hero", token), /stale/);
  const again = await view.preview("hero", ring.controls[0].token);
  assert.equal(again.controls[0].kind, "item");
  await view.preview("hero", again.controls[0].token);
  await page.evaluate(() => {
    globalThis.game.modules.get("item-piles-qol").api.hidden = true;
  });
  await assert.rejects(view.preview("hero"), /item/);
  await view.close();
});

const actors = [
  { id: "mira", name: "Mira" },
  { id: "rowan", name: "Rowan" },
];
const merchant = {
  id: "shop",
  type: "merchant",
  name: "Emporio",
  description: "Erbe e spezie",
  img: "/mark.svg",
  open: true,
};
const vault = { id: "vault", type: "vault", name: "Cassa", open: true };

function catalog({ actor = "mira", shop }) {
  const shops = actor === "mira" ? [merchant, vault] : [merchant];
  return {
    actor,
    actors,
    shop: shops.find((s) => s.id === shop)?.id,
    shops,
    player: "Player",
    world: "World",
    contents: [{ name: "Anello", label: "Gioiello", stock: 1 }],
    wallet: ["40 GP"],
    vaultFunds: [],
    items: shop === merchant.id ? [{ id: "tea", name: "Tea", price: "7 GP", stock: 4, max: 4 }] : [],
    canSell: shop === merchant.id,
    gm: true,
  };
}

async function signIn(t, options = {}) {
  const app = createApp({ instances: [{ url: "http://127.0.0.1:30000" }] });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  t.after(() => app.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage(options);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.route("**/api/*", (route) => {
    const action = route.request().url().split("/").pop();
    if (action === "worlds")
      return route.fulfill({ json: [{ id: 0, world: "test", label: "Lab", system: "test", version: "14", users: 1 }] });
    if (action === "sheet")
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>',
      });
    const body = route.request().postDataJSON();
    if (action === "search") {
      const items = body.category === "Oggetti" ? [] : [{
        name: "Fireball <img src=x>", category: "Incantesimi", source: "PHB", page: 241, preview: "Example text",
      }];
      return route.fulfill({ json: { filters: ["Incantesimi", "Oggetti"], total: items.length, items } });
    }
    if (action === "quote")
      return route.fulfill({
        json: {
          token: "test",
          quote: { actor: "Mira", shop: "Emporio", name: "Tea", price: body.quantity * 7 + " GP" },
        },
      });
    if (action === "confirm") return route.fulfill({ json: { ok: true } });
    return route.fulfill({ json: body.resume || action === "logout" ? null : { ...catalog(body), library: true } });
  });
  await page.goto("http://127.0.0.1:" + app.server.address().port);
  await page.click("#asPlayer");
  assert.equal(await page.inputValue("[name=username]"),"");
  await page.fill("[name=username]", "Player");
  await page.click("#login button[type=submit]");
  await page.waitForSelector("#home");
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

test("sheet navigation retains the market and changing hero removes inaccessible vaults", async (t) => {
  const page = await signIn(t);
  await page.click("#openSheet");
  await page.waitForSelector("#largeSheet");
  await page.click("#toMarket");
  await page.waitForSelector("#market");
  assert.equal(await page.isVisible("#inventory"), true);
  assert.equal(await page.isVisible("#mobileNav"), false);
  await page.click("#sheet");
  await page.waitForSelector("#largeSheet");
  await page.click("#back");
  await page.click("#openMarket");
  for (const width of [320, 390, 720, 768, 1330, 1920, 2560]) {
    await page.setViewportSize({ width, height: 840 });
    const bounds = await page.locator("#market").boundingBox();
    assert.ok(bounds.x <= 16 && width - bounds.x - bounds.width <= 16, `Market margins at ${width}px`);
    assert.ok(await page.locator("body").evaluate((body, width) => body.scrollWidth <= width, width));
  }
  assert.equal(await page.locator("#grid").getAttribute("aria-pressed"), "true");
  await page.click("#list");
  await page.fill("#filterShop", "SPEZIE");
  await page.click("#shops .service");
  await page.waitForSelector("#filter");
  const search = await page.locator("#filter").boundingBox();
  const buy = await page.locator("#buy").boundingBox();
  assert.ok(Math.abs(search.y - buy.y) < 8, "Search and trading controls share a row on desktop");
  await page.fill("#filter", "tea");
  await page.click("#sheet");
  await page.waitForSelector("#largeSheet");
  await page.goBack();
  await page.waitForSelector("#store");
  assert.equal(await page.textContent("#profile h2"), "Emporio");
  assert.equal(await page.inputValue("#filter"), "tea");
  await page.click("#allShops");
  assert.equal(await page.inputValue("#filterShop"), "SPEZIE");
  assert.equal(await page.locator("#list").getAttribute("aria-pressed"), "true");
  await page.click("#grid");
  await page.setViewportSize({ width: 390, height: 840 });
  assert.equal(await page.locator("body").evaluate((b) => b.scrollWidth <= 390), true);
  await page.click("#vault");
  await page.click("#shops .service");
  await page.waitForSelector("#profile h2");
  assert.equal(await page.isVisible("#direction"), false);
  await page.click("#sheet");
  await page.waitForSelector("#largeSheet");
  await page.click("#viewTitle");
  await page.locator("#characters button").filter({ hasText: "Rowan" }).click();
  await page.locator("#viewTitle").filter({ hasText: "Rowan" }).waitFor();
  await page.waitForSelector("#largeSheet");
  await page.click("#back");
  await page.waitForSelector("#directory");
  assert.equal(await page.textContent("#vaultCount"), "0");
  assert.equal(await page.locator("#shops .service").count(), 0);
  assert.equal(await page.textContent("#profile"), "");
  await page.click("#leave");
  await page.waitForSelector("#entrance");
  assert.equal(await page.isVisible("#mobileNav"), false);
});

for (const [profile, options] of [
  ["390 × 844", { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } }],
  ["Pixel 7", devices["Pixel 7"]],
  ["iPhone 13", devices["iPhone 13"]],
]) {
  test(`mobile navigation keeps the hero, wallet and shop while toggling the inventory (Chromium, ${profile})`, (t) =>
    checkMobileNavigation(t, options));
}

async function checkMobileNavigation(t, options) {
  const page = await signIn(t, options);
  const portrait = page.viewportSize();
  assert.equal(await page.isVisible("#mobileNav"), false);
  await page.tap("#openSheet");
  await page.waitForSelector("#largeSheet");
  await page.tap("#toMarket");
  await page.waitForSelector("#directory");
  assert.equal(await page.isVisible("#inventory"), false);
  assert.equal(await page.innerText("#actor .mobileWallet"), "40 GP");
  await page.tap("#shops .service");
  await page.fill("#filter", "tea");
  await page.tap("#sheet");
  await page.waitForSelector("#largeSheet");
  await page.tap("#navBag");
  await page.waitForSelector("#inventory");
  await page.tap("#filterBag");
  await page.fill("#filterBag", "Anello");
  await page.setViewportSize({ width: portrait.width, height: Math.round(portrait.height * 0.54) });
  const field = await page.locator("#filterBag").evaluate((input) => {
    const box = input.getBoundingClientRect();
    return {
      focused: input === input.ownerDocument.activeElement,
      visible: box.top >= 0 && box.bottom <= globalThis.innerHeight,
      fits: input.ownerDocument.body.scrollWidth <= globalThis.innerWidth,
      text: input.value,
    };
  });
  assert.deepEqual(field, { focused: true, visible: true, fits: true, text: "Anello" });
  await page.setViewportSize(portrait);
  await page.tap("#closeBag");
  assert.equal(await page.getAttribute("#navBag", "aria-expanded"), "false");
  assert.equal(await page.inputValue("#filter"), "tea");
  await page.tap("#navSheet");
  await page.waitForSelector("#largeSheet");
  await page.tap("#navMarket");
  await page.waitForSelector("#store");
  assert.equal(await page.isVisible("#inventory"), false);
  assert.equal(await page.textContent("#profile h2"), "Emporio");
  await page.tap("#navBag");
  assert.equal(await page.inputValue("#filterBag"), "Anello");
  await page.tap("#navBag");
  assert.equal(await page.isVisible("#inventory"), false);

  for (const [width, height, tab] of [
    [320, 568, "buy"],
    [portrait.height, portrait.width, "sell"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.tap("#" + tab);
    await page.waitForSelector("#" + tab + "[aria-pressed=true]");
    await page.tap(".product button");
    await page.tap("#plus");
    await page.waitForSelector("#confirm:enabled");
    assert.equal(await page.textContent("#price"), "14 GP");
    assert.equal(
      await page.locator("#order").evaluate((d) => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight),
      true,
    );
    await page.tap("#confirm");
    await page.waitForSelector("#order", { state: "hidden" });
    await page.locator("#status").filter({ hasText: "completat" }).waitFor();
  }
  await page.tap("#back");
  await page.waitForSelector("#viewer");
  await page.tap("#back");
  await page.waitForSelector("#home");
  assert.equal(await page.isVisible("#mobileNav"), false);
  // The standalone client only forwards controls advertised by the last native sheet preview.
  await page.route("**/api/sheet", (route) => {
    const { actor, control } = route.request().postDataJSON();
    assert.equal(actor, "mira");
    const controls = [{ kind: "tab", group: 0, label: "Inventory", active: !!control, token: "inv" }];
    if (!control) {
      for (const label of [
        "Overview",
        "Sheet",
        "Character",
        "Spells",
        "Features",
        "Effects",
        "Biography",
        "Journal",
        "Crafting",
      ]) {
        controls.push({ kind: "tab", group: 0, label, active: label === "Spells", token: label });
      }
    }
    if (control === "inv") controls.push({ kind: "summary", label: "Anello", bounds: [0, 0, 1, 1], token: "summary" });
    if (control === "summary") controls.push({ kind: "item", label: "Anello", token: "item" });
    if (control === "item") controls.push({ kind: "back", label: "Anello", token: "back" });
    return route.fulfill({
      json: {
        image: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        controls,
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap("#openSheet");
  await page.waitForSelector("#sheetControls [aria-pressed=false]");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 568 });
    const fits = await page
      .locator("#sheetControls > div")
      .first()
      .evaluate((bar) => {
        const buttons = Array.from(bar.children);
        return (
          buttons.length === 10 &&
          bar.scrollWidth <= bar.clientWidth &&
          buttons.every(
            (button) =>
              button.scrollWidth <= button.clientWidth && button.getBoundingClientRect().right <= globalThis.innerWidth,
          )
        );
      });
    assert.ok(fits);
  }
  await page.locator("#sheetControls button").filter({ hasText: "Inventory" }).tap();
  await page.getByRole("button", { name: "Mostra o nascondi la descrizione di Anello" }).click();
  await page.selectOption("#sheetControls select", "item");
  assert.equal(await page.locator("#sheetSurface button").count(), 0);
  await page.locator("#sheetControls button").filter({ hasText: "Personaggio" }).tap();
  await page.waitForSelector("#sheetControls [aria-pressed=true]");
  assert.equal(await page.locator("body").evaluate((b) => b.scrollWidth <= 320), true);
}

test("player library filters references, escapes data and resets on mobile", async (t) => {
  const page = await signIn(t, { viewport: { width: 360, height: 800 } });
  await page.click("#openLibrary");
  await page.click("#libraryExamples button:first-child");
  await page.waitForSelector("#libraryHits summary");
  assert.equal(await page.locator("#libraryHits img").count(), 0);
  assert.match(await page.textContent("#libraryHits"), /Fireball/);
  await page.click("#libraryHits summary");
  assert.equal(await page.isVisible("#libraryHits p"), true);
  await page.selectOption("#libraryFilter", { label: "Oggetti" });
  await page.getByText(/Nessuna voce trovata/).waitFor();
  assert.ok(await page.locator("#library").evaluate((node) => node.scrollWidth <= node.clientWidth));
  await page.focus("#libraryQuery");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#library", { state: "hidden" });
  await page.click("#openLibrary");
  assert.equal(await page.inputValue("#libraryQuery"), "");
  assert.equal(await page.textContent("#libraryHits"), "");
  await page.click("#closeLibrary");
  await page.click("#leave");
  await page.waitForSelector("#entrance");
  assert.equal(await page.isVisible("#openLibrary"), false);
});
