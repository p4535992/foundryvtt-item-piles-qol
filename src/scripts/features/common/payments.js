import { MODULE_ID } from "../../constants.ts";

/** Item Piles hooks may cancel an otherwise valid payment. */
export function completed(result) {
  return !!result && (!Array.isArray(result) || result.length > 0);
}

/** Record the intent before changing inventory. An uncertain outcome requires inspection, never a blind retry. */
export async function reservePayment(user, key, details) {
  if (user.getFlag(MODULE_ID, key)) throw new Error(game.i18n.localize(MODULE_ID + ".Payments.Inspect"));
  const id = foundry.utils.randomID();
  const path = `flags.${MODULE_ID}.${key}`;
  if (!(await user.update({ [path]: { id, ...details } })) || user.getFlag(MODULE_ID, key)?.id !== id)
    throw new Error(game.i18n.localize(MODULE_ID + ".Payments.Inspect"));
  return async (changes = {}) => {
    if (user.getFlag(MODULE_ID, key)?.id !== id || !(await user.update({ ...changes, [path]: null })))
      throw new Error(game.i18n.localize(MODULE_ID + ".Payments.Inspect"));
  };
}
