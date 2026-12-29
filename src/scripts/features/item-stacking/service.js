import { enabled } from "../common/feature-settings.js";
import { compare, count, eligible, needsReview } from "./compatibility.js";
import { chooseStacks, label } from "./dialog.js";

export const active = () => enabled("enableItemStacking") && enabled("stackExactNames");
const revision = (item) => item._stats?.modifiedTime ?? null;
const idOf = (item) => item.id ?? item._id;

export function snapshot(item) {
  return [idOf(item), item.name, item.type, revision(item), count(item)];
}

export function unchanged(actor, state) {
  const item = actor.items.get(state[0]);
  return item && snapshot(item).every((v, i) => v === state[i]);
}

export function changed() {
  return new Error(label("changed"));
}

/** Review a batch once. A missing decision uses native stacking. A null destination forces a new stack. */
export async function review(target, lines, extra = [], reserved = false) {
  const decisions = new Map();
  if (!active() || !lines.length) return decisions;
  const names = new Map();
  for (const { item } of lines) if (eligible(item, reserved)) names.set(item.name, []);
  if (!names.size) return decisions;
  for (const item of [...target.items, ...extra]) names.get(item.name)?.push(item);
  const conflicts = [];
  const first = new Map();
  for (const [index, { item, amount }] of lines.entries()) {
    if (!eligible(item, reserved) || !Number.isSafeInteger(amount) || amount <= 0) continue;
    const matches = names
      .get(item.name)
      .filter((other) => needsReview(item, other, amount))
      .map((other) => ({
        other,
        state: snapshot(other),
        ...compare(item, other, target),
      }));
    // When the destination starts empty, the first incoming row is also a possible destination.
    if (!names.get(item.name).length) {
      const previous = first.get(item.name);
      if (!previous) first.set(item.name, { other: item, amount, index, state: snapshot(item) });
      else if (needsReview(item, previous.other, amount))
        matches.push({ ...previous, ...compare(item, previous.other, target) });
    }
    if (matches.length) conflicts.push({ index, item, amount, matches, source: snapshot(item) });
  }
  if (!conflicts.length) return decisions;
  const choices = enabled("confirmItemStacking")
    ? await chooseStacks(target, conflicts)
    : conflicts.map(({ matches }) =>
        matches.length === 1 && !matches[0].reason ? { index: 0, variant: "incoming" } : null,
      );
  if (!choices) return null;
  for (const [i, { index, item, source, matches }] of conflicts.entries()) {
    const choice = choices[i];
    const match = choice === null ? null : matches[choice?.index];
    if (
      match === undefined ||
      match?.reason ||
      (item.parent && !unchanged(item.parent, source)) ||
      (match && match.index == null && !extra.includes(match.other) && !unchanged(target, match.state))
    )
      throw changed();
    const decision = match?.index != null ? { incoming: match.index } : { destination: match?.state ?? null };
    if (match) decision.variant = choice.variant;
    decisions.set(index, decision);
  }
  return decisions;
}

export function resolveChoice(target, item, decision, amount, extra = [], reserved = false) {
  const state = decision.destination;
  if (state === null) return null;
  const other = Array.isArray(state) && (target.items.get(state[0]) ?? extra.find((o) => idOf(o) === state[0]));
  if (
    !active() ||
    !eligible(item, reserved) ||
    !other ||
    !needsReview(item, other, amount) ||
    !snapshot(other).every((v, i) => v === state[i]) ||
    compare(item, other, target).reason
  )
    throw changed();
  return other;
}
