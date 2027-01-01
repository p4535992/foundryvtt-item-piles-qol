// Separate listeners: only the Companion is reachable through the HTTPS proxy.
import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Buffer } from "node:buffer";
import process from "node:process";
import { createApp } from "./server.mjs";
import { loadLibrary } from "./library.mjs";

const types = new Map(Object.entries({
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".xml": "application/xml", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
}));
const site = "/srv/5etools";
const pages = "/srv/pages";
const hosts = new Set(["127.0.0.1:5175", "localhost:5175"]);
async function privateServer(foundryOrigin) {
  // Docker forwards connections to a loopback-published port from the bridge gateway.
  const allowed = new Set(["127.0.0.1"]);
  for (const line of (await readFile("/proc/net/route", "utf8")).split("\n")) {
    const [, dst, gw] = line.split(/\s+/);
    if (dst === "00000000" && /^[A-Fa-f0-9]{8}$/.test(gw))
      allowed.add([...Buffer.from(gw, "hex").reverse()].join("."));
  }
  async function serve(req, res) {
    const end = (code) => { res.writeHead(code); res.end(); };
    if (!hosts.has(req.headers.host) || !allowed.has(req.socket.remoteAddress)) return end(403);
    const path = decodeURIComponent(req.url.split("?")[0]);
    if (!path.startsWith("/") || path.includes("\\") || path.includes("\0") ||
        path.split("/").some((part) => part.startsWith("."))) return end(404);
    const extra = path.startsWith("/apps/");
    const root = extra ? pages : site;
    const relative = (extra ? path.slice(6) : path.slice(1)) + (path.endsWith("/") ? "index.html" : "");
    const type = types.get(extname(relative).toLowerCase());
    if (!type) return end(404);
    const origin = req.headers.origin;
    const local = "http://" + req.headers.host;
    if (origin && origin !== local) {
      // Only JSON assets can be read by the configured Foundry client.
      if (origin !== foundryOrigin || !/^\/(data|search)\/.+\.json$/.test(path)) return end(403);
      res.setHeader("Access-Control-Allow-Origin", foundryOrigin);
      res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
      res.setHeader("Access-Control-Allow-Private-Network", "true");
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") return end(204);
    if (req.method !== "GET" && req.method !== "HEAD") return end(405);
    const file = join(root, relative);
    if (await realpath(file) !== file || !file.startsWith(root + "/")) return end(404);
    const info = await stat(file);
    if (!info.isFile()) return end(404);
    res.writeHead(200, {
      "Content-Type": type, "Content-Length": info.size,
      "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer", "X-Frame-Options": "SAMEORIGIN",
    });
    if (req.method === "HEAD") return res.end();
    await pipeline(createReadStream(file), res);
  }
  return createServer((req, res) => serve(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }));
}

const origin = process.env.COMPANION_ORIGIN;
const foundry = new URL(process.env.FOUNDRY_ORIGIN);
if (foundry.protocol !== "https:" || !origin?.startsWith("https:") || origin === foundry.origin)
  throw new Error("Separate HTTPS origins are required");
const instances = ["01", "02", "03"].map((id) => {
  const prefix = process.env["FOUNDRY" + id + "_ROUTE_PREFIX"];
  if (!/^[\w-]{1,40}$/.test(prefix ?? "")) throw new Error("Invalid route");
  return { url: foundry.origin + "/" + prefix + "/", label: "Foundry " + id };
});
const library = await loadLibrary(site);
const app = createApp({
  origin, instances, maxSessions: Number(process.env.MAX_SESSIONS ?? 2),
}, { library });
const local = await privateServer(foundry.origin);
local.listen(5175, "0.0.0.0");
app.server.listen(8787, "0.0.0.0");
console.log("Companion ready:", instances.length, "instances,", library.size, "player references");
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
  local.close();
  void app.close();
});
