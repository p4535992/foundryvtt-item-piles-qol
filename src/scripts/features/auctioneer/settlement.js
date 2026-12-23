import CONSTANTS from "./constants.js";
import * as lib from "./lib.js";
import { serialQueue } from "../common/gm-requests.js";
import { completed, reservePayment } from "../common/payments.js";
import { serviceAllowed } from "../common/service-access.js";

const enqueue = serialQueue();
const sum = (values) =>
  values.filter(Boolean).reduce((a, b) => (a ? game.itempiles.API.calculateCurrencies(a, b, false) : b), "");

export function refundable(auction) {
  const bid = auction.highestOwnedBid;
  return !!(
    bid &&
    !bid.claimed &&
    !bid.toMigrate &&
    auction.won?.user !== game.user &&
    (auction.won || auction.cancelled || auction.expired)
  );
}

export function sold(auction) {
  return auction.user === game.user && auction.won && !auction.cancelled && !auction.claimed && !auction.toMigrate;
}

export function unsold(auction) {
  return (
    auction.user === game.user &&
    auction.expired &&
    !auction.won &&
    !auction.cancelled &&
    !auction.claimed &&
    !auction.toMigrate
  );
}

export function won(auction) {
  return auction.won?.user === game.user && !auction.won.claimed && !auction.won.toMigrate && !auction.cancelled;
}

/** Re-read the seller's list after the confirmation dialog, in the same queue as collection. */
export function relist(house, actor, uuid, quote, waive = false) {
  return enqueue(async () => {
    if (!actor || (waive && !game.user.isGM) || !serviceAllowed(house, CONSTANTS.AUCTIONEER)) return false;
    const current = lib.getAuctioneerData(house).auctionsMap[uuid];
    if (!current || !unsold(current)) return false;
    const deposit = (lib.getAuctioneerActorFlags(house).auctionDeposit && current.depositPrice) || false;
    if (deposit !== quote) return false;

    const auctions = lib.getUserAuctions();
    const previous = auctions.find((lot) => lot.uuid === uuid);
    if (!previous) return false;
    const next = lib.newListing(house, {
      ...previous,
      date: lib.evaluateFoundryTime(house),
      expiryDate: lib.evaluateFoundryTime(house, previous.duration),
      depositPrice: waive ? false : deposit,
    });
    const finish = await reservePayment(game.user, "pendingAuction", {
      action: "relist",
      uuid,
      actorUuid: actor.uuid,
      cost: next.depositPrice,
    });
    if (
      !serviceAllowed(house, CONSTANTS.AUCTIONEER) ||
      (next.depositPrice && !completed(await lib.removeCurrencies(actor, next.depositPrice)))
    ) {
      await finish();
      return false;
    }
    Object.assign(previous, { claimed: true, toMigrate: true, claimedDate: next.date });
    await finish({ [CONSTANTS.AUCTIONS_FULL_FLAG]: [...auctions, next] });
    return true;
  });
}

/** Never pay from a cached row. An individual button and Collect all use the same live records. */
function collect(house, actor, requested, action, matches, prepare) {
  return enqueue(async () => {
    if (!actor || !serviceAllowed(house, CONSTANTS.AUCTIONEER)) return false;
    const ids = new Set(requested.map((a) => a.uuid));
    const rows = lib.getAuctioneerData(house).auctions.filter((a) => ids.has(a.uuid) && matches(a));
    if (!rows.length) return false;
    const claimed = { claimed: true, toMigrate: true, claimedDate: lib.evaluateFoundryTime(house) };
    const { changes, currencies, items } = prepare(rows, claimed);
    const finish = await reservePayment(game.user, "pendingAuction", {
      action,
      actorUuid: actor.uuid,
      lots: rows.map((a) => a.uuid),
      currencies,
    });
    const moved = items
      ? await lib.addItems(actor, items)
      : !currencies || completed(await lib.addCurrencies(actor, currencies));
    if (!completed(moved)) {
      await finish();
      return false;
    }
    await finish(changes);
    return { currencies, count: items?.length };
  });
}

export function refundBids(house, actor, requested) {
  return collect(house, actor, requested, "refund", refundable, (rows, claimed) => {
    const ids = new Set(rows.map((a) => a.highestOwnedBid.id));
    const bids = lib.getUserBids().map((b) => (ids.has(b.id) ? { ...b, ...claimed } : b));
    return { changes: { [CONSTANTS.BIDS_FULL_FLAG]: bids }, currencies: sum(rows.map((a) => a.highestOwnedBid.price)) };
  });
}

export function collectSales(house, actor, requested) {
  return collect(house, actor, requested, "sale", sold, (rows, claimed) => {
    const rate = lib.feeRate(lib.getAuctioneerActorFlags(house));
    const fees = new Map();
    const proceeds = [];
    for (const auction of rows) {
      const price = auction.won.price;
      const fee = rate ? game.itempiles.API.calculateCurrencies(price, rate) : "";
      fees.set(auction.uuid, fee);
      if (rate < 1) proceeds.push(fee ? game.itempiles.API.calculateCurrencies(price, fee) : price);
      proceeds.push(auction.depositPrice);
    }
    const auctions = lib
      .getUserAuctions()
      .map((a) => (fees.has(a.uuid) ? { ...a, ...claimed, houseProceeds: fees.get(a.uuid) } : a));
    return { changes: { [CONSTANTS.AUCTIONS_FULL_FLAG]: auctions }, currencies: sum(proceeds) };
  });
}

export function collectItems(house, actor, requested, winners) {
  return collect(house, actor, requested, winners ? "won" : "return", winners ? won : unsold, (rows, claimed) => {
    const items = rows.map((a) => ({ item: a.item.toObject(), quantity: a.quantity }));
    const ids = new Set(rows.map((a) => (winners ? a.won.id : a.uuid)));
    const mark = (entry) => (ids.has(entry.id) ? { ...entry, ...claimed } : entry);
    const changes = winners
      ? {
          [CONSTANTS.BIDS_FULL_FLAG]: lib.getUserBids().map(mark),
          [CONSTANTS.BUYOUTS_FULL_FLAG]: lib.getUserBuyouts().map(mark),
        }
      : {
          [CONSTANTS.AUCTIONS_FULL_FLAG]: lib
            .getUserAuctions()
            .map((a) => (ids.has(a.uuid) ? { ...a, ...claimed } : a)),
        };
    return { items, changes };
  });
}
