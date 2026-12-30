import { registerSwitch } from "../common/feature-settings.js";
import { registerStation } from "../common/station-access.js";
import { registerGMRequest } from "../common/gm-requests.js";
import { type, label, key, handler, receive } from "./service.js";

export const composter = {
  registerSettings() {
    registerSwitch("enableComposter", { requiresReload: true });
  },
  activate(host) {
    const show = async (...args) => (await import("./ui/window.js")).open(...args);
    if (!registerStation(host, type, label, show)) return;
    registerGMRequest(handler, receive);
    return host.API.registerItemPileType(type, label("title"), {
      composterRate: { type: Number, title: key("rate"), label: key("rateHint"), value: 100 },
    });
  },
};
