import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import process from "node:process";

// npm runs prestart in the package directory. Only bootstrap a fresh extraction.
if (Number(process.versions.node.split(".")[0]) < 24) throw new Error("Item Piles Companion requires Node.js 24+.");
if (!existsSync("node_modules")) {
  execFileSync(
    process.execPath,
    [process.env.npm_execpath, "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"],
    {
      stdio: "inherit",
    },
  );
}

// Playwright reuses its local cache and downloads the required headless browser only when missing.
execFileSync(
  process.execPath,
  ["node_modules/playwright/cli.js", "install", "--only-shell", "--no-remove", "chromium"],
  {
    stdio: "inherit",
  },
);
