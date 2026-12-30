import { MODULE_ID, translationKey, isCharacter } from "./host.js";
import { linkedCharacter, copySheetLink, clearSheetLink } from "./links.js";
import { mobileProvider } from "./integrations/registry.js";
import { nativeTabs, rootOf } from "./navigation.js";

let current;

// Keep the system's normal roll workflow. Omit only the manual item-card shortcut in the viewer.
function omitPostToChat(item, options) {
  if (!current || item?.parent !== current.actor || !Array.isArray(options)) return;
  const index = options.findIndex(({ label }) => label === "DND5E.DisplayCard" || label === "BF.Item.Action.Post");
  if (index >= 0) options.splice(index, 1);
}

function allowed(actor) {
  return isCharacter(actor) && mobileProvider(game, actor) && actor.sheet && actor.sheet.isVisible !== false;
}

function fitItem(root) {
  const width = Math.max(root.offsetWidth, parseFloat(getComputedStyle(root).minWidth) || 0);
  root.style.setProperty("--qol-item-scale", String(Math.min(1, window.innerWidth / Math.max(1, width))));
}

function itemWindow(sheet) {
  if (!current || current.preview) return;
  const item = sheet.document ?? sheet.object;
  if (item?.documentName !== "Item" || item.parent !== current.actor || item.sheet !== sheet) return;
  const root = rootOf(sheet);
  if (!root) return;
  root.classList.add("qol-native-item");
  fitItem(root);
}

function leave() {
  if (!current) return;
  const { root, actor } = current;
  if (current.provider.onRowClick) root.removeEventListener("click", current.provider.onRowClick, true);
  window.removeEventListener("resize", resize);
  window.visualViewport?.removeEventListener("resize", resize);
  current.observer?.disconnect();
  current.warnings?.disconnect();
  for (const item of document.querySelectorAll(".qol-native-item")) {
    item.classList.remove("qol-native-item");
    item.style.removeProperty("--qol-item-scale");
  }
  root.querySelector(".qol-native-tabs")?.remove();
  for (const n of document.querySelectorAll(".qol-viewport-warning")) n.classList.remove("qol-viewport-warning");
  root.classList.remove(
    "qol-native-viewer",
    "qol-fit",
    "qol-mobile-sheet",
    "qol-condensed",
    "qol-preview",
    "qol-has-tabs",
  );
  root.querySelector(".qol-scale")?.remove();
  delete root.dataset.qolLayout;
  root.style.removeProperty("--qol-scale");
  root.style.removeProperty("--qol-sheet-width");
  root.style.removeProperty("--qol-viewport-height");
  current = null;
  clearSheetLink(actor);
}

function resize() {
  if (!current) return;
  for (const item of document.querySelectorAll(".qol-native-item")) fitItem(item);
  const { root, provider } = current;
  // A soft keyboard can shrink only the visual viewport. Leave pinch zoom to the browser.
  const viewport = window.visualViewport;
  if (viewport?.scale === 1 && viewport.height < window.innerHeight)
    root.style.setProperty("--qol-viewport-height", viewport.height + "px");
  else root.style.removeProperty("--qol-viewport-height");
  const scale = Math.min(1, root.clientWidth / provider.width);
  root.style.setProperty("--qol-scale", String(scale));
  const button = root.querySelector(".qol-scale");
  if (button) {
    button.hidden = scale >= 1;
    button.textContent = root.classList.contains("qol-fit")
      ? "1:1"
      : game.i18n.localize(translationKey("MobileSheet.fit"));
  }
  const field = document.activeElement;
  if (root.contains(field) && field.matches('input,textarea,select,[contenteditable="true"]')) {
    window.requestAnimationFrame(() => {
      if (current?.root === root && document.activeElement === field)
        field.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    });
  }
}

// Mirror only tab buttons. The registered sheet remains in charge of all content and events.
function shortcuts() {
  if (!current) return;
  const { root, provider } = current;
  const bar = root.querySelector(".qol-native-tabs");
  if (!bar) return;
  const tabs = nativeTabs(root, provider);
  root.classList.toggle(
    "qol-has-tabs",
    tabs.some((t) => t.kind === "tab"),
  );
  const signature = JSON.stringify(tabs.map((t) => [t.key, t.label, t.active]));
  if (bar.dataset.tabs === signature) return;
  bar.dataset.tabs = signature;
  bar.replaceChildren();
  for (const tab of tabs) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = tab.label;
    if (tab.kind === "profile") button.className = "qol-profile";
    button.setAttribute("aria-pressed", String(tab.active));
    button.onclick = (event) => {
      event.stopPropagation();
      nativeTabs(root, provider)
        .find((t) => t.key === tab.key)
        ?.select();
    };
    bar.append(button);
  }
}

function watchResolutionBanner() {
  const list = document.getElementById("notifications");
  if (!list) return;
  const check = () => {
    const issue = game.issues?.usabilityIssues?.resolutionTooLow;
    if (!issue) return;
    const message = game.i18n.format(issue.message, issue.params);
    for (const n of list.querySelectorAll(".notification.error.permanent")) {
      if (n.querySelector("p")?.textContent.trim() === message) n.classList.add("qol-viewport-warning");
    }
  };
  check();
  const observer = new MutationObserver(check);
  observer.observe(list, { childList: true, subtree: true, characterData: true });
  return observer;
}

function decorate(sheet) {
  if (current?.sheet !== sheet) return;
  const root = rootOf(sheet);
  if (!root) return;
  if (current.provider.onRowClick) {
    current.root.removeEventListener("click", current.provider.onRowClick, true);
    root.addEventListener("click", current.provider.onRowClick, true);
  }
  current.root = root;
  root.classList.add("qol-native-viewer", "qol-mobile-sheet");
  root.classList.toggle("qol-fit", current.fit);
  root.dataset.qolLayout = current.provider.id;
  root.classList.toggle("qol-preview", current.preview);
  root.style.setProperty("--qol-sheet-width", current.provider.width + "px");
  const header = root.querySelector(".window-header");
  if (header && !header.querySelector(".qol-scale")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "qol-scale";
    button.title = game.i18n.localize(translationKey("MobileSheet.zoom"));
    button.onclick = (event) => {
      event.stopPropagation();
      current.fit = !current.fit;
      root.classList.toggle("qol-fit", current.fit);
      resize();
    };
    header.prepend(button);
  }
  if (header && !root.querySelector(".qol-native-tabs")) {
    const bar = document.createElement("div");
    bar.setAttribute("role", "navigation");
    bar.className = "qol-native-tabs";
    bar.setAttribute("aria-label", game.i18n.localize(translationKey("MobileSheet.tabs")));
    header.after(bar);
  }
  current.observer?.disconnect();
  current.observer = new MutationObserver(shortcuts);
  current.observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "aria-selected"],
  });
  resize();
  shortcuts();
}

export async function openMobileSheet(actor, { preview = false } = {}) {
  if (!allowed(actor)) return false;
  const sheet = actor.sheet;
  if (current?.sheet !== sheet) {
    leave();
    if (!sheet.rendered) await sheet.render({ force: true });
    // ApplicationV1 (PF2e) returns the application synchronously before mounting its DOM.
    for (let i = 0; i < 100 && !rootOf(sheet)?.isConnected; i++)
      await new Promise((resolve) => setTimeout(resolve, 40));
    const root = rootOf(sheet);
    if (!root?.isConnected || !allowed(actor) || actor.sheet !== sheet) return false;
    const provider = mobileProvider(game, actor);

    current = {
      actor,
      sheet,
      root,
      provider,
      preview,
      fit: true,
      warnings: watchResolutionBanner(),
    };
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    decorate(sheet);
  }
  sheet.bringToFront?.();
  return true;
}

function controls(sheet, entries) {
  const actor = sheet.document ?? sheet.object;
  const key = MODULE_ID + "-mobile-sheet";
  if (
    actor?.documentName !== "Actor" ||
    actor.sheet !== sheet ||
    !allowed(actor) ||
    entries.some((e) => e.action === key || e.class === key)
  )
    return;
  function add(id, icon, label, callback) {
    entries.push({
      action: id,
      class: id,
      icon: "fa-solid " + icon,
      label: game.i18n.localize(translationKey("MobileSheet." + label)),
      onClick: callback,
      onclick: callback,
    });
  }
  if (game.user.isGM && !game.modules.get("external-actor-viewer")?.active)
    add(key + "-link", "fa-link", "copy", async () => {
      await copySheetLink(actor);
      ui.notifications.info(game.i18n.localize(translationKey("MobileSheet.copied")));
    });
  add(key, "fa-mobile-screen-button", "title", () => (current?.sheet === sheet ? leave() : openMobileSheet(actor)));
}

export const externalActorViewer = {
  registerSettings() {
    game.settings.register(MODULE_ID, "enableMobileSheet", {
      name: translationKey("MobileSheet.enableMobileSheet.Name"),
      hint: translationKey("MobileSheet.enableMobileSheet.Hint"),
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
      onChange: (enabled) => {
        if (!enabled) leave();
      },
    });
  },
  activate() {
    Hooks.on("dnd5e.getItemContextOptions", omitPostToChat);
    Hooks.on("blackFlag.getInventoryContext", (_sheet, item, _activity, options) => omitPostToChat(item, options));
    Hooks.on("getHeaderControlsApplicationV2", controls);
    Hooks.on("getActorSheetHeaderButtons", controls);
    Hooks.on("renderItemSheet", itemWindow);
    Hooks.on("renderApplicationV2", itemWindow);
    for (const kind of ["ActorSheet", "ApplicationV2"]) {
      Hooks.on("render" + kind, decorate);
      Hooks.on("close" + kind, (sheet) => {
        if (current?.sheet === sheet) leave();
      });
    }
    const check = (actor) => {
      if (current?.actor === actor && !allowed(actor)) {
        const sheet = current.sheet;
        leave();
        void sheet.close({ submit: false });
      }
    };
    Hooks.on("updateActor", check);
    Hooks.on("deleteActor", check);
    const actor = linkedCharacter();
    if (actor)
      void openMobileSheet(actor).catch(() =>
        ui.notifications.warn(game.i18n.localize(translationKey("MobileSheet.unavailable"))),
      );
  },
};
