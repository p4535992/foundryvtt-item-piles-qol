import { registerStation } from "../common/station-access.js";
import { applyShortcuts, key, label, registerSettings, settingsChanged } from "./settings.ts";
import { providers, type } from "./integrations/registry.ts";
import { registerLinks } from "./links.js";

export const workbench = {
  registerSettings,
  activate(host) {
    const show = async (...args) => (await import("./ui/window.js")).open(...args);
    if (!registerStation(host, type, label, show)) return;
    registerLinks();
    applyShortcuts();
    Hooks.on(settingsChanged, applyShortcuts);
    // Foundry v14 only renders the icon and label in the detached menu. Keep the native action intact.
    Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
      if (app.document?.documentName !== "Actor") return;
      for (const p of providers) {
        if (!p.headerAction || !game.modules.get(p.id)?.active) continue;
        const control = controls.find((c) => c.action === p.headerAction);
        if (typeof control?.icon === "string") control.icon += " workbench-" + p.id;
      }
    });
    for (const p of providers)
      if (p.readyHook)
        Hooks.on(p.readyHook, () => {
          Hooks.callAll(settingsChanged);
        });
    return host.API.registerItemPileType(type, label("title"), {
      workbenchNote: { type: String, title: key("note"), label: key("noteHint"), value: "" },
    });
  },
};
