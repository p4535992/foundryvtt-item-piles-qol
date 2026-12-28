import { MODULE_ID } from "../../constants.ts";
import { hiddenPileItem } from "../common/documents.js";

function readable(item) {
  return (
    item?.documentName === "Item" &&
    item.visible !== false &&
    item.testUserPermission(game.user, "OBSERVER") &&
    (!item.pack || game.packs.get(item.pack)?.visible) &&
    !hiddenPileItem(item) &&
    !item.getFlag(MODULE_ID, "pending")
  );
}

// Some adapters expose a name only. Never fetch entire packs or guess between homonyms.
function namedItem(part, actor) {
  const matches = (item) => item.name === part.name && readable(item);
  const owned = Array.from(actor.items).filter(matches);
  if (owned.length) return owned.length === 1 ? owned[0] : undefined;
  const world = Array.from(game.items ?? []).filter(matches);
  if (world.length) return world.length === 1 ? world[0] : undefined;
  let uuid;
  for (const pack of game.packs?.values() ?? []) {
    if (pack.documentName !== "Item" || !pack.visible) continue;
    for (const entry of pack.index.values()) {
      if (entry.name !== part.name) continue;
      if (uuid) return;
      uuid = pack.getUuid(entry._id);
    }
  }
  return uuid && foundry.utils.fromUuid(uuid);
}

// Use inert markup only to extract text. Do not enrich links, rolls or embedded documents.
function publicText(html) {
  if (typeof html !== "string" || !html.trim()) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  const body = template.content;
  for (const node of body.querySelectorAll(
    'script,style,template,iframe,object,embed,[hidden],[aria-hidden="true"],.secret,.gm-only,[data-visibility]:not([data-visibility="all"])',
  ))
    node.remove();
  for (const node of body.querySelectorAll("br,p,li,div,h1,h2,h3,h4,tr")) node.after("\n");
  return (
    body.textContent
      .replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, "$1")
      .replace(/\[\[[\s\S]*?\]\](?:\{([^}]*)\})?/g, "$1")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .trim() || undefined
  );
}

function label(value) {
  const text = typeof value === "string" ? value : value?.label;
  if (typeof text !== "string" || !text.trim()) return;
  return game.i18n.has?.(text) ? game.i18n.localize(text) : text;
}

function measured(field, unit) {
  const value = field?.value ?? field;
  if (!Number.isFinite(value)) return;
  return [value.toLocaleString(game.i18n.lang), label(unit)].filter(Boolean).join(" ");
}

/** Project only public values. Do not send an editable document or any fields of an unidentified item to the UI. */
export async function itemPreview(part, actor) {
  const uuid = part.itemUuid;
  if (uuid === false) return;
  const item = await (uuid ? foundry.utils.fromUuid(uuid) : namedItem(part, actor));
  if (!readable(item) || item.name !== part.name) return;
  const system = item.system;
  const description = system?.description;
  if (
    system?.identified === false ||
    (system?.identification?.status && system.identification.status !== "identified")
  ) {
    return { description: publicText(description?.unidentified) };
  }
  const config = globalThis.CONFIG;
  const dnd = game.system?.id === "dnd5e" ? config?.DND5E : undefined;
  const rarity = system?.rarity?.value ?? system?.rarity;
  const weight = system?.weight;
  const unit = weight?.units ?? weight?.unit;
  const price = system?.price;
  const coin = price?.denomination ?? price?.currency;
  return {
    description: publicText(description?.value ?? description),
    fields: {
      type: label(config?.Item?.typeLabels?.[item.type] ?? item.type),
      rarity: label(dnd?.itemRarity?.[rarity] ?? rarity),
      weight: measured(weight, dnd?.weightUnits?.[unit]?.abbreviation ?? unit),
      value: measured(price, dnd?.currencies?.[coin]?.abbreviation ?? coin),
    },
  };
}
