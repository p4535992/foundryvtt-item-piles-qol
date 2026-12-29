import { registerSwitch } from "../common/feature-settings.js";
import { registerStation } from "../common/station-access.js";
import { registerGMRequest } from "../common/gm-requests.js";
import { type, key, label, handler, receive, approvalSetting, settingsChanged } from "./service.js";

export const appraiser = {
  registerSettings() {
    registerSwitch("enableAppraiser", { requiresReload: true });
    registerSwitch(approvalSetting, { onChange: () => Hooks.callAll(settingsChanged) });
  },
  activate(host) {
    const show = async (...args) => (await import("./ui/window.js")).open(...args);
    if (!registerStation(host, type, label, show)) return;
    registerGMRequest(handler, receive);
    return host.API.registerItemPileType(type, label("title"), {
      appraiserNote: { type: String, title: key("note"), label: key("noteHint"), value: "" },
    });
  },
};
