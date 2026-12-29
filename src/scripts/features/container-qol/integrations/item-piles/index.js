import { quantity } from "../../../common/documents.js";
import { matches } from "../../../common/service-board/data.js";

export default {
  id: "item-piles",
  isActivable: () => typeof game.itempiles.API.transferItems === "function",
  describe({ items, entry }) {
    const options = items
      .filter((item) => matches(item, entry))
      .map((item) => ({
        item: item.id,
        revision: item._stats.modifiedTime,
        img: item.img,
        type: item.type,
        available: quantity(item),
        max: Math.min(quantity(item), entry.target - entry.progress),
      }))
      .filter((o) => Number.isSafeInteger(o.max) && o.max > 0);
    return { options, reason: options.length ? "" : "noMatch" };
  },
  async execute({ station, actor, choice, amount, id }) {
    const moved = await game.itempiles.API.transferItems(actor, station, [{ _id: choice.item, quantity: amount }], {
      interactionId: id,
    });
    if (!moved || !moved.length) return false;
    if (moved.reduce((n, d) => n + d.quantity, 0) !== amount) throw new Error("Unconfirmed delivery");
    return true;
  },
};
