import { quantity } from "../common/documents.js";
import { publicItem } from "../identification/index.js";
import { activeWriter } from "./events.js";
import { owners } from "./journal.js";
import { setting } from "./settings.js";

function resolve(ref) {
  const doc = typeof ref === "string" ? foundry.utils.fromUuidSync(ref) : ref;
  return doc?.actor ?? doc;
}

function numbers(data) {
  return Object.entries(data ?? {})
    .filter(([, n]) => Number.isFinite(n))
    .map(([k, n]) => k + "=" + n)
    .join(", ");
}

// The active GM sees the broadcast. Without a GM only the initiating client records local changes.
function witness(id) {
  const user = game.users.get(id);
  if (user && (activeWriter() || (!game.users.activeGM && user.id === game.user.id))) return user;
}

function documents(record) {
  function itemChange(action, item, changes, id) {
    const user = witness(id);
    const actor = item.parent;
    if (!user || actor?.documentName !== "Actor" || !owners(actor).length) return;
    if (
      changes &&
      !(
        game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE &&
        foundry.utils.hasProperty(changes, game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE)
      ) &&
      !("name" in changes)
    )
      return;
    const currency = item.isCoinage === true;
    if (!setting(currency ? "auditCurrency" : "auditInventory")) return;
    record(
      actor,
      action,
      { item: publicItem(item).name, itemUuid: item.uuid, quantity: quantity(item), provider: "Foundry" },
      user,
      "GM_OBSERVED",
    );
  }
  Hooks.on("createItem", (item, _opts, id) => itemChange("CREATE_ITEM", item, null, id));
  Hooks.on("deleteItem", (item, _opts, id) => itemChange("DELETE_ITEM", item, null, id));
  Hooks.on("updateItem", (item, changes, _opts, id) => itemChange("UPDATE_ITEM", item, changes, id));
  Hooks.on("updateActor", (actor, changes, _opts, id) => {
    const user = witness(id);
    if (!user || !setting("auditCurrency") || !changes.system || !owners(actor).length) return;
    const value = numbers(foundry.utils.flattenObject(changes.system.currency ?? changes.system.coins ?? {}));
    if (value) record(actor, "SET_CURRENCY", { value, provider: "Foundry" }, user, "GM_OBSERVED");
  });
}

// Observe public post-operation hooks independently of the merchant and vault log flags.
export function observe(host, record) {
  documents(record);
  const hooks = host.hooks ?? {};
  function listen(name, callback) {
    if (name)
      Hooks.on(name, (...args) => {
        if (setting("auditItemPiles") && activeWriter()) callback(...args);
      });
  }
  function movement(source, target, items, id, interaction, action, value = "") {
    const user = witness(id);
    if (!user) return;
    const from = resolve(source),
      to = resolve(target);
    const incoming = from && host.API.isValidItemPile(from);
    const actor = incoming || !from ? to : from;
    const station = actor === to ? from : to;
    if (!actor) return;
    const verb = action ?? (incoming ? "WITHDRAW" : to && host.API.isValidItemPile(to) ? "DEPOSIT" : "TRANSFER");
    const info = { station: station?.name, interaction, provider: "Item Piles", value };
    for (const delta of items ?? []) {
      const item = delta.item ?? delta.data?.item;
      record(
        actor,
        verb,
        { ...info, item: item ? publicItem(item).name : delta.name, itemUuid: item?.uuid, quantity: delta.quantity },
        user,
        "GM_OBSERVED",
      );
    }
    if (!items?.length && value) record(actor, verb, info, user, "GM_OBSERVED");
  }
  listen(hooks.ITEM?.TRADE, (seller, buyer, prices, id, interaction) => {
    const merchant = resolve(seller);
    const buy = merchant && host.API.isValidItemPile(merchant);
    movement(seller, buyer, prices?.buyerReceive, id, interaction, buy ? "BUY" : "SELL", prices?.basePriceString);
  });
  for (const name of ["TRANSFER", "TRANSFER_ALL"]) {
    listen(hooks.ITEM?.[name], (from, to, items, id, interaction) => movement(from, to, items, id, interaction));
    listen(hooks.CURRENCY?.[name], (from, to, items, attributes, id, interaction, coins) =>
      movement(
        from,
        to,
        [],
        id,
        interaction,
        "MOVE_CURRENCY",
        numbers(coins) ||
          numbers(attributes) ||
          numbers(Object.fromEntries((items ?? []).map((d) => [d.item?.name, d.quantity]))),
      ),
    );
    listen(hooks.ATTRIBUTE?.[name], (from, to, attributes, id, interaction) =>
      movement(from, to, [], id, interaction, "MOVE_ATTRIBUTE", numbers(attributes)),
    );
  }
  for (const name of ["ADD", "REMOVE", "UPDATE"]) {
    listen(hooks.ITEM?.[name], (target, items, id, interaction) =>
      movement(null, target, items, id, interaction, name + "_ITEMS"),
    );
    listen(hooks.CURRENCY?.[name], (target, items, attributes, id, interaction, coins) =>
      movement(null, target, items, id, interaction, name + "_CURRENCY", numbers(coins) || numbers(attributes)),
    );
  }
  listen(hooks.TRANSFER_EVERYTHING, (from, to, items, attributes, id, interaction, coins) =>
    movement(
      Array.isArray(from) ? null : from,
      to,
      items,
      id,
      interaction,
      "TRANSFER_ALL",
      numbers({ ...attributes, ...coins }),
    ),
  );
}
