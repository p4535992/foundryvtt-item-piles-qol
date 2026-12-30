import { audit } from "../common/audit.js";
import { translationKey } from "../../constants.ts";
import { isGroupInventory } from "../common/group-storage.js";
import { providerFor } from "./integrations/registry.js";
import { blocksActor, blocksItem, isLocked } from "./rules.js";
import { inBatch, reviewedChange } from "../common/inventory-actions.js";
import { consumed, registerConsumption } from "./consumption.js";
import { enabled, preferences, registerSettings, supported } from "./settings.js";
import { registerSheetControls } from "./ui.js";

let refresh;

/** An unlinked token uses the lock of its base character. Never lock a storage actor. */
function character(actor) {
  if (actor?.documentName !== "Actor" || actor.pack || !actor.id || !providerFor(game, actor.type)) return;
  const target = actor.isToken ? game.actors.get(actor.id) : actor;
  if (!target || isGroupInventory(target) || game.itempiles.API.isValidItemPile(actor)) return;
  return target;
}

function rulesFor(actor) {
  return enabled() && isLocked(actor) ? preferences() : null;
}

function deny(actor, action, item) {
  audit(actor, action, { result: "blocked", document: item, provider: "Lock Sheet" });
  ui.notifications.warn(game.i18n.localize(translationKey("SheetProtection.denied")));
  return false;
}

function guardActor(actor, changes) {
  if (game.user.isGM) return;
  const target = character(actor);
  if (target && blocksActor(providerFor(game, actor.type), actor, changes, rulesFor(target)))
    return deny(target, "UPDATE_ACTOR");
}

function guardItem(item, action, changes, options) {
  if (game.user.isGM || !enabled()) return;
  const target = character(item.parent);
  if (!target) return;
  const rules = rulesFor(target);
  if (!rules) return;
  const allowed = inBatch(item, action, options)
    ? "transfer"
    : consumed(item, action, changes) || reviewedChange(item, action, changes)
      ? "quantity"
      : false;
  if (blocksItem(providerFor(game, target.type), item, changes, rules, allowed))
    return deny(target, action.toUpperCase() + "_ITEM", item);
}

// Filter the original menu in place, keeping View, Use, Equip, Prepare and other play actions.
const itemEdits = new Set([
  "DND5E.ContextMenuActionEdit",
  "DND5E.ContextMenuActionDuplicate",
  "DND5E.ContextMenuActionDelete",
  "DND5E.Identify",
  "DND5E.SplitStack.Title",
  "DND5E.Scroll.CreateScroll",
  "DOCUMENT.Activity",
  "TIDY5E.CONTEXTMENU.Action.Edit",
  "TIDY5E.CONTEXTMENU.Action.Delete",
  "TIDY5E.SECTION.Selector.Choose",
  "BF.SplitStack.Title",
]);

function filterItemMenu(item, options) {
  if (game.user.isGM || !enabled() || !Array.isArray(options)) return;
  const target = character(item?.parent);
  if (!target || !rulesFor(target)?.inventory) return;
  for (let index = options.length - 1; index >= 0; index--) {
    const key = options[index].label;
    if (itemEdits.has(key) || /^BF\..+\.Action\.(Edit|Delete|Duplicate|Identify|Unidentify)$/.test(key))
      options.splice(index, 1);
  }
}

export const sheetProtection = {
  registerSettings() {
    registerSettings(() => refresh?.());
  },
  activate() {
    if (!supported()) return;
    refresh = registerSheetControls(character);
    registerConsumption();
    if (game.system.id === "dnd5e") {
      Hooks.on("dnd5e.getItemContextOptions", filterItemMenu);
      Hooks.on("dnd5e.getItemActivityContext", (activity, _target, options) => filterItemMenu(activity.item, options));
    }
    if (game.system.id === "black-flag")
      Hooks.on("blackFlag.getInventoryContext", (_sheet, item, _activity, options) => filterItemMenu(item, options));
    Hooks.on("preUpdateActor", guardActor);
    Hooks.on("preUpdateItem", (item, changes, options) => guardItem(item, "update", changes, options));
    Hooks.on("preCreateItem", (item, _data, options) => guardItem(item, "create", undefined, options));
    Hooks.on("preDeleteItem", (item, options) => guardItem(item, "delete", undefined, options));
    Hooks.on("dropActorSheetData", (actor, _sheet, data) => {
      if (game.user.isGM || !enabled() || data?.type !== "Item") return;
      const target = character(actor);
      if (!target || !rulesFor(target)?.inventory) return;
      // Preserve actor transfers and sorting, including items from unlinked tokens.
      if (!/(^|\.)Actor\.[^.]+\.Item\./.test(data.uuid ?? "")) return deny(target, "DROP_ITEM");
    });
  },
};
