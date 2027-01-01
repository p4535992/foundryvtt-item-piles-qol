import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { buildLibrary } from "../library.mjs";
import { activeWorld } from "../foundry.mjs";

test("the player index decodes sources, ranks names and excludes GM or unknown categories", () => {
  const x = [
    { c: 1, n: "Shield monster", s: 0 }, { c: 13, n: "Shield adventure", s: 0 },
    { c: 999, n: "Shield unknown", s: 0 }, { c: 4, n: "Mirror Shield", s: "DMG" },
    { c: 2, n: "Shield", s: 0, p: 275 }, { c: 2, n: "Shield", s: 0, p: 275 },
    { c: 4, n: "Shield of Été", s: 1 },
  ];
  for (let i = 0; i < 40; ++i) x.push({ c: 7, n: "Test feat " + i, s: 0 });
  const lib = buildLibrary({ x, m: { s: { PHB: 0, TCE: 1 } } });
  assert.equal(lib.size, 43);
  const hits = lib.search("SHIELD");
  assert.equal(hits.total, 3);
  assert.deepEqual(hits.items[0], { name: "Shield", source: "PHB", category: "Incantesimi", page: 275 });
  assert.equal(lib.search("shield phb").total, 1);
  assert.equal(lib.search("ete", "Oggetti").items[0].source, "TCE");
  assert.equal(lib.search("mirror", "Incantesimi").total, 0);
  assert.equal(lib.search("test").items.length, 24);
  assert.equal(lib.search("**").total, 0);
});

test("each of three prefixed Foundry URLs follows its active world", async (t) => {
  const worlds = new Map([["01", "north"], ["02", "south"], ["03", "east"]]);
  const server = createServer((req, res) => {
    const id = /^\/foundry(0[123])\/api\/status$/.exec(req.url)?.[1];
    const world = worlds.get(id);
    res.end(JSON.stringify({ active: !!world, world, version: "14", system: "dnd5e", users: 1 }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const probe = async (id) => (await activeWorld({
    id, url: "http://127.0.0.1:" + server.address().port + "/foundry" + id + "/",
  }))?.world;
  const all = () => Promise.all(["01", "02", "03"].map(probe));
  assert.deepEqual(await all(), ["north", "south", "east"]);
  worlds.set("02", "new");
  worlds.delete("03");
  assert.deepEqual(await all(), ["north", "new", undefined]);
});
