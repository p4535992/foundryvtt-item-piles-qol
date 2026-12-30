import { MODULE_ID } from "../../constants.ts";
import { isGroupInventory } from "../common/group-storage.js";
import { activeWriter, day, eventData, validId } from "./events.js";
import { setting, text } from "./settings.js";

const flags = (data) => ({ [MODULE_ID]: data });
const field = (doc, key) => doc?.getFlag(MODULE_ID, key);
const rowLimit = 200;
const check = () => {
  if (!activeWriter() || !setting("enableAuditLog")) throw new Error("No active audit writer");
};

export function owners(actor) {
  if (!actor || actor.pack || actor.isToken || isGroupInventory(actor) || game.itempiles.API.isValidItemPile(actor))
    return [];
  return game.users.filter(
    (user) =>
      !user.isGM &&
      actor.testUserPermission(user, "OWNER") &&
      (user.character?.id === actor.id || ["pc", "character"].includes(actor.type) || actor.ownership?.[user.id] === 3),
  );
}

export function pendingBook(actorId) {
  const id = setting("auditDirectory").actors?.[actorId];
  if (!id) return;
  const entry = game.journal.get(id);
  if (field(entry, "pendingActor") === actorId) return entry;
}

function archive() {
  const id = setting("auditDirectory").archive;
  if (!id) return;
  const entry = game.journal.get(id);
  if (!entry || !field(entry, "auditArchive")) return;
  if (game.users.some((u) => !u.isGM && entry.testUserPermission(u, "LIMITED")))
    throw new Error("Audit archive shared with a player");
  return entry;
}

export function rows() {
  if (!game.user.isGM) return [];
  const book = archive();
  return book ? pagesOf(book).flatMap((page) => field(page, "auditRows")) : [];
}

async function makeBook(data, index) {
  check();
  const entry = await CONFIG.JournalEntry.documentClass.create(data, { renderSheet: false });
  if (!entry) throw new Error("Cannot create audit journal");
  check();
  const directory = foundry.utils.deepClone(setting("auditDirectory"));
  if (index) (directory.actors ??= {})[index] = entry.id;
  else directory.archive = entry.id;
  await game.settings.set(MODULE_ID, "auditDirectory", directory);
  return entry;
}

async function permit(entry, allowed) {
  const access = { default: 0, ...Object.fromEntries(allowed.map((u) => [u.id, 3])) };
  if (foundry.utils.equals(entry.ownership, access)) return;
  check();
  await entry.update({ ownership: access }, { recursive: false, diff: false });
}

function pagesOf(book) {
  return book.pages.filter(
    (p) => Array.isArray(field(p, "auditRows")) && /^\d{4}-\d{2}-\d{2}$/.test(field(p, "auditDay")),
  );
}

export async function append(events) {
  check();
  const book =
    archive() ??
    (await makeBook({
      name: "Item Piles QoL – Audit Log",
      ownership: { default: 0 },
      flags: flags({ auditArchive: true }),
    }));
  const pages = pagesOf(book);
  // Locally generated ids are fresh. Only client reports may be replayed after a lost acknowledgement.
  const known = new Set();
  if (events.some((row) => row.source === "PLAYER_REPORTED")) {
    for (const page of pages) for (const row of field(page, "auditRows")) known.add(row.id);
  }
  const batches = new Map();
  for (const row of events) {
    if (known.has(row.id)) continue;
    known.add(row.id);
    const date = day(row.time);
    if (!batches.has(date)) batches.set(date, []);
    batches.get(date).push(row);
  }
  for (const [date, batch] of batches) {
    const existing = pages.filter((p) => field(p, "auditDay") === date);
    let page = existing.at(-1);
    let count = existing.length;
    while (batch.length) {
      check();
      const previous = field(page, "auditRows") ?? [];
      if (previous.length >= rowLimit) {
        page = undefined;
        continue;
      }
      const added = batch.splice(0, rowLimit - previous.length);
      const records = [...previous, ...added];
      if (page) await page.setFlag(MODULE_ID, "auditRows", records);
      else {
        const name = count ? date + " (" + (count + 1) + ")" : date;
        [page] = await book.createEmbeddedDocuments(
          "JournalEntryPage",
          [{ name, type: "text", flags: flags({ auditDay: date, auditRows: records }) }],
          { renderSheet: false },
        );
        count++;
      }
      const saved = new Set((field(page, "auditRows") ?? []).map((row) => row.id));
      if (!added.every((row) => saved.has(row.id))) throw new Error("Audit archive write refused");
      if (setting("auditConsole")) for (const row of added) console.info(MODULE_ID + "|" + JSON.stringify(row));
    }
  }
}

export async function stage(row) {
  const book = pendingBook(row.actorId);
  if (!book?.isOwner) return false;
  // One new page per operation avoids simultaneous owners replacing each other's pending rows.
  if (!book.pages.get(row.id)) {
    await book.createEmbeddedDocuments(
      "JournalEntryPage",
      [
        {
          _id: row.id,
          name: new Date(row.time).toISOString() + " · " + row.action,
          type: "text",
          flags: flags({ pendingEvent: row }),
        },
      ],
      { keepId: true, renderSheet: false },
    );
  }
  return field(book.pages.get(row.id), "pendingEvent")?.id === row.id;
}

export async function drain(book, actorId, stationLog) {
  check();
  if (pendingBook(actorId) !== book) return;
  const actor = game.actors.get(actorId);
  const incoming = [];
  for (const page of book.pages) {
    const raw = field(page, "pendingEvent");
    if (!validId(page.id) || raw?.id !== page.id || raw.actorId !== actorId) continue;
    const user = game.users.get(page._stats?.createdBy ?? raw.userId);
    if (!user || user.isGM) continue;
    const row = eventData(
      raw,
      actor ?? { id: actorId, uuid: "Actor." + actorId, name: raw.actor },
      user,
      "PLAYER_REPORTED",
    );
    if (row) incoming.push({ page, row, revision: page._stats?.modifiedTime });
  }
  if (!incoming.length) return;
  await append(incoming.map((i) => i.row));
  if (stationLog) for (const { row } of incoming) await stationLog(row);
  check();
  const ids = incoming
    .filter(({ page, revision }) => book.pages.get(page.id) === page && page._stats?.modifiedTime === revision)
    .map((i) => i.page.id);
  if (ids.length) await book.deleteEmbeddedDocuments("JournalEntryPage", ids);
}

export async function synchronize(stationLog) {
  check();
  const directory = setting("auditDirectory");
  const ids = new Set([...Object.keys(directory.actors ?? {}), ...game.actors.map((actor) => actor.id)]);
  for (const id of ids) {
    const actor = game.actors.get(id);
    const allowed = owners(actor);
    let book = pendingBook(id);
    if (!book && allowed.length) {
      book = await makeBook(
        {
          name: text("pending") + " · " + actor.name,
          flags: flags({ pendingActor: id }),
          ownership: { default: 0, ...Object.fromEntries(allowed.map((u) => [u.id, 3])) },
        },
        id,
      );
    }
    if (!book) continue;
    await permit(book, allowed);
    await drain(book, id, stationLog);
  }
  const days = setting("auditRetentionDays");
  const book = archive();
  if (!book || !Number.isInteger(days) || days <= 0) return;
  const cutoff = day(Date.now() - (days - 1) * 86400000);
  const expired = pagesOf(book)
    .filter((p) => field(p, "auditDay") < cutoff)
    .map((p) => p.id);
  check();
  if (expired.length) await book.deleteEmbeddedDocuments("JournalEntryPage", expired);
}
