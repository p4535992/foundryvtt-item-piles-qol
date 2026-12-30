/**
 * Exercise settings, hooks and client readiness.
 * @module
 */

import { HandlebarsHelpers } from "../src/scripts/handlebars-helpers.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { ModuleApi, moduleApi } from "../src/scripts/api.ts";
import { onInit } from "../src/scripts/hooks/init.ts";
import { onSetup } from "../src/scripts/hooks/setup.ts";
import { onReady } from "../src/scripts/hooks/ready.ts";
import { MODULE_ID, MODULE_TITLE } from "../src/scripts/constants.ts";
import { moduleSocket } from "../src/scripts/socket/module-socket.ts";
import { getLibWrapper, LibWrapperFallback } from "../src/scripts/lib/libwrapper-shim.ts";
import { configureLogging, reportError } from "../src/scripts/logger.ts";
import { reviews } from "../src/scripts/applications/reviews.ts";
import { sceneLoot } from "../src/scripts/features/scene-loot/index.js";
import { sceneAccess } from "../src/scripts/features/transfers/scene-access.js";
import { mobileProvider } from "../src/scripts/features/external-actor-viewer/integrations/registry.js";
import { linkedCharacter } from "../src/scripts/features/external-actor-viewer/links.js";
import { nativeTabs } from "../src/scripts/features/external-actor-viewer/navigation.js";

test("the mobile layout follows the assigned sheet and only opens owned characters in this world", async (t) => {
  const hero = { id: "hero", type: "character", isOwner: true, sheet: {} };
  const runtime = {
    world: { id: "here" },
    system: { id: "dnd5e" },
    actors: new Map([[hero.id, hero]]),
    modules: new Map(),
    settings: { get: () => true },
    itempiles: { API: { isValidItemPile: () => false } },
  };
  const location = { search: "?externalActorViewer=true&worldId=here&actorId=hero" };
  for (const [name, value] of Object.entries({
    game: runtime,
    location,
    CONFIG: { Actor: { sheetClasses: { character: {} } } },
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => (old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]));
  }
  assert.equal(linkedCharacter(), hero);
  location.search = "?externalActorViewer=true&worldId=elsewhere&actorId=hero";
  assert.equal(linkedCharacter(), undefined);
  runtime.modules.set("tidy5e-sheet", { active: true });
  assert.equal(mobileProvider(runtime, hero).id, "dnd5e");
  hero.sheet = new (class Tidy5eCharacterSheetQuadrone {})();
  assert.equal(mobileProvider(runtime, hero).id, "tidy5e-sheet");
  runtime.system.id = "pf2e";
  assert.equal(mobileProvider(runtime, hero).id, "pf2e");
  runtime.system.id = "black-flag";
  assert.equal(mobileProvider(runtime, hero), undefined);
  hero.type = "pc";
  assert.equal(mobileProvider(runtime, hero).id, "black-flag");
  const { api, markReady } = createApiController();
  markReady();
  for (const props of [
    { isOwner: false },
    { pack: "test.pack" },
    { isToken: true },
    { flags: { "beavers-party-stash": { stash: true } } },
  ]) {
    const blocked = { ...hero, ...props };
    runtime.actors.set(hero.id, blocked);
    assert.equal(await api.openMobileSheet(blocked), false);
    assert.deepEqual(api.getSheetNavigation(blocked), []);
  }
  assert.equal(await api.openMobileSheet(hero), false);
});

test("mobile navigation delegates to native tabs and ignores actions, links and hidden rows", (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "getComputedStyle");
  Object.defineProperty(globalThis, "getComputedStyle", {
    configurable: true,
    value: () => ({ display: "block", visibility: "visible" }),
  });
  t.after(() =>
    old ? Object.defineProperty(globalThis, "getComputedStyle", old) : delete globalThis.getComputedStyle,
  );
  const click = t.mock.fn();
  const native = {
    clientWidth: 8,
    clientHeight: 8,
    title: "Inventory",
    dataset: { action: "tab", tab: "inventory" },
    click,
    matches: (selector) => selector.startsWith("a,"),
    getAttribute: () => null,
    closest: () => null,
    classList: { contains: () => true },
  };
  const root = {
    dataset: {},
    querySelectorAll: () => [
      native,
      { ...native, clientWidth: 0 },
      { ...native, matches: () => true },
      { ...native, dataset: { action: "use", tab: "roll" } },
      { ...native, closest: () => ({}) },
    ],
  };
  const buttons = nativeTabs(root, { id: "dnd5e" });
  assert.deepEqual(
    buttons.map((b) => b.label),
    ["Inventory"],
  );
  assert.equal(click.mock.callCount(), 0);
  buttons[0].select();
  assert.equal(click.mock.callCount(), 1);
});

function createApiController(openApplication) {
  const api = new ModuleApi({ openApplication, socket: null });
  return {
    api,
    markReady: () => api._markReady(),
    fail: (error) => api._failInitialization(error),
  };
}

test("scene entries use the chosen actor's footprint and never limit the GM", (t) => {
  const scene = {};
  const source = {
    actor: { uuid: "Actor.hero", isOwner: true },
    document: { parent: scene },
    x: 0,
    y: 0,
    w: 200,
    h: 100,
  };
  const target = { actor: {}, document: { parent: scene }, x: 200, y: 0, w: 100, h: 100, visible: true };
  let mode = "item-piles";
  const user = { isGM: false };
  const preview = t.mock.fn(() => false);
  const globals = {
    game: {
      user,
      settings: { get: () => mode },
      itempiles: { API: { isValidItemPile: () => true, getActorFlagData: () => ({ distance: 1 }) } },
      modules: new Map([["arms-reach", { active: true, api: { canReachToken: preview } }]]),
    },
    canvas: {
      ready: true,
      scene,
      tokens: { placeables: [source, target] },
      grid: { size: 100 },
      visibility: { tokenVision: false },
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]));
  }
  const access = (uuid = source.actor.uuid) => sceneAccess(uuid)(target);
  assert.equal(access().reachable, true);
  assert.equal(access("Actor.other").reachable, false);
  target.x += 100;
  assert.equal(access().reachable, false);
  mode = "off";
  assert.equal(access().reachable, true);
  assert.equal(sceneAccess(source.actor.uuid)(target, true, true).reachable, false);
  target.x -= 100;
  mode = "arms-reach";
  assert.equal(access().reachable, false);
  assert.equal(preview.mock.callCount(), 1);
  target.document.hidden = true;
  assert.equal(access(), null);
  user.isGM = true;
  assert.equal(access().reachable, true);
  target.document.parent = {};
  assert.equal(access(), null);
  target.document.parent = scene;
  globals.canvas.ready = false;
  assert.equal(access(), null);
  assert.equal(preview.mock.callCount(), 1);
});

test("GM scene tools review distinct inventories, honor cancellation and recheck the scene", async (t) => {
  const hooks = new Map(),
    calls = [];
  t.mock.getter(ModuleApi.prototype, "whenReady", () => Promise.resolve(moduleApi));
  let enabled = false,
    confirm,
    preview;
  t.mock.method(reviews, "sceneLoot", async (view) => {
    preview = view;
    const pile = confirm();
    return typeof pile === "string"
      ? {
          pile,
          rows: view.rows
            .filter((row) => row.inventory !== pile && (!view.split || row.selected))
            .map((row) => row.inventory),
          publish: false,
        }
      : pile;
  });
  const actor = (uuid, pile = false) => ({
    uuid,
    pile,
    splitAllEnabled: true,
    shareItemsEnabled: true,
    deleteWhenEmpty: false,
  });
  const token = (id, actor) => ({ document: { id, name: id, actor } });
  const chest = token("Chest", actor("Actor.chest", true));
  const sack = token("Sack", actor("Scene.s.Token.sack.Actor.loot", true));
  const hero = token("Hero", actor("Actor.hero"));
  const ally = token("Ally", actor("Scene.s.Token.ally.Actor.hero"));
  const placeables = [
    chest,
    sack,
    token("Chest2", chest.document.actor),
    hero,
    token("Hero2", hero.document.actor),
    ally,
  ];
  const scene = { tokens: new Map(placeables.map(({ document }) => [document.id, document])) };
  const layer = { placeables, controlled: placeables };
  const api = {
    isItemPileLootable: (doc) => doc.actor.pile,
    isValidItemPile: (doc) => doc.actor.pile,
    isItemPileEmpty: () => false,
    getActorFlagData: (actor) => actor,
    splitItemPileContents: (...args) => {
      calls.push(["split", ...args]);
      return {};
    },
    combineItemPiles: (...args) => {
      calls.push(["collect", ...args]);
      return {};
    },
  };
  const game = {
    user: { isGM: false },
    itempiles: { API: api },
    i18n: { localize: (key) => key },
    settings: { register() {}, get: (_scope, key) => key === "enableSceneLoot" && enabled },
  };
  const globals = {
    game,
    canvas: { ready: true, scene, tokens: layer },
    Hooks: { on: (key, fn) => hooks.set(key, fn) },
    ui: { notifications: { warn() {}, info() {} } },
  };
  const previous = new Map(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  sceneLoot.registerSettings();
  const controls = { tokens: { tools: {} } };
  const buildTools = () => hooks.get("getSceneControlButtons")(controls);
  enabled = true;
  buildTools();
  assert.deepEqual(controls.tokens.tools, {});
  game.user.isGM = true;
  enabled = false;
  buildTools();
  assert.deepEqual(controls.tokens.tools, {});
  enabled = true;
  buildTools();
  const collect = controls.tokens.tools[MODULE_ID + "-Collect"].onChange;
  const split = controls.tokens.tools[MODULE_ID + "-Split"].onChange;
  confirm = () => null;
  await collect();
  assert.equal(calls.length, 0);
  confirm = () => chest.document.actor.uuid;
  await Promise.all([collect(), collect()]);
  assert.deepEqual(calls.shift(), ["collect", chest.document, [sack.document]]);
  assert.equal(calls.length, 0);
  assert.deepEqual(
    preview.rows.map((r) => r.name),
    ["Chest", "Sack"],
  );
  await split();
  assert.deepEqual(calls.shift(), ["split", chest.document, { targets: [hero.document, ally.document] }]);
  confirm = () => {
    chest.document.actor.splitAllEnabled = false;
    return chest.document.actor.uuid;
  };
  await split();
  assert.equal(calls.length, 0);
  chest.document.actor.splitAllEnabled = true;
  confirm = () => {
    scene.tokens.delete(hero.document.id);
    return chest.document.actor.uuid;
  };
  await split();
  assert.equal(calls.length, 0);
  layer.controlled = [];
  await split();
  assert.equal(calls.length, 0);
});

test("lifecycle exposes the public API and active socket after services are ready", async (t) => {
  const previousGame = globalThis.game;
  const previousConfig = globalThis.CONFIG;
  const previousFoundry = globalThis.foundry;
  const previousHooks = globalThis.Hooks;
  const previousDocument = globalThis.document;
  globalThis.document = { addEventListener() {} };
  let phase = "init";
  const registered = [];
  const reads = [];
  const emitted = [];
  const pileTypes = new Map([
    ["banker", {}],
    ["auctioneer", {}],
  ]);
  globalThis.Item = class Item {};
  globalThis.Actor = class Actor {};
  t.after(() => {
    delete globalThis.Item;
    delete globalThis.Actor;
  });
  const source = { socket: true, version: "14.0.0" };
  const installedModule = { ...source, toObject: () => ({ ...source }), toJSON: () => ({ ...source }) };
  const user = { id: "current-user", active: true, isGM: false, can: () => true };
  globalThis.game = {
    modules: new Map([
      [moduleApi.id, installedModule],
      ["item-piles", { active: true }],
    ]),
    itempiles: {
      API: {
        isValidItemPile() {},
        transferItems() {},
        registerItemPileType: (type, label, flags) => pileTypes.set(type, { label, flags }),
      },
      hooks: {
        ITEM: { PRE_GIVE: "host.give", PRE_DROP_DETERMINED: "host.drop" },
        PRE_RENDER_INTERFACE: "host.render",
        PILE: { PRE_RIGHT_CLICK_ITEM: "host.vaultMenu" },
      },
    },
    socket: { on: () => {} },
    user,
    users: new Map([[user.id, user]]),
    settings: {
      registerMenu(namespace, key) {
        assert.equal(phase, "init");
        assert.equal(namespace, MODULE_ID);
        assert.ok(["resetDefaults", "openAuditLog"].includes(key));
      },
      register(namespace, key) {
        assert.equal(phase, "init");
        registered.push({ namespace, key });
      },
      get(namespace, key) {
        if (phase === "init") throw new Error("Settings storage is unavailable during init.");
        reads.push({ namespace, key, phase });
        return ["enableBankers", "enableAuctioneer"].includes(key);
      },
    },
  };
  globalThis.CONFIG = { queries: {} };
  globalThis.foundry = {
    applications: {
      api: { DialogV2: class {} },
    },
  };
  const renderHooks = new Map();
  globalThis.Hooks = {
    on: (name, handler) => renderHooks.set(name, handler),
    callAll: (...args) => emitted.push(args),
  };
  t.after(() => {
    globalThis.document = previousDocument;
    moduleSocket.dispose();
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousConfig === undefined) delete globalThis.CONFIG;
    else globalThis.CONFIG = previousConfig;
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
    if (previousHooks === undefined) delete globalThis.Hooks;
    else globalThis.Hooks = previousHooks;
    configureLogging({ debug: false });
  });

  onInit();
  assert.equal(installedModule.api, moduleApi);
  assert.ok(installedModule.api instanceof ModuleApi);
  assert.deepEqual(
    registered.map((entry) => entry.key),
    [
      "debug",
      "enableTradeDirectory",
      "sceneInteractionRange",
      "enableTransfers",
      "hideStandardTradeButton",
      "handleSheetDrops",
      "bypassConfirmForOwnedActors",
      "askQuantityOnMove",
      "autoMergeStacks",
      "enableGmLessTransfers",
      "excludedItemTypes",
      "showNotifications",
      "showGiveTo",
      "enableSheetProtection",
      "sheetProtectionAbilities",
      "sheetProtectionSkills",
      "sheetProtectionLevel",
      "sheetProtectionXp",
      "sheetProtectionCurrency",
      "sheetProtectionHp",
      "sheetProtectionMode",
      "sheetProtectionInventory",
      "enableMobileSheet",
      "enableItemStacking",
      "stackExactNames",
      "confirmItemStacking",
      "trackStackOrigins",
      "showItemDifferences",
      "protectCustomizedItems",
      "enableSceneLoot",
      "closingTimeProvider",
      "enableBankers",
      "enableAuctioneer",
      "enableWorkbench",
      "workbenchStackIngredientsByName",
      "workbenchCraftView",
      "workbench-fabricate",
      "workbench-hide-fabricate",
      "workbench-hide-gm-fabricate",
      "workbench-beavers-crafting",
      "workbench-hide-beavers-crafting",
      "workbench-hide-gm-beavers-crafting",
      "workbench-mastercrafted",
      "workbench-hide-mastercrafted",
      "workbench-hide-gm-mastercrafted",
      "workbench-dnd5e-crafting-core",
      "workbench-hide-dnd5e-crafting-core",
      "workbench-hide-gm-dnd5e-crafting-core",
      "workbench-crafting-table",
      "workbench-hide-crafting-table",
      "workbench-hide-gm-crafting-table",
      "workbench-crafting-system",
      "workbench-morelord-craftworks",
      "workbench-hide-morelord-craftworks",
      "workbench-hide-gm-morelord-craftworks",
      "enableEnchanter",
      "enchanter-beavers-imbued-gear",
      "enchanter-sc-simple-sockets",
      "enchanter-gm-runic-items",
      "enchanter-upgradable-items",
      "enchanter-sc-ascendant-items",
      "enchanter-n-pf2e-rune-display",
      "enchanter-pf2e-runesmith-assistant",
      "enableQuartermaster",
      "quartermaster-item-piles",
      "quartermaster-beavers-party-stash",
      "enableAppraiser",
      "appraiserRequireGMApproval",
      "enableComposter",
      "allowUnidentifiedWorkbench",
      "allowUnidentifiedEnchanter",
      "enableMerchantQoL",
      "enableContainerQoL",
      "container-better-rolltables",
      "merchantDefaultView",
      "containerDefaultView",
      "pileDefaultView",
      "vaultDefaultView",
      "enablePileBuilder",
      "enableUniversalMerchant",
      "enableAuditLog",
      "auditItemPiles",
      "auditInventory",
      "auditCurrency",
      "auditBlocked",
      "auditFailures",
      "auditGM",
      "auditConsole",
      "auditRetentionDays",
      "auditDirectory",
    ],
  );
  assert.equal(typeof renderHooks.get("renderSettingsConfig"), "function");
  assert.deepEqual(reads, []);
  assert.equal(moduleApi.ready, false);
  assert.equal(moduleApi.socket.active, false);
  assert.equal(installedModule.socket, true);
  assert.equal(typeof globalThis.CONFIG.queries[`${MODULE_ID}.getStatus`], "undefined");

  phase = "setup";
  onSetup();
  assert.deepEqual(reads, [{ namespace: moduleApi.id, key: "debug", phase: "setup" }]);

  phase = "ready";
  await onReady();
  assert.deepEqual([...pileTypes.keys()], ["banker", "auctioneer", "banker-qol", "auctioneer-qol"]);
  assert.equal(pileTypes.get("banker-qol").flags.folderName.value, "Bank Vaults/@banker.name/@user.name");
  assert.equal(pileTypes.get("auctioneer-qol").flags.entryItem.type, globalThis.Item);
  assert.deepEqual(pileTypes.get("banker"), {});
  assert.deepEqual(pileTypes.get("auctioneer"), {});
  assert.equal(await moduleApi.whenReady, moduleApi);
  assert.equal(installedModule.socket, moduleApi.socket);
  assert.equal(installedModule.socket.active, true);
  assert.equal(installedModule.socket.compat, moduleApi.socket.compat);
  assert.equal(installedModule.socket.compat.active, true);
  assert.equal(installedModule.toObject(true).socket, true);
  assert.equal(typeof renderHooks.get("host.give"), "function");
  assert.equal(typeof renderHooks.get("host.drop"), "function");
  assert.equal(typeof installedModule.api.transferItem, "function");
  await onReady();
  assert.deepEqual(emitted, [[`${MODULE_ID}.ready`, moduleApi]]);
  const status = await globalThis.CONFIG.queries[`${MODULE_ID}.getStatus`]({}, { user });
  assert.deepEqual(status, {
    id: MODULE_ID,
    title: MODULE_TITLE,
    version: "14.0.0",
    ready: true,
    status: "ready",
    socketActive: true,
    socketProvider: "foundry",
  });
  assert.deepEqual(await globalThis.CONFIG.queries[`${MODULE_ID}.compat-getStatus`]({ args: [] }, { user }), {
    result: [status],
  });
});

test("the public API waits for initialization and coalesces simultaneous opens", async () => {
  let openCount = 0;
  let completeOpen;
  let signalStarted;
  const started = new Promise((resolve) => {
    signalStarted = resolve;
  });
  const application = { id: "settings" };
  const controller = createApiController(() => {
    openCount += 1;
    signalStarted();
    return new Promise((resolve) => {
      completeOpen = resolve;
    });
  });

  const first = controller.api.open();
  const second = controller.api.openSettings();
  await Promise.resolve();
  assert.equal(openCount, 0);
  assert.equal(controller.api.ready, false);

  controller.markReady();
  controller.markReady();
  assert.equal(await controller.api.whenReady, controller.api);
  await started;
  assert.equal(openCount, 1);
  completeOpen(application);
  assert.deepEqual(await Promise.all([first, second]), [application, application]);
  assert.equal(controller.api.status, "ready");
});

test("error reporting preserves a startup failure even if UI services are unavailable", (t) => {
  const previousGame = globalThis.game;
  const previousUi = globalThis.ui;
  const previousError = console.error;
  const previousWarn = console.warn;
  const logged = [];
  globalThis.game = {
    i18n: {
      format() {
        throw new Error("Localization is unavailable.");
      },
    },
  };
  globalThis.ui = {
    notifications: {
      error() {
        throw new Error("Notifications are unavailable.");
      },
    },
  };
  console.error = (...values) => {
    logged.push(values);
  };
  console.warn = () => {};
  t.after(() => {
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousUi === undefined) delete globalThis.ui;
    else globalThis.ui = previousUi;
    console.error = previousError;
    console.warn = previousWarn;
  });

  const original = new Error("Registration failed.");
  assert.doesNotThrow(() => reportError("Initialization", original));
  assert.equal(logged[0].at(-1), original);
});

test("an initialization failure rejects waiting callers and cannot become ready", async () => {
  let opened = false;
  const controller = createApiController(() => {
    opened = true;
  });
  const expected = new Error("Template loading failed");
  const waitingOpen = assert.rejects(controller.api.open(), (error) => error === expected);
  const waitingReady = assert.rejects(controller.api.whenReady, (error) => error === expected);

  controller.fail(expected);
  controller.markReady();
  await Promise.all([waitingOpen, waitingReady]);
  assert.equal(controller.api.status, "failed");
  assert.equal(controller.api.error, expected);
  assert.equal(opened, false);
});

test("a window-opening failure can be retried without corrupting readiness", async () => {
  let attempts = 0;
  const application = { id: "recovered" };
  const controller = createApiController(() => {
    attempts += 1;
    if (attempts === 1) throw new Error("Rendering failed");
    return application;
  });
  controller.markReady();

  await assert.rejects(controller.api.open(), /Rendering failed/);
  assert.equal(await controller.api.open(), application);
  assert.equal(attempts, 2);
  assert.equal(controller.api.ready, true);
});

test("the public API reports the installed package version", (t) => {
  const previous = globalThis.game;
  const controller = createApiController(() => {});
  globalThis.game = {
    modules: new Map([[controller.api.id, { version: "2.3.4" }]]),
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.game;
    else globalThis.game = previous;
  });
  assert.equal(controller.api.version, "2.3.4");
});

test("the fallback preserves method context, arguments, return values, and an inherited method", (t) => {
  const prototype = {
    multiply(value) {
      return this.factor * value;
    },
  };
  const target = Object.assign(Object.create(prototype), { factor: 3 });
  globalThis.__moduleTemplateTest = target;
  t.after(() => {
    delete globalThis.__moduleTemplateTest;
  });

  LibWrapperFallback.register(
    "test",
    "__moduleTemplateTest.multiply",
    function (wrapped, value) {
      assert.equal(this, target);
      return wrapped(value + 1) + 2;
    },
    "WRAPPER",
  );

  assert.equal(target.multiply(2), 11);
  assert.equal(prototype.multiply.call({ factor: 2 }, 2), 4);
});

test("the fallback handles a quoted getter and setter without altering the other accessor", (t) => {
  const target = {
    value: 2,
    get ["sample.value"]() {
      return this.value;
    },
    set ["sample.value"](value) {
      this.value = value;
    },
  };
  globalThis.__moduleTemplateTest = target;
  t.after(() => {
    delete globalThis.__moduleTemplateTest;
  });

  LibWrapperFallback.register(
    "test",
    "__moduleTemplateTest['sample.value']",
    function (wrapped) {
      return wrapped() * 2;
    },
    "WRAPPER",
  );
  LibWrapperFallback.register(
    "test",
    '__moduleTemplateTest["sample.value"]#set',
    function (wrapped, value) {
      return wrapped(value + 1);
    },
    "WRAPPER",
  );

  target["sample.value"] = 4;
  assert.equal(target.value, 5);
  assert.equal(target["sample.value"], 10);
  assert.throws(() => LibWrapperFallback.register("test", "__moduleTemplateTest.missing", () => {}), /missing/);
});

test("real libWrapper is preferred without creating a fallback registration", (t) => {
  const previous = globalThis.libWrapper;
  const real = { is_fallback: false, register() {} };
  globalThis.libWrapper = real;
  t.after(() => {
    if (previous === undefined) delete globalThis.libWrapper;
    else globalThis.libWrapper = previous;
  });

  assert.equal(getLibWrapper(), real);
  delete globalThis.libWrapper;
  assert.equal(getLibWrapper(), LibWrapperFallback);
});

test("template helpers use the module namespace and preserve existing registrations", (t) => {
  const original = globalThis.Handlebars;
  t.after(() => {
    if (original === undefined) delete globalThis.Handlebars;
    else globalThis.Handlebars = original;
  });
  const core = (text) => text;
  const registry = { localize: core };
  globalThis.Handlebars = { helpers: registry, registerHelper: (helpers) => Object.assign(registry, helpers) };
  HandlebarsHelpers.register();
  assert.deepEqual(registry, { localize: core });

  class CustomHelpers extends HandlebarsHelpers {
    static helpers = { localize: (text) => text.toUpperCase() };
  }
  CustomHelpers.register();
  CustomHelpers.register();
  const key = `${MODULE_ID}-localize`;
  assert.equal(registry[key]("hello"), "HELLO");
  assert.equal(registry.localize, core);

  class ConflictingHelpers extends HandlebarsHelpers {
    static helpers = { fresh: core, localize: core };
  }
  assert.throws(() => ConflictingHelpers.register(), /already registered/);
  assert.equal(registry[key], CustomHelpers.helpers.localize);
  assert.equal(Object.hasOwn(registry, `${MODULE_ID}-fresh`), false);
});

test("owned moves and recipient decisions conserve inventory, including a retry after a lost commit", async (t) => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const { initiateTransfer, registerTransferSocket, resumeTransfer, moveOwnedSelection } =
    await import("../src/scripts/features/transfers/service.js");
  const { registerTransferUI } = await import("../src/scripts/features/transfers/ui.js");
  const session = new AsyncLocalStorage();
  const sender = { id: "alice", active: true, can: () => true };
  const receiver = { id: "bob", active: true, can: () => true };
  const users = [sender, receiver];
  users.get = (id) => users.find((user) => user.id === id);
  const documents = new Map();
  const preferences = {
    enableTransfers: true,
    handleSheetDrops: true,
    enableGivingItems: true,
    excludedItemTypes: "",
    bypassConfirmForOwnedActors: true,
    askQuantityOnMove: true,
    enableGmLessTransfers: true,
    autoMergeStacks: true,
    showNotifications: false,
  };
  const flags = new Map();
  for (const user of users) {
    user.getFlag = (_scope, key) => flags.get(user.id + key);
    user.unsetFlag = async (_scope, key) => flags.delete(user.id + key);
    user.query = (action, payload) => {
      const caller = session.getStore();
      if (loseCommit && action.endsWith(".TRANSFER_COMMIT")) {
        loseCommit = false;
        return Promise.reject(new Error("Lost commit"));
      }
      return session.run(user, () => globalThis.CONFIG.queries[action](payload, { user: caller }));
    };
  }
  function actor(id, owner) {
    const actor = {
      id,
      uuid: "Actor." + id,
      documentName: "Actor",
      name: id,
      items: [],
      owner,
      testUserPermission(user) {
        return this.owner === user;
      },
      get isOwner() {
        return this.owner === session.getStore();
      },
    };
    actor.items.get = (key) => actor.items.find((item) => item.id === key);
    documents.set(actor.uuid, actor);
    return actor;
  }
  function makeItem(actor, id, count) {
    const item = {
      id,
      uuid: actor.uuid + ".Item." + id,
      documentName: "Item",
      parent: actor,
      type: "loot",
      name: "Rope",
      system: { count },
      _stats: { duplicateSource: "Item.Rope" },
      getFlag(_scope, key) {
        return flags.get(this.uuid + key);
      },
      async setFlag(_scope, key, value) {
        assert.ok(actor.isOwner);
        flags.set(this.uuid + key, value);
      },
      async unsetFlag(_scope, key) {
        flags.delete(this.uuid + key);
      },
      toObject() {
        return { name: this.name, system: { ...this.system } };
      },
    };
    documents.set(item.uuid, item);
    actor.items.push(item);
    return item;
  }
  const source = actor("source", sender);
  const target = actor("target", sender);
  const item = makeItem(source, "rope", 6);
  const other = makeItem(target, "rope2", 1);
  let onMessage,
    delivery,
    accept = false,
    loseCommit = false,
    confirmations = 0,
    credits = 0,
    apiMoves = 0;
  let amount = 2;
  const game = {
    get user() {
      return session.getStore();
    },
    users,
    settings: { get: (_namespace, key) => preferences[key] },
    i18n: { format: (key) => key },
    socket: {
      on: (_channel, fn) => {
        onMessage = fn;
      },
      emit: (_channel, msg) => {
        delivery = session.run(receiver, () => onMessage(msg));
      },
    },
    itempiles: {
      API: {
        ITEM_QUANTITY_ATTRIBUTE: "system.count",
        getItemQuantity: (i) => i.system.count,
        getActorItems: (actor) => actor.items,
        isValidItemPile: () => false,
        isItemInvalid: () => false,
        canItemStack: () => true,
        findSimilarItem: (items) => items[0],
        transferItems: async (a, b, entries) => {
          assert.equal(a, source);
          assert.equal(b, target);
          assert.deepEqual(entries, [{ _id: item.id, quantity: amount }]);
          apiMoves++;
          return entries;
        },
      },
    },
  };
  const hooks = new Map();
  const globals = {
    Hooks: { on: (name, handler) => hooks.set(name, handler) },
    game,
    CONFIG: { queries: {} },
    ui: { notifications: { warn() {}, info() {}, error() {} } },
    document: { addEventListener() {}, createElement: () => ({ append() {}, outerHTML: "<section></section>" }) },
    foundry: {
      utils: {
        randomID: () => "abcdefghijklmnop",
        fromUuidSync: (id) => documents.get(id),
        escapeHTML: (s) => s,
        hasProperty: (i) => i.system.count !== undefined,
        setProperty: (data, _path, n) => {
          data.system.count = n;
        },
      },
      applications: {
        api: {
          DialogV2: {
            prompt: async () => amount,
            confirm: async () => {
              confirmations++;
              return accept;
            },
          },
        },
      },
      documents: {
        modifyBatch: async (ops) =>
          ops.map((op) => {
            if (op.documentName === "User") {
              assert.equal(session.getStore(), receiver);
              const data = op.updates[0];
              const key = Object.keys(data).find((key) => key.startsWith("flags."));
              flags.set(receiver.id + key.slice(("flags." + MODULE_ID + ".").length), data[key]);
              credits++;
              return [receiver];
            }
            assert.ok(op.parent.isOwner);
            if (op.action === "create") return [makeItem(op.parent, "new", op.data[0].system.count)];
            if (op.action === "delete") {
              const removed = op.parent.items.get(op.ids[0]);
              op.parent.items.splice(op.parent.items.indexOf(removed), 1);
              documents.delete(removed.uuid);
              flags.delete(removed.uuid + "pending");
              return [removed];
            }
            const data = op.updates[0];
            const updated = op.parent.items.get(data._id);
            updated.system.count = data["system.count"];
            if (Object.hasOwn(data, "flags." + MODULE_ID + ".-=pending")) flags.delete(updated.uuid + "pending");
            return [updated];
          }),
      },
    },
  };
  const previous = new Map(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  t.after(() => {
    moduleSocket.dispose();
    for (const [k, v] of previous) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  registerTransferSocket();
  registerTransferUI();
  moduleSocket.activate();
  const move = () => session.run(sender, () => initiateTransfer(item, target));

  users.activeGM = { active: true, isGM: true };
  const drop = (actor, uuid) =>
    session.run(sender, () => hooks.get("dropActorSheetData")(actor, {}, { type: "Item", uuid }));
  preferences.enableTransfers = false;
  assert.equal(drop(target, item.uuid), undefined);
  assert.equal(await move(), false);
  preferences.enableTransfers = true;
  game.system = { id: "pf2e" };
  assert.equal(drop(target, item.uuid), undefined);
  game.system = { id: "other" };
  assert.equal(drop(target, "Item.world-item"), undefined);
  assert.equal(drop(source, item.uuid), undefined);
  preferences.excludedItemTypes = " spell, LOOT ";
  assert.equal(drop(target, item.uuid), undefined);
  preferences.excludedItemTypes = "";
  assert.equal(drop(target, item.uuid), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(apiMoves, 1);
  const extra = makeItem(source, "torch", 3);
  const order = [
    { _id: item.id, quantity: 1 },
    { _id: extra.id, quantity: 2 },
  ];
  const batch = (entries) => session.run(sender, () => moveOwnedSelection(source, target, entries));
  const transferSpy = t.mock.method(game.itempiles.API, "transferItems", async (from, to, entries) => {
    assert.equal(from, source);
    assert.equal(to, target);
    assert.deepEqual(entries, order);
    return entries;
  });
  assert.equal(await batch([{ _id: extra.id, quantity: 4 }]), false);
  assert.equal(await batch([order[0], order[0]]), false);
  flags.set(extra.uuid + "pending", { sender: sender.id });
  assert.equal(await batch(order), false);
  flags.delete(extra.uuid + "pending");
  extra.system.containerId = "bag";
  assert.equal(await batch(order), false);
  delete extra.system.containerId;
  assert.deepEqual(await Promise.all([batch(order), batch(order)]), [true, false]);
  assert.equal(transferSpy.mock.callCount(), 1);
  transferSpy.mock.restore();
  users.activeGM = null;
  source.owner = receiver;
  assert.equal(await batch(order), false);
  source.owner = sender;
  preferences.autoMergeStacks = false;
  assert.equal(await move(), true);
  assert.equal(target.items.length, 2);
  assert.equal(item.system.count, 4);
  assert.equal(other.system.count, 1);
  preferences.autoMergeStacks = true;
  target.owner = receiver;
  preferences.enableGmLessTransfers = false;
  assert.equal(await move(), false);
  preferences.enableGmLessTransfers = true;
  receiver.active = false;
  assert.equal(await move(), false);
  receiver.active = true;
  const requestedAmount = amount;
  amount = 999;
  assert.equal(await move(), false);
  amount = requestedAmount;
  assert.equal(await move(), false);
  await delivery;
  assert.equal(flags.size, 0);
  assert.equal(credits, 0);
  assert.equal(item.system.count, 4);

  accept = true;
  loseCommit = true;
  t.mock.method(console, "error", () => {});
  assert.equal(await move(), false);
  await delivery;
  assert.equal(other.system.count, 3);
  assert.equal(item.system.count, 4);
  assert.equal(credits, 1);
  preferences.enableTransfers = false;
  assert.equal(
    session.run(sender, () => hooks.get("item-piles-preGiveItem")(source, target, { item: { _id: item.id } })),
    false,
  );
  const controls = [];
  session.run(sender, () => hooks.get("getHeaderControlsApplicationV2")({ document: item }, controls));
  assert.equal(controls.length, 1);
  assert.match(controls[0].action, /ResumeAction$/);
  assert.equal(await session.run(receiver, () => resumeTransfer(item)), false);
  assert.equal(await session.run(sender, controls[0].onClick), true);
  await delivery;
  preferences.enableTransfers = true;
  assert.equal(credits, 1);
  assert.equal(confirmations, 2);
  assert.equal(item.system.count, 2);
  assert.equal(flags.size, 0);
  // A different source requires a recipient-side decision even when the GM is online.
  other._stats.duplicateSource = "Item.OtherRope";
  preferences.confirmItemStacking = false;
  users.activeGM = { active: true, isGM: true };
  const before = apiMoves;
  assert.equal(await move(), true);
  await delivery;
  assert.equal(apiMoves, before);
  assert.deepEqual(
    source.items.map((entry) => entry.id),
    [extra.id],
  );
  assert.equal(other.system.count, 5);
  assert.equal(credits, 2);
  assert.equal(flags.size, 0);

  users.activeGM = null;
  const bag = actor("second", sender);
  const a = makeItem(source, "first", 4);
  const b = makeItem(source, "another", 2);
  a.name = "Map";
  b.name = "Ingot";
  const send = () =>
    session.run(sender, () =>
      moveOwnedSelection(source, bag, [
        { _id: a.id, quantity: 1 },
        { _id: b.id, quantity: 2 },
      ]),
    );
  preferences.autoMergeStacks = false;
  preferences.enableGmLessTransfers = false;
  preferences.enableTransfers = false;
  assert.equal(await send(), false);
  preferences.enableTransfers = true;
  bag.owner = receiver;
  assert.equal(await send(), false);
  bag.owner = sender;
  flags.set(a.uuid + "pending", { sender: sender.id });
  assert.equal(await send(), false);
  flags.delete(a.uuid + "pending");
  b.system.containerId = "bag";
  assert.equal(await send(), false);
  delete b.system.containerId;
  const writes = t.mock.method(globalThis.foundry.documents, "modifyBatch");
  assert.deepEqual(await Promise.all([send(), send()]), [true, false]);
  assert.equal(writes.mock.callCount(), 1);
  assert.equal(a.system.count, 3);
  assert.equal(source.items.includes(b), false);
  assert.deepEqual(
    bag.items.map((i) => i.system.count),
    [1, 2],
  );
});
