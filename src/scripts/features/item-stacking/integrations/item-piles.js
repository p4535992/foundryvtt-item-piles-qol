import { registerWrapper } from "../../../wrappers.ts";
import { unidentified } from "../../identification/index.js";
import { vaultPermissions } from "../../common/vault-storage.js";
import { debitHistory, history, stackPath } from "../../common/item-identity.js";
import { compare, count, eligible, incomingHistory, mergeUpdates, needsReview } from "../compatibility.js";
import { active, changed, resolveChoice, review, snapshot, unchanged } from "../service.js";
import { label } from "../dialog.js";

// The public transfer API forwards only the original item ID, quantity and Item Piles flags.
// Carry an untrusted destination choice for this call only. Never accept document patches from a client.
const marker = "itemPilesQolChoice";
const outgoing = new WeakMap();
const moved = new WeakMap();
const processing = new WeakMap();
const watched = new WeakMap();
const cancelled = new WeakSet();
const separate = new WeakSet();
const itemId = (i) => (typeof i === "string" ? i : (i?._id ?? i?.item?._id ?? i?.id));

// Several providers can prepare more than one destination before a single commit.
// Check the earliest snapshot again after every operator has finished reviewing.
function watch(transaction, item) {
  if (!item?.parent?.items || !item.id) return;
  if (!watched.has(transaction)) watched.set(transaction, new Map());
  const rows = watched.get(transaction);
  if (!rows.has(item)) rows.set(item, snapshot(item));
}
const actorOf = (doc) => {
  const resolved = typeof doc === "string" ? foundry.utils.fromUuidSync(doc) : doc;
  return resolved?.actor ?? resolved;
};
const currencyIds = (actor) =>
  new Set(
    (game.itempiles.API.getActorCurrencies?.(actor, { getAll: true }) ?? [])
      .filter((c) => c.type === "item")
      .map((c) => c.id ?? c.data?.item?._id)
      .filter(Boolean),
  );

async function transfer(wrapped, from, to, entries, options) {
  if (!active() || !Array.isArray(entries)) return wrapped(from, to, entries, options);
  const source = actorOf(from),
    target = actorOf(to);
  const api = game.itempiles.API;
  const canRead =
    target?.isOwner ||
    (target &&
      source?.isOwner &&
      api.isItemPileVault?.(target) &&
      vaultPermissions(target, api.getActorFlagData(target), source, game.user).view);
  if (!source?.items || !target?.items || !canRead) return wrapped(from, to, entries, options);
  const currency = currencyIds(source);
  const lines = entries.map((entry) => {
    const item = source.items.get(itemId(entry));
    return item && !currency.has(item.id) ? { item, amount: entry.quantity ?? count(item) } : {};
  });
  const choices = await review(target, lines);
  if (!choices) return false;
  if (!choices.size) return wrapped(from, to, entries, options);
  const reviewed = entries.map((entry, i) => {
    const choice = choices.get(i);
    if (!choice) return entry;
    const { item, amount } = lines[i];
    const intent = { choice, source: snapshot(item), target: target.uuid, amount };
    const flags = { ...entry.flags?.["item-piles"]?.item, [marker]: intent };
    return { _id: item.id, quantity: amount, flags: { "item-piles": { item: flags } } };
  });
  return wrapped(from, to, reviewed, options);
}

async function debit(transaction, wrapped, entries, options) {
  const decisions = new Map();
  const clean = entries.map((entry) => {
    const intent = entry.flags?.[marker];
    if (!intent) return entry;
    const item = transaction.document.items.get(itemId(entry));
    if (
      !item ||
      !Array.isArray(intent.source) ||
      intent.source[0] !== item.id ||
      !unchanged(transaction.document, intent.source) ||
      entry.quantity !== intent.amount ||
      !Number.isSafeInteger(intent.amount) ||
      intent.amount < 1 ||
      intent.amount > count(item)
    )
      throw changed();
    decisions.set(item.id, intent);
    const flags = { ...entry.flags };
    delete flags[marker];
    return { ...entry, flags };
  });
  if (decisions.size) outgoing.set(transaction, decisions);
  await wrapped(clean, options);
  for (const change of transaction.items.values()) {
    if (change.isNew || change.type !== "item" || change.quantity.delta >= 0) continue;
    const item = change.source;
    watch(transaction, item);
    const patch = debitHistory(item, count(item), -change.quantity.delta);
    if (patch[stackPath]) change.dataUpdates = { ...change.dataUpdates, ...patch };
  }
}

// Item Piles 3.4.0 reuses the prepared source deltas in appendDeltas. Keep metadata out of the socket response.
function prepare(wrapped, ...args) {
  const result = wrapped(...args);
  for (const delta of result.itemDeltas) {
    if (delta.type !== "item" || delta.quantity >= 0) continue;
    const item = this.document.items.get(delta.item._id);
    if (!item) continue;
    moved.set(delta, { item, state: snapshot(item), intent: outgoing.get(this)?.get(item.id) });
  }
  if (cancelled.has(this)) cancelled.add(result.itemsToCreate);
  if (
    separate.has(this) &&
    game.itempiles.API.isItemPileVault?.(this.document) &&
    result.itemsToCreate.some((item) => !Number.isFinite(item.flags?.["item-piles"]?.item?.x))
  ) {
    ui.notifications.warn(label("space"));
    cancelled.add(result.itemsToCreate);
    cancelled.add(this);
  }
  return result;
}

function raw(item, amount) {
  const data = item.toObject?.() ?? foundry.utils.deepClone(item);
  foundry.utils.setProperty(data, game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE, amount);
  return data;
}

function pending(transaction) {
  return Array.from(transaction.items.values()).filter((c) => c.isNew && c.type === "item" && !c.holderType);
}

// The transaction calls this synchronously after the system's item transformer. Only override a reviewed row.
function destination(wrapped, data, options) {
  const context = processing.get(this);
  if (!context || options?.remove || options?.type !== "item") return wrapped(data, options);
  // A masked document and its serialized data can have different names. Do not
  // resolve this case as an operator's choice between two identified variants.
  if (unidentified(data)) {
    separate.add(this);
    return {};
  }
  const line = context.find(
    (row) =>
      !row.used && row.item?.name === data.name && row.item.type === data.type && (!row.id || row.id === data._id),
  );
  if (!line) return wrapped(data, options);
  line.used = true;
  const { item, amount, decision } = line;
  if (line.source && !unchanged(item.parent, line.source)) throw changed();
  if (unidentified(item)) {
    separate.add(this);
    return {};
  }
  const target = this.document;
  const creations = pending(this);
  let result;
  if (Number.isSafeInteger(decision?.incoming)) {
    const source = context[decision.incoming]?.creation;
    const pendingCreation = creations.find((c) => c.source === source);
    if (!pendingCreation || item.name !== source.name || compare(item, source, target).reason) throw changed();
    result = { pendingCreation };
  } else if (decision) {
    const other = resolveChoice(
      target,
      item,
      decision,
      amount,
      creations.map((c) => c.source),
    );
    const creation = creations.find((c) => c.source === other);
    result = creation ? { pendingCreation: creation } : other ? { existingItem: other } : {};
    if (!other) separate.add(this);
  } else result = wrapped(data, options);
  const other = result.existingItem ?? result.pendingCreation?.source;
  const incoming = incomingHistory(item, amount, line.total);
  if (!other) {
    line.creation = data;
    if (incoming && (line.source || history(item).length || decision))
      foundry.utils.setProperty(data, stackPath, incoming);
    return result;
  }
  // Protect reservations and unreviewed collisions, including extra rows in the same inbound batch.
  if (!decision && (!eligible(other) || needsReview(item, other, amount))) {
    separate.add(this);
    if (incoming) foundry.utils.setProperty(data, stackPath, incoming);
    return {};
  }
  if (!decision && !history(other).length && !history(item).length) return result;
  if (other.name !== item.name || !eligible(other)) return result;
  watch(this, other);
  const change = result.pendingCreation ?? this.getItemChange(other);
  const current = raw(other, change.quantity.value);
  for (const [path, value] of Object.entries(change.dataUpdates ?? {})) foundry.utils.setProperty(current, path, value);
  if (!current._stats?.compendiumSource && other.uuid) current.uuid = other.uuid;
  const updates = mergeUpdates(item, current, target, amount, {
    total: line.total,
    variant: decision?.variant ?? "existing",
  });
  if (!updates) throw changed();
  if (change.isNew) {
    for (const [path, value] of Object.entries(updates)) foundry.utils.setProperty(change.source, path, value);
  } else change.dataUpdates = { ...change.dataUpdates, ...updates };
  return result;
}

async function append(wrapped, entries, options = {}) {
  if (
    !active() ||
    !entries?.length ||
    !this.document?.items ||
    options.type === "currency" ||
    options.create ||
    options.set ||
    options.onlyDelta
  )
    return wrapped(entries, options);
  if (options.remove) return debit(this, wrapped, entries, options);
  const target = this.document;
  const currency = currencyIds(target);
  const lines = entries.map((entry) => {
    const prior = moved.get(entry);
    const item = prior?.item ?? entry.item ?? entry;
    const amount = Math.abs(entry.quantity ?? count(item));
    if (
      entry.type === "currency" ||
      currency.has(itemId(item)) ||
      (!unidentified(item) && !eligible(item)) ||
      !Number.isSafeInteger(amount) ||
      amount < 1
    )
      return {};
    if (prior?.intent && (prior.intent.target !== target.uuid || prior.intent.amount !== amount)) throw changed();
    return {
      id: itemId(item),
      item,
      amount,
      source: prior?.state,
      decision: prior?.intent?.choice,
      total: prior ? count(item) : Math.max(amount, Math.abs(count(item))),
    };
  });
  if (!lines.some((line) => line.item)) return wrapped(entries, options);
  const extra = pending(this).map((c) => c.source);
  const choices = await review(
    target,
    lines.map((line) => (line.decision ? {} : line)),
    extra,
  );
  if (!choices) {
    cancelled.add(this);
    return;
  }
  if (choices.size || lines.some((line) => line.decision)) {
    for (const line of lines) if (line.item) watch(this, line.item);
  }
  for (const [index, decision] of choices) lines[index].decision = decision;
  processing.set(this, lines);
  try {
    await wrapped(entries, options);
    if (lines.some((line) => line.decision && !line.used)) throw changed();
  } finally {
    processing.delete(this);
  }
}

function allow(payload) {
  return !cancelled.has(payload?.itemsToCreate ?? payload);
}

/** Keep native validation, vault placement, hooks, logs and rollback on the original transaction. */
export function registerItemPiles(host) {
  const proto = host.Transaction?.prototype;
  if (
    !proto?.findTargetForItem ||
    !proto.appendItemChanges ||
    !proto.getItemChange ||
    !proto.prepareItemChanges ||
    !host.Transaction.commitAll
  )
    return;
  const prefix = "game.itempiles.Transaction.";
  registerWrapper(prefix + "prototype.prepareItemChanges", prepare);
  registerWrapper(prefix + "prototype.findTargetForItem", destination, "MIXED");
  registerWrapper(prefix + "prototype.appendItemChanges", append, "MIXED");
  registerWrapper(
    prefix + "commitAll",
    function (wrapped, transactions) {
      if (transactions.some((tx) => cancelled.has(tx))) throw new Error(label("cancel"));
      for (const tx of transactions) {
        for (const [item, state] of watched.get(tx) ?? []) {
          if (!item.parent || !unchanged(item.parent, state)) throw changed();
        }
      }
      return wrapped(transactions);
    },
    "MIXED",
  );
  registerWrapper("game.itempiles.API.transferItems", transfer, "MIXED");
  const hooks = host.hooks;
  const on = (name, fn) => {
    if (name) Hooks.on(name, fn);
  };
  on(hooks.ITEM.PRE_ADD, (_actor, items) => allow(items));
  for (const event of [
    hooks.ITEM.PRE_TRANSFER,
    hooks.ITEM.PRE_TRANSFER_ALL,
    hooks.ITEM.PRE_TRADE,
    hooks.PRE_COMBINE_ITEM_PILES,
    hooks.PRE_TRANSFER_EVERYTHING,
  ]) {
    on(event, (_a, first, _b, second) => allow(first) && allow(second));
  }
  on(hooks.PILE?.PRE_SPLIT_INVENTORY, (_actor, _source, targets) => Object.values(targets).every(allow));
  on(hooks.PILE?.PRE_REFRESH_INVENTORY, (_actor, stock) => allow(stock));
}
