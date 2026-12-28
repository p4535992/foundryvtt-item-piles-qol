import { registerStation } from "../common/station-access.js";
import { type } from "./integrations/registry.js";
import { key, label, registerSettings } from "./settings.js";

export const enchanter = {
  registerSettings,
  activate(host) {
    const show = async (...args) => (await import("./ui/window.js")).open(...args);
    if (!registerStation(host, type, label, show)) return;
    return host.API.registerItemPileType(type, label("title"), {
      enchanterNote: { type: String, title: key("note"), label: key("noteHint"), value: "" },
    });
  },
};
