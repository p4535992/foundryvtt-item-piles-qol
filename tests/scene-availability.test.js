import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { allScenes, publishedFor } from "../src/scripts/features/common/publication.js";
import { editAvailability, published } from "../src/scripts/features/transfers/directory-availability.js";

test("the scene list survives global publication and GM checks use the visitor's viewed scene", async (t) => {
  const flags = { availableOnScenes: ["one"] };
  const actor = {
    id: "merchant",
    name: "Shop",
    getFlag: (_module, key) => flags[key],
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) flags[path.split(".").pop()] = value;
    },
  };
  const scenes = [
    { id: "one", name: "A & B" },
    { id: "two", name: "C" },
  ];
  const user = { isGM: true, viewedScene: "two" };
  globalThis.game = {
    user,
    scenes: Object.assign(scenes, {
      get: (id) => scenes.find((s) => s.id === id),
      has: (id) => scenes.some((s) => s.id === id),
    }),
    actors: new Map([[actor.id, actor]]),
    settings: { get: () => true },
    i18n: { format: (k) => k },
    itempiles: { API: { isValidItemPile: () => true, getActorFlagData: () => ({ type: "merchant" }) } },
  };
  const dom = new JSDOM("<form></form>");
  const form = dom.window.document.querySelector("form");
  globalThis.foundry = {
    utils: { escapeHTML: (s) => s.replaceAll("&", "&amp;") },
    applications: {
      api: {
        DialogV2: {
          prompt({ content, ok }) {
            form.innerHTML = content;
            const global = form.querySelector("[name=allScenes]");
            assert.equal(global.checked, allScenes(actor));
            assert.equal(form.querySelector("[value=one]").checked, true);
            assert.equal(form.querySelector("[value=two]").checked, false);
            global.checked = !global.checked;
            return ok.callback({}, { form });
          },
        },
      },
    },
  };
  t.after(() => {
    dom.window.close();
    delete globalThis.game;
    delete globalThis.foundry;
  });
  assert.equal(published(actor), false);
  assert.equal(publishedFor(actor, { viewedScene: "one" }), true);
  assert.equal(publishedFor(actor, { viewedScene: "missing" }), false);
  await editAvailability(actor);
  assert.equal(published(actor), true);
  assert.deepEqual(flags.availableOnScenes, ["one"]);
  await editAvailability(actor);
  assert.equal(published(actor), false);
  assert.equal(publishedFor(actor, { viewedScene: "one" }), true);
  assert.equal(publishedFor({ ...actor, isToken: true }, { viewedScene: "one" }), false);
  assert.deepEqual(flags.availableOnScenes, ["one"]);
});
