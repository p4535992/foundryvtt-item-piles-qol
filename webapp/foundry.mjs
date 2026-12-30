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
      return { id: instance.id, label: instance.label || world, world, system, version, users };
  } catch {
    // An offline instance must not prevent other worlds from being listed.
  }
}

async function join(page, base, world, name, password) {
  const url = new URL("join", base);
  const target = new URL("game", base);
  const response = await page.goto(url.href, { waitUntil: "domcontentloaded" });
  if (!response?.ok() || page.url() !== url.href) throw new Problem("world");
  const form = page.locator('form[name="join"]');
  await form.waitFor({ timeout: 15000 });
  await page.waitForFunction(() => globalThis.game?.world?.id && globalThis.game.users != null, null, {
    timeout: 15000,
  });
  const info = await form.evaluate((form, name) => {
    const { game, location } = globalThis;
    const options = Array.from(form.elements.userId.options).filter((o) => o.value && o.label === name);
    const option = options[0];
    const user = game.users.get(option?.value);
    if (new URL(form.action).origin !== location.origin || options.length !== 1 || ![1, 2].includes(user?.role)) return;
    return { world: game.world.id, id: user.id, busy: option.disabled || user.active };
  }, name);
  if (!info) throw new Problem("login", 403);
  if (info.world !== world) throw new Problem("world");
  if (info.busy) throw new Problem("busy");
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
  const valid = await page.evaluate(({ world, id }) => {
    const { game, canvas } = globalThis;
    if (canvas?.app?.ticker) canvas.app.ticker.maxFPS = 4;
    return game.world.id === world && game.user.id === id && [1, 2].includes(game.user.role);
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

export async function login(browser, instance, { world, name, password }) {
  const base = new URL(instance.url);
  const context = await browser.newContext({
    acceptDownloads: false,
    serviceWorkers: "block",
    viewport: { width: 1366, height: 768 },
  });
  try {
    await context.route("**/*", (route) => {
      const req = route.request();
      if (req.isNavigationRequest() && new URL(req.url()).origin !== base.origin) return route.abort();
      return route.continue();
    });
    const page = await context.newPage();
    const user = await join(page, base, world, name, password);
    const images = new Map();
    const viewer = createSheetViewer(page);
    return {
      async run(request) {
        const args = { ...request, world, user };
        if (request.action !== "sheet") await viewer.close();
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
          for (const row of [...result.actors, ...result.shops, ...result.items, ...result.contents]) {
            const url = localImage(row.img, base);
            row.img = null;
            if (!url) continue;
            const key = createHash("sha256").update(url).digest("hex");
            images.set(key, url);
            row.img = "/image/" + key;
          }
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
