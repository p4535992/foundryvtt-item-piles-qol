/** Owned moves and recipient-confirmed transfers. @module */
import { audit } from "../common/audit.js";
import { MODULE_ID } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { quantity } from "../common/documents.js";
import { moduleSocket } from "../../socket/module-socket.ts";
import {
  available,
  canTransfer,
  creditOperation,
  debitOperation,
  recipientFor,
  resolveDocument,
  selectableItems,
  writeBatch,
} from "./inventory.js";
import { chooseQuantity, confirmTransfer, label, notify } from "./dialogs.js";
import { reportError } from "../../logger.ts";
import { allow } from "../closing-time/runtime/access.js";
import { review, snapshot, unchanged } from "../item-stacking/service.js";
import { ownedOperations } from "./owned-batch.js";

function reportTransfer(item, target, amount, interaction) {
  audit(item.parent, "TRANSFER", {
    station: target.name,
    provider: "QoL",
    document: item,
    quantity: amount,
    interaction,
  });
}

function checkAvailability(source, target) {
  if (!allow(source, "transfer") || !allow(target, "transfer")) throw new Error(label("Changed"));
}

const channel = `module.${MODULE_ID}`;
const offers = new Map();
const sending = new Set();
const receiving = new Set();
const timeout = 120_000;
let writes = Promise.resolve();

// Serialize module-initiated writes on this client, including concurrent additions to the same stack.
function write(operation) {
  const result = writes.then(operation);
  writes = result.catch(() => {});
  return result;
}

function allowed() {
  return (
    getSetting("enableTransfers") &&
    game.settings.get("item-piles", "enableGivingItems") &&
    Boolean(game.users.activeGM || getSetting("enableGmLessTransfers"))
  );
}

function documents(offer) {
  return { item: resolveDocument(offer.itemUuid), target: resolveDocument(offer.targetUuid) };
}

function check(offer) {
  const { item, target } = documents(offer);
  const sender = game.users.get(offer.sender);
  const recipient = game.users.get(offer.recipient);
  if (
    !sender?.active ||
    !recipient?.active ||
    !canTransfer(item, target) ||
    !item.parent.testUserPermission(sender, "OWNER") ||
    !target.testUserPermission(recipient, "OWNER") ||
    !available(item, offer.amount)
  )
    throw new Error(label("Changed"));
  return { item, target };
}

function sameOffer(a, b) {
  return (
    a &&
    b &&
    ["id", "sender", "recipient", "itemUuid", "targetUuid", "amount", "merge"].every((key) => a[key] === b[key])
  );
}

function receipt(offer) {
  return game.users.get(offer.recipient).getFlag(MODULE_ID, `receipts.${offer.id}`);
}

function finish(id, status) {
  const entry = offers.get(id);
  if (!entry) return;
  offers.delete(id);
  clearTimeout(entry.timer);
  entry.resolve(status);
}

function outgoing(id, user) {
  const entry = offers.get(id);
  if (entry?.offer.recipient !== user.id) throw new Error(label("Expired"));
  return entry.offer;
}

function registerOffer(offer) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish(offer.id, "Expired"), timeout);
    offers.set(offer.id, { offer, timer, resolve });
    game.socket.emit(channel, { type: "TRANSFER_REQUEST", id: offer.id, sender: game.user.id, to: offer.recipient });
  });
}

// The authenticated recipient authorizes this exact offer. Preserve a reservation across disconnects.
function accept({ id, recipientCredit }, { user }) {
  return write(async () => {
    const offer = outgoing(id, user);
    const { item, target } = check(offer);
    const pending = item.getFlag(MODULE_ID, "pending");
    if (pending && !sameOffer(offer, pending)) throw new Error(label("Busy"));
    if (!pending && !allowed()) throw new Error(label("Disabled"));
    if (!pending) checkAvailability(item.parent, target);
    if (!pending && game.users.activeGM && offer.merge && recipientCredit !== true) {
      clearTimeout(offers.get(id).timer);
      try {
        if (!(await moveWithItemPiles(item, target, offer.amount))) {
          finish(id, "Declined");
          return "Declined";
        }
      } catch (error) {
        finish(id, "Interrupted");
        throw error;
      }
      finish(id, "Completed");
      return "Completed";
    }
    if (!pending) {
      await item.setFlag(MODULE_ID, "pending", offer);
      if (!sameOffer(item.getFlag(MODULE_ID, "pending"), offer)) throw new Error(label("Changed"));
    }
    return "Prepared";
  });
}

// Recipient inventory and its durable receipt are one server-side batch.
async function credit(offer, decision) {
  const { item, target } = check(offer);
  if (!target.isOwner || !sameOffer(item.getFlag(MODULE_ID, "pending"), offer)) throw new Error(label("Changed"));
  if (sameOffer(receipt(offer), offer)) return;
  // The receiving User owns this receipt even if the token or credited stack later disappears.
  const mark = {
    documentName: "User",
    updates: [{ _id: game.user.id, [`flags.${MODULE_ID}.receipts.${offer.id}`]: offer }],
  };
  await writeBatch([creditOperation(item, target, offer.amount, offer.merge, decision), { action: "update", ...mark }]);
}

function commit({ id }, { user }) {
  return write(async () => {
    const offer = outgoing(id, user);
    const { item, target } = check(offer);
    if (
      !item.parent.isOwner ||
      !sameOffer(item.getFlag(MODULE_ID, "pending"), offer) ||
      !sameOffer(receipt(offer), offer)
    )
      throw new Error(label("Changed"));
    await writeBatch([debitOperation(item, offer.amount)]);
    reportTransfer(item, target, offer.amount, id);
    finish(id, "Completed");
    return true;
  });
}

// Broadcast packets only wake the selected client. Both the offer and each decision use targeted native queries.
async function receive(message) {
  if (
    message?.type !== "TRANSFER_REQUEST" ||
    message.to !== game.user.id ||
    typeof message.id !== "string" ||
    !/^[a-zA-Z0-9]{16}$/.test(message.id) ||
    receiving.has(message.id) ||
    !game.users.get(message.sender)?.active
  )
    return;
  const { id, sender } = message;
  const ask = (action, data = {}) => moduleSocket.executeAsUser(action, sender, { id, ...data }, { timeout: 30_000 });
  receiving.add(id);
  try {
    const offer = await ask("TRANSFER_DETAILS");
    if (!offer || offer.id !== id || offer.sender !== sender || offer.recipient !== game.user.id) return;
    const { item, target } = check(offer);
    const credited = sameOffer(receipt(offer), offer);
    const reserved = sameOffer(item.getFlag(MODULE_ID, "pending"), offer);
    if (!credited && ((!reserved && !allowed()) || !(await confirmTransfer(item, target, offer.amount)))) {
      await ask("TRANSFER_DECLINED");
      return;
    }
    // Keep the receiver's inventory private. A reviewed gift uses the existing receipt protocol even with a GM.
    const decisions =
      !credited && offer.merge ? await review(target, [{ item, amount: offer.amount }], [], reserved) : new Map();
    if (!decisions) return await ask("TRANSFER_DECLINED");
    const decision = decisions.get(0);
    const result = await ask("TRANSFER_ACCEPT", { recipientCredit: !!decision });
    if (result === "Prepared") {
      await write(() => credit(offer, decision));
      await ask("TRANSFER_COMMIT");
      await game.user.unsetFlag(MODULE_ID, `receipts.${id}`);
    } else if (result === "Declined") return;
    else if (result !== "Completed") throw new Error(label("Changed"));
    notify("Completed");
  } catch (error) {
    // Surface a remote failure immediately while retaining any persisted, accepted reservation for retry.
    try {
      await ask("TRANSFER_FAILED");
    } catch {
      /* Sender may have disconnected or expired. */
    }
    reportError(label("Move"), error);
  } finally {
    receiving.delete(id);
  }
}

/** Install protocol endpoints after Item Piles is ready on this client. */
export function registerTransferSocket() {
  const auth = { authorize: (user) => user.active };
  moduleSocket.register(
    "TRANSFER_DETAILS",
    ({ id }, { user }) => {
      const offer = offers.get(id)?.offer;
      return offer?.recipient === user.id ? offer : null;
    },
    auth,
  );
  moduleSocket.register(
    "TRANSFER_DECLINED",
    ({ id }, { user }) =>
      write(async () => {
        const offer = outgoing(id, user);
        const { item } = documents(offer);
        if (sameOffer(receipt(offer), offer)) throw new Error(label("Changed"));
        if (item?.parent.isOwner && sameOffer(item.getFlag(MODULE_ID, "pending"), offer))
          await item.unsetFlag(MODULE_ID, "pending");
        finish(id, "Declined");
        return true;
      }),
    auth,
  );
  moduleSocket.register(
    "TRANSFER_FAILED",
    ({ id }, { user }) =>
      write(() => {
        outgoing(id, user);
        finish(id, "Interrupted");
        return true;
      }),
    auth,
  );
  moduleSocket.register("TRANSFER_ACCEPT", accept, auth);
  moduleSocket.register("TRANSFER_COMMIT", commit, auth);
  game.socket.on(channel, receive);
}

async function moveWithItemPiles(item, target, amount) {
  return transferEntries(item.parent, target, [{ _id: item.id, quantity: amount }]);
}

async function transferEntries(source, target, entries) {
  checkAvailability(source, target);
  const result = await game.itempiles.API.transferItems(source, target, entries);
  if (result === false) return false;
  if (!result || (Array.isArray(result) && !result.length)) throw new Error(label("Changed"));
  return true;
}

/** Recheck the selection before a single Item Piles transfer or an owner-authorized Foundry batch. */
export async function moveOwnedSelection(source, target, entries) {
  if (!getSetting("enableTransfers") || !entries?.length) return false;
  const items = entries.map((entry) => source.items.get(entry._id));
  if (new Set(items).size !== items.length || items.some((item) => !item)) {
    notify("Changed", true);
    return false;
  }
  if (items.some((item) => sending.has(item.uuid))) {
    notify("Busy", true);
    return false;
  }
  for (const item of items) sending.add(item.uuid);
  try {
    return await write(async () => {
      const valid = () => {
        const eligible = new Set(selectableItems(source));
        return (
          getSetting("enableTransfers") &&
          target?.isOwner &&
          resolveDocument(source.uuid) === source &&
          resolveDocument(target.uuid) === target &&
          items.every(
            (item, index) =>
              eligible.has(item) && canTransfer(item, target) && available(item, entries[index].quantity),
          )
        );
      };
      if (!valid()) {
        notify("Changed", true);
        return false;
      }
      if (game.users.activeGM) {
        if (!(await transferEntries(source, target, entries))) return false;
      } else {
        checkAvailability(source, target);
        const merge = getSetting("autoMergeStacks");
        const lines = items.map((item, index) => ({ item, amount: entries[index].quantity }));
        const before = items.map(snapshot);
        const inventory = Array.from(target.items, snapshot);
        const choices = merge ? await review(target, lines) : new Map();
        if (!choices) return false;
        if (
          !valid() ||
          game.users.activeGM ||
          merge !== getSetting("autoMergeStacks") ||
          before.some((state) => !unchanged(source, state)) ||
          inventory.length !== Array.from(target.items).length ||
          inventory.some((state) => !unchanged(target, state))
        ) {
          notify("Changed", true);
          return false;
        }
        checkAvailability(source, target);
        await writeBatch(ownedOperations(target, lines, merge, choices));
        for (const { item, amount } of lines) reportTransfer(item, target, amount);
      }
      notify("Completed");
      return true;
    });
  } finally {
    for (const item of items) sending.delete(item.uuid);
  }
}

/** Continue the original offer using its stored destination and transaction id. */
export async function resumeTransfer(item) {
  const pending = item?.getFlag(MODULE_ID, "pending");
  if (!pending || pending.sender !== game.user.id || !item.parent?.isOwner) return false;
  const target = resolveDocument(pending.targetUuid);
  if (!target || !canTransfer(item, target)) {
    notify("Changed", true);
    return false;
  }
  return initiateTransfer(item, target);
}

async function moveOwned(item, target, amount) {
  if (!getSetting("bypassConfirmForOwnedActors") && !(await confirmTransfer(item, target, amount))) return false;
  const moved = await write(async () => {
    const merge = getSetting("autoMergeStacks");
    const decisions = !game.users.activeGM && merge ? await review(target, [{ item, amount }]) : new Map();
    if (!decisions) return false;
    if (
      !item.parent.isOwner ||
      !target.isOwner ||
      !canTransfer(item, target) ||
      !available(item, amount) ||
      item.getFlag(MODULE_ID, "pending")
    )
      throw new Error(label("Changed"));
    if (!getSetting("enableTransfers")) throw new Error(label("Disabled"));
    checkAvailability(item.parent, target);
    if (game.users.activeGM && merge) return moveWithItemPiles(item, target, amount);
    await writeBatch([creditOperation(item, target, amount, merge, decisions.get(0)), debitOperation(item, amount)]);
    reportTransfer(item, target, amount);
    return true;
  });
  if (!moved) return false;
  notify("Completed");
  return true;
}

/** Start or resume a single transfer using live Actor and Item documents. */
export async function initiateTransfer(item, target) {
  if (!canTransfer(item, target) || !item.parent.isOwner) return false;
  if (sending.has(item.uuid)) {
    notify("Busy", true);
    return false;
  }
  sending.add(item.uuid);
  try {
    const pending = item.getFlag(MODULE_ID, "pending");
    if (pending && (pending.sender !== game.user.id || pending.targetUuid !== target.uuid)) {
      notify("Resume", true);
      return false;
    }
    if (!pending && (!getSetting("enableTransfers") || (!target.isOwner && !allowed()))) {
      notify("Disabled", true);
      return false;
    }
    const recipient = pending ? game.users.get(pending.recipient) : recipientFor(target);
    if ((pending || !target.isOwner) && !recipient?.active) {
      notify("Offline", true);
      return false;
    }
    if ((pending || !target.isOwner) && !recipient.can("QUERY_USER")) {
      notify("QueryPermission", true);
      return false;
    }
    const amount = pending?.amount ?? (await chooseQuantity(item, quantity(item)));
    if (amount == null) return false;
    if (!pending && (!allow(item.parent, "transfer") || !allow(target, "transfer"))) return false;
    if (!available(item, amount)) {
      notify("Changed", true);
      return false;
    }
    if (!pending && target.isOwner) return await moveOwned(item, target, amount);
    const offer = pending || {
      id: foundry.utils.randomID(),
      sender: game.user.id,
      recipient: recipient.id,
      itemUuid: item.uuid,
      targetUuid: target.uuid,
      amount,
      merge: getSetting("autoMergeStacks"),
    };
    check(offer);
    notify("Requested");
    const result = await registerOffer(offer);
    notify(result, result === "Expired" || result === "Interrupted");
    return result === "Completed";
  } finally {
    sending.delete(item.uuid);
  }
}
