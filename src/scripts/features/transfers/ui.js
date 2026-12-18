/** Sheet actions and coexistence with native inventory workflows. @module */
import { MODULE_ID } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { canTransfer, hasContainerRelation, resolveDocument, validItem } from "./inventory.js";
import { label, notify } from "./dialogs.js";
import { initiateTransfer, resumeTransfer } from "./service.js";
import { openSelection } from "./selection.js";

const bound = new WeakSet();
const rows = "[data-item-id], [data-document-id], [data-entry-id]";

function rowItem(sheet, element) {
  const row = (element?.[0] ?? element)?.closest?.(rows);
  return row && sheet.actor?.items.get(row.dataset.itemId ?? row.dataset.documentId ?? row.dataset.entryId);
}

function nativeSheetMoves(sheet) {
  return ["pf2e", "sf2e"].includes(game.system?.id) || typeof sheet?.moveItemBetweenActors === "function";
}

function run(title, action) {
  return Promise.resolve()
    .then(action)
    .catch((error) => reportError(label(title), error));
}

function drop(target, sheet, data) {
  if (data?.type !== "Item") return;
  const item = resolveDocument(data.uuid);
  if (!item?.parent?.isOwner || item.parent.uuid === target?.uuid) return;
  if (item.getFlag(MODULE_ID, "pending")) {
    void run("ResumeAction", () => initiateTransfer(item, target));
    return false;
  }
  if (
    !getSetting("enableTransfers") ||
    !getSetting("handleSheetDrops") ||
    nativeSheetMoves(sheet) ||
    hasContainerRelation(item) ||
    !canTransfer(item, target)
  )
    return;
  void run("Move", () => initiateTransfer(item, target));
  return false;
}

function canGive(item) {
  return (
    item?.parent?.isOwner &&
    getSetting("enableTransfers") &&
    getSetting("showGiveTo") &&
    game.settings.get("item-piles", "enableGivingItems") &&
    !game.modules?.get("itempilesdnd5e")?.active &&
    !nativeSheetMoves(item.parent.sheet) &&
    validItem(item) &&
    !game.itempiles.API.isValidItemPile(item.parent) &&
    !item.getFlag(MODULE_ID, "pending") &&
    typeof game.itempiles.API.giveItem === "function"
  );
}

function itemAction(item) {
  if (item?.parent?.isOwner && item.getFlag(MODULE_ID, "pending")?.sender === game.user.id) {
    return { key: "ResumeAction", icon: "fa-solid fa-rotate-right", perform: () => resumeTransfer(item) };
  }
  if (canGive(item))
    return {
      key: "GiveTo",
      icon: "fa-solid fa-hand-holding",
      perform: () => canGive(item) && game.itempiles.API.giveItem(item),
    };
}

function inventoryMenu(entries, getItem) {
  const nativeName = "ITEM-PILES.ContextMenu.GiveToCharacter";
  for (const [key, icon] of [
    ["ResumeAction", "fa-rotate-right"],
    ["GiveTo", "fa-hand-holding"],
  ]) {
    if (key === "GiveTo" && game.modules?.get("itempilesdnd5e")?.active) continue;
    const name = label(key);
    if (
      entries.some(
        (entry) =>
          entry.name === name ||
          (key === "GiveTo" && (entry.name === nativeName || entry.name === game.i18n.localize(nativeName))),
      )
    )
      continue;
    entries.push({
      name,
      icon: `<i class="fa-solid ${icon}"></i>`,
      condition: (row) => itemAction(getItem(row))?.key === key,
      callback: (row) => {
        const action = itemAction(getItem(row));
        if (action?.key === key) return run(key, action.perform);
      },
    });
  }
}

function header(sheet, controls) {
  const doc = sheet.document ?? sheet.object;
  let action;
  if (doc?.documentName === "Item") action = itemAction(doc);
  if (
    doc?.documentName === "Actor" &&
    doc.isOwner &&
    !doc.pack &&
    getSetting("enableTransfers") &&
    !game.itempiles.API.isValidItemPile(doc)
  ) {
    action = { key: "MoveSelection", icon: "fa-solid fa-boxes-stacked", perform: () => openSelection(doc) };
  }
  if (!action) return;
  const id = `${MODULE_ID}-${action.key}`;
  if (controls.some((control) => control.action === id || control.class === id)) return;
  const onClick = () => run(action.key, action.perform);
  controls.push({ action: id, class: id, icon: action.icon, label: label(action.key), onClick, onclick: onClick });
}

function bindSheet(sheet, html) {
  const element = html?.[0] ?? html;
  if (sheet.document?.documentName !== "Actor" || !element || bound.has(element)) return;
  bound.add(element);
  // Read-only sheets can reject drops before Foundry dispatches the sheet hook.
  element.addEventListener(
    "dragover",
    (event) => {
      if (
        !sheet.actor.isOwner &&
        getSetting("enableTransfers") &&
        getSetting("handleSheetDrops") &&
        !nativeSheetMoves(sheet) &&
        event.dataTransfer?.types.includes("text/plain")
      )
        event.preventDefault();
    },
    true,
  );
  element.addEventListener(
    "drop",
    (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const row = rowItem(sheet, event.target);
      if (
        (row && hasContainerRelation(row)) ||
        event.target.closest?.('[data-container-id]:not([data-container-id=""])')
      )
        return;
      const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
      if (drop(sheet.actor, sheet, data) !== false) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  element.addEventListener(
    "contextmenu",
    (event) => {
      if (!event.shiftKey || event.defaultPrevented) return;
      const action = itemAction(rowItem(sheet, event.target));
      if (!action) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void run(action.key, action.perform);
    },
    true,
  );
}

function protectReservation(source, _target, data) {
  const item = source?.items?.get(data?.item?._id) ?? resolveDocument(data?.uuid);
  if (!item?.getFlag?.(MODULE_ID, "pending")) return;
  notify("Resume", true);
  return false;
}

/** Install the actions only after Item Piles initializes its hooks. */
export function registerTransferUI(hooks = {}) {
  Hooks.on("getItemContextOptions", (sheet, entries) => {
    if (sheet.actor?.isOwner) inventoryMenu(entries, (row) => rowItem(sheet, row));
  });
  Hooks.on("dnd5e.getItemContextOptions", (item, entries) => inventoryMenu(entries, () => item));
  Hooks.on("getHeaderControlsApplicationV2", header);
  Hooks.on("getActorSheetHeaderButtons", header);
  Hooks.on("getItemSheetHeaderButtons", header);
  Hooks.on("renderApplicationV2", bindSheet);
  Hooks.on("renderActorSheet", bindSheet);
  for (const app of foundry.applications.instances?.values() ?? []) bindSheet(app, app.element);
  Hooks.on("dropActorSheetData", (actor, sheet, data) => {
    const element = sheet?.element;
    if (!bound.has(element?.[0] ?? element)) return drop(actor, sheet, data);
  });
  Hooks.on(hooks.PRE_DROP_DETERMINED ?? "item-piles-preDropItemDetermined", protectReservation);
  Hooks.on(hooks.PRE_GIVE ?? "item-piles-preGiveItem", protectReservation);
}
