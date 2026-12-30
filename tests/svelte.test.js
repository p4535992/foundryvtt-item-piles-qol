import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { JSDOM } from "jsdom";
import { runBuild } from "../build/build.ts";
import { PROJECT_ROOT } from "../build/config.ts";
import { MODULE_ID, MODULE_PATH } from "../src/scripts/constants.ts";

test("the production bundle runs its Svelte interfaces in simulated Foundry windows", async (t) => {
  const parent = path.join(PROJECT_ROOT, ".test-tmp");
  await fs.mkdir(parent, { recursive: true });
  const outRoot = await fs.mkdtemp(path.join(parent, "svelte-"));
  t.after(() => fs.rm(outRoot, { recursive: true, force: true }));
  await runBuild({ outRoot });
  const output = path.join(outRoot, MODULE_ID);
  const translations = JSON.parse(await fs.readFile(path.join(output, "lang/en.json"), "utf8"));
  const italian = JSON.parse(await fs.readFile(path.join(output, "lang/it.json"), "utf8"));
  assert.deepEqual(Object.keys(translations), [MODULE_ID]);
  assert.deepEqual(Object.keys(italian), [MODULE_ID]);
  const keys = (value) =>
    typeof value === "string"
      ? [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
      : Object.fromEntries(Object.entries(value).map(([name, child]) => [name, keys(child)]));
  assert.deepEqual(keys(italian), keys(translations));

  const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/game" });
  t.after(() => dom.window.close());
  const { document } = dom.window;
  function install(name, value) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
  for (const name of [
    "window",
    "document",
    "Element",
    "HTMLElement",
    "HTMLMediaElement",
    "MutationObserver",
    "HTMLSelectElement",
    "HTMLInputElement",
    "HTMLFormElement",
    "AbortController",
    "Node",
    "Text",
    "Comment",
    "Event",
    "navigator",
    "customElements",
  ]) {
    install(name, dom.window[name]);
  }

  const liveWindows = new Map();
  class ApplicationV2 {
    constructor(options = {}) {
      this.id = options.id ?? this.constructor.DEFAULT_OPTIONS?.id;
      this.options = options;
    }
    bringToFront() {}
    async render(options) {
      if (!this.content) this.content = document.body.appendChild(document.createElement("section"));
      this._replaceHTML(await this._renderHTML({}, options), this.content, options);
      if (this.id) liveWindows.set(this.id, this);
      return this;
    }
    _tearDown() {
      this.content.remove();
      liveWindows.delete(this.id);
      this.content = null;
    }
  }

  const handlers = new Map();
  function subscribe(hook, fn) {
    if (!handlers.has(hook)) handlers.set(hook, new Set());
    handlers.get(hook).add(fn);
    return fn;
  }
  const pileRenderers = [];
  const pileTypes = new Map();
  install("Item", class Item {});
  install("Actor", class Actor {});
  install("Hooks", {
    once: subscribe,
    on: (hook, fn) => {
      if (hook === "pile.render") return pileRenderers.push(fn);
      return subscribe(hook, fn);
    },
    off: (hook, fn) => {
      assert.ok(handlers.get(hook)?.delete(fn), hook);
      if (!handlers.get(hook).size) handlers.delete(hook);
    },
    callAll: (hook, ...args) => Promise.all(Array.from(handlers.get(hook) ?? [], (fn) => fn(...args))),
    call: (hook, ...args) => {
      for (const fn of handlers.get(hook) ?? []) if (fn(...args) === false) return false;
      return true;
    },
  });
  install("foundry", { applications: { api: { ApplicationV2, DialogV2: class {} } } });
  install("CONFIG", { queries: {} });
  const notices = [];
  install("ui", {
    notifications: {
      info: (message) => notices.push(message),
      warn: (message) => notices.push(message),
      error: (message) => notices.push(message),
    },
  });
  const record = {
    version: "14.0.0",
    bugs: "https://example.org/issues",
    socket: true,
    toObject: () => ({ socket: true }),
    toJSON: () => ({ socket: true }),
  };
  let debug = false;
  let craftView = "native";
  let changed;
  const writes = [];
  install("game", {
    modules: new Map([
      [MODULE_ID, record],
      ["item-piles", { active: true }],
    ]),
    socket: { on() {} },
    itempiles: {
      hooks: { PRE_RENDER_INTERFACE: "pile.render", PILE: { PRE_RIGHT_CLICK_ITEM: "pile.vaultMenu" } },
      API: {
        registerItemPileType: (type, label) => pileTypes.set(type, label),
        isValidItemPile() {
          return false;
        },
        transferItems() {},
      },
    },
    user: { isGM: true },
    users: Object.assign([], { activeGM: {} }),
    actors: [],
    i18n: {
      localize: (key) => key.split(".").reduce((object, part) => object[part], translations),
      format(key) {
        return this.localize(key);
      },
    },
    settings: {
      registerMenu() {},
      register(_id, key, options) {
        if (key === "debug") changed = options.onChange;
      },
      get: (_id, key) => {
        if (key === "debug") return debug;
        if (key === "workbenchCraftView") return craftView;
        if (key === "closingTimeProvider") return "off";
        if (key === "excludedItemTypes") return "";
        return true;
      },
      async set(id, key, value) {
        writes.push([id, key, value]);
        await setImmediate();
        debug = value;
        changed(debug);
      },
    },
  });
  await import(pathToFileURL(path.join(output, "module.js")).href);
  for (const hook of ["init", "setup"]) await globalThis.Hooks.callAll(hook);
  assert.equal(record.api.ready, false);
  assert.equal(handlers.has("ready"), false);
  assert.equal(handlers.has("getSceneControlButtons"), true);
  assert.equal(handlers.has("dropActorSheetData"), false);
  await globalThis.Hooks.callAll("item-piles-ready");
  assert.equal(handlers.has("dropActorSheetData"), true);
  assert.equal(record.api.ready, true);
  // Closing Time runs first. The host stops dispatch at the first literal false.
  const renderPile = (actor) => (pileRenderers.some((handler) => handler(actor) === false) ? false : undefined);
  assert.deepEqual(
    [...pileTypes.values()],
    [
      "Banker QoL",
      "Auctioneer QoL",
      "Workbench QoL",
      "Enchanter QoL",
      "Quartermaster QoL",
      "Appraiser QoL",
      "Composter QoL",
      "Merchant QoL",
      "Container QoL",
    ],
  );
  for (const type of ["banker", "auctioneer", "vault"]) {
    assert.ok(pileRenderers.every((handler) => handler({ getFlag: () => ({ type }) }) === undefined));
  }
  const { game, foundry, Actor } = globalThis;
  async function openedWindow(key) {
    const deadline = Date.now() + 3000;
    while (!liveWindows.has(key) && !notices.length && Date.now() < deadline) await setImmediate();
    assert.deepEqual(notices, []);
    const app = liveWindows.get(key);
    assert.ok(app instanceof ApplicationV2, key);
    return app;
  }
  await t.test(
    "the teller opens in ApplicationV2 and cancels a vault purchase in DialogV2",
    { timeout: 5000 },
    async () => {
      game.user.character = { name: "Hero" };
      game.user.id = "player";
      game.user.name = "Player";
      install(
        "Roll",
        class {
          static replaceFormulaData() {
            return "0";
          }
          evaluateSync() {
            return { total: 0 };
          }
        },
      );
      const banker = {
        id: "bank",
        uuid: "Actor.bank",
        name: "Bank",
        getFlag: () => ({ type: "banker-qol", vaultCostFormula: "0" }),
      };
      assert.equal(renderPile(banker), false);
      const app = await openedWindow("bank-teller-qol-Actor-bank");
      const button = app.content.querySelector("button");
      assert.match(button.textContent, /Open first vault/);
      let prompted = false;
      foundry.applications.api.DialogV2.prompt = async ({ content, rejectClose, render, ok }) => {
        const form = foundryDialogForm(dom.window, content);
        render({}, { element: form });
        const input = form.querySelector("input");
        assert.equal(input.value, "Player's Vault");
        input.value = "";
        input.dispatchEvent(new dom.window.Event("input"));
        assert.equal(input.validity.valid, false);
        input.value = "Harbor Strongbox";
        input.dispatchEvent(new dom.window.Event("input"));
        assert.equal(ok.callback(), "Harbor Strongbox");
        form.remove();
        assert.equal(rejectClose, false);
        prompted = true;
        return null;
      };
      button.click();
      await setImmediate();
      assert.equal(prompted, true);
      assert.equal(button.disabled, false);
      app._tearDown({});
    },
  );
  await t.test("management and auction windows mount their own bodies and release hooks on close", async () => {
    foundry.abstract = { Document: Actor };
    foundry.utils = { deepClone: structuredClone, mergeObject: Object.assign, debounce: (fn) => fn };
    Object.assign(game.itempiles.API, {
      CURRENCIES: [],
      SECONDARY_CURRENCIES: [],
      ITEM_FILTERS: [],
      getItemCategories: () => [],
      getActorFlagData: (actor) => actor.getFlag("item-piles", "data"),
    });
    const actor = (type, id) =>
      Object.assign(new Actor(), {
        id,
        uuid: "Actor." + id,
        name: id,
        apps: {},
        getFlag: (scope) => (scope === "item-piles" ? { type, auctioneerClosed: true } : undefined),
      });
    game.user.character = null;
    const bank = actor("banker-qol", "Bank");
    const worldActorHooks = new Set(handlers.get("updateActor"));
    assert.equal(renderPile(bank), false);
    const management = await openedWindow("bank-management-qol-Actor-Bank");
    assert.match(management.content.textContent, /opened a total of 0 vaults/);
    assert.equal(handlers.has("createActor"), true);
    assert.equal(handlers.get("updateActor").size, worldActorHooks.size + 1);
    management._tearDown({});
    assert.equal(handlers.has("createActor"), false);
    assert.deepEqual(handlers.get("updateActor"), worldActorHooks);
    const house = actor("auctioneer-qol", "House");
    game.user.isGM = false;
    game.user.getFlag = () => undefined;
    assert.equal(renderPile(house), false);
    const auction = await openedWindow("auctioneer-qol-Actor-House");
    assert.match(auction.content.textContent, /auctioneer is closed/);
    assert.equal(handlers.has("updateUser"), true);
    auction._tearDown({});
    assert.equal(handlers.has("updateUser"), false);
    game.user.isGM = true;
    assert.equal(renderPile(house), false);
    const browse = await openedWindow("auctioneer-qol-Actor-House");
    const search = browse.content.querySelector('input[placeholder="Search..."]');
    assert.ok(search);
    const errors = [];
    const captureError = (event) => {
      errors.push(event.message);
      event.preventDefault();
    };
    dom.window.addEventListener("error", captureError);
    search.value = "Sword [";
    search.dispatchEvent(new dom.window.Event("input"));
    search.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter" }));
    await setImmediate();
    dom.window.removeEventListener("error", captureError);
    assert.deepEqual(errors, []);
    const bids = [...browse.content.querySelectorAll(".tab")].find((tab) => tab.textContent.trim() === "Bids");
    bids.click();
    await setImmediate();
    assert.ok(browse.content.querySelector(".bids"));
    const change = MODULE_ID + ".closingTimeChanged";
    const check = MODULE_ID + ".closingTimeCheck";
    const subscribed = handlers.get(change).size;
    const deny = globalThis.Hooks.on(check, (actor) => actor !== house);
    await globalThis.Hooks.callAll(change);
    await setImmediate();
    assert.match(browse.content.textContent, /auctioneer is closed/);
    assert.equal(browse.content.querySelector(".bids"), null);
    globalThis.Hooks.off(check, deny);
    await globalThis.Hooks.callAll(change);
    await setImmediate();
    assert.ok(browse.content.querySelector(".bids"));
    browse._tearDown({});
    assert.equal(handlers.get(change)?.size ?? 0, subscribed - 1);
    assert.equal(handlers.has("updateUser"), false);
  });
  await t.test(
    "the forge combines visible books, dispatches identical names to their own modules and rechecks access",
    async () => {
      const hero = { id: "Smith", uuid: "Actor.Smith", name: "Smith", isOwner: true, items: [] };
      const formula = {
        uuid: "Actor.Forge.Item.Native",
        name: "Tools",
        getFlag: (scope) => (scope === "beavers-crafting" ? "Recipe" : undefined),
      };
      const station = {
        documentName: "Actor",
        uuid: "Actor.Forge",
        name: "Forge",
        items: [formula],
        getFlag: (scope) => (scope === "item-piles" ? { type: "workbench-qol", enabled: true } : undefined),
      };
      const calls = [];
      game.modules.set("beavers-crafting", { active: true });
      game.modules.set("beavers-system-interface", { active: true });
      game["beavers-crafting"] = { recipeOf: async () => ({ kind: "recipe" }), craft: (...args) => calls.push(args) };
      const opened = [];
      game.modules.set("fabricate", { active: true });
      const summaries = [{ id: formula.uuid, name: "Tools", systemId: "smithing", categoryLabel: "Equipment" }];
      summaries.push({ ...summaries[0] }, { ...summaries[0], id: "redacted", redaction: { redacted: true } });
      game.fabricate = {
        ready: false,
        api: { getFabricateAppClass: () => ({ show: (...args) => opened.push(args) }) },
        listCraftingForActor: () => ({ selectedActorId: hero.id, summaries }),
      };
      game.modules.set("ripper-system-abstraction", { active: true });
      game.modules.set("mastercrafted", {
        active: true,
        API: { RecipeBookApplication: { open: (...args) => opened.push(args) } },
      });
      const observer = (user, level) => user === game.user && level === "OBSERVER";
      const page = {
        type: "mastercrafted.mastercrafted",
        uuid: "JournalEntry.Book.JournalEntryPage.P1",
        name: "Tools",
        img: "secret.webp",
        flags: {
          mastercrafted: {
            ingredients: [{ components: [{ name: "Moonstone", quantity: 1, visibility: "visible" }] }],
            products: [{ components: [{ name: "Shield", quantity: 1, img: "shield.webp", visibility: "visible" }] }],
          },
        },
        toEmbed: () => assert.fail("The workbench must not mount a native recipe page"),
        testUserPermission: observer,
      };
      game.journal = [
        {
          name: "Field manual",
          testUserPermission: observer,
          pages: [
            page,
            { ...page, uuid: "P2", name: "Secret recipe", testUserPermission: () => false },
            { ...page, uuid: "P3", type: "text", name: "Other page" },
          ],
        },
        { name: "Hidden book", testUserPermission: () => false, pages: [{ ...page, uuid: "P4" }] },
      ];
      game.actors = [hero, station];
      game.user.isGM = false;
      foundry.applications.instances = liveWindows;
      foundry.utils.fromUuidSync = (uuid) => game.actors.find((a) => a.uuid === uuid);
      const change = MODULE_ID + ".workbenchSettingsChanged";
      const before = handlers.get(change).size;
      assert.equal(renderPile(station), false);
      const app = await openedWindow("workbench-qol-Actor-Forge");
      app.rendered = true;
      await setImmediate();
      const action = async () => {
        app.content.querySelector(".forge article button:last-child").click();
        await setImmediate();
      };
      const rows = () => Array.from(app.content.querySelectorAll(".forge article"), (el) => el.dataset.provider);
      assert.deepEqual(rows(), ["beavers-crafting", "mastercrafted"]);
      game.fabricate.ready = true;
      await globalThis.Hooks.callAll("fabricate.ready");
      await setImmediate();
      assert.deepEqual(rows(), ["beavers-crafting", "fabricate", "mastercrafted"]);
      assert.deepEqual(
        Array.from(app.content.querySelectorAll(".forge article"), (el) => el.dataset.origin),
        ["station", "character", "journal"],
      );
      assert.doesNotMatch(app.content.innerHTML, /secret.webp|Secret recipe|Other page|Hidden book/);
      assert.equal(
        app.content.querySelector('article[data-provider="mastercrafted"] img')?.getAttribute("src"),
        "shield.webp",
      );
      assert.equal(document.body.querySelector('button[data-action="craft"]'), null);
      assert.deepEqual(opened, []);
      const book = (id) => app.content.querySelector(`.books button[data-provider="${id}"]`);
      const back = async () => {
        app.content.querySelector(".book-heading .back").click();
        await setImmediate();
      };
      for (const id of rows()) assert.equal(book(id).querySelector(".count").textContent, "1");
      const filter = app.content.querySelector('.forge input[type="search"]');
      for (const term of ["moonstone", "SHIELD", "Moónstne", "manual field"]) {
        filter.value = term;
        filter.dispatchEvent(new dom.window.Event("input"));
        await setImmediate();
        assert.deepEqual(rows(), ["mastercrafted"]);
      }
      filter.value = "";
      filter.dispatchEvent(new dom.window.Event("input"));
      const state = app.content.querySelector(".forge .search select");
      state.value = "materials";
      state.dispatchEvent(new dom.window.Event("change"));
      await setImmediate();
      assert.deepEqual(rows(), ["mastercrafted"]);
      state.value = "";
      state.dispatchEvent(new dom.window.Event("change"));
      filter.value = "FIELD MANUAL";
      filter.dispatchEvent(new dom.window.Event("input"));
      await setImmediate();
      assert.deepEqual(rows(), ["mastercrafted"]);
      book("fabricate").click();
      await setImmediate();
      assert.deepEqual(rows(), ["fabricate"]);
      assert.equal(filter.value, "");
      assert.equal(app.content.querySelector(".forge nav"), null);
      assert.deepEqual(opened, []);
      filter.value = "field manual";
      filter.dispatchEvent(new dom.window.Event("input"));
      await setImmediate();
      assert.deepEqual(rows(), []);
      app.content.querySelector(".forge .message button").click();
      await setImmediate();
      assert.deepEqual(rows(), ["fabricate"]);
      await back();
      assert.equal(filter.value, "FIELD MANUAL");
      assert.deepEqual(rows(), ["mastercrafted"]);
      assert.deepEqual(opened, []);
      assert.equal(app.content.querySelector(".forge article .action button").textContent.trim(), "Craft");
      await action();
      assert.deepEqual(opened.pop(), [hero, "general", "Tools"]);
      const directory = document.createElement("section");
      directory.innerHTML = `
        <button data-action="activateEntry" data-book-id="JournalEntry.Other" data-page-id="P1"></button>
        <button data-action="activateEntry" data-book-id="JournalEntry.Book" data-page-id="P1"></button>
        <button data-action="craft"></button>`;
      const selected = [];
      directory.addEventListener("click", (event) => selected.push(event.target.dataset.bookId));
      await globalThis.Hooks.callAll("renderApplicationV2", { id: "mastercrafted" }, document.createElement("section"));
      await globalThis.Hooks.callAll("renderApplicationV2", { id: "mastercrafted" }, directory);
      await globalThis.Hooks.callAll("renderApplicationV2", { id: "mastercrafted" }, directory);
      assert.deepEqual(selected, ["JournalEntry.Book"]);
      const originalFlag = station.getFlag;
      const flags = { workbenchDeposits: true };
      station.getFlag = (scope, key) => (scope === MODULE_ID ? flags[key] : originalFlag(scope));
      await app.render();
      await setImmediate();
      const mastercrafted = () => app.content.querySelector('article[data-provider="mastercrafted"]');
      assert.equal(mastercrafted().querySelector(".deposit").textContent.trim(), "Deposit");
      flags.workbenchLinks = [{ provider: "mastercrafted", recipeId: page.uuid }];
      await app.render();
      await setImmediate();
      assert.equal(mastercrafted().dataset.origin, "station");
      assert.equal(mastercrafted().querySelector(".deposit"), null);
      station.getFlag = originalFlag;
      await app.render();
      await setImmediate();
      filter.value = "";
      filter.dispatchEvent(new dom.window.Event("input"));
      await setImmediate();
      app.content.querySelector('article[data-provider="fabricate"] button').click();
      await setImmediate();
      assert.deepEqual(opened.pop(), ["crafting", { actorId: hero.id, recipeId: formula.uuid }]);
      assert.deepEqual(calls, []);
      craftView = "workbench";
      await globalThis.Hooks.callAll(change);
      await setImmediate();
      const sheetClick = async (selector) => {
        app.content.querySelector(selector).click();
        await setImmediate();
      };
      await sheetClick('article[data-provider="fabricate"] button');
      assert.deepEqual(opened, []);
      assert.ok(app.content.querySelector(".craft-sheet .native"));
      assert.ok(app.content.querySelector(".craft-sheet .tools"));
      assert.match(app.content.querySelector(".craft-sheet .indicators").textContent, /0 s.*DC 0/s);
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
      await sheetClick(".craft-sheet .native");
      assert.deepEqual(opened.pop(), ["crafting", { actorId: hero.id, recipeId: formula.uuid }]);
      assert.equal(app.content.querySelector(".craft-sheet"), null);
      await sheetClick('article[data-provider="fabricate"] button');
      let needed = 1;
      const gold = { name: "5 gp", isCurrency: true, need: 5, have: 0, affordable: true };
      const made = [];
      game.fabricate.hydrateCraftingRecipe = () => ({
        id: formula.uuid,
        redaction: { redacted: false },
        modeToken: "simple",
        stepCount: 1,
        browseStatus: "available",
        ingredientSets: [
          { id: "set", craftability: { canCraft: true, ingredientStates: [{ name: "Iron", need: needed }, gold] } },
        ],
      });
      game.fabricate.craftRecipe = async (options) => {
        made.push(options);
        return { success: true, terminal: true };
      };
      await app.render();
      await setImmediate();
      assert.match(app.content.querySelector(".craft-sheet .inputs").textContent, /Iron\s*× 1/);
      assert.doesNotMatch(app.content.querySelector(".craft-sheet .inputs").textContent, /5 gp/);
      assert.match(app.content.querySelector(".costs").textContent, /5 gp.*Sufficient funds/s);
      gold.affordable = false;
      await app.render();
      await setImmediate();
      assert.match(app.content.querySelector(".costs").textContent, /Insufficient funds/);
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
      gold.affordable = true;
      await app.render();
      await setImmediate();
      needed = 2;
      await sheetClick(".craft-sheet .confirm");
      assert.deepEqual(made, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      assert.match(app.content.querySelector(".craft-sheet .inputs").textContent, /Iron\s*× 2/);
      await sheetClick(".craft-sheet .confirm");
      assert.deepEqual(made, [
        {
          actorId: hero.id,
          recipeId: formula.uuid,
          componentSourceActorIds: [hero.id],
          ingredientSetId: "set",
          interactive: true,
        },
      ]);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.success]);
      assert.equal(app.content.querySelector(".outcome").dataset.status, "success");
      await sheetClick(".craft-sheet .back");
      assert.equal(app.content.querySelector(".outcome"), null);
      const readFlag = station.getFlag;
      let experimentation = [];
      station.getFlag = (scope, key) => (key === "workbenchExperiments" ? experimentation : readFlag(scope, key));
      const experiments = [];
      let held = 2;
      const systems = [
        { id: "alchemy", name: "Alchemy" },
        { id: "brewing", name: "Brewing" },
      ];
      game.fabricate.listAlchemyForActor = ({ craftingSystemId }) => ({
        selectedActorId: hero.id,
        activeSystemId: craftingSystemId,
        systems,
        components: [
          ...Array.from({ length: 100 }, (_, i) => ({ componentId: "gem" + i, name: "Gem " + i, held: 1 })),
          { componentId: "leaf", name: "Moonleaf", held },
        ],
        recipes: experiments.length ? [{ id: "potion", name: "New potion" }] : [],
      });
      game.fabricate.submitAlchemyAttempt = async (input) => {
        experiments.push(input);
        return { success: true, terminal: true };
      };
      await app.render();
      await setImmediate();
      assert.equal(app.content.querySelector(".book.experiment"), null);
      experimentation = ["fabricate"];
      await app.render();
      await setImmediate();
      await sheetClick(".book.experiment");
      assert.equal(app.content.querySelectorAll(".experiment-sheet option").length, 2);
      assert.doesNotMatch(app.content.textContent, /New potion/);
      const componentSearch = app.content.querySelector('.experiment-sheet input[type="search"]');
      assert.equal(app.content.querySelectorAll(".ingredient").length, 100);
      assert.doesNotMatch(app.content.querySelector(".experiment-sheet .list").textContent, /Moonleaf/);
      await sheetClick(".experiment-sheet .more");
      assert.equal(app.content.querySelectorAll(".ingredient").length, 101);
      componentSearch.value = "moonlef";
      componentSearch.dispatchEvent(new dom.window.Event("input"));
      await setImmediate();
      assert.match(app.content.querySelector(".ingredient").textContent, /Moonleaf/);
      assert.equal(app.content.querySelectorAll(".ingredient").length, 1);
      await sheetClick(".ingredient");
      await sheetClick(".ingredient");
      assert.equal(app.content.querySelector(".ingredient").disabled, true);
      await sheetClick(".mix");
      assert.deepEqual(experiments, []);
      held = 1;
      await sheetClick(".mix");
      assert.deepEqual(experiments, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      await sheetClick(".ingredient");
      await sheetClick(".mix");
      await sheetClick(".mix");
      assert.deepEqual(experiments, [
        {
          actorId: hero.id,
          componentSourceActorIds: [hero.id],
          craftingSystemId: "alchemy",
          submittedComponentIds: ["leaf"],
          interactive: true,
        },
      ]);
      assert.match(app.content.querySelector(".outcome").textContent, /New potion/);
      assert.equal(app.content.querySelector(".mix").disabled, true);
      await sheetClick(".experiment-sheet .native");
      assert.deepEqual(opened.pop(), ["alchemy", { actorId: hero.id }]);
      station.getFlag = readFlag;
      delete game.fabricate.listAlchemyForActor;
      delete game.fabricate.submitAlchemyAttempt;
      await app.render();
      await setImmediate();
      const byIngredient = app.content.querySelector(".forge .search input");
      byIngredient.value = "iron";
      byIngredient.dispatchEvent(new dom.window.Event("input"));
      await setImmediate();
      assert.deepEqual(rows(), ["fabricate"]);
      assert.equal(app.content.querySelector(".state").dataset.status, "craftable");
      byIngredient.value = "";
      byIngredient.dispatchEvent(new dom.window.Event("input"));
      await setImmediate();
      await sheetClick('article[data-provider="fabricate"] button');
      const originalHost = game.itempiles.API;
      const vaults = ["Amber", "Bronze", "Crystal"].map((name) => ({
        name,
        uuid: "Actor." + name,
        isOwner: false,
        documentName: "Actor",
        flags: { "item-piles": { data: { type: "vault" } } },
        getFlag: () => ({ type: "vault" }),
        items: Array.from({ length: 3 }, () => ({ name: "Iron", getFlag: () => undefined })),
      }));
      game.actors.push(...vaults);
      game.itempiles.API = {
        ...originalHost,
        isItemPileVault: (doc) => vaults.includes(doc),
        getActorFlagData: (doc) =>
          vaults.includes(doc)
            ? { vaultAccess: [{ uuid: hero.uuid, items: { withdraw: true } }] }
            : originalHost.getActorFlagData(doc),
        getActorItems: (doc) => doc.items,
      };
      game.fabricate.hydrateCraftingRecipe = () => ({
        id: formula.uuid,
        redaction: { redacted: false },
        modeToken: "simple",
        stepCount: 1,
        ingredientSets: [
          {
            id: "set",
            craftability: {
              canCraft: false,
              ingredientStates: [
                { name: "Iron", have: 1, need: 2 },
                { name: "Steel", have: 1, need: 1 },
                { name: "Dust", have: 0, need: 1 },
                { name: "Ruby", have: 2, need: 1 },
              ],
            },
          },
        ],
      });
      await app.render();
      await setImmediate();
      const inputs = () => app.content.querySelector(".craft-sheet .inputs");
      const materialNames = () => [...inputs().querySelectorAll(".item-row span")].map((e) => e.textContent);
      assert.equal(inputs().querySelectorAll('[role="tab"]').length, 4);
      assert.equal(inputs().querySelectorAll('[data-coverage="partial"]').length, 3);
      assert.equal(inputs().querySelector('[aria-selected="true"]').textContent.trim(), hero.name);
      assert.match(inputs().querySelector(".shortages").textContent, /Missing \(2\)/);
      await sheetClick(".shortages");
      assert.deepEqual(materialNames(), ["Iron", "Dust"]);
      const chooser = inputs().querySelector(".picker select");
      chooser.selectedIndex = 3;
      chooser.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      await setImmediate();
      assert.equal(inputs().querySelector('[aria-selected="true"]').textContent.trim(), "Crystal");
      assert.doesNotMatch(inputs().querySelector('[role="tabpanel"]').textContent, /Crystal/);
      assert.doesNotMatch(app.content.querySelector(".storage-hint").textContent, /Crystal/);
      assert.deepEqual(materialNames(), ["Iron"]);
      assert.match(inputs().textContent, /3 \/ 2/);
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
      assert.equal(app.content.querySelector(".withdraw"), null);
      const chosen = vaults[2];
      chosen.items.forEach((item, index) => Object.assign(item, { id: "iron" + index, parent: chosen }));
      chosen.items.get = (id) => chosen.items.find((item) => item.id === id);
      station.getFlag = (scope, key) => (key === "workbenchWithdrawals" ? true : originalFlag(scope));
      const originalFormat = game.i18n.format;
      game.i18n.format = (key, values) => game.i18n.localize(key).replace("{count}", values.count);
      const withdrawals = [];
      game.itempiles.API.transferItems = async (...args) => {
        withdrawals.push(args);
        return [{ item: { name: "Iron" }, quantity: 1 }];
      };
      let approve;
      foundry.applications.api.DialogV2.confirm = (options) =>
        new Promise((resolve) => {
          assert.equal(options.no.default, true);
          assert.match(options.content, /Crystal → Smith/);
          assert.match(options.content, /1 × Iron/);
          assert.match(options.content, /1 × Dust/);
          approve = resolve;
        });
      await app.render();
      await setImmediate();
      assert.equal(app.content.querySelector(".withdraw").textContent.trim(), "Withdraw 1 item");
      await sheetClick(".withdraw");
      approve(false);
      await setImmediate();
      assert.deepEqual(withdrawals, []);
      await sheetClick(".withdraw");
      chosen.items[0]._stats = { modifiedTime: 9 };
      approve(true);
      await setImmediate();
      assert.deepEqual(withdrawals, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.storageChanged]);
      await sheetClick(".withdraw");
      const getFlags = game.itempiles.API.getActorFlagData;
      game.itempiles.API.getActorFlagData = (doc) => (doc === chosen ? { vaultAccess: [] } : getFlags(doc));
      approve(true);
      await setImmediate();
      assert.deepEqual(withdrawals, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.storageChanged]);
      game.itempiles.API.getActorFlagData = getFlags;
      await app.render();
      await setImmediate();
      await sheetClick('.sources [role="tab"]:last-child');
      await sheetClick(".withdraw");
      await sheetClick(".withdraw");
      approve(true);
      await setImmediate();
      assert.deepEqual(withdrawals, [[chosen, hero, [{ _id: "iron0", quantity: 1 }]]]);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.withdrawn]);
      game.i18n.format = originalFormat;
      assert.equal(inputs().querySelector('[aria-selected="true"]').textContent.trim(), hero.name);
      assert.equal(made.length, 1);
      station.getFlag = originalFlag;
      delete foundry.applications.api.DialogV2.confirm;
      await sheetClick('.sources [role="tab"]:last-child');
      const materialSearch = inputs().querySelector('input[type="search"]');
      materialSearch.value = "Dúst";
      materialSearch.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      await setImmediate();
      assert.deepEqual(materialNames(), []);
      const removed = game.actors.pop();
      await globalThis.Hooks.callAll("deleteActor", removed);
      await setImmediate();
      assert.deepEqual(materialNames(), ["Dust"]);
      assert.equal(inputs().querySelector('[aria-selected="true"]').textContent.trim(), hero.name);
      assert.equal(made.length, 1);
      game.actors = [hero, station];
      game.itempiles.API = originalHost;
      game.fabricate.hydrateCraftingRecipe = () => ({
        id: formula.uuid,
        redaction: { redacted: true },
        result: { items: [{ name: "Secret", qty: 1 }] },
      });
      await app.render();
      await setImmediate();
      assert.doesNotMatch(app.content.querySelector(".craft-sheet").textContent, /Secret/);
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
      await sheetClick(".craft-sheet .back");
      const readBeaver = game["beavers-crafting"].recipeOf;
      let dc = 15;
      game.system = { id: "demo" };
      game["beavers-crafting"].recipeOf = async () => ({
        kind: "recipe",
        checks: {
          steps: [
            {
              options: [
                { type: "skill", data: { skill: "Arcana", dc: 12 } },
                { type: "skill", data: { skill: "Nature", dc } },
                { type: "IncrementStep" },
              ],
            },
          ],
        },
      });
      await app.render();
      await setImmediate();
      await sheetClick('article[data-provider="beavers-crafting"] button');
      assert.deepEqual(calls, []);
      assert.match(app.content.querySelector(".indicators").textContent, /Arcana DC 12.*or Nature DC 15/s);
      assert.doesNotMatch(app.content.querySelector(".indicators").textContent, /IncrementStep/);
      dc = 17;
      await sheetClick(".craft-sheet .confirm");
      assert.deepEqual(calls, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      assert.match(app.content.querySelector(".indicators").textContent, /Nature DC 17/);
      await sheetClick(".craft-sheet .confirm");
      assert.deepEqual(calls.splice(0), [[hero.uuid, formula.uuid]]);
      game["beavers-crafting"].recipeOf = readBeaver;
      delete game.system;
      await sheetClick(".craft-sheet .back");
      await sheetClick('article[data-provider="mastercrafted"] button');
      assert.match(app.content.querySelector(".craft-sheet .inputs").textContent, /Moonstone/);
      assert.match(app.content.querySelector(".craft-sheet .outputs").textContent, /Shield/);
      assert.equal(app.content.querySelector(".recipe-name strong").textContent, "Tools");
      const description = () => app.content.querySelector(".item-info p").textContent.trim();
      const component = page.flags.mastercrafted.products[0].components[0];
      const product = {
        documentName: "Item",
        name: component.name,
        uuid: "Item.shield",
        type: "Armor",
        getFlag: () => undefined,
        testUserPermission: observer,
        system: {
          rarity: "Rare",
          weight: { value: 6, units: "lb" },
          price: { value: 15, denomination: "gp" },
          description: {
            value: '<p>Forged <b>shield</b>.</p><section class="secret">Secret ward</section><script>hidden()</script>',
          },
        },
        sheet: { render: () => assert.fail("A preview must not open the item sheet") },
      };
      const originalItems = game.items;
      const resolveItem = foundry.utils.fromUuid;
      const lookups = [];
      foundry.utils.fromUuid = async (id) => {
        lookups.push(id);
        return id === product.uuid ? product : undefined;
      };
      game.items = [{ ...product, name: "Moonstone", system: { description: "Silver gem" } }];
      component.uuid = product.uuid;
      component.name = page.name;
      await app.render();
      await setImmediate();
      assert.equal(app.content.querySelector(".recipe-name strong"), null);
      assert.match(app.content.querySelector(".recipe-name").textContent, /Field manual/);
      component.name = product.name;
      await app.render();
      await setImmediate();
      assert.deepEqual(lookups, []);
      await sheetClick(".inputs .inspect");
      assert.equal(description(), "Silver gem");
      await sheetClick(".outputs .inspect");
      assert.equal(description(), "Forged shield.");
      const fields = () => [...app.content.querySelectorAll(".item-info dd")].map((node) => node.textContent);
      assert.deepEqual(fields(), ["Armor", "Rare", "6 lb", "15 gp"]);
      assert.deepEqual(lookups, [product.uuid]);
      assert.equal(app.content.querySelector(".item-info script, .item-info a, .item-info input"), null);
      assert.doesNotMatch(app.content.innerHTML, /Secret ward|hidden\(\)/);
      product.testUserPermission = () => false;
      await sheetClick(".outputs .inspect");
      assert.deepEqual(fields(), []);
      assert.equal(description(), translations[MODULE_ID].Workbench.noDescription);
      product.testUserPermission = observer;
      product.system.identified = false;
      await sheetClick(".outputs .inspect");
      assert.deepEqual(fields(), []);
      assert.equal(description(), translations[MODULE_ID].Workbench.noDescription);
      game.items.push({ ...game.items[0] });
      await sheetClick(".inputs .inspect");
      assert.equal(description(), translations[MODULE_ID].Workbench.noDescription);
      assert.deepEqual(calls, []);
      game.items = originalItems;
      foundry.utils.fromUuid = resolveItem;
      delete component.uuid;
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
      assert.deepEqual(opened, []);
      const books = game.modules.get("mastercrafted").API.RecipeBookApplication;
      const openBook = books.open;
      books.open = () => false;
      await sheetClick(".craft-sheet .native");
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      assert.ok(app.content.querySelector(".craft-sheet .native"));
      books.open = openBook;
      const mc = page.flags.mastercrafted;
      mc.ingredients[0].id = "gem";
      mc.ingredients[0].components[0].id = "stone";
      mc.products[0].id = "shield";
      mc.checks = ["check=check.int|dc=12", "check=skill.arc|dc=16"];
      game.modules.get("ripper-system-abstraction").API = {
        tests: {
          parse: (value) => (value === mc.checks[0] ? { check: "check.int", dc: 12 } : { check: "skill.arc", dc: 16 }),
          getCheckChoices: () => [
            { key: "check.int", label: "Intelligence" },
            { key: "skill.arc", label: "Arcana" },
          ],
        },
      };
      books.prototype = {
        toRecipe: (selected) => ({
          pageUuid: selected.uuid,
          time: 10,
          maxCraftable: () => 3,
          craft: async (...args) => {
            calls.push(args);
          },
        }),
      };
      await app.render();
      await setImmediate();
      assert.match(
        app.content.querySelector(".craft-sheet .indicators").textContent,
        /10 min.*Intelligence DC 12.*Arcana DC 16/s,
      );
      assert.match(app.content.querySelector(".craft-sheet .max").textContent, /3/);
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, false);
      assert.deepEqual(calls, []);
      await sheetClick(".craft-sheet .confirm");
      assert.deepEqual(calls.splice(0), [[hero, hero, { ingredients: { gem: "stone" }, productId: "shield" }, false]]);
      assert.equal(app.content.querySelector(".outcome").dataset.status, "unknown");
      assert.equal(handlers.has("mastercraftedCrafted"), false);
      const prepare = books.prototype.toRecipe;
      books.prototype.toRecipe = (selected) => {
        const recipe = prepare(selected);
        recipe.craft = async () => globalThis.Hooks.callAll("mastercraftedCrafted", recipe, { actor: hero, count: 2 });
        return recipe;
      };
      await sheetClick(".craft-sheet .confirm");
      assert.equal(app.content.querySelector(".outcome").dataset.status, "success");
      assert.match(app.content.querySelector(".outcome").textContent, /× 2/);
      // The native launch resolves before the dialog. Only its new, explicit failure notice counts.
      const localize = game.i18n.localize;
      game.i18n.localize = (key) => (key.startsWith("mastercrafted.") ? key : localize(key));
      game.i18n.has = (key) => key.startsWith("mastercrafted.");
      const queue = document.body.appendChild(document.createElement("ol"));
      queue.id = "notifications";
      const error = document.createElement("li");
      error.className = "notification error";
      error.textContent = "mastercrafted.recipeApp.craftFailConsumed";
      queue.append(error);
      const dialog = { title: "mastercrafted.craftDialog.title", element: document.createElement("dialog") };
      dialog.element.innerHTML = '<button data-action="craft"></button><button data-action="cancel"></button>';
      books.prototype.toRecipe = (selected) => ({
        ...prepare(selected),
        craft: async () => globalThis.Hooks.callAll("renderApplicationV2", dialog),
      });
      for (const status of ["unknown", "cancelled", "failure"]) {
        await sheetClick(".craft-sheet .confirm");
        assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
        dialog.element
          .querySelector(status === "cancelled" ? '[data-action="cancel"]' : '[data-action="craft"]')
          .click();
        if (status === "failure") queue.append(error.cloneNode(true));
        await globalThis.Hooks.callAll("closeApplicationV2", dialog);
        await setImmediate();
        assert.equal(app.content.querySelector(".outcome").dataset.status, status);
        assert.equal(handlers.has("mastercraftedCrafted"), false);
      }
      assert.match(app.content.querySelector(".outcome").textContent, /consumed the ingredients/);
      queue.remove();
      game.i18n.localize = localize;
      delete game.i18n.has;
      books.prototype.toRecipe = prepare;
      assert.deepEqual(opened, []);
      page.flags.mastercrafted.products[0].components[0].visibility = "hidden";
      await globalThis.Hooks.callAll("updateJournalEntryPage", page);
      await setImmediate();
      assert.doesNotMatch(app.content.innerHTML, /Shield|shield.webp|secret.webp/);
      assert.equal(app.content.querySelector(".craft-sheet .confirm").disabled, true);
      page.testUserPermission = () => false;
      await globalThis.Hooks.callAll("updateJournalEntryPage", page);
      await setImmediate();
      assert.equal(app.content.querySelector(".craft-sheet"), null);
      page.testUserPermission = observer;
      page.flags.mastercrafted.products[0].components[0].visibility = "visible";
      craftView = "native";
      await globalThis.Hooks.callAll(change);
      await setImmediate();
      app.content.querySelector(".filters button:last-child").click();
      await setImmediate();
      assert.deepEqual(rows(), ["beavers-crafting"]);
      app.content.querySelector(".filters button:first-child").click();
      page.testUserPermission = () => false;
      game.fabricate.listCraftingForActor = () => {
        throw Error("listing failed");
      };
      await globalThis.Hooks.callAll("updateJournalEntryPage", page);
      await setImmediate();
      assert.deepEqual(rows(), ["beavers-crafting"]);
      assert.ok(app.content.querySelector('button[data-provider="fabricate"] .error'));
      assert.equal(book("mastercrafted").querySelector(".count").textContent, "0");
      assert.equal(book("fabricate").querySelector(".count"), null);
      book("fabricate").click();
      await setImmediate();
      assert.deepEqual(rows(), []);
      assert.deepEqual(opened, []);
      app.content.querySelector(".book-heading .native").click();
      await setImmediate();
      assert.deepEqual(opened.pop(), ["crafting", { actorId: hero.id, recipeId: undefined }]);
      await back();
      delete game.fabricate.listCraftingForActor;
      await app.render();
      await setImmediate();
      assert.equal(book("fabricate").querySelector(".count"), null);
      book("fabricate").click();
      await setImmediate();
      assert.equal(app.content.querySelector(".forge input[type=search]"), null);
      assert.ok(app.content.querySelector(".book-heading .native"));
      assert.deepEqual(opened, []);
      await back();
      book("beavers-crafting").click();
      await setImmediate();
      await action();
      assert.deepEqual(calls, []);
      station.items = [];
      await action();
      assert.deepEqual(calls, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      station.items = [formula];
      await app.render();
      await setImmediate();
      await action();
      await action();
      assert.deepEqual(calls, [[hero.uuid, formula.uuid]]);
      const personal = {
        ...formula,
        id: "mine",
        uuid: "Actor.Smith.Item.mine",
        name: "Own recipe",
        parent: hero,
        _stats: { modifiedTime: 1 },
      };
      hero.items = Object.assign([personal], { get: (id) => (id === personal.id ? personal : undefined) });
      station.items = Object.assign([formula], { has: () => false });
      const originalAPI = game.itempiles.API;
      const moves = [];
      game.itempiles.API = {
        ...originalAPI,
        getActorItems: () => hero.items,
        findSimilarItem: () => undefined,
        transferItems: async (...args) => {
          moves.push(args);
          return [{}];
        },
      };
      const flag = station.getFlag;
      let deposits = false;
      station.getFlag = (scope, key) => (key === "workbenchDeposits" ? deposits : flag(scope));
      const refresh = async () => {
        await app.render();
        await setImmediate();
      };
      const press = async (selector) => {
        app.content.querySelector(selector).click();
        await setImmediate();
      };
      await refresh();
      assert.equal(app.content.querySelector(".forge .deposit"), null);
      deposits = true;
      await refresh();
      const { DialogV2 } = foundry.applications.api;
      let respond;
      DialogV2.confirm = (options) =>
        new Promise((resolve) => {
          assert.ok(options.modal);
          assert.equal(options.rejectClose, false);
          assert.equal(options.no.default, true);
          assert.match(options.content, /Own recipe/);
          assert.match(options.content, /Smith → Forge/);
          respond = resolve;
        });
      const answer = async (choice) => {
        respond(choice);
        await setImmediate();
      };
      await press(".forge .deposit");
      assert.deepEqual(moves, []);
      assert.equal(app.content.querySelector(".forge .deposit-review"), null);
      await answer(false);
      await press(".forge .deposit");
      await answer(null);
      assert.deepEqual(moves, []);
      await press(".forge .deposit");
      personal._stats.modifiedTime++;
      await answer(true);
      assert.deepEqual(moves, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      await press(".forge .deposit");
      deposits = false;
      await answer(true);
      assert.deepEqual(moves, []);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.changed]);
      deposits = true;
      await refresh();
      await press(".forge .deposit");
      await answer(true);
      assert.deepEqual(moves, [[hero, station, [{ _id: "mine", quantity: 1 }]]]);
      assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Workbench.deposited]);
      game.itempiles.API = originalAPI;
      delete DialogV2.confirm;
      app._tearDown({});
      assert.equal(handlers.get(change).size, before);
      game.user.isGM = true;
      game.modules.delete("beavers-crafting");
      game.modules.delete("beavers-system-interface");
      delete game["beavers-crafting"];
      for (const id of ["mastercrafted", "ripper-system-abstraction", "fabricate"]) game.modules.delete(id);
      delete game.fabricate;
      delete game.journal;
      game.actors = [];
    },
  );
  await t.test(
    "Request Trade QoL separates published stations and visits each with the selected character",
    async (t) => {
      const api = game.itempiles.API;
      const visits = [];
      const published = new Set(["Forge", "Atelier", "Guild", "Other", "Sage", "Recycler"]);
      const actor = (id, type) => ({
        documentName: "Actor",
        id,
        uuid: "Actor." + id,
        name: id,
        isOwner: !type,
        getFlag(scope, key) {
          if (scope === MODULE_ID && key === "availableOnAllScenes") return published.has(id);
          if (scope === "item-piles" && key === "data" && type) return { enabled: true, type };
        },
      });
      const hero = actor("Mira");
      const other = actor("Rowan");
      const forge = actor("Forge", "workbench-qol");
      const atelier = actor("Atelier", "enchanter-qol");
      const actors = [
        hero,
        other,
        forge,
        atelier,
        actor("Guild", "quartermaster-qol"),
        actor("Other", "workbench"),
        actor("Sage", "appraiser-qol"),
        actor("Recycler", "composter-qol"),
      ];
      t.mock.method(api, "isValidItemPile", (doc) => !!doc.getFlag("item-piles", "data"));
      t.mock.method(foundry.utils, "fromUuidSync", (uuid) => actors.find((a) => a.uuid === uuid));
      api.isItemPileLootable = () => false;
      api.renderItemPileInterface = (doc, { inspectingTarget }) => visits.push([doc.name, inspectingTarget.name]);
      game.actors = Object.assign(actors, { get: (id) => actors.find((a) => a.id === id) });
      game.user.isGM = false;
      globalThis.ui.windows = {};
      install("requestAnimationFrame", globalThis.setImmediate);
      install("cancelAnimationFrame", clearImmediate);
      t.after(() => {
        game.actors = [];
        game.user.isGM = true;
        delete api.renderItemPileInterface;
        delete api.isItemPileLootable;
      });
      const players = document.createElement("section");
      players.innerHTML = '<div id="players-active"><div class="players-list"></div></div>';
      await globalThis.Hooks.callAll("renderPlayers", {}, players);
      players.querySelector(".item-piles-qol-request-trade").click();
      const app = await openedWindow(MODULE_ID + "-trade-directory");
      t.after(() => app._tearDown({}));
      const query = (selector) => app.content.querySelector(selector);
      const panel = (key) => query(`[data-panel="${key}"]`);
      const select = async (id) => {
        query(`[data-id="Actor.${id}"]`).click();
        await setImmediate();
      };
      assert.equal(panel("Workbenches").querySelectorAll(".tile").length, 1);
      assert.match(panel("Workbenches").textContent, /Forge/);
      assert.match(panel("Enchanters").textContent, /Atelier/);
      assert.match(panel("GroupInventories").textContent, /Guild/);
      assert.match(panel("Composters").textContent, /Recycler/);
      assert.match(panel("Appraisers").textContent, /Sage/);
      const filter = panel("Workbenches").querySelector('input[type="search"]');
      filter.value = "missing";
      filter.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      await setImmediate();
      assert.equal(panel("Workbenches").querySelector(".tile"), null);
      assert.ok(panel("Enchanters").querySelector(".tile"));
      filter.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await setImmediate();
      assert.equal(filter.value, "");
      await select("Rowan");
      await select("Forge");
      const action = () => query('[data-action="perform"]');
      assert.equal(action().textContent.trim(), translations[MODULE_ID].Transfer.OpenWorkbench);
      action().click();
      await setImmediate();
      await select("Rowan");
      await select("Recycler");
      assert.equal(action().textContent.trim(), translations[MODULE_ID].Transfer.OpenComposter);
      action().click();
      await setImmediate();
      await select("Mira");
      await select("Atelier");
      assert.equal(action().textContent.trim(), translations[MODULE_ID].Transfer.OpenEnchanter);
      action().click();
      await setImmediate();
      assert.deepEqual(visits, [
        ["Forge", "Rowan"],
        ["Recycler", "Rowan"],
        ["Atelier", "Mira"],
      ]);
      published.delete("Atelier");
      await globalThis.Hooks.callAll("updateActor", atelier, {});
      await setImmediate();
      assert.equal(panel("Enchanters"), null);
      assert.ok(panel("Workbenches"));
      assert.equal(query('[data-action="clear"]'), null);
    },
  );
  await t.test("owned selection validates amounts and submits each direction once", async () => {
    await testTransfers(dom.window);
    const completed = translations[MODULE_ID].Transfer.Completed;
    assert.deepEqual(notices.splice(0), [completed, completed]);
  });
  await t.test("the GM can review live sources, switch piles and cancel a split", async () => {
    await testLoot(dom.window, install);
    assert.deepEqual(notices.splice(0), Array(2).fill(translations[MODULE_ID].SceneLoot.Completed));
  });
  const event = `${MODULE_ID}.debugChanged`;
  assert.equal(handlers.has(event), false);
  const panel = document.createElement("form");
  panel.innerHTML = `<div class="form-group"><input name="${MODULE_ID}.debug"></div>
    <div class="form-group"><select name="${MODULE_ID}.closingTimeProvider">
    <option value="off">Off</option><option value="foundry-native"></option>
    <option value="simple-calendar"></option><option value="calendaria" selected></option>
    <option value="simple-timekeeping"></option></select></div>`;
  game.modules.set("simple-timekeeping", { active: true, version: "3.1.0" });
  for (let i = 0; i < 2; i++) await globalThis.Hooks.callAll("renderSettingsConfig", {}, panel);
  const calendars = panel.querySelector("select");
  assert.equal(calendars.multiple, false);
  assert.deepEqual(
    Array.from(calendars.options, (o) => o.value),
    ["off", "foundry-native", "calendaria", "simple-timekeeping"],
  );
  assert.equal(calendars.value, "calendaria");
  assert.match(calendars.selectedOptions[0].textContent, /1\.4\.14/);
  assert.match(calendars.options[3].textContent, /3\.1\.0/);
  game.modules.get("simple-timekeeping").version = "3.1.1";
  await globalThis.Hooks.callAll("renderSettingsConfig", {}, panel);
  assert.match(calendars.options[3].textContent, /3\.1\.1.*3\.1\.0/);
  assert.equal(panel.querySelectorAll("[data-closing-status]").length, 1);
  game.modules.delete("simple-timekeeping");
  assert.equal(panel.querySelectorAll("button").length, 1);
  panel.querySelector("button").click();
  const app = await record.api.openSettings();
  const button = app.content.querySelector("button");
  assert.equal(app.constructor.DEFAULT_OPTIONS.id, `${MODULE_ID}-settings`);
  assert.equal(app.content.querySelector("img").getAttribute("src"), `${MODULE_PATH}/assets/module-icon.svg`);
  assert.equal(app.content.querySelector("a").href, record.bugs);
  assert.equal(button.getAttribute("aria-pressed"), "false");
  assert.match(button.textContent, /Enable debug logging/);
  assert.equal(handlers.has(event), true);
  button.click();
  button.click();
  await Promise.resolve();
  assert.equal(button.disabled, true);
  await setImmediate();
  assert.deepEqual(writes, [[MODULE_ID, "debug", true]]);
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute("aria-pressed"), "true");
  assert.match(button.textContent, /Disable debug logging/);
  debug = false;
  changed(debug);
  await Promise.resolve();
  assert.equal(button.getAttribute("aria-pressed"), "false");

  const errors = t.mock.method(console, "error", () => {});
  const failedWrite = t.mock.method(globalThis.game.settings, "set", async () => {
    throw new Error("Write failed");
  });
  button.click();
  await setImmediate();
  assert.equal(errors.mock.callCount(), 1);
  assert.deepEqual(notices.splice(0), [translations[MODULE_ID].Errors.Operation]);
  assert.match(errors.mock.calls[0].arguments[1], /Updating debug logging/);
  assert.equal(button.getAttribute("aria-pressed"), "false");
  assert.equal(button.disabled, false);
  failedWrite.mock.restore();
  errors.mock.restore();

  for (const bugs of [undefined, "invalid", "javascript:void(0)"]) {
    record.bugs = bugs;
    assert.equal(await record.api.open(), app);
    assert.equal(app.content.querySelector("button"), button);
    assert.equal(app.content.querySelector("a"), null);
  }
  const oldContent = app.content;
  app.content = document.body.appendChild(document.createElement("section"));
  await record.api.open();
  assert.equal(oldContent.childElementCount, 0);
  assert.equal(app.content.querySelectorAll("button").length, 1);
  app._tearDown({});
  assert.equal(handlers.has(event), false);
  debug = true;
  await record.api.open();
  assert.equal(app.content.querySelector("button").getAttribute("aria-pressed"), "true");
  app._tearDown({});
  assert.equal(handlers.has(event), false);
  assert.deepEqual(notices, []);
});

// Foundry 14 builds a new form from the supplied div's HTML before calling the render callback.
function foundryDialogForm(window, content) {
  const form = window.document.createElement("form");
  const body = window.document.createElement("div");
  body.className = "dialog-content";
  body.innerHTML = content.innerHTML;
  form.append(body);
  window.document.body.append(form);
  return form;
}

// Exercise the built components through the same header and toolbar actions Foundry calls.
function simulateDialog(window, interact) {
  let opened = 0;
  let failure;
  let lastContent;
  globalThis.foundry.applications.api.DialogV2.prompt = async (options) => {
    opened++;
    const form = foundryDialogForm(window, options.content);
    const submit = window.document.createElement("button");
    submit.dataset.action = "ok";
    form.append(submit);
    lastContent = options.content;
    try {
      assert.equal(options.modal, true);
      assert.equal(options.rejectClose, false);
      options.render({}, { element: form });
      const confirmed = await interact(form, submit);
      if (!confirmed) return null;
      assert.equal(submit.disabled, false);
      return options.ok.callback({}, submit);
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      form.remove();
    }
  };
  return () => {
    if (failure) throw failure;
    assert.equal(opened, 1);
    assert.equal(lastContent.childElementCount, 0, "Svelte unmounted the dialog content");
  };
}

async function change(input, value) {
  input.value = value;
  const event = input.tagName === "SELECT" ? "change" : "input";
  input.dispatchEvent(new globalThis.Event(event, { bubbles: true }));
  await setImmediate();
}

async function testTransfers(window) {
  const { game, foundry } = globalThis;
  const actor = (name) => ({ documentName: "Actor", uuid: "Actor." + name, name, isOwner: true, items: new Map() });
  const source = actor("Source");
  const target = actor("Amber");
  const alternate = actor("Coral");
  game.actors = [source, target, alternate];
  for (const [id, name] of [
    ["a", "Rope <b>safe</b>"],
    ["b", "Torch"],
  ]) {
    source.items.set(id, {
      id,
      uuid: source.uuid + ".Item." + id,
      name,
      documentName: "Item",
      parent: source,
      type: "equipment",
      count: 5,
      getFlag() {},
    });
  }
  foundry.utils = { fromUuidSync: (id) => game.actors.find((doc) => doc.uuid === id), hasProperty: () => true };
  const moved = [];
  Object.assign(game.itempiles.API, {
    isItemInvalid: () => false,
    ITEM_QUANTITY_ATTRIBUTE: "count",
    getItemQuantity: (item) => item.count,
    getActorItems: (owner) => [...owner.items.values()],
    transferItems: (...args) => {
      moved.push(args);
      return args[2];
    },
  });
  const controls = [];
  await globalThis.Hooks.callAll("getHeaderControlsApplicationV2", { document: source }, controls);
  const move = controls.find(({ action }) => action === MODULE_ID + "-MoveSelection").onClick;
  const verify = simulateDialog(window, async (form, submit) => {
    assert.equal(submit.disabled, true);
    assert.equal(form.querySelector("b"), null);
    assert.ok(form.textContent.includes("Rope <b>safe</b>"));
    const amount = form.querySelector('input[type="number"]');
    assert.equal(amount.disabled, true);
    form.querySelector('[name="item"]').click();
    await setImmediate();
    assert.equal(amount.disabled, false);
    await change(amount, "7");
    assert.equal(submit.disabled, true);
    await change(amount, "1.5");
    assert.equal(submit.disabled, true);
    await change(amount, "2");
    assert.equal(submit.disabled, false);
    await change(form.querySelector('input[type="search"]'), "TOR");
    assert.equal(form.querySelectorAll("tbody tr").length, 1);
    form.querySelector('[name="item"]').click();
    await change(form.querySelector("select"), alternate.uuid);
    assert.match(form.querySelector("output").textContent, /2 \/ 2/);
    return true;
  });
  await Promise.all([move(), move()]);
  verify();
  assert.deepEqual(moved, [
    [
      source,
      alternate,
      [
        { _id: "a", quantity: 2 },
        { _id: "b", quantity: 5 },
      ],
    ],
  ]);
  const cancelled = simulateDialog(window, async (form, submit) => {
    for (const checkbox of form.querySelectorAll('[name="item"]')) checkbox.click();
    const search = form.querySelector('input[type="search"]');
    await change(search, "absent");
    form.querySelector(".clear-selection").click();
    await setImmediate();
    assert.match(form.querySelector("output").textContent, /0 \/ 2/);
    assert.equal(submit.disabled, true);
    assert.equal(search.value, "absent");
    return false;
  });
  await move();
  cancelled();
  assert.equal(moved.length, 1);
  const parcel = { ...source.items.get("b"), uuid: alternate.uuid + ".Item.b", parent: alternate };
  alternate.items.set(parcel.id, parcel);
  source.items.clear();
  const reverse = simulateDialog(window, async (form, submit) => {
    await change(form.querySelector("select"), alternate.uuid);
    const right = form.querySelectorAll(".panels > section")[1];
    right.querySelector('[name="item"]').click();
    await setImmediate();
    await change(right.querySelector('[type="number"]'), "2");
    assert.equal(submit.disabled, false);
    await change(form.querySelector("select"), target.uuid);
    assert.equal(submit.disabled, true);
    await change(form.querySelector("select"), alternate.uuid);
    const fresh = form.querySelectorAll(".panels > section")[1];
    fresh.querySelector('[name="item"]').click();
    await setImmediate();
    await change(fresh.querySelector('[type="number"]'), "2");
    return true;
  });
  await move();
  reverse();
  assert.deepEqual(moved[1], [alternate, source, [{ _id: parcel.id, quantity: 2 }]]);
}

async function testLoot(window, install) {
  const { game } = globalThis;
  const token = (id, pile) => ({ document: { id, name: id, actor: { uuid: "Actor." + id, pile } } });
  const chest = token("Chest", true);
  const bag = token("Bag", true);
  const hero = token("Hero", false);
  const ally = token("Ally", false);
  const tokens = [chest, bag, hero, ally];
  const moved = [];
  install("canvas", {
    ready: true,
    tokens: { placeables: tokens, controlled: tokens },
    scene: { tokens: new Map(tokens.map(({ document }) => [document.id, document])) },
  });
  Object.assign(game.itempiles.API, {
    isItemPileLootable: (doc) => doc.actor.pile,
    getActorItems: () => [],
    getActorCurrencies: () => [],
    isValidItemPile: (doc) => doc.actor.pile,
    isItemPileEmpty: () => false,
    getActorFlagData: (actor) => ({
      splitAllEnabled: true,
      deleteWhenEmpty: actor === bag.document.actor,
      shareItemsEnabled: actor !== bag.document.actor,
    }),
    combineItemPiles: (...args) => {
      moved.push(args);
      return true;
    },
    splitItemPileContents: (...args) => {
      moved.push(args);
      return true;
    },
  });
  const controls = { tokens: { tools: {} } };
  await globalThis.Hooks.callAll("getSceneControlButtons", controls);
  const collect = controls.tokens.tools[MODULE_ID + "-Collect"].onChange;
  const split = controls.tokens.tools[MODULE_ID + "-Split"].onChange;
  const verifyCollect = simulateDialog(window, async (form) => {
    assert.match(form.textContent, /may remove/);
    assert.equal(form.querySelector("[data-source]").textContent.trim(), "Bag");
    form.querySelector('[data-pile="Actor.Bag"]').click();
    await setImmediate();
    assert.equal(form.querySelector("[data-source]").textContent.trim(), "Chest");
    return true;
  });
  await collect();
  verifyCollect();
  assert.deepEqual(moved, [[bag.document, [chest.document]]]);
  const verifySplit = simulateDialog(window, async (form) => {
    assert.equal(form.querySelectorAll('[data-recipient][aria-pressed="true"]').length, 2);
    assert.equal(form.querySelectorAll("p").length, 0);
    form.querySelector('[data-pile="Actor.Bag"]').click();
    await setImmediate();
    assert.match(form.textContent, /currencies only/);
    assert.match(form.textContent, /may remove/);
    return false;
  });
  await split();
  verifySplit();
  assert.equal(moved.length, 1);
  const subset = simulateDialog(window, async (form) => {
    form.querySelector('[data-recipient="Actor.Ally"]').click();
    form.querySelector('input[value="equal"]').click();
    await setImmediate();
    return true;
  });
  await split();
  subset();
  assert.deepEqual(moved[1], [chest.document, { targets: [hero.document] }]);
}
