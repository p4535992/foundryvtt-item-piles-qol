import { registerStation } from "../common/station-access.js";
import { registerReservations } from "./coordination.js";
import { type } from "./integrations/registry.js";
import { key, label } from "./labels.js";
import { registerSettings } from "./settings.js";

export const enchanter = {
  registerSettings,
  activate(host) {
    const show = async (...args) => (await import("./ui/window.js")).open(...args);
    if (!registerStation(host, type, label, show)) return;
    registerReservations();
    return host.API.registerItemPileType(type, label("title"), {
      enchanterNote: { type: String, title: key("note"), label: key("noteHint"), value: "" },
    });
  },
};
