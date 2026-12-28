import { material, itemTab } from "../items.js";
import { label } from "../../labels.js";

import { description, installed, textOf } from "../details.js";

const id = "sc-simple-sockets";
const api = () => game.modules.get(id)?.api?.sockets;
const setting = (name) => game.settings.get(id, name);
const isGem = (item) =>
  item.type === "loot" &&
  [item.system.type?.value, item.system.type?.subtype, item.getFlag(id, "gemSubtype")].some(
    (t) => t && setting("gemLootSubtypes").includes(t),
  );

// These read helpers are optional exports in SC 2.0.29. If their paths change keep the
// public socket API and leave concealed names, rules and check details to SC.
let readers;
function helpers() {
  return (readers ??= Promise.all(
    [
      "domain/gems/GemConcealmentService",
      "domain/gems/GemDetailsBuilder",
      "domain/gems/GemDamageService",
      "core/ItemResolver",
      "core/services/GemCheckService",
      "core/services/GemInsertionCheckService",
      "core/services/GemRemovalCheckService",
      "core/services/SocketLimitService",
    ].map((file) => installed(id + "/scripts/" + file + ".js").catch(() => ({}))),
  ).then((parts) => Object.assign({}, ...parts)));
}
// Match the declared host restrictions only. Slot scripts run exclusively in the native operation.
function acceptsHost(gem, item) {
  const allowed = gem.getFlag(id, "gemAllowedTypes");
  if (!Array.isArray(allowed) || !allowed.length || allowed.includes("*")) return true;
  const { value, subtype } = item.system.type ?? {};
  return allowed.includes(item.type) || [value, subtype].some((k) => k && allowed.includes(item.type + ":" + k));
}
function check(readers, hostItem, slot, gemItem) {
  const service = gemItem ? readers.GemInsertionCheckService : readers.GemRemovalCheckService;
  if (!service || !readers.GemCheckService) return;
  const plan = service.plan({ hostItem, slot, gemItem });
  if (!plan.required || plan.concealed) return;
  // SC's flat check is exactly one unmodified d20. Skill and tool rolls can still change in their dialog.
  const chance = plan.check?.type === "flat" ? Math.max(0, Math.min(100, (21 - Math.trunc(plan.dc)) * 5)) : undefined;
  return { name: readers.GemCheckService.describeCheck(plan.check), dc: plan.dc, failure: plan.failure, chance };
}
function effects(readers, data) {
  if (!data) return;
  const entries = readers.GemDetailsBuilder?.getNormalizedDamageEntries(data) ?? [];
  const bonuses = entries.map((e) =>
    [readers.GemDamageService?.buildFormula(e), ...(e.types ?? [])].filter(Boolean).join(" "),
  );
  // Gems can carry dormant D&D effect changes that SC enables on insertion.
  // Describe their declared modifiers without evaluating a roll or enabling the effect.
  for (const effect of data.effects ?? []) {
    for (const change of effect.changes ?? []) {
      const match = /^system\.bonuses\.(mwak|rwak|msak|rsak)\.(damage|attack)$/.exec(change.key);
      if (!match || !change.value) continue;
      bonuses.push(label(match[1]) + " · " + label(match[2]) + " " + String(change.value).slice(0, 65));
    }
  }
  const rows = Array.from(data?.effects ?? []).filter(
    (e) => !e.disabled && !e.isSuppressed && !e.flags?.core?.statusId && e.name,
  );
  const stats = [...bonuses, textOf(data?.flags?.[id]?.socketDescription), ...rows.map((e) => textOf(e.name))].filter(
    Boolean,
  );
  return stats.length ? [...new Set(stats)].join(" · ") : description(data);
}
function content(readers, item, slot) {
  if (!readers.GemConcealmentService || readers.GemConcealmentService.isSlotConcealed(item, slot)) return {};
  const gem = readers.ItemResolver?.expandSnapshot(slot?._gemData);
  if (!game.user.isGM && (!gem || gem.system?.identified === false)) return {};
  return { name: slot.gem?.name, img: slot.gem?.img, detail: effects(readers, gem) };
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
  actions: ["insertGem", "removeGem", "addSlot", "repairGem"],
  materials: true,
  accepts: (item, allowed) =>
    setting("socketableItemTypes").includes(item.type) ||
    (allowed("repairGem") && isGem(item) && api().isGemDataBroken?.(item) && !!api().repairGem),
  open: (context) => itemTab(context, "sockets"),
  async inspect({ item, inventory, summary }) {
    const client = api();
    if (isGem(item) && client.isGemDataBroken?.(item)) {
      return {
        hint: "repairRisk",
        actions: client.repairGem ? [{ label: "repairGem", id: "repairGem", warning: "repairRisk" }] : [],
      };
    }
    const [readers, raw, add, remove, create] = await Promise.all([
      helpers(),
      client.getItemSlots(item, { includeSnapshots: !summary }),
      ...["addGem", "removeGem", "addSlot"].map((action) => client.canEditSockets(item, { action })),
    ]);
    const gems = add ? inventory.filter((i) => isGem(i) && !client.isGemDataBroken?.(i) && acceptsHost(i, item)) : [];
    const slots = [],
      actions = [];
    for (const { slotIndex: index, hasGem: filled, slot } of raw) {
      slots.push({ index, filled, ...(filled && !summary ? content(readers, item, slot) : {}) });
      if (filled && remove)
        actions.push({
          id: "remove-" + index,
          index,
          label: "removeGem",
          warning: "removeRisk",
          check: !summary ? check(readers, item, slot) : undefined,
        });
      if (!filled && add) {
        const materials = gems.map((gem) => ({
          ...material(gem),
          detail: summary ? undefined : effects(readers, gem),
          check: summary ? undefined : check(readers, item, slot, gem),
        }));
        actions.push({ id: "insert-" + index, index, label: "insertGem", materials, warning: "insertRisk" });
      }
    }
    if (create && raw.length < (readers.SocketLimitService?.getMaxSockets(item) ?? Infinity))
      actions.push({ id: "addSlot", label: "addSlot" });
    return { slots, actions, blocked: !create && !actions.length, hint: slots.length || create ? "gems" : "noSockets" };
  },
  async apply({ item }, choice, part) {
    const client = api();
    if (choice.id === "repairGem") return resultOf(await client.repairGem(item));
    if (choice.id === "addSlot") return resultOf(await client.addSlot(item));
    if (choice.label === "removeGem") return resultOf(await client.removeGem(item, choice.index));
    return resultOf(await client.addGem(item, part, choice.index));
  },
};
