import { MODULE_ID, translationKey } from "../../constants.ts";
import { providerFor } from "./integrations/registry.js";
import { lockFlag } from "./rules.js";
import { enabled, preferences } from "./settings.js";

const observers = new WeakMap();
const label = (key) => game.i18n.localize(translationKey("SheetProtection." + key));
const tabSelector = 'nav [data-tab], [role="tablist"] [role="tab"], .tabs [data-tab], [data-action="tab"]';

// Keep provider tabs (including socket slots) readable. Never intercept an Enchanter operation.
function viewOnly(event) {
  const target = event.target;
  if (target.closest('[data-action="close"], .header-button.close, .window-resize-handle')) return;
  if (event.type === "click" && target.closest('[data-action="copyData"]')) return;
  if (event.type !== "drop" && event.type !== "dragstart" && target.closest(tabSelector)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

const itemEvents = ["click", "dblclick", "contextmenu", "submit", "drop", "dragstart", "beforeinput", "change"];

function clear(sheet, root) {
  observers.get(sheet)?.disconnect();
  observers.delete(sheet);
  if (root.hasAttribute("data-qol-item-preview")) {
    root.removeAttribute("data-qol-item-preview");
    for (const event of itemEvents) root.removeEventListener(event, viewOnly, true);
  }
  root.querySelector("[data-qol-sheet-lock]")?.remove();
  for (const control of root.querySelectorAll("[data-qol-protected]")) {
    control.removeAttribute("data-qol-protected");
    control.removeAttribute("inert");
  }
}

function restrict(sheet, root, provider) {
  const rules = preferences();
  const controls = Object.entries(provider.controls).filter(([key]) => rules[key]);
  const selectors = controls.map(([, selector]) => selector).join(",");
  if (!selectors) return;
  const protect = () => {
    for (const control of root.querySelectorAll(selectors)) {
      if (control.hasAttribute("inert")) continue;
      control.setAttribute("inert", "");
      control.dataset.qolProtected = rules.inventory && control.matches(provider.controls.inventory) ? "inventory" : "";
    }
  };
  protect();
  // Tidy and partial renders can replace a tab without rendering the whole application.
  const observer = new MutationObserver(protect);
  observer.observe(root, { childList: true, subtree: true });
  observers.set(sheet, observer);
}

function bindItem(sheet, root, item, character) {
  if (item.parent?.documentName !== "Actor" || item.sheet !== sheet) return;
  clear(sheet, root);
  if (game.user.isGM || !enabled() || !preferences().inventory) return;
  if (!character(item.parent)?.getFlag(MODULE_ID, lockFlag)) return;
  root.dataset.qolItemPreview = "";
  for (const event of itemEvents) root.addEventListener(event, viewOnly, true);
  // Inputs on a provider sheet can be replaced when a tab or a socket is rendered.
  const protect = () => {
    for (const field of root.querySelectorAll('input,textarea,select,[contenteditable="true"]')) {
      if (field.hasAttribute("inert")) continue;
      field.setAttribute("inert", "");
      field.dataset.qolProtected = "preview";
    }
  };
  protect();
  const observer = new MutationObserver(protect);
  observer.observe(root, { childList: true, subtree: true });
  observers.set(sheet, observer);
}

export function registerSheetControls(character) {
  function bind(sheet) {
    const actor = sheet.document ?? sheet.actor;
    if (!sheet.element || !actor) return;
    const root = sheet.element.nodeType === 1 ? sheet.element : sheet.element[0];
    if (root && actor.documentName === "Item") return bindItem(sheet, root, actor, character);
    if (actor.documentName !== "Actor") return;
    const header = root?.querySelector(".window-header");
    if (!header) return;
    clear(sheet, root);
    if (!enabled()) return;
    const target = character(actor);
    if (!target) return;
    const provider = providerFor(game, actor.type, sheet, CONFIG.Actor.sheetClasses[actor.type]);
    if (!provider) return;
    const locked = target.getFlag(MODULE_ID, lockFlag) === true;
    if (!game.user.isGM && !locked) return;
    const button = document.createElement(game.user.isGM ? "button" : "span");
    button.dataset.qolSheetLock = provider.id;
    button.className = "header-control icon fa-solid " + (locked ? "fa-user-lock" : "fa-lock-open");
    button.dataset.tooltip = label(!game.user.isGM ? "locked" : locked ? "unlock" : "lock");
    button.setAttribute("aria-label", button.dataset.tooltip);
    if (game.user.isGM) {
      button.type = "button";
      button.setAttribute("aria-pressed", String(locked));
      button.addEventListener("click", async (event) => {
        event.stopPropagation();
        button.disabled = true;
        try {
          if (locked) await target.unsetFlag(MODULE_ID, lockFlag);
          else await target.setFlag(MODULE_ID, lockFlag, true);
        } finally {
          button.disabled = false;
        }
      });
    } else {
      button.setAttribute("role", "img");
      restrict(sheet, root, provider);
    }
    const before = header.querySelector('[data-action="toggleControls"],[data-action="close"],.header-button.close');
    if (before) before.before(button);
    else header.append(button);
  }

  const refresh = (actor) => {
    const apps = [...foundry.applications.instances.values(), ...Object.values(ui.windows ?? {})];
    for (const sheet of apps) {
      const doc = sheet.document ?? sheet.actor;
      if (!actor || doc?.id === actor.id || doc?.parent?.id === actor.id) bind(sheet);
    }
  };
  for (const kind of ["ApplicationV2", "ActorSheet", "ItemSheet"]) {
    Hooks.on("render" + kind, bind);
    Hooks.on("close" + kind, (sheet) => observers.get(sheet)?.disconnect());
  }
  Hooks.on("updateActor", (actor, changes) => {
    if (changes.flags?.[MODULE_ID]) refresh(actor);
  });
  refresh();
  return refresh;
}
