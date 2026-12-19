import { quantity } from "../transfers/inventory.js";

/** Read the same transferable items and currencies that Item Piles exposes for the source actor. */
export function lootContents(actor, includeItems) {
  const api = game.itempiles.API;
  const items = includeItems
    ? api.getActorItems(actor).map((item) => ({
        id: "item:" + item.id,
        name: item.name,
        img: item.img,
        quantity: quantity(item),
      }))
    : [];
  for (const currency of api.getActorCurrencies(actor)) {
    if (currency.quantity <= 0) continue;
    const attribute = currency.type === "attribute";
    const key = attribute ? (currency.path ?? currency.data.path) : currency.id;
    if (key)
      items.push({
        id: (attribute ? "attribute:" : "item:") + key,
        name: game.i18n.localize(currency.name),
        img: currency.img,
        quantity: currency.quantity,
      });
  }
  return items.filter((item) => item.quantity > 0);
}
