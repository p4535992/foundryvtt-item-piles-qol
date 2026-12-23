import { MODULE_ID } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { label } from "./dialogs.js";
import { directoryEnabled } from "../common/feature-settings.js";

/** Add the QoL entry below Item Piles' own button, including after a Players re-render. */
export function updateTradeButton(_app, element) {
  const list = element?.querySelector?.("#players-active .players-list");
  if (!list) return;
  const native = list.querySelector(".item-piles-player-list-trade-button");
  const enabled = directoryEnabled();
  list.classList.toggle(MODULE_ID + "-hide-native-trade", enabled && getSetting("hideStandardTradeButton"));
  const buttonClass = MODULE_ID + "-request-trade";
  const existing = list.querySelector("." + buttonClass);
  if (!enabled) return existing?.remove();
  const button = existing ?? document.createElement("button");
  if (!existing) {
    button.type = "button";
    button.className = buttonClass;
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-right-left";
    button.append(icon, document.createTextNode(label("RequestTradeQoL")));
    button.addEventListener("click", () => {
      void import("./trade-directory.js")
        .then(({ openTradeDirectory }) => openTradeDirectory())
        .catch((error) => reportError(label("RequestTradeQoL"), error));
    });
  }
  if (native) native.after(button);
  else list.append(button);
}

export function refreshTradeButton() {
  if (globalThis.ui?.players?.rendered) updateTradeButton(ui.players, ui.players.element);
}
