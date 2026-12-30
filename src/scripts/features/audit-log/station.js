import { MODULE_ID, translationKey } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { editableActor } from "../common/documents.js";
import { serialQueue } from "../common/gm-requests.js";
import { canVisit } from "../common/station-access.js";
import { activeWriter } from "./events.js";
import { text } from "./settings.js";

const actions = new Map([
  ["workbench-qol", ["CRAFT", "EXPERIMENT", "DEPOSIT_RECIPE", "LINK_RECIPE", "UNLINK_RECIPE"]],
  ["enchanter-qol", ["ENCHANT"]],
  ["quartermaster-qol", ["DEPOSIT", "WITHDRAW"]],
  ["appraiser-qol", ["APPRAISE"]],
  ["composter-qol", ["COMPOST", "DISCARD"]],
  ["merchant-qol", ["ORDER", "OFFER"]],
  ["container-qol", ["REWARD", "COLLECT"]],
]);
const queue = serialQueue();
const fail = (error) => reportError(text("stationError"), error);

function kind(station) {
  const pile = station?.getFlag?.("item-piles", "data");
  if (!pile?.enabled) return;
  if (["merchant", "container"].includes(pile.type)) {
    const variant = station.getFlag(MODULE_ID, "service");
    if (variant === pile.type + "-qol") return variant;
    return;
  }
  return pile.type;
}

function resolveActor(uuid) {
  if (
    typeof uuid !== "string" ||
    !/^(?:Actor\.|Scene\.[a-zA-Z0-9]+\.Token\.[a-zA-Z0-9]+\.Actor\.)[a-zA-Z0-9]+$/.test(uuid)
  )
    return;
  const doc = foundry.utils.fromUuidSync(uuid);
  if (doc?.documentName === "Actor" && doc.uuid === uuid) return doc;
}

const enabled = (station) => !!station && station.getFlag(MODULE_ID, "stationLogging") !== false;
const manageable = (station) => editableActor(station) && actions.has(kind(station));
export function wantsStation(row) {
  const station = resolveActor(row?.stationUuid);
  return enabled(station) && actions.get(kind(station))?.includes(row.action);
}

function entries(station) {
  const list = station.getFlag(MODULE_ID, "stationLog");
  return Array.isArray(list)
    ? list.filter((row) => Number.isSafeInteger(row?.time) && row.time > 0 && row.time <= 8640000000000000)
    : [];
}

// Native merchant transactions, vault moves and auctions already have their own history.
// Keep the extra service receipts on the station, outside the host's type-specific log schema.
export function logStation(row) {
  if (!row?.stationUuid) return;
  return queue(async () => {
    const station = resolveActor(row.stationUuid);
    if (!activeWriter() || !manageable(station) || !wantsStation(row)) return;
    if (row.source === "PLAYER_REPORTED") {
      const actor = resolveActor(row.actorUuid);
      const user = game.users.get(row.userId);
      const type = kind(station);
      if (
        !user ||
        !["workbench-qol", "enchanter-qol", "quartermaster-qol"].includes(type) ||
        !canVisit(type, station, actor, null, user)
      )
        return;
    }
    const previous = entries(station);
    if (previous.some((entry) => entry.id === row.id)) return;
    // Keep only public receipt fields on a potentially shared actor.
    const { id, time, user, actor, action, item, quantity, value, provider, result, source } = row;
    const receipt = {
      id,
      time,
      user,
      actor,
      action,
      item,
      quantity,
      value,
      provider,
      result,
      source,
      station: station.name,
    };
    await station.setFlag(MODULE_ID, "stationLog", [receipt, ...previous].slice(0, 200));
  }).catch(fail);
}

async function open(station) {
  if (!manageable(station)) return;
  const { renderAudit } = await import("./viewer.js");
  const block = document.createElement("section");
  const label = document.createElement("label");
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.checked = enabled(station);
  label.append(toggle, document.createTextNode(text("stationEnabled")));
  const clear = document.createElement("button");
  clear.type = "button";
  clear.textContent = text("clear");
  clear.style.cssText = "float:right;width:auto";
  const list = document.createElement("section");
  block.append(clear, label, list);
  const refresh = () => renderAudit(list, () => (manageable(station) ? entries(station) : []));
  refresh();
  toggle.addEventListener("change", async () => {
    toggle.disabled = true;
    try {
      if (manageable(station)) await station.setFlag(MODULE_ID, "stationLogging", toggle.checked);
    } catch (error) {
      fail(error);
    } finally {
      toggle.checked = enabled(station);
      toggle.disabled = false;
    }
  });
  clear.addEventListener("click", async () => {
    if (
      !manageable(station) ||
      !(await foundry.applications.api.DialogV2.confirm({
        window: { title: text("clear") },
        content: text("clearHint"),
        rejectClose: false,
      }))
    )
      return;
    await queue(async () => {
      if (manageable(station)) await station.setFlag(MODULE_ID, "stationLog", []);
    }).catch(fail);
    refresh();
  });
  return foundry.applications.api.DialogV2.wait({
    window: { title: text("stationTitle") + " · " + station.name, resizable: true },
    position: { width: 1080 },
    modal: false,
    content: "<section></section>",
    rejectClose: false,
    render: (_event, dialog) => dialog.element.querySelector(".dialog-content").replaceChildren(block),
    buttons: [{ action: "close", label: text("close") }],
  });
}

export function registerStationLogs() {
  Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
    const station = app.station ?? app.document;
    if (!manageable(station)) return;
    controls.push({
      action: MODULE_ID + "-log",
      label: translationKey("Audit.stationTitle"),
      icon: "fa-solid fa-clock-rotate-left",
      onClick: () => open(station).catch(fail),
    });
  });
  Hooks.on(MODULE_ID + ".stationControls", (bar, station) => {
    if (!manageable(station)) return;
    const button = document.createElement("button");
    button.dataset.qolLog = "";
    button.type = "button";
    button.textContent = text("stationTitle");
    button.addEventListener("click", () => open(station).catch(fail));
    bar.append(button);
  });
}
