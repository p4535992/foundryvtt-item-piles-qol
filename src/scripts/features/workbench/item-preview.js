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

/** Resolve only the requested visible part and return plain text, never an editable item. */
export async function itemDescription(part, actor) {
  const uuid = part.itemUuid;
  if (uuid === false) return;
  const item = await (uuid ? foundry.utils.fromUuid(uuid) : namedItem(part, actor));
  if (!readable(item) || item.name !== part.name) return;
  const system = item.system;
  const description = system?.description;
  if (system?.identified === false || system?.identification?.status === "unidentified") {
    return publicText(description?.unidentified);
  }
  return publicText(description?.value ?? description);
}
