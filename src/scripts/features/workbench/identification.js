import { usableItem } from "../identification/index.js";
import { history, sources } from "../common/item-identity.js";
import { withInventory } from "./integrations/inventory.ts";

// Several engines re-read the actor by ID. Even a sufficient identified stack cannot
// guarantee which homonym they will spend. Only pass unambiguous work to those APIs.
function restricted(actor) {
  const names = new Set(),
    ids = new Set();
  for (const item of actor.items) {
    if (usableItem(item, "Workbench")) continue;
    if (item.name) names.add(item.name);
    if (item._source?.name) names.add(item._source.name);
    for (const id of [item.uuid, ...sources(item), ...history(item).map((row) => row.uuid)]) if (id) ids.add(id);
  }
  if (!names.size && !ids.size) return;
  return (part) => part.itemUuid !== false && (names.has(part.name) || ids.has(part.itemUuid));
}

function protect(actor, preview, matches) {
  if (!preview || !matches) return preview;
  const materials = preview.ingredients ?? [],
    tools = preview.tools ?? [];
  if (preview.ingredients && !materials.some(matches) && !tools.some(matches)) return preview;
  const safe = (parts, byName) => {
    if (!parts?.length || !parts.some(matches)) return parts;
    const stock = withInventory(actor, parts, byName);
    return parts.map((p, i) =>
      matches(p)
        ? { ...p, available: Math.min(p.available ?? Infinity, stock[i].available ?? 0), namedStock: undefined }
        : p,
    );
  };
  return {
    ...preview,
    ingredients: safe(preview.ingredients),
    tools: safe(preview.tools, false),
    maxCrafts: undefined,
    blocked: true,
    hint: "unidentified",
    start: undefined,
  };
}

// Applied both to the catalogue and to the fresh read immediately before confirmation.
export function protectRecipes(actor, recipes) {
  if (!Array.isArray(recipes)) return [];
  const matches = restricted(actor);
  if (!matches && !recipes.some((recipe) => recipe.prepare)) return recipes;
  return recipes.map((recipe) => ({
    ...recipe,
    preview: () => protect(actor, recipe.preview?.() ?? {}, matches),
    prepare: recipe.prepare && (async () => protect(actor, await recipe.prepare(), restricted(actor))),
  }));
}

export function protectExperiments(actor, systems) {
  const matches = restricted(actor);
  if (!matches) return systems;
  return systems.map((system) =>
    system.components ? { ...system, components: system.components.filter((c) => !matches(c)) } : system,
  );
}
