import fs from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "./config.ts";
import { decodeZip } from "./zip.ts";

const directory = "item-piles-companion";
export const COMPANION_ARCHIVE = directory + ".zip";

// Keep the runtime independent from the operator's config, local sessions, tests and installed dependencies.
const runtime = [
  "config.example.json",
  "encounter-builder.mjs",
  "external-scene.mjs",
  "foundry.mjs",
  "market.mjs",
  "package.json",
  "package-lock.json",
  "public/app.js",
  "public/desk.css",
  "public/desk.js",
  "public/qol.css",
  "public/qol.js",
  "public/services.js",
  "qol-window.mjs",
  "public/index.html",
  "public/mark.svg",
  "public/style.css",
  "public/tabletop.js",
  "rewards.mjs",
  "README.md",
  "server.mjs",
  "setup.mjs",
  "sheet.mjs",
];

/** Build the standalone web app from the same checkout as the release tooling. */
export function companionFiles(version: string, repositoryUrl: string) {
  const root = path.join(PROJECT_ROOT, "webapp");
  for (const folder of [root, path.join(root, "public")]) {
    if (!fs.lstatSync(folder).isDirectory()) throw new Error("Expected a regular directory: " + folder);
  }
  const files = new Map<string, Buffer>();
  for (const name of [...runtime, "LICENSE"]) {
    const filename = path.join(name === "LICENSE" ? PROJECT_ROOT : root, name);
    if (!fs.lstatSync(filename).isFile()) throw new Error("Expected a regular file: " + filename);
    let bytes = fs.readFileSync(filename);
    if (!bytes.length) throw new Error("Empty Companion file: " + name);
    if (name === "package.json" || name === "package-lock.json") {
      const data = JSON.parse(bytes.toString("utf8"));
      data.version = version;
      if (name === "package.json") data.scripts = { prestart: data.scripts.prestart, start: data.scripts.start };
      else data.packages[""].version = version;
      bytes = Buffer.from(JSON.stringify(data, null, 2) + "\n");
    } else if (name === "README.md") {
      const base = repositoryUrl + "/blob/" + encodeURIComponent(version) + "/";
      bytes = Buffer.from(bytes.toString("utf8").replaceAll("](../wiki/", "](" + base + "wiki/"));
    }
    files.set(directory + "/" + name, bytes);
  }
  return files;
}

/** Reject missing, extra, stale or edited Companion files before publishing a draft. */
export function verifyCompanion(filename: string, version: string, repositoryUrl: string) {
  const stat = fs.lstatSync(filename);
  const limit = 16 * 1024 * 1024;
  if (!stat.isFile() || stat.size > limit) throw new Error("Invalid Companion archive: " + filename);
  const actual = decodeZip(fs.readFileSync(filename), { maxUncompressedBytes: limit });
  const expected = companionFiles(version, repositoryUrl);
  if (actual.size !== expected.size) throw new Error("Unexpected Companion archive contents.");
  for (const [name, bytes] of expected) {
    if (!actual.get(name)?.equals(bytes)) throw new Error("Companion release mismatch: " + name);
  }
}
