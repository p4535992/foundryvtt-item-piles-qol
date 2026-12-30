import { audit } from "../common/audit.js";
import { MODULE_ID, translationKey } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { publishedFor } from "../common/publication.js";
import { canVisit } from "../common/station-access.js";
import { quantity } from "../common/documents.js";
import { debitHistory, stackPath } from "../common/item-identity.js";
import { inventory, rateFor, unitPrice, quote } from "./pricing.js";

export const type = "composter-qol";
export const handler = MODULE_ID + ".compost";
export const key = (name) => translationKey("Composter." + name);
export const label = (name) => game.i18n.localize(key(name));
const busy = new Set();

function documentFor(uuid, kind) {
  if (typeof uuid !== "string" || !/^(?:Actor|Scene)\./.test(uuid)) return;
  const doc = foundry.utils.fromUuidSync(uuid);
  if (doc?.documentName === kind && doc.uuid === uuid) return doc;
}

// The client submits its preview only for comparison. Amounts and currency data come from the GM's documents.
function inspect(request, user) {
  if (
    !request ||
    !game.user.isGM ||
    game.users.activeGM !== game.user ||
    !user?.active ||
    game.users.get(user.id) !== user
  )
    return;
  const station = documentFor(request.station, "Actor"),
    actor = documentFor(request.actor, "Actor");
  const token = request.token && documentFor(request.token, "Token");
  if (
    !station ||
    !actor ||
    actor === station ||
    (request.token && (!token || token.actor !== station)) ||
    (token && !user.isGM && token.parent?.id !== user.viewedScene) ||
    (!token && !user.isGM && !publishedFor(station, user)) ||
    !canVisit(type, station, actor, token, user)
  )
    return;
  const rate = rateFor(station);
  const item = actor.items.get(request.item);
  if (
    rate === undefined ||
    rate !== request.rate ||
    !item ||
    item._stats.modifiedTime !== request.revision ||
    !inventory(actor).includes(item) ||
    quantity(item) !== request.stock ||
    request.amount > request.stock
  )
    return;
  const unit = unitPrice(actor, item);
  const price = quote(unit, request.amount, rate);
  if (!price || price.value !== request.value || unit !== request.unit || (!price.value && request.discard !== true))
    return;
  return { actor, item, station, price };
}

// Compare the actual wallet as a write can be vetoed even if the transaction resolves.
function wallet(actor) {
  const api = game.itempiles.API;
  const currencies = api.getActorCurrencies(actor, { getAll: true, secondary: false, includeHolders: true });
  return currencies.map((coin) => {
    if (coin.type !== "item") return coin.quantity * coin.exchangeRate;
    // The currency cache may still point to an empty wallet just after the first coin stack is created.
    const stacks = api.findSimilarItem(actor.items.contents, coin.data.item, { returnOne: false });
    return stacks.reduce((sum, item) => sum + quantity(item), 0) * coin.exchangeRate;
  });
}

function unchanged(before, after) {
  return before.length === after.length && before.every((value, i) => value === after[i]);
}

export async function receive(request, { user }) {
  if (typeof request?.actor !== "string") return "changed";
  if (busy.has(request.actor)) return "busy";
  busy.add(request.actor);
  try {
    const start = inspect(request, user);
    if (!start) return "changed";
    const { actor, item, price } = start;
    const result = await convert(request, user, start);
    audit(
      actor,
      price.value ? "COMPOST" : "DISCARD",
      {
        station: start.station,
        item: item.name,
        itemUuid: item.uuid,
        quantity: request.amount,
        value: price.net,
        result,
      },
      user,
    );
    return result;
  } catch (error) {
    reportError(label("error"), error);
    return "error";
  } finally {
    busy.delete(request.actor);
  }
}

async function convert(request, user, start) {
  let writing = false;
  try {
    const { actor, item, price } = start;
    const api = game.itempiles.API;
    const amount = request.amount,
      left = request.stock - amount;
    const credit = price.value && new (game.itempiles.Transaction ?? api.Transaction)(actor);
    const balance = credit && wallet(actor);
    if (credit) {
      if (!balance.length || !balance.every(Number.isFinite)) return "changed";
      await credit.appendCurrencyChanges(price.entries);
      const changes = credit.prepare();
      if (
        !changes.itemsToCreate.length &&
        !changes.itemsToUpdate.length &&
        !Object.keys(changes.documentChanges).length
      )
        return "changed";
    }
    const current = inspect(request, user);
    if (current?.item !== item || current.actor !== actor || current.station !== start.station) return "changed";
    if (credit && !unchanged(balance, wallet(actor))) return "changed";
    const before = item.toObject();
    const history = debitHistory(item, request.stock, amount);
    // A module may veto deletion. Never issue money until the exact stack has actually decreased.
    writing = true;
    if (left) await item.update({ [api.ITEM_QUANTITY_ATTRIBUTE]: left, ...history });
    else await item.delete();
    const remaining = actor.items.get(item.id);
    if (left ? !remaining || quantity(remaining) !== left : !!remaining)
      return remaining && quantity(remaining) === request.stock ? "changed" : "inspect";
    if (!credit) return "done";
    if (unchanged(balance, wallet(actor))) {
      const committed = await credit.commit();
      const after = wallet(actor);
      if (!unchanged(balance, after)) {
        const gain = after.reduce((sum, value, i) => sum + (value - balance[i]), 0);
        return committed && after.length === balance.length && Math.abs(gain - price.value) < price.value * 1e-9
          ? "done"
          : "inspect";
      }
      if (committed?.itemDeltas?.length) return "inspect";
    }
    // No payment issued. Revert only our change, without overwriting intervening edits.
    if (actor.items.get(item.id) !== remaining) return "inspect";
    if (left) {
      if (quantity(remaining) !== left) return "inspect";
      const restore = { [api.ITEM_QUANTITY_ATTRIBUTE]: request.stock };
      if (history[stackPath]) restore[stackPath] = before.flags[MODULE_ID].stack;
      await remaining.update(restore);
    } else await actor.createEmbeddedDocuments("Item", [before], { keepId: true, keepEmbeddedIds: true });
    const restored = actor.items.get(item.id);
    return restored && quantity(restored) === request.stock ? "refused" : "inspect";
  } catch (error) {
    reportError(label(writing ? "inspect" : "error"), error);
    return writing ? "inspect" : "error";
  }
}
