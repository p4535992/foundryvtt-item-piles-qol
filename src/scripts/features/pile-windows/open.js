import { reportError } from "../../logger.ts";

/** Item Piles needs a synchronous hook result. Load the Svelte window after claiming the interaction. */
export function openPileWindow(name, options) {
  void import("virtual:pile-windows")
    .then(({ showPileWindow }) => showPileWindow(name, options))
    .catch((error) => reportError(`Opening ${name}`, error));
}
