import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { bankers } from "../src/scripts/features/bankers/module.js";
import { auctioneer } from "../src/scripts/features/auctioneer/module.js";
import { pileBuilder } from "../src/scripts/features/pile-builder/index.js";
import { editableActor } from "../src/scripts/features/common/documents.js";
import { directoryEnabled, serviceEnabled } from "../src/scripts/features/common/feature-settings.js";
import { serviceAllowed } from "../src/scripts/features/common/service-access.js";
import { updateTradeButton } from "../src/scripts/features/transfers/trade-button.js";
import { published } from "../src/scripts/features/transfers/directory-availability.js";
import { transitionService } from "../src/scripts/features/pile-windows/transition.js";

function fixture(t) {
  const settings = new Map(),
    values = new Map(),
    hooks = new Map(),
    notices = [];
  const host = {
    hooks: { PRE_RENDER_INTERFACE: "render", PILE: { PRE_RIGHT_CLICK_ITEM: "vault-menu" } },
    API: {
      isValidItemPile: () => true,
      getActorFlagData: (a) => a.getFlag("item-piles", "data"),
      registerItemPileType: () => assert.fail("Disabled types must not be registered"),
    },
  };
  const game = {
    user: { isGM: true },
    actors: new Map(),
    itempiles: host,
    settings: {
      register(scope, key, options) {
        assert.equal(scope, MODULE_ID);
        settings.set(key, options);
      },
      get(scope, key) {
        assert.equal(scope, MODULE_ID);
        return values.get(key) ?? settings.get(key)?.default;
      },
    },
    i18n: { localize: (k) => k, format: (k) => k },
  };
  const install = {
    game,
    CONFIG: { queries: {} },
    Hooks: {
      on: (name, fn) => {
        if (!hooks.has(name)) hooks.set(name, []);
        hooks.get(name).push(fn);
      },
    },
    ui: { notifications: { warn: (message) => notices.push(message) } },
  };
  for (const [k, v] of Object.entries(install)) {
    const old = globalThis[k];
    globalThis[k] = v;
    t.after(() => {
      if (old === undefined) delete globalThis[k];
      else globalThis[k] = old;
    });
  }
  function actor(id) {
    const doc = {
      documentName: "Actor",
      id,
      isOwner: true,
      getFlag: (scope, key) =>
        scope === MODULE_ID && key === "availableOnAllScenes" ? true : { type: id, enabled: true },
    };
    game.actors.set(id, doc);
    return doc;
  }
  return { settings, values, hooks, notices, host, actor };
}

test("disabled financial services skip type, vault and archive setup, keep official types independent and refuse conversion", async (t) => {
  const { settings, values, hooks, notices, host, actor } = fixture(t);
  for (const [feature, key] of [
    [bankers, "enableBankers"],
    [auctioneer, "enableAuctioneer"],
  ]) {
    feature.registerSettings();
    const spec = settings.get(key);
    assert.deepEqual([spec.scope, spec.type, spec.default, spec.requiresReload], ["world", Boolean, true, true]);
    values.set(key, false);
    await feature.activate(host);
  }
  assert.deepEqual(globalThis.CONFIG.queries, {});
  assert.equal(hooks.has("vault-menu"), false);
  for (const kind of ["banker", "auctioneer"]) {
    const type = kind + "-qol",
      doc = actor(type);
    assert.equal(
      hooks.get("render").some((fn) => fn(doc) === false),
      true,
    );
    assert.equal(serviceAllowed(doc, type), false);
    assert.equal(published(doc), false);
    assert.equal(published(actor(kind)), true);
    assert.equal(await transitionService(kind, true), false);
    assert.equal(
      hooks.get("render").every((fn) => fn(actor(kind)) === undefined),
      true,
    );
  }
  assert.equal(notices.length, 4);
  values.set("enableBankers", true);
  assert.equal(serviceEnabled("banker-qol"), true);
  assert.equal(serviceEnabled("auctioneer-qol"), false);
  assert.equal(serviceEnabled("vault"), true);
});

test("disabling the directory restores Item Piles controls and leaves inventory transfers on", (t) => {
  const { values } = fixture(t);
  const dom = new JSDOM(
    '<div id="players-active"><div class="players-list"><button class="item-piles-player-list-trade-button"></button></div></div>',
  );
  globalThis.document = dom.window.document;
  t.after(() => {
    dom.window.close();
    delete globalThis.document;
  });
  const list = globalThis.document.querySelector(".players-list");
  values.set("enableTransfers", true);
  values.set("hideStandardTradeButton", true);
  for (const active of [true, false, true]) {
    values.set("enableTradeDirectory", active);
    updateTradeButton(null, globalThis.document);
    assert.equal(list.children.length, active ? 2 : 1);
    assert.equal(list.classList.contains(MODULE_ID + "-hide-native-trade"), active);
    assert.equal(values.get("enableTransfers"), true);
  }
  values.set("enableTransfers", false);
  assert.equal(directoryEnabled(), false);
});

test("pile preparation can be hidden without disabling the Closing Time actor checks", (t) => {
  const { actor, values, hooks } = fixture(t);
  const merchant = actor("merchant");
  pileBuilder.registerSettings();
  pileBuilder.activate();
  const controls = () => {
    const result = [];
    hooks.get("getHeaderControlsApplicationV2")[0]({ document: merchant }, result);
    return result;
  };
  assert.equal(controls().length, 1);
  values.set("enablePileBuilder", false);
  assert.equal(controls().length, 0);
  assert.equal(editableActor(merchant), true);
});
