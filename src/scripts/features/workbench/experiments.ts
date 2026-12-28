import type { Experiment } from "./integrations/types.ts";

/** Recheck the selected quantities against a fresh listing for the same actor and system. */
export function validateMix(
  previous: Experiment["components"],
  current: Experiment["components"],
  ingredients: string[],
) {
  if (!previous || !current || !ingredients.length) return false;
  const amounts = new Map<string, number>();
  for (const id of ingredients) amounts.set(id, (amounts.get(id) ?? 0) + 1);
  for (const [id, quantity] of amounts) {
    const shown = previous.find((c) => c.id === id);
    const live = current.find((c) => c.id === id);
    if (
      !shown ||
      !live ||
      shown.name !== live.name ||
      shown.held !== live.held ||
      !Number.isSafeInteger(live.held) ||
      live.held < quantity
    )
      return false;
  }
  return true;
}
