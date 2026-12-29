import { quantity } from "../../../common/documents.js";
import { matches } from "../../../common/service-board/data.js";

const api = () => game.itempiles.API;
export default {
  id: "item-piles",
  isActivable: () =>
    ["getPricesForItem", "getActorItems", "tradeItems"].every((key) => typeof api()?.[key] === "function"),
  describe({ entry, station, stationItems, actor, items }) {
    const order = entry.mode === "order";
    const [seller, buyer] = order ? [actor, station] : [station, actor];
    const data = api().getActorFlagData(station);
    if (order && data.purchaseOnly) return { reason: "purchaseOnly" };
    const stock = order ? items : stationItems();
    const options = [];
    for (const item of stock) {
      if (!matches(item, entry)) continue;
      const flags = item.getFlag("item-piles", "item");
      if (order && flags?.cantBeSoldToMerchants) continue;
      const field = api().QUANTITY_FOR_PRICE_ATTRIBUTE;
      if (field && (foundry.utils.getProperty(item, field) ?? 1) !== 1) continue;
      const price = api().getPricesForItem(item, { seller, buyer, quantity: 1 })?.[0];
      // Delegate standard unit prices only. Composite deals and bundles stay in the native store.
      if (!price?.priceString || !(price.baseCost > 0) || price.prices.some((p) => p.secondary)) continue;
      const max = Math.min(quantity(item), entry.target - entry.progress, price.maxQuantity);
      if (!Number.isSafeInteger(max) || max < 1) continue;
      options.push({
        item: item.id,
        revision: item._stats.modifiedTime,
        img: item.img,
        type: item.type,
        available: quantity(item),
        max,
        price: price.priceString,
        cost: price.baseCost,
      });
    }
    return { options, reason: options.length ? "" : "noTrade" };
  },
  total({ station, actor, entry, choice, amount }) {
    const [seller, buyer] = entry.mode === "order" ? [actor, station] : [station, actor];
    const item = seller.items.get(choice.item);
    if (!item) return;
    const quote = api().getPricesForItem(item, { seller, buyer, quantity: amount })?.[0];
    if (
      quote &&
      quote.maxQuantity >= amount &&
      quote.baseCost === choice.cost &&
      !quote.prices.some((p) => p.secondary)
    )
      return quote.priceString;
  },
  async execute({ station, actor, entry, choice, amount, id }) {
    const [seller, buyer] = entry.mode === "order" ? [actor, station] : [station, actor];
    const item = seller.items.get(choice.item);
    if (!this.total({ station, actor, entry, choice, amount })) return false;
    const sale = await api().tradeItems(seller, buyer, [{ item: item.id, quantity: amount, paymentIndex: 0 }], {
      interactionId: id,
    });
    if (!sale) return false;
    if (!sale.itemDeltas?.some((delta) => delta.quantity === amount && matches(delta.item, entry)))
      throw new Error("Unconfirmed trade");
    return true;
  },
};
