import { registerServiceWindow } from "../common/feature-settings.js";
import { serviceAllowed, trackOpening } from "../common/service-access.js";
import { reportError } from "../../logger.ts";
import { applyShortcuts, key, label, registerSettings, settingsChanged } from "./settings.ts";
import { providers, type } from "./integrations/registry.ts";
import { registerLinks } from "./links.js";

export const workbench = {
  registerSettings,
  activate(host) {
    let clicked;
    function render(doc, inspectingTarget) {
      const station = doc.actor ?? doc;
      const token = clicked?.actor === station ? clicked : station.token;
      if (serviceAllowed(station, type)) {
        const source = inspectingTarget?.actor ?? inspectingTarget;
        void trackOpening(
          import("./ui/window.js").then(({ open }) => open(station, source || game.user.character, token)),
        ).catch((error) => reportError(label("title"), error));
      }
      return false;
    }
    if (!registerServiceWindow(host, type, render)) return;
    registerLinks();
    // The host passes only the actor to preRenderInterface, including for linked tokens.
    if (host.hooks.PILE?.PRE_CLICK)
      Hooks.on(host.hooks.PILE.PRE_CLICK, (doc) => {
        if (doc?.documentName !== "Token" || doc.actor?.getFlag("item-piles", "data")?.type !== type) return;
        clicked = doc;
        queueMicrotask(() => {
          if (clicked === doc) clicked = undefined;
        });
      });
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
