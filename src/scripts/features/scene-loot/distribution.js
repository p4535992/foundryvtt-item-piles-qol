import { MODULE_ID, translationKey } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { lootContents } from "./contents.js";

const boardFlag = "lootDistribution";
const replyFlag = "lootPreference";
const windows = new Map();
const deliveries = new Set();
const text = (key, data = {}) => game.i18n.format(translationKey("SceneLoot." + key), data);
const escape = (value) => foundry.utils.escapeHTML(value);
const boardOf = (message) => message?.author?.isGM && message.getFlag(MODULE_ID, boardFlag);
const isManager = (message) => game.user.isGM && message.author.id === game.user.id;

function entry(doc) {
  return { token: doc.id, inventory: doc.actor.uuid, name: doc.name, img: doc.texture?.src ?? doc.actor.img };
}

function token(board, entry) {
  const doc = game.scenes.get(board.scene)?.tokens.get(entry.token);
  return doc?.actor?.uuid === entry.inventory ? doc : null;
}

/** Publish a public snapshot. Players can inspect it without being able to open the pile's actor. */
export async function publishLoot(scene, pile, recipients) {
  const existing = game.messages.find((message) => {
    const board = boardOf(message);
    return board && !board.closed && board.pile.inventory === pile.actor.uuid;
  });
  if (existing) {
    ui.notifications.warn(text("AlreadyOpen"));
    await openBoard(existing);
    return "existing";
  }
  const flags = game.itempiles.API.getActorFlagData(pile.actor);
  const items = lootContents(pile.actor, flags.shareItemsEnabled);
  if (!items.length) return false;
  const board = {
    scene: scene.id,
    pile: entry(pile),
    items,
    targets: recipients.map((doc) => ({
      ...entry(doc),
      img: doc.actor.img || doc.texture?.src,
      owners: game.users.filter((u) => !u.isGM && doc.actor.testUserPermission(u, "OWNER")).map((u) => u.id),
    })),
    awards: [],
    closed: false,
    pending: null,
  };
  const message = await CONFIG.ChatMessage.documentClass.create({
    content: `<strong>${escape(text("Distribution"))} · ${escape(pile.name)}</strong><p>${board.targets.map((t) => escape(t.name)).join(", ")}</p>`,
    whisper: [],
    blind: false,
    flags: { [MODULE_ID]: { [boardFlag]: board } },
  });
  await openBoard(message);
  return true;
}

// Each player's public reply belongs to that player. Editing preferences does not require the GM to relay them.
function replies(message, board) {
  const result = new Map();
  for (const msg of game.messages) {
    const reply = msg.getFlag(MODULE_ID, replyFlag);
    if (reply?.board !== message.id || msg.blind || msg.whisper.length || !Array.isArray(reply.items)) continue;
    const target = board.targets.find((t) => t.inventory === reply.target && t.owners.includes(msg.author?.id));
    if (!target) continue;
    result.set(target.inventory + "/" + msg.author.id, {
      msg,
      target: target.inventory,
      user: msg.author.id,
      name: msg.author.name,
      items: board.items.filter((item) => reply.items.includes(item.id)).map((item) => item.id),
    });
  }
  return [...result.values()];
}

async function savePreference(message, targetId, ids) {
  const board = boardOf(message);
  const target = board?.targets.find((t) => t.inventory === targetId);
  if (
    !getSetting("enableSceneLoot") ||
    !target?.owners.includes(game.user.id) ||
    !token(board, target)?.actor.isOwner ||
    board.closed
  )
    return ui.notifications.warn(text("Changed"));
  const items = board.items.filter((item) => item.quantity > 0 && ids.includes(item.id));
  const reply = { board: message.id, target: targetId, items: items.map((item) => item.id) };
  const content = `<strong>${escape(target.name)} · ${escape(board.pile.name)}</strong><p>${escape(items.length ? items.map((i) => i.name).join(", ") : text("NoPreference"))}</p>`;
  const previous = replies(message, board).find((r) => r.user === game.user.id && r.target === targetId)?.msg;
  if (previous) return previous.update({ content, [`flags.${MODULE_ID}.${replyFlag}`]: reply });
  return CONFIG.ChatMessage.documentClass.create({
    content,
    whisper: [],
    blind: false,
    flags: { [MODULE_ID]: { [replyFlag]: reply } },
  });
}

async function award(message, id, targetId, quantity) {
  const board = boardOf(message);
  if (
    !getSetting("enableSceneLoot") ||
    !board ||
    !isManager(message) ||
    board.closed ||
    board.pending ||
    deliveries.has(message.id)
  )
    return;
  const source = token(board, board.pile);
  const target = board.targets.find((t) => t.inventory === targetId);
  const dest = target && token(board, target);
  const api = game.itempiles.API;
  if (
    !source ||
    !dest ||
    canvas.scene?.id !== board.scene ||
    !api.isItemPileLootable(source) ||
    api.isValidItemPile(dest)
  )
    return ui.notifications.warn(text("Changed"));
  const flags = api.getActorFlagData(source.actor);
  const live = lootContents(source.actor, flags.shareItemsEnabled).find((item) => item.id === id);
  const item = board.items.find((i) => i.id === id);
  const attribute = id.startsWith("attribute:");
  if (
    !flags.splitAllEnabled ||
    !item ||
    !live ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    (!attribute && !Number.isSafeInteger(quantity)) ||
    quantity > Math.min(live.quantity, item.quantity)
  )
    return ui.notifications.warn(text("Changed"));
  deliveries.add(message.id);
  try {
    const receipt = { item: id, target: targetId, quantity };
    // Reserve before moving inventory. A disconnected GM must inspect the result before doing anything else.
    await message.update({ [`flags.${MODULE_ID}.${boardFlag}.pending`]: receipt });
    const key = id.slice(id.indexOf(":") + 1);
    const moved = attribute
      ? await api.transferAttributes(source.actor, dest.actor, { [key]: quantity })
      : await api.transferItems(source, dest, [{ _id: key, quantity }]);
    if (moved === false) {
      await message.update({ [`flags.${MODULE_ID}.${boardFlag}.pending`]: null });
      return ui.notifications.warn(text("Changed"));
    }
    if (!moved) throw new Error(text("InspectDelivery"));
    // Transferring a container may also remove its contents. Keep only the published stock still in the pile.
    const remaining = token(board, board.pile);
    const stock = new Map(
      (remaining ? lootContents(remaining.actor, flags.shareItemsEnabled) : []).map((row) => [row.id, row.quantity]),
    );
    const delivered = attribute
      ? moved[key]
      : Array.isArray(moved) && moved.length === 1
        ? moved[0].quantity
        : live.quantity - (stock.get(id) ?? 0);
    if (!Number.isFinite(delivered) || delivered <= 0 || delivered > quantity) throw new Error(text("InspectDelivery"));
    const items = board.items.map((row) => ({
      ...row,
      quantity: Math.min(row.quantity - (row.id === id ? delivered : 0), stock.get(row.id) ?? 0),
    }));
    await message.update({
      [`flags.${MODULE_ID}.${boardFlag}`]: {
        ...board,
        items,
        awards: [...board.awards, { ...receipt, quantity: delivered }],
        pending: null,
        closed: items.every((i) => i.quantity <= 0),
      },
    });
  } finally {
    deliveries.delete(message.id);
  }
}

export function distributionView(message) {
  const board = boardOf(message);
  const answers = replies(message, board).map(({ msg: _message, ...answer }) => answer);
  return {
    board,
    answers,
    manager: isManager(message),
    user: game.user.id,
    preferred: game.user.character?.uuid,
    save: (target, ids) => savePreference(message, target, ids),
    award: (id, target, qty) => award(message, id, target, qty),
    finish: async () => {
      if (!isManager(message) || deliveries.has(message.id) || boardOf(message).closed) return;
      await message.update({ [`flags.${MODULE_ID}.${boardFlag}.closed`]: true });
    },
    error: (e) => reportError(text("Distribution"), e),
  };
}

async function openBoard(message) {
  const { LootDistribution } = await import("./window.js");
  let app = windows.get(message.id);
  if (!app) {
    app = new LootDistribution(message, () => windows.delete(message.id));
    windows.set(message.id, app);
  }
  return app.render({ force: true });
}

export function registerLootChat() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!getSetting("enableSceneLoot") || !boardOf(message)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = "open-loot-distribution";
    button.textContent = text("OpenBoard");
    button.addEventListener("click", () => openBoard(message).catch((e) => reportError(text("Distribution"), e)));
    html.querySelector(".message-content")?.append(button);
  });
  for (const hook of ["createChatMessage", "updateChatMessage", "deleteChatMessage"]) {
    Hooks.on(hook, (message) => {
      const app = windows.get(message.getFlag(MODULE_ID, replyFlag)?.board ?? message.id);
      if (!app) return;
      if (hook === "deleteChatMessage" && app.message.id === message.id) return app.close();
      if (app.rendered) return app.render();
    });
  }
}
