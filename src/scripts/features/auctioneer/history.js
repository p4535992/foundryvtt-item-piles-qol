import CONSTANTS from "./constants.js";
import { dateTimeToString, getAuctioneerActorFlags, getLogData } from "./lib.js";

const actions = {
  AuctionCreatedLog: "LIST",
  BidLog: "BID",
  BidUpdateLog: "RAISE",
  BuyoutLog: "BUYOUT",
  ExpiredAuctionLog: "EXPIRE",
  SuccessfulExpiredAuctionLog: "AUCTION_WON",
  SuccessfulBuyoutAuctionLog: "BOUGHT_OUT",
  CancelledAuctionLog: "CANCEL",
  ClaimedAuctionLog: "CLAIM_PAYMENT",
  ClaimedExpiredAuctionLog: "RECLAIM",
  ClaimedBidLog: "CLAIM_ITEM",
  ClaimedBuyoutLog: "CLAIM_ITEM",
  ClaimedLostBidLog: "REFUND",
};

// Keep the same lots and events as the GM's Logs tab. Never serialize the underlying documents.
export function auctionHistory(house) {
  if (!game.user.isGM) return [];
  const flags = getAuctioneerActorFlags(house);
  const calendar = flags.timeType !== CONSTANTS.AUCTION_TIME_TYPE_KEYS.REAL_TIME && window.SimpleCalendar?.api;
  return getLogData(house).flatMap((lot) =>
    lot.events.map(({ data, type, id, date }) => {
      const action = actions[type];
      const auction = data.auction ?? data;
      const value =
        data.price ??
        (action === "LIST"
          ? auction.startPrice || auction.buyoutPrice
          : ["AUCTION_WON", "BOUGHT_OUT", "CLAIM_PAYMENT"].includes(action)
            ? auction.won?.price
            : "");
      return {
        id,
        time: date,
        ...(calendar ? { calendarTime: dateTimeToString(house, date) } : {}),
        user: data.user?.name ?? "",
        actor: data.actor?.name ?? "",
        item: auction.item?.name ?? "",
        action: action ?? type,
        quantity: auction.quantity,
        value: value ?? "",
        interaction: lot.id,
        station: house.name,
        stationUuid: house.uuid,
        provider: "Auctioneer QoL",
      };
    }),
  );
}
