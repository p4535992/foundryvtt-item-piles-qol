import { MODULE_ID, translationKey } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { historyReaders } from "../common/audit.js";
import { editableActor } from "../common/documents.js";
import { serviceEnabled } from "../common/feature-settings.js";
import { getVaultLink } from "../common/vault-link.js";
import { text } from "./settings.js";

function sourceType(actor) {
  if (!editableActor(actor) || !actor.getFlag?.("item-piles", "data")?.enabled) return;
  const data = game.itempiles.API.getActorFlagData(actor);
  if (data.type === "merchant" && data.logMerchantActivity) return "merchant";
  if (data.type === "vault" && data.logVaultActions) return "vault";
  if ((data.type === "banker-qol" || historyReaders.has(data.type)) && serviceEnabled(data.type)) return data.type;
}

function merchantAction(entry) {
  if (typeof entry.sold === "boolean") return entry.sold ? "SELL" : "BUY";
  // Item Piles records the previous value for these two toggle events.
  if (entry.property === "hidden") return entry.value ? "SHOW" : "HIDE";
  if (entry.property === "notForSale") return entry.value ? "FOR_SALE" : "NOT_FOR_SALE";
  return entry.property || "SET_QUANTITY";
}

const vaultActions = new Map([
  ["deposited", "DEPOSIT"],
  ["withdrew", "WITHDRAW"],
  ["confiscated", "CONFISCATE"],
]);
const plain = (value) => (typeof value === "string" || typeof value === "number" ? String(value) : "");

// Read the structured fields only. Native text, visibility and styles belong to the host window.
function pileRows(actor, type) {
  const entries = actor.getFlag("item-piles", "log");
  if (!Array.isArray(entries)) return [];
  const merchant = type === "merchant";
  const mode = game.itempiles.API.getActorFlagData(actor).vaultLogType;
  const showUser = merchant || mode === "user" || mode === "user_actor";
  const showActor = merchant || mode !== "user";
  return entries.filter(Boolean).map((entry) => {
    const action = entry.action || (entry.qty > 0 ? "deposited" : "withdrew");
    const user = showUser ? plain(entry.user) : "";
    return {
      time: entry.date,
      action: merchant ? plain(merchantAction(entry)) : (vaultActions.get(action) ?? plain(action)),
      user: user ? (game.users.get(user)?.name ?? text("unknownUser")) : "",
      actor: showActor ? plain(entry.actor) : "",
      item: plain(merchant ? entry.item : entry.name),
      quantity: Number.isFinite(entry.qty) ? entry.qty : null,
      value: merchant ? plain(entry.price) : "",
      station: actor.name,
      stationUuid: actor.uuid,
      provider: "Item Piles",
    };
  });
}

export function readHistory(actor, type) {
  if (!type || sourceType(actor) !== type) return [];
  if (historyReaders.has(type)) return historyReaders.get(type)(actor);
  if (type !== "banker-qol") return pileRows(actor, type);
  const rows = [];
  for (const vault of game.actors.values()) {
    const link = getVaultLink(vault);
    if (!link || (link.bankerUuid ? link.bankerUuid !== actor.uuid : link.bankerActorId !== actor.id)) continue;
    if (sourceType(vault) === "vault") rows.push(...pileRows(vault, "vault"));
  }
  return rows;
}

async function open(actor, type) {
  const { renderAudit } = await import("./viewer.js");
  if (!type || sourceType(actor) !== type) return;
  const subscriptions = [];
  try {
    await foundry.applications.api.DialogV2.wait({
      window: { title: text("history") + " · " + actor.name, resizable: true },
      position: { width: 980 },
      modal: false,
      content: "<section></section>",
      rejectClose: false,
      render: (_event, dialog) => {
        for (const [name, id] of subscriptions.splice(0)) Hooks.off(name, id);
        const content = dialog.element.querySelector(".dialog-content");
        const refresh = renderAudit(content, () => readHistory(actor, type), {
          history: type,
        });
        const changed = (doc) => {
          if (sourceType(actor) !== type) {
            content.replaceChildren();
            void dialog.close({ animate: false });
            return;
          }
          const account =
            type === "banker-qol" && (getVaultLink(doc) || doc.getFlag?.("item-piles", "data")?.type === "vault");
          if (doc === actor || account || doc.documentName === "User") refresh();
        };
        for (const name of ["updateActor", "deleteActor", "updateUser", "deleteUser"])
          subscriptions.push([name, Hooks.on(name, changed)]);
      },
      buttons: [{ action: "close", label: text("close") }],
    });
  } finally {
    for (const [name, id] of subscriptions) Hooks.off(name, id);
  }
}

function show(actor, type) {
  return open(actor, type).catch((error) => reportError(text("history"), error));
}

export function registerNativeHistory() {
  Hooks.on(MODULE_ID + ".nativeHistoryControls", (bar, actor) => {
    const type = sourceType(actor);
    const previous = bar.querySelector("[data-qol-history]");
    if (!type) return previous?.remove();
    if (previous) return;
    const button = document.createElement("button");
    button.dataset.qolHistory = type;
    button.type = "button";
    button.textContent = text("history");
    button.addEventListener("click", () => show(actor, type));
    bar.append(button);
  });
  Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
    const actor = app.station ?? app.document;
    const type = sourceType(actor);
    if (!type) return;
    controls.push({
      action: MODULE_ID + "-history",
      label: translationKey("Audit.history"),
      icon: "fa-solid fa-magnifying-glass",
      onClick: () => show(actor, type),
    });
  });
}
