import { registerWrapper } from "../../wrappers.ts";

// System consumption events specify which stacks change. Match the exact document and final quantity once.
const spending = new WeakMap();
function expect(item, remaining) {
  if (
    !item ||
    !(remaining === null || (Number.isSafeInteger(remaining) && remaining >= 0 && remaining < item.system?.quantity))
  )
    return;
  const operation = { remaining, expires: Date.now() + 15000 };
  spending.set(item, operation);
  return () => {
    if (spending.get(item) === operation) spending.delete(item);
  };
}

export function consumed(item, action, changes) {
  const op = spending.get(item);
  if (!op || Date.now() > op.expires || action === "create") return false;
  const remaining = action === "delete" ? null : (changes?.["system.quantity"] ?? changes?.system?.quantity);
  if (remaining !== op.remaining) return false;
  spending.delete(item);
  return true;
}

export function registerConsumption() {
  const prefix = { dnd5e: "dnd5e", "black-flag": "blackFlag" }[game.system.id];
  if (prefix) {
    const cleanup = new WeakMap();
    Hooks.on(prefix + ".activityConsumption", (activity, _config, _message, updates) => {
      if (!updates || !activity.actor || game.user.isGM) return;
      const clear = [];
      for (const id of updates.delete ?? []) clear.push(expect(activity.actor.items.get(id), null));
      for (const patch of updates.item ?? [])
        clear.push(expect(activity.actor.items.get(patch._id), patch["system.quantity"] ?? patch.system?.quantity));
      cleanup.set(updates, clear);
    });
    Hooks.on(prefix + ".postActivityConsumption", (_activity, _config, _message, updates) => {
      for (const clear of cleanup.get(updates) ?? []) clear?.();
      cleanup.delete(updates);
    });
  }
  if (game.system.id !== "pf2e") return;
  for (const type of ["consumable", "ammo"]) {
    if (!CONFIG.PF2E?.Item?.documentClasses?.[type]?.prototype?.consume) continue;
    registerWrapper(
      "CONFIG.PF2E.Item.documentClasses." + type + ".prototype.consume",
      async function (wrapped, count = 1, ...args) {
        if (!this.actor || game.user.isGM || !Number.isSafeInteger(count) || count <= 0) return wrapped(count, ...args);
        const left = this.quantity - (this.uses?.max > 1 ? 1 : count);
        const clear =
          this.uses?.value > count
            ? undefined
            : expect(this, left <= 0 && this.system.uses?.autoDestroy ? null : Math.max(left, 0));
        try {
          return await wrapped(count, ...args);
        } finally {
          clear?.();
        }
      },
    );
  }
}
