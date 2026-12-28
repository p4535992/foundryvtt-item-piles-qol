import { material, itemTab } from "../items.js";

const id = "sc-simple-sockets";
const api = () => game.modules.get(id)?.api?.sockets;
const setting = (name) => game.settings.get(id, name);
function gems(inventory, client) {
  const types = setting("gemLootSubtypes");
  return inventory
    .filter(
      (i) =>
        i.type === "loot" &&
        [i.system.type?.value, i.system.type?.subtype, i.getFlag(id, "gemSubtype")].some((t) => types.includes(t)) &&
        !client.isGemDataBroken?.(i),
    )
    .map(material);
}

function resultOf(result) {
  if (result?.reason?.endsWith("-cancelled")) return "cancelled";
  if (result?.reason?.endsWith("-failed") || ["gem-lost", "gem-removed-broken"].includes(result?.reason))
    return "failed";
  if (result?.success === false) return "refused";
  return result?.success && result.changed ? "success" : "unknown";
}

/** @type {import("../types.ts").Provider} */
export default {
  id,
  name: "SC – Simple Sockets",
  icon: "fa-gem",
  version: "2.0.29",
  system: "dnd5e",
  ready: () =>
    ["getItemSlots", "canEditSockets", "addGem", "removeGem", "addSlot"].every((k) => typeof api()?.[k] === "function"),
  accepts: (item) => setting("socketableItemTypes").includes(item.type),
  open: (context) => itemTab(context, "sockets"),
  async inspect({ item, inventory }) {
    const client = api();
    const [raw, add, remove, create] = await Promise.all([
      client.getItemSlots(item),
      ...["addGem", "removeGem", "addSlot"].map((action) => client.canEditSockets(item, { action })),
    ]);
    const slots = raw.map((s) => ({ index: s.slotIndex, filled: s.hasGem }));
    const actions = [];
    const materials = add && slots.some((s) => !s.filled) ? gems(inventory, client) : [];
    for (const { filled, index } of slots) {
      if (filled && remove) actions.push({ id: "remove-" + index, index, label: "removeGem", warning: "removeRisk" });
      if (!filled && add)
        actions.push({ id: "insert-" + index, index, label: "insertGem", materials, warning: "insertRisk" });
    }
    if (create) actions.push({ id: "addSlot", label: "addSlot" });
    return { slots, actions, hint: slots.length || create ? "gems" : "noSockets" };
  },
  async apply({ item }, choice, part) {
    const client = api();
    if (choice.id === "addSlot") return resultOf(await client.addSlot(item));
    if (choice.label === "removeGem") return resultOf(await client.removeGem(item, choice.index));
    return resultOf(await client.addGem(item, part, choice.index));
  },
};
