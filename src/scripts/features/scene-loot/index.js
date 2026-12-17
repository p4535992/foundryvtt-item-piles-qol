/** GM scene tools for collecting existing piles and sharing loot with selected actors. @module */
import { MODULE_ID, translationKey } from "../../constants.js";
import { renderDialogContent } from "../../applications/dialog-content.js";
import { getSetting } from "../../settings.js";
import { reportError } from "../../logger.js";

let reviewing = false;
const text = (key) => game.i18n.localize(translationKey(`SceneLoot.${key}`));

function inventories(tokens) {
  const unique = new Map();
  for (const token of tokens) {
    const doc = token.document;
    if (doc?.actor && !unique.has(doc.actor.uuid))
      unique.set(doc.actor.uuid, { id: doc.id, inventory: doc.actor.uuid, name: doc.name, doc });
  }
  return Array.from(unique.values());
}

function pileOptions(entry) {
  const api = game.itempiles.API;
  const flags = api.getActorFlagData(entry.doc.actor);
  const deletion = flags.deleteWhenEmpty ?? "default";
  const cleanup =
    deletion === "default"
      ? game.settings.get("item-piles", "deleteEmptyPiles")
      : deletion === true || deletion === "true";
  return { ...entry, cleanup, split: Boolean(flags.splitAllEnabled), shareItems: Boolean(flags.shareItemsEnabled) };
}

function prepare(mode, layer) {
  const api = game.itempiles.API;
  const selected = inventories(layer.controlled);
  const selectedKeys = new Set(selected.map((entry) => entry.inventory));
  const piles = inventories(layer.placeables)
    .filter((entry) => api.isItemPileLootable(entry.doc))
    .map(pileOptions);
  if (mode === "Split") {
    const rows = selected.filter((entry) => !api.isValidItemPile(entry.doc));
    const choices = piles.filter((pile) => pile.split && !api.isItemPileEmpty(pile.doc));
    return { rows, choices, preferred: choices.find((pile) => selectedKeys.has(pile.inventory)) };
  }
  const rows = selected
    .filter((entry) => api.isItemPileLootable(entry.doc) && !api.isItemPileEmpty(entry.doc))
    .map(pileOptions);
  const choices = piles.filter((pile) => rows.some((row) => row.inventory !== pile.inventory));
  return { rows, choices, preferred: choices.find((pile) => !selectedKeys.has(pile.inventory)) };
}

function syncPreview(_event, dialog) {
  const preview = dialog.element.querySelector("[data-scene-loot]");
  const select = preview.querySelector("select");
  const update = () => {
    for (const row of preview.querySelectorAll("[data-omit-destination]"))
      row.hidden = row.dataset.omitDestination === select.value;
    for (const notice of preview.querySelectorAll("[data-pile-notice]"))
      notice.hidden = notice.dataset.pileNotice !== select.value;
  };
  select.addEventListener("change", update);
  update();
}

function liveDocument(scene, entry) {
  const doc = scene.tokens.get(entry.id);
  return doc?.actor?.uuid === entry.inventory ? doc : null;
}

function applyReview(mode, scene, choice, rows) {
  const api = game.itempiles.API;
  if (!game.user.isGM || !getSetting("enableSceneLoot") || !canvas.ready || canvas.scene !== scene) return false;
  const pile = liveDocument(scene, choice);
  if (!pile || !api.isItemPileLootable(pile)) return false;
  const docs = rows.map((row) => liveDocument(scene, row));
  if (!docs.length || docs.some((doc) => !doc)) return false;
  if (mode === "Split") {
    const current = pileOptions({ doc: pile });
    if (
      !current.split ||
      current.shareItems !== choice.shareItems ||
      current.cleanup !== choice.cleanup ||
      api.isItemPileEmpty(pile) ||
      docs.some((doc) => api.isValidItemPile(doc))
    )
      return false;
    return api.splitItemPileContents(pile, { targets: docs });
  }
  if (
    docs.some(
      (doc, index) =>
        !api.isItemPileLootable(doc) ||
        api.isItemPileEmpty(doc) ||
        pileOptions({ doc }).cleanup !== rows[index].cleanup,
    )
  )
    return false;
  return api.combineItemPiles(pile, docs);
}

async function review(mode) {
  if (!game.user.isGM || !getSetting("enableSceneLoot") || !globalThis.canvas?.ready || reviewing) return;
  const scene = canvas.scene;
  const { rows, choices, preferred } = prepare(mode, canvas.tokens);
  if (!rows.length) return ui.notifications.warn(text(mode === "Split" ? "SelectRecipients" : "SelectPiles"));
  if (!choices.length) return ui.notifications.warn(text(mode === "Split" ? "NoSource" : "NoDestination"));
  reviewing = true;
  try {
    const split = mode === "Split";
    const content = await renderDialogContent("scene-loot", {
      split,
      rows: rows.map(({ name, inventory, cleanup }) => ({ name, inventory, cleanup })),
      choices: (preferred ? [preferred, ...choices.filter((pile) => pile !== preferred)] : choices).map(
        ({ name, inventory, cleanup, shareItems }) => ({ name, inventory, cleanup, shareItems }),
      ),
      choiceLabel: text(split ? "Source" : "Destination"),
      listLabel: text(split ? "Recipients" : "Sources"),
      cleanupLabel: text("Cleanup"),
      currencyLabel: text("CurrencyOnly"),
    });
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title: text(mode) },
      content,
      modal: true,
      rejectClose: false,
      render: syncPreview,
      ok: { label: text(mode), callback: (_event, button) => button.form.elements.pile.value },
    });
    if (!id) return;
    const choice = choices.find((pile) => pile.inventory === id);
    if (!choice) return;
    const result = await applyReview(
      mode,
      scene,
      choice,
      rows.filter((row) => row.inventory !== choice.inventory),
    );
    if (!result) return ui.notifications.warn(text("Changed"));
    ui.notifications.info(text("Completed"));
  } finally {
    reviewing = false;
  }
}

function addTools(controls) {
  if (!game.user.isGM || !getSetting("enableSceneLoot") || !controls.tokens?.tools) return;
  const tools = controls.tokens.tools;
  for (const [mode, icon] of [
    ["Collect", "fa-solid fa-box-open"],
    ["Split", "fa-solid fa-people-group"],
  ]) {
    const name = `${MODULE_ID}-${mode}`;
    tools[name] = {
      name,
      title: translationKey(`SceneLoot.${mode}`),
      icon,
      order: Object.keys(tools).length,
      button: true,
      onChange: () => review(mode).catch((error) => reportError(text(mode), error)),
    };
  }
}

export const sceneLoot = {
  /** Register the switch and contribute controls before Foundry builds its scene toolbar. */
  registerSettings() {
    game.settings.register(MODULE_ID, "enableSceneLoot", {
      name: translationKey("Settings.enableSceneLoot.Name"),
      hint: translationKey("Settings.enableSceneLoot.Hint"),
      scope: "world",
      config: true,
      type: Boolean,
      default: false,
      requiresReload: true,
    });
    Hooks.on("getSceneControlButtons", addTools);
  },
};
