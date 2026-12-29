import { registerStation } from "../common/station-access.js";
import { registerGroupStorage } from "../common/group-storage.js";
import { registerReservations, discover } from "./storage.js";
import { type } from "./integrations/registry.js";
import { key, label } from "./labels.js";
import { registerSettings } from "./settings.js";

export const quartermaster = {
  registerSettings,
  activate(host) {
    const show = async (...args) => (await import("./ui/window.js")).open(...args);
    if (!registerStation(host, type, label, show)) return;
    registerReservations();
    registerGroupStorage(discover);
    return host.API.registerItemPileType(type, label("title"), {
      quartermasterNote: { type: String, title: key("note"), label: key("noteHint"), value: "" },
    });
  },
};
