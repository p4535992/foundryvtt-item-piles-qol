import constants from "../auctioneer/constants.js";
import { getAuctioneerActorFlags, evaluateFoundryTime, getUserAuctions, newListing } from "../auctioneer/lib.js";
import { message } from "./stock.js";

/** The same duration range and primary denomination as the house's normal posting form. */
export async function chooseAuctionDelivery(actor) {
  const flags = getAuctioneerActorFlags(actor);
  const limits = Object.keys(constants.AUCTION_TIME_LIMITS);
  const first = Math.max(0, limits.indexOf(flags.minTimeLimit));
  const durations = limits.slice(first, Math.max(first, limits.indexOf(flags.maxTimeLimit)) + 1);
  const currency = game.itempiles.API.CURRENCIES.find((c) => c.primary) ?? game.itempiles.API.CURRENCIES[0];
  const esc = foundry.utils.escapeHTML;
  const option = (key) => {
    const [, count, unit] = key.match(/^(\d+)([a-z]+)s$/);
    const name = new Intl.NumberFormat(game.i18n.lang, { style: "unit", unit, unitDisplay: "long" }).format(
      Number(count),
    );
    return `<option value="${key}">${esc(name)}</option>`;
  };
  return foundry.applications.api.DialogV2.wait({
    window: { title: message("AuctionDelivery") },
    position: { width: Math.min(510, window.innerWidth - 24) },
    modal: true,
    rejectClose: false,
    content: `<p>${esc(message("AuctionHint", { actor: actor.name }))}</p><div class="form-group"><label>${esc(message("Bid", { unit: currency?.abbreviation?.replace("{#}", "").trim() || "" }))}</label><input aria-label="${esc(message("Amount"))}" name="bid" type="number" min="0" step="any" value="1"></div><div class="form-group"><label>${esc(message("Duration"))}</label><select name="duration" aria-label="${esc(message("Duration"))}">${durations.map(option).join("")}</select></div>`,
    buttons: [
      { action: "inventory", label: message("Inventory"), callback: () => ({ publish: false }) },
      {
        action: "publish",
        label: message("Publish"),
        disabled: !currency,
        callback: (_event, button) => {
          const amount = button.form.elements.bid.valueAsNumber;
          const duration = button.form.elements.duration.value;
          if (!currency || !Number.isFinite(amount) || amount <= 0 || !durations.includes(duration))
            throw new Error(message("InvalidBid"));
          return { publish: true, duration, price: currency.abbreviation.replace("{#}", String(amount)) };
        },
      },
    ],
  });
}

/** GM-generated stock enters the auction ledger directly, like posting without a deposit. */
export async function publishLots(actor, entries, terms) {
  const flags = getAuctioneerActorFlags(actor);
  const date = evaluateFoundryTime(actor),
    expiryDate = evaluateFoundryTime(actor, terms.duration);
  const rows = entries.map(({ item, quantity }) =>
    newListing(actor, {
      actorUuid: actor.uuid,
      itemData: item,
      quantity,
      startPrice: terms.price,
      duration: terms.duration,
      bidVisibility: flags.auctionBidVisibility === "user" ? "visible" : flags.auctionBidVisibility,
      reserveLimitVisibility: flags.reserveLimitVisibility === "user" ? "visible" : flags.reserveLimitVisibility,
      date,
      expiryDate,
    }),
  );
  return game.user.setFlag(constants.MODULE_NAME, constants.AUCTIONS_FLAG, [...getUserAuctions(), ...rows]);
}
