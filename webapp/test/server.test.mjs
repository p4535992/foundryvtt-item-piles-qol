/* global fetch */
import assert from "node:assert/strict";
import test from "node:test";
import { configure, createApp } from "../server.mjs";

const origin = "https://market.example";
const config = {
  origin,
  instances: [
    { label: "North", url: "http://localhost:30000/vtt" },
    { url: "http://localhost:30001", hidden: true },
  ],
};
const credentials = { id: 0, world: "north", name: "Robin", password: "example" };
const pick = { actor: "abc", shop: "def", direction: "sell", item: "tea", quantity: 2 };

async function fixture(t, library) {
  const calls = [];
  let closed = 0;
  const app = createApp(config, {
    library,
    probe: async (instance) => ({ id: instance.id, world: "north" }),
    connect: async () => ({
      async run(request) {
        calls.push(request);
        if (request.action === "quote") return { quote: { price: "10gp" }, fingerprint: "server-only" };
        if (request.action === "confirm") return { ok: true };
        return { items: [] };
      },
      async close() {
        closed++;
      },
    }),
  });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.server.address().port;
  async function post(action, data = {}, cookie = "", from = origin) {
    const res = await fetch(base + "/api/" + action, {
      method: "POST",
      headers: { origin: from, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return {
      status: res.status,
      data: await res.json(),
      cookie: res.headers.get("set-cookie")?.split(";")[0],
      headers: res.headers,
    };
  }
  return { calls, post, base, closed: () => closed };
}

test("only configured active instances are offered and the HTTP origin is checked", async (t) => {
  const { base, post, calls } = await fixture(t);
  assert.equal(configure(config).servers[0].url, "http://localhost:30000/vtt/");
  assert.throws(() => configure({ ...config, origin: "http://market.example" }));
  assert.deepEqual(await (await fetch(base + "/api/worlds")).json(), [{ id: 0, world: "north" }]);
  assert.equal((await fetch(base + "/config.json")).status, 404);
  assert.equal((await post("login", credentials, "", "https://elsewhere.example")).status, 403);
  assert.equal((await post("login", { ...credentials, id: 1 })).status, 400);
  assert.equal((await post("login", { ...credentials, world: "replaced" })).status, 409);
  assert.equal((await post("catalog")).status, 401);
  assert.equal((await post("catalog", { resume: true })).data, null);
  assert.equal(calls.length, 0);
});

test("a single-use quote stays bound to its session, server-selected documents and quantity", async (t) => {
  const { post, calls, closed } = await fixture(t);
  const session = await post("login", credentials);
  const other = await post("login", { ...credentials, name: "Marion" });
  assert.match(session.headers.get("set-cookie"), /HttpOnly; SameSite=Strict; Secure/);
  const { cookie } = session;
  assert.equal((await post("quote", { ...pick, quantity: 1.5 }, cookie)).status, 400);
  const { data } = await post("quote", { ...pick, expected: "fake" }, cookie);
  assert.deepEqual(Object.keys(data).sort(), ["quote", "token"]);
  assert.equal((await post("confirm", data, other.cookie)).status, 409);
  const confirm = { token: data.token, quantity: 100, shop: "elsewhere", expected: "forged" };
  const results = await Promise.all([post("confirm", confirm, cookie), post("confirm", confirm, cookie)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual(
    calls.filter((r) => r.action === "confirm"),
    [{ action: "confirm", selection: pick, expected: "server-only", interactionId: data.token }],
  );
  await post("logout", {}, cookie);
  assert.equal(closed(), 1);
  assert.equal((await post("catalog", {}, cookie)).status, 401);
  assert.equal((await post("catalog", {}, other.cookie)).status, 200);
});

test("search needs a live session, same origin and bounded input and leaves trades alone", async (t) => {
  const { calls, post } = await fixture(t, { search: (query) => ({ total: 1, items: [{ name: query }] }) });
  const body = { query: "Shield" };
  assert.equal((await post("search", body)).status, 401);
  const login = await post("login", credentials);
  assert.equal(login.data.library, true);
  assert.equal((await post("search", body, login.cookie, "https://other.invalid")).status, 403);
  assert.equal((await post("search", { query: "x".repeat(97) }, login.cookie)).status, 400);
  assert.equal((await post("search", { query: [] }, login.cookie)).status, 400);
  const quote = await post("quote", pick, login.cookie);
  const results = await post("search", body, login.cookie);
  assert.equal(results.data.items[0].name, "Shield");
  assert.equal((await post("confirm", { token: quote.data.token }, login.cookie)).status, 200);
  assert.deepEqual(calls.map((entry) => entry.action), ["catalog", "quote", "confirm"]);
  await post("logout", {}, login.cookie);
  assert.equal((await post("search", body, login.cookie)).status, 401);
});
