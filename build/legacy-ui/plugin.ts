import path from "node:path";
import { createHash } from "node:crypto";
import { build } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { sveltePreprocess } from "svelte-preprocess";
import type { Plugin } from "../build.ts";

/** Compile the pile window components with the Svelte 4 runtime used by Item Piles. */
export function legacyWindows(projectRoot: string): Plugin {
  const entry = "virtual:pile-windows";
  const features = path.join(projectRoot, "src/scripts/features");
  const watched = new Set<string>();
  const stylesheets = new Map<string, string>();
  return {
    name: "item-pile-legacy-windows",
    resolveId(id) {
      if (id === entry || stylesheets.has(id)) return "\0" + id;
    },
    async load(id) {
      if (id.startsWith("\0") && stylesheets.has(id.slice(1))) return stylesheets.get(id.slice(1));
      if (id !== "\0" + entry) return;
      const bundle = await build({
        root: import.meta.dirname,
        configFile: false,
        publicDir: false,
        logLevel: "error",
        css: { preprocessorOptions: { scss: { api: "modern" } } },
        resolve: {
          alias: {
            "~": path.join(features, "auctioneer"),
            "#runtime": "@typhonjs-fvtt/runtime",
          },
          dedupe: ["svelte", "@typhonjs-fvtt/runtime"],
        },
        plugins: [
          svelte({ configFile: false, preprocess: sveltePreprocess() }),
          {
            name: "watch-pile-windows",
            generateBundle: (_options, files) => {
              for (const file of Object.values(files)) {
                if (file.type !== "chunk") continue;
                for (const source of Object.keys(file.modules)) {
                  if (path.isAbsolute(source) && !source.includes("node_modules")) {
                    const filename = path.resolve(source.split("?")[0]);
                    watched.add(filename);
                    this.addWatchFile(filename);
                  }
                }
              }
            },
          },
        ],
        build: {
          write: false,
          minify: false,
          target: "es2022",
          lib: { entry: path.join(features, "windows.js"), formats: ["es"], fileName: "pile-windows" },
          rollupOptions: { external: ["moment"], output: { inlineDynamicImports: true } },
        },
      });
      const result = Array.isArray(bundle) ? bundle[0] : bundle;
      if (!("output" in result)) throw new Error("Missing legacy window bundle.");
      const script = result.output.find((file) => file.type === "chunk");
      const style = result.output.find((file) => file.type === "asset" && file.fileName.endsWith(".css"));
      if (!script || !style || style.type !== "asset") throw new Error("Missing legacy window script or stylesheet.");
      const stylesheet = String(style.source);
      const styleId = entry + "-" + createHash("sha256").update(stylesheet).digest("hex").slice(0, 12) + ".css";
      stylesheets.clear();
      stylesheets.set(styleId, stylesheet);
      return `import ${JSON.stringify(styleId)};\n${script.code}`;
    },
    handleHotUpdate({ file, server }) {
      if (!watched.has(path.resolve(file))) return;
      const windowModule = server.moduleGraph.getModuleById("\0" + entry);
      if (windowModule) server.moduleGraph.invalidateModule(windowModule);
      server.ws.send({ type: "full-reload" });
      return [];
    },
  };
}
