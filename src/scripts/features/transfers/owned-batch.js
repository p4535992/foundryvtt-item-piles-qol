import { quantity } from "../common/documents.js";
import { changed } from "../item-stacking/service.js";
import { mergeUpdates, needsReview } from "../item-stacking/compatibility.js";
import { creditOperation, debitOperation } from "./inventory.js";

// Stage every destination once. Later rows can add to a new stack or to a previously updated stack.
// Foundry cannot refer to an earlier write in the same modifyBatch request.
export function ownedOperations(target, lines, merge, decisions) {
  const credits = [];
  const debits = [];
  const updates = new Map();
  const created = new Map();
  const path = game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE;
  function extend(item, amount, current, variant) {
    const total = quantity(current) + amount;
    const patch = mergeUpdates(item, current, target, amount, { variant });
    if (!patch || !path || !Number.isSafeInteger(total)) throw changed();
    return { ...patch, [path]: total };
  }
  for (const [index, { item, amount }] of lines.entries()) {
    const choice = decisions.get(index);
    debits.push(debitOperation(item, amount));
    if (Number.isSafeInteger(choice?.incoming)) {
      const data = created.get(choice.incoming);
      if (!data || data.name !== item.name) throw changed();
      const patch = extend(item, amount, data, choice.variant);
      for (const [key, value] of Object.entries(patch)) foundry.utils.setProperty(data, key, value);
      continue;
    }
    const credit = creditOperation(item, target, amount, merge, choice);
    if (credit.action === "create") {
      created.set(index, credit.data[0]);
    } else {
      const row = credit.updates[0];
      const prior = updates.get(row._id);
      if (prior) {
        const original = target.items.get(row._id);
        const current = original.toObject();
        current.uuid = original.uuid;
        for (const [key, value] of Object.entries(prior))
          if (key !== "_id") foundry.utils.setProperty(current, key, value);
        // Keep a third variant separate when earlier choices changed the destination identity.
        if (!choice && needsReview(item, current, amount)) {
          const separate = creditOperation(item, target, amount, false);
          created.set(index, separate.data[0]);
          credits.push(separate);
        } else Object.assign(prior, extend(item, amount, current, choice?.variant ?? "existing"));
        continue;
      }
      updates.set(row._id, row);
    }
    credits.push(credit);
  }
  return [...credits, ...debits];
}
