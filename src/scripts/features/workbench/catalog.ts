import type { CraftPart, CraftPreview, Recipe } from "./integrations/types.ts";
import { materialKey } from "./integrations/inventory.ts";

/** Options in one group are substitutes. Unknown quantities do not establish a shortage. */
function partGroups(parts: CraftPart[] = [], combineCosts = false) {
  const rows: CraftPart[][] = [];
  const costs = new Map<string, CraftPart & { quantity: number }>();
  for (const [index, part] of parts.entries()) {
    if (part.alternative && rows.length) {
      rows[rows.length - 1].push(part);
      continue;
    }
    if (
      !combineCosts ||
      part.itemUuid === false ||
      parts[index + 1]?.alternative ||
      part.alternative ||
      part.available == null ||
      part.quantity == null ||
      part.quantity <= 0 ||
      !Number.isSafeInteger(part.quantity)
    ) {
      rows.push([part]);
      continue;
    }
    const key = materialKey(part);
    const previous = costs.get(key);
    if (previous?.available === part.available) {
      previous.quantity += part.quantity;
    } else {
      const copy = { ...part, quantity: part.quantity };
      costs.set(key, copy);
      rows.push([copy]);
    }
  }
  return rows.map((parts) => ({
    parts,
    missing: parts.every((p) => p.available != null && p.quantity != null && p.available < p.quantity),
  }));
}

/** Repeated fixed costs draw from the same inventory. Keep tools and choices separate. */
export function materialGroups(materials?: CraftPart[]) {
  return partGroups(materials, true);
}

export const recipeStatuses = [
  "craftable",
  "materials",
  "tools",
  "funds",
  "progress",
  "blocked",
  "module",
  "check",
] as const;
export type RecipeStatus = (typeof recipeStatuses)[number];

/** Never infer craftability from names alone. A module may require proficiency, tags or other costs. */
function status(recipe: Recipe, preview: CraftPreview, direct: boolean): RecipeStatus {
  if (preview.inProgress) return "progress";
  if (preview.currencies?.some((cost) => cost.affordable === false)) return "funds";
  if (preview.start && preview.blocked === false) return "craftable";
  if (materialGroups(preview.ingredients).some((g) => g.missing)) return "materials";
  if (partGroups(preview.tools).some((g) => g.missing)) return "tools";
  if (preview.blocked) return "blocked";
  if (!direct && !preview.start && !recipe.prepare) return "module";
  return "check";
}

/** Index only the same visible information as the shared sheet. Never open or prepare native applications here. */
export function describeRecipe(recipe: Recipe, preview: CraftPreview, direct: boolean) {
  const terms = [
    recipe.name,
    recipe.detail,
    recipe.requires,
    recipe.costs,
    ...(preview.currencies ?? []).map((cost) => cost.label),
    ...(recipe.items ?? []).map((item) => item.name),
    ...[preview.ingredients, preview.tools, preview.result].flatMap((parts) => parts?.map((p) => p.name) ?? []),
  ].flatMap((name) => (typeof name === "string" && name ? [name.toLocaleLowerCase()] : []));
  return { terms, status: status(recipe, preview, direct) };
}

/** Keep a snapshot of the visible terms of the confirmation, excluding the native callback. */
export function review(recipe: Recipe, preview: CraftPreview) {
  return JSON.stringify([recipe.name, recipe.costsOnFailure, recipe.items, preview]);
}
