import { reportError } from "../../logger.ts";
import { allow } from "../closing-time/runtime/access.js";
import { serviceAllowed } from "../closing-time/runtime/legacy.js";

const opening = new Set();
let directoryVisit;

/** Item Piles calls preRenderInterface synchronously, before running a service macro or opening a window. */
export function renderDirectoryInterface(doc, source) {
  if (!allow(doc, !source && !game.user.character ? "manage" : "visit")) return;
  const previous = directoryVisit;
  directoryVisit = { service: doc.actor ?? doc, source };
  try {
    return game.itempiles.API.renderItemPileInterface(doc, { inspectingTarget: source });
  } finally {
    directoryVisit = previous;
  }
}

export function directoryVisitor(service) {
  return directoryVisit?.service === service ? directoryVisit.source : undefined;
}
export function isPileWindowOpening() {
  return opening.size > 0;
}

/** Item Piles needs a synchronous hook result. Load the Svelte window after claiming the interaction. */
export function openPileWindow(name, options) {
  const ready = import("virtual:pile-windows")
    .then(({ showPileWindow }) => {
      if (
        name !== "BankManagementApp" &&
        !serviceAllowed(
          options.bankerActor ?? options.auctioneer,
          options.bankerActor ? "banker-qol" : "auctioneer-qol",
        )
      )
        return;
      return showPileWindow(name, options);
    })
    .catch((error) => reportError(`Opening ${name}`, error))
    .finally(() => opening.delete(ready));
  opening.add(ready);
}
