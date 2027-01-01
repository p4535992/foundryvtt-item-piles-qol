import console from "node:console";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { setInterval, clearInterval, setTimeout, clearTimeout } from "node:timers";
import process from "node:process";
import { URL } from "node:url";
import { activeWorld, login, Problem } from "./foundry.mjs";

export function configure({
  port = 8787,
  origin = "http://127.0.0.1:8787",
  idleMinutes = 15,
  maxSessions = 6,
  instances,
}) {
  const local = new URL(origin);
  if (
    origin !== local.origin ||
    !(
      local.protocol === "https:" ||
      (local.protocol === "http:" && ["localhost", "127.0.0.1"].includes(local.hostname))
    ) ||
    ![port, idleMinutes, maxSessions].every((n) => Number.isSafeInteger(n) && n > 0) ||
    port > 65535 ||
    !Array.isArray(instances) ||
    !instances.length
  )
    throw new Error("Invalid webapp configuration");
  const servers = instances
    .filter((i) => !i.hidden)
    .map((instance, id) => {
      const url = new URL(instance.url);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash)
        throw new Error("Invalid Foundry URL");
      url.pathname = url.pathname.replace(/\/+$/, "") + "/";
      return { id, label: instance.label, url: url.href, world: instance.world };
    });
  return { port, origin, secure: local.protocol === "https:", idle: idleMinutes * 60000, maxSessions, servers };
}

const files = new Map([
  ["/", "index.html"],
  ["/tabletop.js", "tabletop.js"],
  ["/desk.js", "desk.js"],
  ["/qol.js", "qol.js"],
  ["/services.js", "services.js"],
  ["/qol.css", "qol.css"],
  ["/desk.css", "desk.css"],
  ["/app.js", "app.js"],
  ["/style.css", "style.css"],
  ["/mark.svg", "mark.svg"],
]);
const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
};
const tabletop = new Set(["scene","npcs","npcSheet","heroSheet","marketList","offer","dice","move","combat","deploy"]);
const writes = new Set(["move","combat","deploy"]);
const actions = new Set([...tabletop, "qol", "login", "logout", "catalog", "quote", "confirm", "sheet", "grant", "search"]);
const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id);

async function jsonBody(req) {
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new Problem("request", 413);
    parts.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(parts).toString());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    /* Reject malformed JSON below. */
  }
  throw new Problem("request", 400);
}

function selection({ shop, actor, direction = "buy", item, quantity }, quote) {
  if (
    ![shop, actor].every((id) => validId(id) || (!quote && id == null)) ||
    !["buy", "sell"].includes(direction) ||
    (quote && (!validId(item) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999))
  )
    throw new Problem("request", 400);
  return { shop, actor, direction, ...(quote && { item, quantity }) };
}

async function timed(promise, action) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Problem((writes.has(action)||["confirm","grant"].includes(action)) ? "uncertain" : "session", 504)), 90000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function createApp(config, adapters = {}) {
  const { origin, secure, idle, maxSessions, servers } = configure(config);
  const { cookiePath = "/", language = "it" } = config ?? {};
  if (!["/", "/companion/"].includes(cookiePath) || !["it", "en"].includes(language))
    throw new Error("Invalid cookie path or language");
  const sessions = new Map();
  const locks = new Set();
  const attempts = new Map();
  let browser,
    pending = 0,
    closing = false,
    worlds,
    expires = 0;
  const probe = adapters.probe ?? activeWorld;
  async function connect(instance, credentials) {
    if (adapters.connect) return adapters.connect(instance, credentials);
    if (!browser) {
      const { chromium } = await import("playwright");
      browser ??= chromium
        .launch({ headless: true, chromiumSandbox: true })
        .then((b) => {
          b.once("disconnected", () => {
            browser = undefined;
          });
          return b;
        })
        .catch((e) => {
          browser = undefined;
          throw e;
        });
    }
    return login(await browser, instance, credentials);
  }
  function cookie(id) {
    return (
      "qol_market=" +
      id +
      "; Path=" + cookiePath + "; HttpOnly; SameSite=Strict" +
      (secure ? "; Secure" : "") +
      (id ? "" : "; Max-Age=0")
    );
  }
  async function drop(id) {
    const session = sessions.get(id);
    sessions.delete(id);
    await session?.client.close().catch(() => {});
  }
  const timer = setInterval(() => {
    for (const [id, s] of sessions) if (!s.busy && s.until <= Date.now()) void drop(id);
    for (const [id, entry] of attempts) if (entry.until <= Date.now()) attempts.delete(id);
  }, 15000);
  timer.unref();

  async function signIn(body, req, res) {
    const { id, world, name, password, role = "player" } = body;
    if (!["player","gm"].includes(role)) throw new Problem("request", 400);
    const instance = Number.isInteger(id) && servers[id];
    if (
      !instance ||
      typeof world !== "string" ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 128 ||
      typeof password !== "string" ||
      password.length > 512
    )
      throw new Problem("request", 400);
    if (sessions.size + pending >= maxSessions) throw new Problem("full", 503);
    const key = req.socket.remoteAddress + ":" + id;
    let rate = attempts.get(key);
    if (!rate || rate.until <= Date.now()) {
      rate = { count: 0, until: Date.now() + 60000 };
      attempts.set(key, rate);
    }
    if (++rate.count > 10) throw new Problem("slow", 429);
    pending++;
    let client;
    try {
      if ((await probe(instance))?.world !== world) throw new Problem("world");
      client = await connect(instance, { world, name, password, role });
      const result = await timed(client.run({ action: "catalog", selection: { direction: "buy" } }), "catalog");
      if (res.destroyed || closing) throw new Problem("session", 401);
      const sid = randomUUID();
      res.setHeader("Set-Cookie", cookie(sid));
      const session = { client, role, instance: id, until: Date.now() + idle };
      if (role === "gm") result.nonce = session.nonce = randomUUID();
      sessions.set(sid, session);
      client = null;
      return role === "player" && adapters.library ? {...result,library:true} : result;
    } finally {
      pending--;
      await client?.close().catch(() => {});
    }
  }

  async function trade(session, action, body) {
    const run = (request) => timed(session.client.run(request), action);
    if (action === "catalog") {
      session.quote = null;
      return run({ action, selection: selection(body, false) });
    }
    const previous = session.quote;
    session.quote = null;
    if (action === "quote") {
      const pick = selection(body, true);
      const { quote, fingerprint } = await run({ action, selection: pick });
      const token = randomUUID();
      session.quote = { token, selection: pick, expected: fingerprint, until: Date.now() + 60000 };
      return { token, quote };
    }
    if (!previous || previous.token !== body.token || previous.until <= Date.now()) throw new Problem("changed");
    // Serialize web confirmations per instance. Never queue a stale confirmation.
    if (locks.has(session.instance)) throw new Problem("retry");
    locks.add(session.instance);
    try {
      return await run({
        action: "confirm",
        selection: previous.selection,
        expected: previous.expected,
        interactionId: previous.token,
      });
    } catch (error) {
      if (error instanceof Problem) throw error;
      throw new Problem("uncertain", 502);
    } finally {
      locks.delete(session.instance);
    }
  }

  async function handle(req, res) {
    const path = req.method === "GET" ? req.url.split("?", 1)[0] : req.url;
    const reply = (type, data, status = 200) => {
      res.writeHead(status, { "Content-Type": type });
      res.end(data);
    };
    const json = (data) => reply("application/json; charset=utf-8", JSON.stringify(data));
    if (req.method === "GET" && files.has(path)) {
      const file = files.get(path);
      const asset = await readFile(new URL("public/" + file, import.meta.url));
      if (file === "index.html") {
        res.setHeader("Content-Language", language);
        return reply(types.html, asset.toString("utf8").replace(/\{\{([^{}|]*)\|([^{}|]*)\}\}/g,
          (_, it, en) => language === "en" ? en : it));
      }
      return reply(types[file.split(".").pop()], asset);
    }
    if (req.method === "GET" && path === "/api/worlds") {
      if (Date.now() >= expires) {
        worlds = Promise.all(servers.map(probe));
        expires = Date.now() + 10000;
      }
      return json((await worlds).filter(Boolean));
    }
    const sid = req.headers.cookie?.match(/(?:^|;\s*)qol_market=([a-f0-9-]{36})(?:;|$)/)?.[1];
    let session = sessions.get(sid);
    if (session && !session.busy && session.until <= Date.now()) {
      await drop(sid);
      session = null;
    }
    if (req.method === "GET" && session && /^\/image\/[a-f0-9]{64}$/.test(path)) {
      const { type, data } = await session.client.image(path.slice(7));
      return reply(type, data);
    }
    const action = path.slice(5);
    if (req.method !== "POST" || !path.startsWith("/api/") || !actions.has(action)) throw new Problem("request", 404);
    if (req.headers.origin !== origin || req.headers["content-type"]?.split(";")[0] !== "application/json")
      throw new Problem("origin", 403);
    const body = await jsonBody(req);
    if (session?.busy) throw new Problem("retry");
    if (action === "login") {
      if (session) throw new Problem("busy");
      return json(await signIn(body, req, res));
    }
    if (action === "logout") {
      res.setHeader("Set-Cookie", cookie(""));
      await drop(sid);
      return json({ ok: true });
    }
    if (!session && action === "catalog" && body.resume === true) return json(null);
    if (!session || sessions.get(sid) !== session) throw new Problem("session", 401);
    if (action === "search") {
      if (session.role !== "player" || !adapters.library) throw new Problem("request", 404);
      const { query, category = "" } = body;
      if (typeof query !== "string" || query.length > 96 ||
          typeof category !== "string" || category.length > 60) throw new Problem("request", 400);
      const now = Date.now();
      if (!session.search || now >= session.search.until) session.search = { until: now + 10000, left: 40 };
      if (session.search.left-- <= 0) throw new Problem("slow", 429);
      // A lookup is read-only and must not cancel an outstanding quote or run browser actions.
      session.until = now + idle;
      return json(adapters.library.search(query, category));
    }
    if(action==="qol" && body.selection?.op==="inbox"){
      if(!session.inbox || session.inbox.expires<Date.now()){
        session.inbox={expires:Date.now()+1500,pending:Promise.resolve(session.client.incoming?.()).catch(()=>false)};
      }
      return json({incoming:Boolean(await session.inbox.pending)});
    }
    session.busy = true;
    try {
      if (action==="qol") {
        const input=body.selection;
        if(!input || !["open","poll","back","close","field","select","click","offer","visit","scroll"].includes(input.op))
          throw new Problem("request",400);
        if(session.role==="gm" && (!session.nonce || session.nonce!==body.nonce))throw new Problem("changed");
        if(input.merchant && session.role!=="gm")throw new Problem("request",403);
        if(!["open","close"].includes(input.op) && !validId(input.key))throw new Problem("request",400);
        if(["field","select","click","offer","visit","scroll"].includes(input.op) && !validId(input.id))throw new Problem("request",400);
        const edit=["click","offer","visit"].includes(input.op);
        if(edit && locks.has(session.instance))throw new Problem("retry");
        if(edit)locks.add(session.instance);
        try {
          const result=await timed(session.client.run({action,selection:input}),edit?"confirm":action);
          return json(result);
        } finally { if(edit)locks.delete(session.instance); }
      }
      if (tabletop.has(action)) {
        const gm=session.role==="gm";
        if (!gm && action!=="scene") throw new Problem("request",403);
        if (gm && action!=="scene" && (!session.nonce || session.nonce!==body.nonce))
          throw new Problem("changed");
        const edit=writes.has(action);
        if (edit) {
          if (locks.has(session.instance)) throw new Problem("retry");
          locks.add(session.instance);
          session.nonce=null;
        }
        try {
          const result=await timed(session.client.run({action,selection:body.selection??{}}),action);
          if (edit) result.nonce=session.nonce=randomUUID();
          return json(result);
        } finally {
          if (edit) locks.delete(session.instance);
        }
      }
      if (session.role === "gm") {
        if (action !== "catalog" && action !== "grant") throw new Problem("request", 403);
        const {player,actor,material,amount,nonce,currency,offer,mode} = body;
        const request = {action};
        if (action === "grant") {
          if (!session.nonce || session.nonce !== nonce) throw new Problem("changed");
          if ((offer !== undefined || mode !== undefined) &&
              (!validId(offer) || !["buy","give"].includes(mode) || material !== null || currency !== undefined))
            throw new Problem("request", 400);
          if (!validId(player) || !validId(actor) || (material !== null && !validId(material)) ||
              !Number.isSafeInteger(amount) || amount < 1 || amount > 10000) throw new Problem("request", 400);
          if (locks.has(session.instance)) throw new Problem("retry");
          session.nonce = null;
          locks.add(session.instance);
          request.selection = {player,actor,material,amount};
          if (offer !== undefined) Object.assign(request.selection,{offer,mode});
          if (currency!==undefined) request.selection.currency=currency;
          request.interactionId = nonce;
        }
        try {
          const data = await timed(session.client.run(request), action);
          data.nonce = session.nonce = randomUUID();
          return json(data);
        } finally {
          if (action === "grant") locks.delete(session.instance);
        }
      }
      if (action === "grant") throw new Problem("request", 403);
      if (action === "sheet") {
        if (!validId(body.actor)) throw new Problem("request", 400);
        if (body.control != null && !validId(body.control)) throw new Problem("request", 400);
        const image = await timed(
          session.client.run({ action, selection: { actor: body.actor, control: body.control } }),
          action,
        );
        return Buffer.isBuffer(image) ? reply("image/png", image) : json(image);
      }
      const result = await trade(session, action, body);
      json(action === "catalog" && adapters.library ? { ...result, library: true } : result);
    } catch (error) {
      if (
        !(error instanceof Problem) ||
        error.status === 401 ||
        error.status === 504 ||
        ["disabled", "modules"].includes(error.message)
      ) {
        await drop(sid);
        res.setHeader("Set-Cookie", cookie(""));
        if (!(error instanceof Problem)) throw new Problem("session", 401);
      }
      throw error;
    } finally {
      session.busy = false;
      if(action!=="qol" || body.selection?.op!=="poll")session.until = Date.now() + idle;
    }
  }
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    handle(req, res).catch((error) => {
      if (res.destroyed || res.headersSent) return;
      const known = error instanceof Problem;
      res.writeHead(known ? error.status : 502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: known ? error.message : "connection" }));
    });
  });
  return {
    server,
    async close() {
      closing = true;
      clearInterval(timer);
      const stopped = new Promise((resolve) => server.close(resolve));
      await Promise.all([...sessions.keys()].map(drop));
      await (await browser)?.close();
      await stopped;
    },
  };
}

if (import.meta.main) {
  const contents = await readFile(process.argv[2] ?? new URL("config.json", import.meta.url), "utf8").catch((error) => {
    if (process.argv[2] || error.code !== "ENOENT") throw error;
    console.log("Using config.example.json for local testing.");
    return readFile(new URL("config.example.json", import.meta.url), "utf8");
  });
  const config = JSON.parse(contents);
  const app = createApp(config);
  app.server.listen(config.port ?? 8787, "127.0.0.1", () =>
    console.log("Item Piles Companion · " + (config.origin ?? "http://127.0.0.1:8787")),
  );
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => app.close());
}
