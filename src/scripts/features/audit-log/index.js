import { logStation, registerStationLogs, wantsStation } from "./station.js";
import { publicItem } from "../identification/index.js";
import { MODULE_ID } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { activity } from "../common/audit.js";
import { registerGMRequest, requestGM, serialQueue } from "../common/gm-requests.js";
import { accepts, activeWriter, eventData } from "./events.js";
import { append, owners, stage, synchronize } from "./journal.js";
import { observe } from "./observe.js";
import { registerNativeHistory } from "./native.js";
import { registerSettings, setting, text } from "./settings.js";

const query = MODULE_ID + ".reportActivity";
const write = serialQueue();
const send = serialQueue();
const fail = (error) => reportError(text("error"), error);
const cachePrefix = () => MODULE_ID + ".pending." + game.world.id + "." + game.user.id + ".";
let warned = false;

// A single inventory operation can publish dozens of document hooks in the same turn.
// Share one archive update and acknowledge each sender only after the batch is persisted.
let batch;
function save(row) {
  if (!batch) {
    const events = [];
    const saved = write(async () => {
      batch = undefined;
      await append(events);
    });
    batch = { events, saved };
  }
  batch.events.push(row);
  return batch.saved;
}

// Only accept reports for the authenticated sender's own character. Never trust a client-supplied source.
async function receive(data, { user }) {
  const actor = game.actors.get(data?.actorId);
  if (!actor || (!user.isGM && !owners(actor).includes(user))) return false;
  const row = eventData(data, actor, user, "PLAYER_REPORTED");
  if (!row) return false;
  const local = logStation(row);
  if (accepts(row)) await save(row);
  await local;
  return true;
}

async function deliver(row) {
  if (game.users.activeGM && (game.user.isGM || game.user.can("QUERY_USER"))) {
    try {
      if (await requestGM(query, row)) return true;
    } catch (error) {
      fail(error);
    }
  }
  return !accepts(row) || (!game.user.isGM && (await stage(row)));
}

async function submit(row) {
  try {
    if (await deliver(row)) return;
  } catch (error) {
    fail(error);
  }
  // An owner without a pre-provisioned Journal may not create world Journals.
  localStorage.setItem(cachePrefix() + row.id, JSON.stringify(row));
  if (!warned) {
    ui.notifications.warn(text("cached"));
    warned = true;
  }
}

async function retry() {
  const prefix = cachePrefix();
  for (const key of Object.keys(localStorage).filter((key) => key.startsWith(prefix))) {
    try {
      const row = JSON.parse(localStorage.getItem(key));
      if (row?.userId !== game.user.id || key !== prefix + row.id) continue;
      // userConnected can fire while the GM is still loading modules and cannot answer queries.
      // A writable Journal acknowledges the handoff even if the GM disconnects immediately.
      const saved = game.user.isGM ? await deliver(row) : await stage(row);
      if (saved) localStorage.removeItem(key);
    } catch (error) {
      fail(error);
    }
  }
}

function record(actor, action, details = {}, user = game.user, source = "GM_VERIFIED") {
  const writer = activeWriter();
  if (details.document)
    details = { ...details, item: publicItem(details.document).name, itemUuid: details.document.uuid };
  const row = eventData(
    { ...details, action, id: foundry.utils.randomID(), time: Date.now() },
    actor,
    user,
    writer ? source : "PLAYER_REPORTED",
  );
  if (!row) return;
  if (writer) {
    void logStation(row);
    if (accepts(row)) save(row).catch(fail);
  } else if (user.id === game.user.id && (accepts(row) || wantsStation(row))) send(() => submit(row)).catch(fail);
}

export const auditLog = {
  registerSettings,
  activate(host) {
    if (!game.journal) return;
    registerStationLogs();
    registerNativeHistory();
    registerGMRequest(query, receive);
    Hooks.on(activity, record);
    if (!setting("enableAuditLog")) return;
    observe(host, record);
    let timer;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!setting("enableAuditLog")) return;
        if (activeWriter()) write(() => synchronize(logStation)).catch(fail);
        send(retry).catch(fail);
      }, 200);
    }
    for (const name of ["userConnected", "createUser", "deleteUser", "createActor", "deleteActor"])
      Hooks.on(name, schedule);
    Hooks.on("updateUser", (_user, changes) => {
      if ("role" in changes || "character" in changes || "active" in changes) schedule();
    });
    Hooks.on("updateActor", (_actor, changes) => {
      if ("ownership" in changes || "type" in changes) schedule();
    });
    Hooks.on("createJournalEntryPage", (page) => {
      if (activeWriter() && page.getFlag(MODULE_ID, "pendingEvent")) schedule();
    });
    for (const hook of ["createSetting", "updateSetting"]) {
      Hooks.on(hook, (doc) => {
        if (doc.key === MODULE_ID + ".auditRetentionDays" || doc.key === MODULE_ID + ".auditDirectory") schedule();
      });
    }
    if (!game.user.isGM) {
      for (const hook of ["createJournalEntry", "updateJournalEntry"]) {
        Hooks.on(hook, (book) => {
          if (book.isOwner && book.getFlag(MODULE_ID, "pendingActor")) schedule();
        });
      }
    }
    schedule();
  },
};
