/** Connect system-independent inventory actions to Foundry sheets and the canvas. @module */
import { canTransfer, recipientFor, resolveDocument, validItem } from "./inventory.js";
import { chooseTarget, label, notify } from "./transfer-dialogs.js";
import { initiateTransfer } from "./transfers.js";
import { getSetting } from "../settings.js";
import { reportError } from "../logger.js";

const bound = new WeakSet();
const inventoryRow = "[data-item-id], [data-document-id], [data-entry-id]";

function drop(target, data) {
  if (data?.type !== "Item") return;
  const item = resolveDocument(data.uuid);
  if (!item?.parent?.isOwner || !canTransfer(item, target)) return;
  void initiateTransfer(item, target).catch((error) => reportError(label("Move"), error));
  return false; // Foundry hooks must cancel synchronously, before any dialogs.
}

function rowItem(sheet, element) {
  const row = element.closest(inventoryRow);
  return row && sheet.actor?.items.get(row.dataset.itemId ?? row.dataset.documentId ?? row.dataset.entryId);
}

async function give(item) {
  const choices = game.actors
    .filter((actor) => actor.visible && canTransfer(item, actor) && (actor.isOwner || recipientFor(actor)))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!choices.length) {
    notify("NoTargets", true);
    return;
  }
  const uuid = await chooseTarget(choices);
  const target = choices.find((actor) => actor.uuid === uuid);
  if (target) await initiateTransfer(item, target);
}

function giveFromRow(sheet, row) {
  void give(rowItem(sheet, row)).catch((error) => reportError(label("GiveTo"), error));
}

function menuEntry(getItem) {
  return {
    name: label("GiveTo"),
    icon: '<i class="fa-solid fa-hand-holding"></i>',
    condition: (row) => getSetting("showGiveTo") && validItem(getItem(row)) && getItem(row).parent.isOwner,
    callback: (row) => {
      void give(getItem(row)).catch((error) => reportError(label("GiveTo"), error));
    },
  };
}

function intercept(event, target) {
  const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
  if (drop(target, data) !== false) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function bindSheet(sheet, element) {
  if (!sheet.actor || sheet.document?.documentName !== "Actor" || !element || bound.has(element)) return;
  bound.add(element);
  // Read-only sheets can reject drop events before Foundry dispatches dropActorSheetData.
  element.addEventListener(
    "dragover",
    (event) => {
      if (event.dataTransfer?.types.includes("text/plain")) event.preventDefault();
    },
    true,
  );
  element.addEventListener("drop", (event) => intercept(event, sheet.actor), true);
  if (!sheet.actor.isOwner) return;
  const fallbackEvent = "give-item-context";
  new foundry.applications.ux.ContextMenu.implementation(
    element,
    inventoryRow,
    [menuEntry((row) => rowItem(sheet, row))],
    { eventName: fallbackEvent, jQuery: false },
  );
  element.addEventListener("contextmenu", (event) => {
    if (event.defaultPrevented || !getSetting("showGiveTo") || !validItem(rowItem(sheet, event.target))) return;
    event.preventDefault();
    event.target.dispatchEvent(
      new MouseEvent(fallbackEvent, { bubbles: true, clientX: event.clientX, clientY: event.clientY }),
    );
  });
  // Sheets with custom menus can still invoke Give to with Shift + right-click.
  element.addEventListener(
    "contextmenu",
    (event) => {
      if (
        !event.shiftKey ||
        !sheet.actor.isOwner ||
        !getSetting("showGiveTo") ||
        !validItem(rowItem(sheet, event.target))
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      giveFromRow(sheet, event.target);
    },
    true,
  );
}

function canvasDrop(event) {
  if (
    !canvas.ready ||
    (event.target !== canvas.app.canvas && event.target !== canvas.app.view && event.target.id !== "board")
  )
    return;
  const { x, y } = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  const token = [...canvas.tokens.placeables].reverse().find((token) => token.visible && token.bounds.contains(x, y));
  if (token?.actor) intercept(event, token.actor);
}

/** Install UI actions after Item Piles initializes its own sheet and canvas integrations. */
export function registerTransferUI() {
  Hooks.on("dropActorSheetData", (actor, _sheet, data) => drop(actor, data));
  Hooks.on("renderApplicationV2", bindSheet);
  for (const app of foundry.applications.instances?.values() ?? []) bindSheet(app, app.element);
  Hooks.on("getItemContextOptions", (sheet, entries) => {
    if (!sheet.actor?.isOwner) return;
    entries.push(menuEntry((row) => rowItem(sheet, row)));
  });
  Hooks.on("dnd5e.getItemContextOptions", (item, entries) => entries.push(menuEntry(() => item)));
  // Capture before the canvas and Item Piles each begin asynchronous drop handling.
  document.addEventListener("drop", canvasDrop, true);
}
