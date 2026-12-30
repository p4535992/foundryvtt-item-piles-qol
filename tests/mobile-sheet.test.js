import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { dnd5e } from "../src/scripts/features/external-actor-viewer/integrations/dnd5e/index.js";
import { externalActorViewer, openMobileSheet } from "../src/scripts/features/external-actor-viewer/index.js";

test("the viewer omits manual chat posts only for its active character and restores the original menu on close", async (t) => {
  const dom = new JSDOM(
    '<section><header class="window-header"></header><article class="window-content"></article></section>',
  );
  t.after(() => dom.window.close());
  const { window } = dom;
  const hooks = new Map();
  const actor = {
    id: "hero",
    type: "character",
    isOwner: true,
    sheet: { rendered: true, element: window.document.querySelector("section") },
  };
  const mocks = {
    window,
    document: window.document,
    MutationObserver: window.MutationObserver,
    Hooks: {
      on(event, handler) {
        hooks.set(event, handler);
      },
    },
    game: {
      actors: new Map([[actor.id, actor]]),
      modules: new Map(),
      system: { id: "dnd5e" },
      itempiles: { API: { isValidItemPile: () => false } },
      settings: { get: () => true },
      i18n: { localize: (key) => key },
    },
  };
  for (const [k, v] of Object.entries(mocks)) {
    const previous = globalThis[k];
    globalThis[k] = v;
    t.after(() => {
      if (previous === undefined) delete globalThis[k];
      else globalThis[k] = previous;
    });
  }
  externalActorViewer.activate();
  const menu = (parent) => {
    const entries = [{ label: "DND5E.DisplayCard" }, { label: "DND5E.ContextMenuActionEquip" }];
    hooks.get("dnd5e.getItemContextOptions")({ parent }, entries);
    return entries.map((e) => e.label);
  };
  assert.equal(menu(actor).length, 2);
  assert.ok(await openMobileSheet(actor));
  assert.deepEqual(menu(actor), ["DND5E.ContextMenuActionEquip"]);
  assert.equal(menu({}).length, 2);
  hooks.get("closeApplicationV2")(actor.sheet);
  assert.equal(menu(actor).length, 2);
});

test("mobile D&D 5e names expand native descriptions while the image still uses the item", (t) => {
  const dom = new JSDOM(`<section class="item-row">
    <div class="item-name" data-action="use"><i class="item-image"></i><span class="name">Spell</span></div>
    <div class="item-controls"><button data-action="toggleExpand"></button><button data-action="prepare"></button></div>
  </section>`);
  t.after(() => dom.window.close());
  const root = dom.window.document.body;
  const events = [];
  root.addEventListener("click", dnd5e.onRowClick, true);
  root.addEventListener("click", (event) => events.push(event.target.closest("[data-action]").dataset.action));
  const name = root.querySelector(".name");
  name.click();
  name.click();
  root.querySelector(".item-image").click();
  root.querySelector("[data-action=prepare]").click();
  assert.deepEqual(events, ["toggleExpand", "toggleExpand", "use", "prepare"]);
  root.removeEventListener("click", dnd5e.onRowClick, true);
  name.click();
  assert.equal(events.at(-1), "use");
});
