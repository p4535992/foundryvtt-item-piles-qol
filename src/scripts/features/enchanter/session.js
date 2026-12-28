import { MODULE_ID } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { hiddenPileItem, quantity } from "../common/documents.js";
import { renderSheet } from "../common/document-sheet.ts";
import { confirmation } from "../common/confirmation.js";
import { canVisit } from "../common/station-access.js";
import { catalog, type } from "./integrations/registry.js";
import { label } from "./settings.js";

const pending = new Set();
export const selection = (station) => station.getFlag(MODULE_ID, "enchanterProviders");
function visible(actor, item) {
  return (
    item &&
    item.parent === actor &&
    actor.items.get(item.id) === item &&
    !item.getFlag(MODULE_ID, "pending") &&
    !hiddenPileItem(item) &&
    quantity(item) > 0 &&
    (game.user.isGM ||
      (item.isIdentified !== false &&
        item.system.identified !== false &&
        !["unidentified", "misidentified"].includes(item.system.identification?.status)))
  );
}

function accepts(p, item) {
  try {
    return p.accepts?.(item);
  } catch (error) {
    logger.debug("Reading equipment eligibility", p.id, error);
    return false;
  }
}
const summary = ({ id, name, icon }) => ({ id, name, icon });
async function panel(p, context) {
  const revision = context.item._stats?.modifiedTime;
  try {
    return { ...summary(p), revision, tool: p.itemTool, actions: [], ...(await p.inspect(context)) };
  } catch (error) {
    logger.debug("Reading equipment enhancements", p.id, error);
    return { ...summary(p), revision, hint: "unavailable", actions: [] };
  }
}
function confirm(context, view, option, part) {
  const { line, show } = confirmation(label, "confirm", "apply");
  line("strong", context.actor.name + " · " + context.item.name);
  line("p", view.name + " · " + label(option.label) + (option.index == null ? "" : " #" + (option.index + 1)));
  if (part) line("p", "1 × " + part.name);
  if (option.warning) line("p", label(option.warning));
  return show();
}

/** Use the live documents for each operation. Only the UUIDs and the review go back through Svelte. */
export function session(station, actor, token, visiting) {
  const methods = catalog(selection(station));
  const allowed = () =>
    !!actor && visiting() && canVisit(type, station, actor, token) && foundry.utils.fromUuidSync(actor.uuid) === actor;
  const usable = !!actor && canVisit(type, station, actor, token);
  const active = (p) => allowed() && catalog(selection(station)).includes(p);
  const inventory = () => Array.from(actor.items).filter((i) => visible(actor, i));
  const targets = usable
    ? inventory()
        .flatMap((item) => {
          const ids = methods.filter((p) => accepts(p, item)).map((p) => p.id);
          return ids.length ? [{ uuid: item.uuid, name: item.name, img: item.img, methods: ids }] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];
  function contextFor(p, uuid) {
    if (!p || !active(p)) return;
    const item = actor.items.get(uuid?.split(".").at(-1));
    const valid = () => active(p) && item?.uuid === uuid && visible(actor, item) && accepts(p, item);
    if (!valid()) return;
    return { item, actor, valid, inventory: inventory().filter((i) => i !== item) };
  }

  async function review(p, request) {
    const context = contextFor(p, request.item);
    if (!context || !p.apply) return;
    const view = await panel(p, context);
    if (
      !context.valid() ||
      view.revision !== context.item._stats?.modifiedTime ||
      JSON.stringify(view) !== request.snapshot
    )
      return;
    const option = view.actions.find((a) => a.id === request.action);
    if (!option) return;
    const part = context.inventory.find((i) => i.uuid === request.material);
    if (option.materials) {
      const choice = option.materials.find((m) => m.uuid === request.material);
      if (
        !choice ||
        !visible(actor, part) ||
        part._stats?.modifiedTime !== choice.revision ||
        quantity(part) !== choice.quantity
      )
        return;
    } else if (request.material) return;
    return { context, view, option, part };
  }

  return {
    usable,
    targets,
    methods: methods.map((p) => ({ ...summary(p), tools: p.tools })),
    async inspect(uuid) {
      const target = targets.find((t) => t.uuid === uuid);
      if (!target) return [];
      return (
        await Promise.all(
          methods
            .filter((p) => target.methods.includes(p.id))
            .map(async (p) => {
              const context = contextFor(p, uuid);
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
        if ((await confirm(before.context, before.view, before.option, before.part)) !== true) return "cancelled";
        const after = await review(p, request);
        if (
          !after ||
          after.context.item !== before.context.item ||
          after.part !== before.part ||
          !after.context.valid()
        )
          return "changed";
        return await p.apply(after.context, after.option, after.part);
      } finally {
        pending.delete(actor.uuid);
      }
    },
    async launch(id, tool, uuid) {
      const p = methods.find((p) => p.id === id);
      if (!p || !active(p)) return ui.notifications.warn(label("changed"));
      if (p.tools?.includes(tool)) {
        if ((await p.launch({ actor, valid: () => active(p) }, tool)) === false)
          ui.notifications.warn(label("selectToken"));
        return;
      }
      const context = contextFor(p, uuid);
      if (!context) return ui.notifications.warn(label("changed"));
      if (p.itemTool && tool === p.itemTool) {
        if ((await p.launch(context, tool)) === false) ui.notifications.warn(label("noTool"));
        return;
      }
      if (tool !== "sheet") return;
      if (p.open) await p.open(context);
      else await renderSheet(context.item);
    },
  };
}
