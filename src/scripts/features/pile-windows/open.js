import { reportError } from "../../logger.ts";

const opening = new Set();
export function isPileWindowOpening() {
  return opening.size > 0;
}

/** Item Piles needs a synchronous hook result. Load the Svelte window after claiming the interaction. */
export function openPileWindow(name, options) {
  const ready = import("virtual:pile-windows")
    .then(({ showPileWindow }) => showPileWindow(name, options))
    .catch((error) => reportError(`Opening ${name}`, error))
    .finally(() => opening.delete(ready));
  opening.add(ready);
}
