import { audit } from "../common/audit.js";
import { MODULE_ID } from "../../constants.ts";
import { usableItem } from "../identification/index.js";
import { searchableItem } from "../common/item-search.js";
import { reviewedInventory } from "../common/inventory-actions.js";
import { logger } from "../../logger.ts";
import { hiddenPileItem, quantity } from "../common/documents.js";
import { renderSheet } from "../common/document-sheet.ts";
import { isGroupCarrier } from "../common/group-storage.js";
import { confirmation } from "../common/confirmation.js";
import { canVisit } from "../common/station-access.js";
import { catalog, type } from "./integrations/registry.js";
import { label } from "./labels.js";

import { coordinate } from "./coordination.js";
import { selection, permits } from "./operations.js";
import { transferable, transferStacks, vaultsFor } from "../common/vault-storage.js";

const pending = new Set();
function visible(actor, item) {
  return (
    item &&
    item.parent === actor &&
    !isGroupCarrier(item) &&
    actor.items.get(item.id) === item &&
    !item.getFlag(MODULE_ID, "pending") &&
    !hiddenPileItem(item) &&
    quantity(item) > 0 &&
    usableItem(item, "Enchanter")
  );
}

function accepts(p, item, station) {
  try {
    return p.accepts?.(item, (op) => permits(station, p, op));
  } catch (error) {
    logger.debug("Reading equipment eligibility", p.id, error);
    return false;
  }
}
const summary = ({ id, name, icon }) => ({ id, name, icon });

async function panel(p, context) {
  const { item, station, stored } = context;
  const revision = item._stats?.modifiedTime;
  const base = {
    ...summary(p),
    revision,
    sheet: permits(station, p, "sheet"),
    tool: p.itemTool && permits(station, p, p.itemTool) ? p.itemTool : undefined,
  };
  try {
    const data = await p.inspect(context);
    const actions = (data.actions ?? []).filter((a) => permits(station, p, a.label));
    for (const action of actions) {
      for (const m of action.materials ?? []) {
        const stock = stored?.get(m.uuid);
        if (stock) {
          m.source = stock.vault.uuid;
          m.sourceName = stock.name;
        }
      }
    }
    const slots = data.slots?.map((s) => ({ ...s, locked: !actions.some((a) => a.index === s.index) }));
    return { ...base, ...data, actions, slots, blocked: data.blocked || (!actions.length && !!data.actions?.length) };
  } catch (error) {
    logger.debug("Reading equipment enhancements", p.id, error);
    return { ...base, hint: "unavailable", actions: [] };
  }
}

function confirm({ context, view, option, part, choice, stock }) {
  const { line, show } = confirmation(label, stock ? "withdraw" : "confirm", stock ? "withdraw" : "apply");
  line("strong", context.actor.name + " · " + context.item.name);
  if (stock) line("p", stock.name + " → " + context.actor.name);
  else line("p", view.name + " · " + label(option.label) + (option.index == null ? "" : " #" + (option.index + 1)));
  if (part) line("p", "1 × " + part.name);
  if (stock) line("p", label("withdrawHint"));
  else {
    const detail = choice?.detail ?? view.slots?.find((s) => s.index === option.index)?.name;
    if (detail) line("p", detail);
    const check = choice?.check ?? option.check;
    if (check) line("p", check.name + " · " + label("dc") + " " + check.dc + " · " + label("risk." + check.failure));
    else if (option.warning) line("p", label(option.warning));
  }
  return show();
}

function indicators(panels) {
  const flags = new Set();
  for (const row of panels) {
    if (row.slots?.some((s) => s.filled) || row.details?.some((d) => d.applied) || row.facts?.length)
      flags.add("enhanced");
    if (row.blocked) flags.add("restricted");
    for (const action of row.actions) {
      if (action.materials?.length === 0) flags.add("missing");
      else if (action.label !== "removeGem") flags.add("ready");
    }
  }
  return [...flags];
}

/** Rebuild the eligible documents from the live visit, including the selected vault when allowed. */
function materials(station, actor, p, inventory) {
  const stored = new Map();
  if (permits(station, p, "withdraw")) {
    const reserved = Array.from(actor.items).filter((i) => i.getFlag(MODULE_ID, "pending"));
    for (const { vault, name, items } of vaultsFor(actor)) {
      for (const part of items) {
        if (!visible(vault, part) || !transferable(actor, vault, part, reserved)) continue;
        stored.set(part.uuid, { vault, name, part });
        inventory.push(part);
      }
    }
  }
  return { inventory, stored };
}

/** Only UUIDs and the review enter the UI. No other user can execute a provider on this user's behalf. */
export function session(station, actor, token, visiting) {
  const methods = catalog(selection(station)).filter((p) => p.accepts || p.tools?.some((t) => permits(station, p, t)));
  const allowed = () =>
    !!actor && visiting() && canVisit(type, station, actor, token) && foundry.utils.fromUuidSync(actor.uuid) === actor;
  const usable = !!actor && canVisit(type, station, actor, token);
  const active = (p) => allowed() && catalog(selection(station)).includes(p);
  const inventory = () => Array.from(actor.items).filter((i) => visible(actor, i));
  const owned = usable ? inventory() : [];
  const targets = owned
    .flatMap((item) => {
      const ids = methods.filter((p) => accepts(p, item, station)).map((p) => p.id);
      const equipped =
        item.isEquipped ??
        (item.system.equipped === true || ["held", "worn"].includes(item.system.equipped?.carryType));
      return ids.length ? [{ uuid: item.uuid, ...searchableItem(item), methods: ids, equipped }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const byUuid = new Map(targets.map((t) => [t.uuid, t]));
  function contextFor(p, uuid, withMaterials = false) {
    if (!p || !active(p)) return;
    const item = actor.items.get(uuid?.split(".").at(-1));
    const valid = () => active(p) && item?.uuid === uuid && visible(actor, item) && accepts(p, item, station);
    if (!valid()) return;
    const items =
      withMaterials && p.materials
        ? materials(
            station,
            actor,
            p,
            inventory().filter((i) => i !== item),
          )
        : { inventory: [] };
    return { item, actor, valid, station, token, ...items };
  }
  async function review(p, request) {
    const context = contextFor(p, request.item, true);
    if (!context || !p.apply) return;
    const view = await panel(p, context);
    if (
      !context.valid() ||
      view.revision !== context.item._stats?.modifiedTime ||
      JSON.stringify(view) !== request.snapshot
    )
      return;
    const option = view.actions.find((a) => a.id === request.action);
    if (!option || !permits(station, p, option.label)) return;
    const part = context.inventory.find((i) => i.uuid === request.material);
    const choice = option.materials?.find((m) => m.uuid === request.material);
    const stock = context.stored?.get(request.material);
    if (!!stock !== !!request.withdraw || (stock && !permits(station, p, "withdraw"))) return;
    if (option.materials) {
      if (
        !choice ||
        !visible(stock?.vault ?? actor, part) ||
        part._stats?.modifiedTime !== choice.revision ||
        quantity(part) !== choice.quantity
      )
        return;
    } else if (request.material) return;
    return { context, view, option, part, choice, stock };
  }
  return {
    usable,
    targets,
    methods: methods.map((p) => ({ ...summary(p), tools: p.tools?.filter((tool) => permits(station, p, tool)) })),
    benefits: usable ? methods.flatMap((p) => p.benefits?.(actor) ?? []) : [],
    async states(uuids) {
      if (!allowed()) return {};
      const result = {};
      for (const uuid of uuids) {
        const target = byUuid.get(uuid),
          item = actor.items.get(uuid.split(".").at(-1));
        if (!target || !visible(actor, item)) continue;
        const context = { actor, station, token, item, inventory: owned, summary: true, valid: allowed };
        result[uuid] = indicators(
          await Promise.all(methods.filter((p) => target.methods.includes(p.id)).map((p) => panel(p, context))),
        );
      }
      return result;
    },
    async inspect(uuid) {
      const target = byUuid.get(uuid);
      if (!target) return [];
      return (
        await Promise.all(
          methods
            .filter((p) => target.methods.includes(p.id))
            .map(async (p) => {
              const context = contextFor(p, uuid, true);
              if (!context) return;
              const data = await panel(p, context);
              if (context.valid()) return data;
            }),
        )
      ).filter(Boolean);
    },
    async perform(request) {
      const p = methods.find((p) => p.id === request.provider);
      if (!actor || !p || pending.has(actor.uuid)) return "changed";
      pending.add(actor.uuid);
      try {
        const before = await review(p, request);
        if (!before) return "changed";
        if ((await confirm(before)) !== true) return "cancelled";
        return await coordinate(actor, async (valid) => {
          const after = await review(p, request);
          if (
            !after ||
            after.context.item !== before.context.item ||
            after.part !== before.part ||
            !after.context.valid() ||
            !valid()
          )
            return "changed";
          const { context, option, part, stock } = after;
          if (stock) {
            const source = Array.from(vaultsFor(actor, stock.vault.uuid))[0];
            if (!source?.items.includes(part) || !transferable(actor, source.vault, part)) return "storageChanged";
            return transferStacks(source.vault, actor, [{ _id: part.id, name: part.name, quantity: 1 }]);
          }
          const removed = after.view.slots?.find((slot) => slot.index === option.index && slot.filled);
          const result = await reviewedInventory(
            actor,
            part ? [{ name: part.name, uuid: part.uuid }] : [],
            removed ? [removed] : [],
            () => p.apply(context, option, part),
          );
          audit(actor, "ENCHANT", {
            item: context.item.name,
            itemUuid: context.item.uuid,
            provider: p.id,
            station,
            result: typeof result === "string" ? result : "unknown",
          });
          return result;
        });
      } finally {
        pending.delete(actor.uuid);
      }
    },
    async launch(id, tool, uuid) {
      const p = methods.find((p) => p.id === id);
      if (!p || !active(p) || !permits(station, p, tool)) return ui.notifications.warn(label("changed"));
      if (p.tools?.includes(tool)) {
        if ((await p.launch({ actor, valid: () => active(p) }, tool)) === false)
          ui.notifications.warn(label("selectToken"));
        return;
      }
      const context = contextFor(p, uuid);
      if (!context) return ui.notifications.warn(label("changed"));
      if (p.itemTool && tool === p.itemTool) {
        if ((await p.launch({ ...context, valid: () => context.valid() && permits(station, p, tool) }, tool)) === false)
          ui.notifications.warn(label("noTool"));
        return;
      }
      if (tool !== "sheet") return;
      if (p.open) await p.open(context);
      else await renderSheet(context.item);
    },
  };
}
