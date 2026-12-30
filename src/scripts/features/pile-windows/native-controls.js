import { MODULE_ID, translationKey } from "../../constants.ts";
import { editPrices } from "../merchant/index.js";
import { editAccess } from "../container/index.js";
import { serviceLabel } from "../common/native-service.js";
import { boardControl } from "../common/service-board/index.js";
import { materialControl, refreshMaterialControls } from "../common/material-control.js";
import { renderHours } from "../closing-time/ui/status.js";
import { changed } from "../closing-time/runtime/access.js";

const views = {
  merchant: { prefix: "item-pile-merchant-", action: "Prices", edit: editPrices },
  container: { prefix: "item-pile-inventory-", action: "Access", edit: editAccess },
  pile: { prefix: "item-pile-inventory-" },
  vault: { prefix: "item-pile-vault-" },
};
const overrides = new WeakMap();
const displayClasses = { list: MODULE_ID + "-compact-stock", vault: MODULE_ID + "-vault-names" };
const settingKey = (kind) => kind + "DefaultView";

function windowKind(app, actor) {
  const data = actor && game.itempiles.API.getActorFlagData(actor);
  return data?.enabled && Object.hasOwn(views, data.type) && app.id.startsWith(views[data.type].prefix)
    ? data.type
    : null;
}

function viewPicker(app, kind) {
  const select = document.createElement("select");
  select.dataset.qolView = kind;
  select.className = MODULE_ID + "-view-picker";
  select.title = serviceLabel("View");
  select.setAttribute("aria-label", select.title);
  select.add(new Option("", "default"));
  select.add(new Option(serviceLabel("Standard"), "standard"));
  select.add(new Option(serviceLabel("Enhanced"), "qol"));
  for (const event of ["pointerdown", "mousedown", "dblclick"])
    select.addEventListener(event, (e) => e.stopPropagation());
  select.addEventListener("change", () => {
    if (select.value === "default") overrides.delete(app);
    else overrides.set(app, { kind, view: select.value });
    renderControls(app);
  });
  return select;
}

function renderControls(app) {
  if (!app.id?.startsWith?.("item-pile-")) return;
  const root = app.element?.[0] ?? app.element;
  const header = root?.querySelector?.(".window-header");
  const content = root?.querySelector?.(".window-content");
  if (!header || !content) return;
  if (app.id.startsWith("item-pile-config-")) {
    if (!game.user.isGM || root.querySelector("[data-qol-materials], [data-qol-board], [data-qol-log]")) return;
    const actor = app.options?.svelte?.props?.pileActor ?? app.svelte?.applicationShell?.pileActor;
    const bar = document.createElement("section");
    materialControl(bar, actor);
    boardControl(bar, actor);
    Hooks.callAll?.(MODULE_ID + ".stationControls", bar, actor);
    if (bar.childElementCount) {
      bar.className = MODULE_ID + "-service-controls";
      content.before(bar);
    }
    return;
  }
  const actor = app.merchant ?? app.actor;
  const detected = windowKind(app, actor);
  const world = detected && game.settings.get(MODULE_ID, settingKey(detected));
  const kind = world === "off" ? null : detected;
  const hours = renderHours(app, actor);
  let options = root.querySelector("[data-qol-options]");
  let select = root.querySelector("[data-qol-view]");
  const previous = root.querySelector("[data-qol-service]");
  if (select && select.dataset.qolView !== kind) {
    select.remove();
    select = null;
    overrides.delete(app);
    root.classList.remove(...Object.values(displayClasses));
  }
  if (hours) {
    if (!options) {
      options = document.createElement("div");
      options.dataset.qolOptions = "";
      options.className = MODULE_ID + "-window-options";
      header.after(options);
    }
    options.replaceChildren(hours);
  }
  if (!kind) {
    if (!hours) options?.remove();
    previous?.remove();
    return;
  }
  select ??= viewPicker(app, kind);
  if (hours) options.prepend(select);
  else if (!header.contains(select)) {
    const title = header.querySelector(".window-title");
    if (title) title.after(select);
    else header.prepend(select);
    options?.remove();
  }
  select.options[0].text = serviceLabel("WorldDefault", {
    view: serviceLabel(world === "qol" ? "Enhanced" : "Standard"),
  });
  const choice = overrides.get(app);
  select.value = choice?.kind === kind ? choice.view : "default";
  if ((select.value === "default" ? world : select.value) !== "qol") {
    previous?.remove();
    root.classList.remove(...Object.values(displayClasses));
    return;
  }
  if (previous?.dataset.qolService === kind) {
    Hooks.callAll?.(MODULE_ID + ".nativeHistoryControls", previous, actor);
    return;
  }
  const bar = document.createElement("section");
  bar.className = MODULE_ID + "-service-controls";
  bar.dataset.qolService = kind;
  const label = document.createElement("strong");
  label.textContent = serviceLabel(kind);
  const display = document.createElement("button");
  const style = kind === "vault" ? displayClasses.vault : displayClasses.list;
  display.type = "button";
  display.textContent = serviceLabel(kind === "vault" ? "ItemNames" : "Compact");
  display.setAttribute("aria-pressed", String(root.classList.contains(style)));
  display.addEventListener("click", () => display.setAttribute("aria-pressed", String(root.classList.toggle(style))));
  bar.append(label, display);
  if (kind === "vault" && game.user.isGM) materialControl(bar, actor);
  if ((kind === "merchant" || kind === "container") && game.user.isGM) boardControl(bar, actor);
  const { action, edit } = views[kind];
  if (game.user.isGM && edit) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = serviceLabel(action);
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await edit(actor, () => game.user.isGM && bar.isConnected && windowKind(app, actor) === kind);
      } catch (error) {
        ui.notifications.error(error.message);
      } finally {
        button.disabled = false;
      }
    });
    bar.append(button);
  }
  Hooks.callAll?.(MODULE_ID + ".nativeHistoryControls", bar, actor);
  if (previous) previous.replaceWith(bar);
  else content.before(bar);
}

export const nativeViews = {
  registerSettings() {
    for (const kind of Object.keys(views)) {
      game.settings.register(MODULE_ID, settingKey(kind), {
        name: translationKey("NativeService.Defaults." + kind),
        hint: translationKey("NativeService.DefaultHint"),
        scope: "world",
        // Foundry initializes the current user after the init hook and reads config when opening Settings.
        get config() {
          return game.user?.isGM === true;
        },
        type: String,
        choices: {
          qol: translationKey("NativeService.Enhanced"),
          standard: translationKey("NativeService.Standard"),
          off: translationKey("NativeService.Off"),
        },
        default: "qol",
        onChange: () => {
          for (const app of Object.values(globalThis.ui?.windows ?? {})) {
            if (app.id?.startsWith?.(views[kind].prefix)) renderControls(app);
          }
        },
      });
    }
  },
  activate() {
    Hooks.on(changed, () => {
      for (const app of Object.values(globalThis.ui?.windows ?? {})) if (app.rendered) renderControls(app);
    });
    Hooks.on("renderApplication", renderControls);
    Hooks.on("closeApplication", (app) => overrides.delete(app));
    Hooks.on("updateActor", (changed, changes) => {
      if (changes.flags?.[MODULE_ID] || changes.flags?.item_piles_bankers || changes.flags?.["item-piles"]?.data)
        refreshMaterialControls();
      if (!changes.flags?.["item-piles"]) return;
      for (const app of Object.values(ui.windows)) {
        if ((app.merchant ?? app.actor)?.id === changed.id) renderControls(app);
      }
    });
  },
};
