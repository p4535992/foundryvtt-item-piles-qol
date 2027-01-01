import { createTradeWindow } from "./qol-window.mjs";
import { externalScene } from "./external-scene.mjs";
import { encounterBuilder } from "./encounter-builder.mjs";
import { rewards } from "./rewards.mjs";
/* global URL, fetch, AbortSignal */
import { createHash } from "node:crypto";
import { market } from "./market.mjs";
import { createSheetViewer } from "./sheet.mjs";

export class Problem extends Error {
  constructor(code, status = 409) {
    super(code);
    this.status = status;
  }
}

export async function activeWorld(instance) {
  try {
    const response = await fetch(new URL("api/status", instance.url), {
      redirect: "error",
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return;
    const { active, world, system, version, users } = await response.json();
    if (active && typeof world === "string" && world && (!instance.world || world === instance.world))
      return { id: instance.id, table: new URL("join", instance.url).pathname, label: instance.label || world, world, system, version, users };
  } catch {
    // An offline instance must not prevent other worlds from being listed.
  }
}

async function join(page, base, world, name, password, role) {
  const url = new URL("join", base);
  const target = new URL("game", base);
  const response = await page.goto(url.href, { waitUntil: "domcontentloaded" });
  if (!response?.ok() || page.url() !== url.href) throw new Problem("world");
  const form = page.locator('form[name="join"]');
  await form.waitFor({ timeout: 15000 });
  await page.waitForFunction(() => globalThis.game?.world?.id && globalThis.game.users != null, null, {
    timeout: 15000,
  });
  const info = await form.evaluate((form, {name, role}) => {
    const { game, location } = globalThis;
    const options = Array.from(form.elements.userId.options).filter((o) => o.value && o.label === name);
    const option = options[0];
    const user = game.users.get(option?.value);
    if (new URL(form.action).origin !== location.origin || options.length !== 1 || !(role === "gm" ? user?.role === 4 : [1, 2].includes(user?.role))) return;
    return { world: game.world.id, id: user.id, role, busy: option.disabled || user.active };
  }, {name, role});
  if (!info) throw new Problem("login", 403);
  if (info.world !== world) throw new Problem("world");
  if (info.busy) throw new Problem("busy");
  // These client preferences only exist in the disposable browser context.
  await page.evaluate(()=>{
    const low=globalThis.CONST?.CANVAS_PERFORMANCE_MODES?.LOW;
    if(Number.isInteger(low)) localStorage.setItem("core.performanceMode",String(low));
    localStorage.setItem("core.maxFPS","10");
    localStorage.setItem("core.mipmap","false");
  });
  await form.locator('select[name="userId"]').selectOption(info.id);
  if (page.url() !== url.href) throw new Problem("world");
  await form.locator('input[name="password"]').fill(password);
  await form.locator('button[name="join"]').click();
  try {
    await page.waitForURL(target.href, { waitUntil: "commit", timeout: 25000 });
  } catch {
    throw new Problem("login", 403);
  }
  await page.waitForFunction(() => globalThis.game?.ready && !!globalThis.game.user, null, { timeout: 150000 });
  const valid = await page.evaluate(({ world, id, role }) => {
    const { game, canvas } = globalThis;
    if (canvas?.app?.ticker) canvas.app.ticker.maxFPS = 2;
    return game.world.id === world && game.user.id === id && (role === "gm" ? game.user.role === 4 : [1, 2].includes(game.user.role));
  }, info);
  if (!valid) throw new Problem("session", 401);
  return info.id;
}

// Restrict the image endpoint to the local images in the current player's catalog.
function localImage(path, base) {
  if (!path || typeof path !== "string") return;
  try {
    const url = new URL(path, base);
    if (
      url.origin === base.origin &&
      url.pathname.startsWith(base.pathname) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      !/%(?:2f|5c|25)/i.test(url.pathname) &&
      /\.(?:webp|png|jpe?g|gif|avif|svg)$/i.test(url.pathname)
    )
      return url.href;
  } catch {
    return;
  }
}

export async function login(browser, instance, { world, name, password, role = "player" }) {
  const base = new URL(instance.url);
  const context = await browser.newContext({
    acceptDownloads: false,
    serviceWorkers: "block",
    viewport: { width: 1366, height: 768 },
  });
  try {
    // The three Foundry instances share an origin. Restrict HTTP and sockets to the chosen prefix.
    const socketBase = new URL(base);
    socketBase.protocol = base.protocol === "https:" ? "wss:" : "ws:";
    const allowed = (url, target) => url.origin === target.origin && url.pathname.startsWith(target.pathname)
      && !url.username && !url.password && !/%(?:2f|5c)/i.test(url.pathname);
    await context.route("**/*", (route) =>
      allowed(new URL(route.request().url()), base) ? route.continue() : route.abort(),
    );
    await context.routeWebSocket((url) => !allowed(url, socketBase), (socket) => socket.close());
    const page = await context.newPage();
    const user = await join(page, base, world, name, password, role);
    const images = new Map();
    const viewer = createSheetViewer(page);
    const tradeWindow = createTradeWindow(page,{world,user,role});
    function portraits(rows) {
      for (const row of rows) {
        const url = localImage(row.img, base);
        row.img = null;
        if (!url) continue;
        const key = createHash("sha256").update(url).digest("hex");
        images.set(key,url);
        row.img = "/image/" + key;
      }
    }
    async function gmPreview(result, input, validate) {
      try {
        const view = await viewer.preview(result.actor, input.selection.control, result.piece);
        const check = await page.evaluate(validate, input);
        if (check.actor !== result.actor || check.piece !== result.piece) throw new Problem("changed");
        return Buffer.isBuffer(view) ? {picture:view.toString("base64"),controls:[]} :
          {picture:view.image,controls:view.controls};
      } catch (error) {
        await viewer.close().catch(()=>{});
        throw error instanceof Problem ? error : new Problem("sheet",422);
      }
    }
    return {
      // A notification must not dismiss a sheet or extend the login timeout.
      async incoming() {
        return page.evaluate(({world,user,role})=>{
          const g=globalThis.game;
          if(!g?.ready || !g.socket?.connected || g.world.id!==world || g.user?.id!==user ||
             !(role==="gm"?g.user.role===4:[1,2].includes(g.user.role)))return false;
          return Object.values(ui.windows).some(a=>a.rendered && a.tradeId &&
            a.svelte?.applicationShell?.tradingUser && a.constructor.name==="TradeRequestDialog");
        },{world,user,role});
      },
      async run(request) {
        const args = { ...request, world, user };
        if (!["sheet","heroSheet","npcSheet"].includes(request.action) || !request.selection?.control) await viewer.close();
        if (request.action==="qol") {
          try {
            const result=await tradeWindow.run(request.selection);
            if(result.error)throw new Problem(result.error,result.error==="session"?401:409);
            return result;
          } catch(error) {
            if(error instanceof Problem)throw error;
            throw new Problem(["click","offer"].includes(request.selection.op)?"uncertain":"qol",422);
          }
        }
        const sceneRequest=["scene","dice","move","combat","npcSheet"].includes(request.action);
        if (sceneRequest || ["npcs","deploy"].includes(request.action)) {
          if (role!=="gm" && request.action!=="scene") throw new Problem("request",403);
          const input={...args,role};
          const update=["move","combat","deploy"].includes(request.action);
          try {
            const result=await page.evaluate(sceneRequest?externalScene:encounterBuilder,input);
            if (result.error) throw new Problem(result.error,result.error==="session"?401:409);
            if (request.action==="npcSheet") return gmPreview(result,input,externalScene);
            return result;
          } catch (e) {
            if(e instanceof Problem) throw e;
            throw new Problem(update?"uncertain":"scene",422);
          }
        }
        if (role === "gm") {
          const result = await page.evaluate(rewards, args);
          if (!result.error && request.action==="heroSheet") return gmPreview(result,args,rewards);
          if (result.players) {
            images.clear();
            portraits(result.players.flatMap(p=>[p,...p.inventory]));
          }
          if (result.rows) portraits(result.rows);
          if (result.offer) portraits([result]);
          if (result.error) throw new Problem(result.error, result.error === "session" ? 401 : 409);
          return result;
        }
        const result = await page.evaluate(market, args);
        if (result.error) throw new Problem(result.error, result.error === "session" ? 401 : 409);
        if (request.action === "sheet") {
          let image;
          try {
            image = await viewer.preview(request.selection.actor, request.selection.control);
          } catch {
            await viewer.close().catch(() => {});
            throw new Problem("sheet", 422);
          }
          // A permission change during rendering also revokes the pending preview.
          if (!(await page.evaluate(market, args)).ok) throw new Problem("changed");
          return image;
        }
        if (request.action === "catalog") {
          images.clear();
          portraits([...result.actors, ...result.shops, ...result.items, ...result.contents]);
        }
        return result;
      },
      async image(key) {
        const url = images.get(key);
        if (!url) throw new Problem("image", 404);
        const response = await context.request.get(url, { maxRedirects: 0, timeout: 6000 });
        try {
          const type = response.headers()["content-type"]?.split(";")[0];
          if (!response.ok() || !/^image\/(?:webp|png|jpeg|gif|avif|svg\+xml)$/.test(type))
            throw new Problem("image", 404);
          const data = await response.body();
          if (data.length > 4_000_000) throw new Problem("image", 404);
          return { type, data };
        } finally {
          await response.dispose();
        }
      },
      close: () => context.close(),
    };
  } catch (error) {
    await context.close();
    if (error instanceof Problem) throw error;
    throw new Problem("connection", 502);
  }
}
