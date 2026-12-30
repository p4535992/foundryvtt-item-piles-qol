import CONSTANTS from "./constants.js";
import * as lib from "./lib.js";
import { registerGMRequest, requestGM, serialQueue } from "../common/gm-requests.js";
import { audit } from "../common/audit.js";
import { completed, reservePayment } from "../common/payments.js";
import { serviceAllowed } from "../common/service-access.js";
import { getVaultLink } from "../common/vault-link.js";
import { isGroupInventory } from "../common/group-storage.js";

const handler = CONSTANTS.MODULE_NAME + ".auctioneer.offer";
const enqueue = serialQueue();

export function registerOffers() {
  registerGMRequest(handler, ({ houseUuid, actorUuid, uuid, price }, { user }) =>
    placeOffer(fromUuidSync(houseUuid), fromUuidSync(actorUuid), user, uuid, price),
  );
}

export function submitOffer(house, actor, uuid, price) {
  if (!actor) return "Changed";
  if (!game.users.activeGM) return placeOffer(house, actor, game.user, uuid, price);
  return requestGM(handler, { houseUuid: house.uuid, actorUuid: actor.uuid, uuid, price });
}

function eligible(house, actor, user) {
  if (
    house?.documentName !== "Actor" ||
    actor?.documentName !== "Actor" ||
    actor.pack ||
    isGroupInventory(actor) ||
    house.pack ||
    house.uuid === actor.uuid ||
    !user.active ||
    game.users.get(user.id) !== user ||
    (game.users.activeGM ? game.users.activeGM !== game.user : game.user !== user)
  )
    return false;
  const flags = lib.getAuctioneerActorFlags(house);
  if (!flags.enabled || flags.type !== CONSTANTS.AUCTIONEER || !serviceAllowed(house, flags.type, user, false))
    return false;
  if (
    !user.isGM &&
    (flags.auctioneerClosed ||
      (flags.entryItem?.data && !game.itempiles.API.findSimilarItem(actor.items, flags.entryItem.data)))
  )
    return false;
  return (
    actor.testUserPermission(user, "OWNER") ||
    (game.users.activeGM &&
      flags.allowBankerVaults &&
      game.itempiles.API.isItemPileVault(actor) &&
      getVaultLink(actor)?.vaultUserId === user.id)
  );
}

/** A null price requests the house's current buyout. All balances come from live documents. */
export function placeOffer(house, actor, user, uuid, price) {
  return enqueue(async () => {
    if (!eligible(house, actor, user)) return "Changed";
    const live = () => lib.getAuctioneerData(house, user).auctionsMap[uuid];
    const auction = live();
    const buyout = price === null;
    if (
      !auction ||
      auction.expired ||
      auction.cancelled ||
      auction.claimed ||
      auction.won ||
      auction.actorUuid === actor.uuid ||
      (auction.user === user && !user.isGM)
    )
      return "Changed";
    if (buyout && (!auction.buyoutPrice || !auction.buyoutPriceData)) return "Changed";
    if (!buyout && (!auction.startPrice || typeof price !== "string" || !price.trim())) return "Bid";
    const total = buyout ? auction.buyoutPriceData : lib.getPriceFromData(price);
    if (
      !Number.isFinite(total.totalPrice) ||
      total.totalPrice <= 0 ||
      (!buyout &&
        (total.totalPrice <= auction.bidPriceData.totalPrice ||
          total.totalPrice < auction.actualMininumBidPriceData.totalPrice))
    )
      return "Bid";

    const bids = lib.getUserBids(user);
    const previous = bids.findLast((b) => b.auctionUuid === uuid && !b.toMigrate && !b.claimed);
    const full = buyout ? auction.buyoutPrice : total.basePriceString;
    const cost = previous ? game.itempiles.API.calculateCurrencies(full, previous.price) : full;
    const payment = lib.getPriceFromData(cost, actor);
    if (!payment.canBuy || !(payment.totalPrice > 0)) return "Funds";

    const finish = await reservePayment(user, "pendingAuction", {
      action: buyout ? "buyout" : "bid",
      uuid,
      actorUuid: actor.uuid,
      cost,
    });
    const check = live();
    if (
      !eligible(house, actor, user) ||
      !check ||
      check.expired ||
      check.won ||
      check.cancelled ||
      check.claimed ||
      check.bidPrice !== auction.bidPrice ||
      check.buyoutPrice !== auction.buyoutPrice
    ) {
      await finish();
      return "Changed";
    }
    const entry = {
      id: foundry.utils.randomID(),
      userId: user.id,
      actorUuid: actor.uuid,
      auctionUuid: uuid,
      price: full,
      date: lib.evaluateFoundryTime(house),
    };
    if (!completed(await lib.removeCurrencies(actor, cost))) {
      await finish();
      return "Funds";
    }
    for (const bid of bids) if (bid.auctionUuid === uuid) bid.toMigrate = true;
    const changes = { [CONSTANTS.BIDS_FULL_FLAG]: bids };
    if (buyout) changes[CONSTANTS.BUYOUTS_FULL_FLAG] = [...lib.getUserBuyouts(user), entry];
    else bids.push(entry);
    await finish(changes);
    audit(
      actor,
      buyout ? "BUYOUT" : "BID",
      {
        station: house,
        document: auction.item,
        quantity: auction.quantity,
        value: full,
        interaction: entry.id,
        provider: "Auctioneer QoL",
      },
      user,
    );
    return true;
  });
}
