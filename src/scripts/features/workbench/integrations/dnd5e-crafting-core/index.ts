import type { CraftingDefinition, CraftPreview, Recipe } from "../types.ts";
import { sheetControl } from "../../../common/document-sheet.ts";
import { broaderMatch, nativeRequirements } from "../inventory.ts";

type Known = Pick<Recipe, "id" | "name" | "img">;
type Source = { sourceUuid?: string; uuid?: string; fallbackUuid?: string; matchMode?: string };
const itemUuid = (source?: Source) => source?.sourceUuid || source?.uuid || source?.fallbackUuid;
type Prepared = {
  craftingMode: string;
  craftingSeconds: number;
  canCraft: boolean;
  artisanSignature?: { enabled: boolean };
  hasFlexibleIngredients: boolean;
  ingredientRows: { name: string; img?: string; quantity: number; available?: number; options?: Source[] }[];
  result?: Source & { name: string; img?: string; quantity: number };
  playerVisibility?: Record<string, boolean>;
  resolution: { rollRequired: boolean; checkLabel: string; check: { dc: number } };
};
type Core = {
  knowledge?: { knownRecipes(actor: Actor): Known[] };
  crafting?: {
    prepareRecipeForActor?(actor: Actor, recipe: Known): Prepared;
    isBusy?(actor: Actor): boolean;
    job?(actor: Actor): { recipeId: string } | null;
    requestCraft?(actor: Actor, recipeId: string): Promise<{ outcome?: string; cancelled?: boolean }>;
  };
};

function preview(api: Core["crafting"], actor: Actor, recipe: Known): CraftPreview {
  const data = api?.prepareRecipeForActor?.(actor, recipe);
  const show = data?.playerVisibility;
  if (!data || !show || !api) return {};
  const busy = !!api.isBusy?.(actor);
  const view: CraftPreview = { inProgress: busy && api.job?.(actor)?.recipeId === recipe.id };
  if (show.output && data.result)
    view.result = [
      { name: data.result.name, img: data.result.img, quantity: data.result.quantity, itemUuid: itemUuid(data.result) },
    ];
  if (show.craftingCheck && data.resolution.rollRequired) {
    view.check = data.resolution.checkLabel;
    if (show.craftingDC) view.dc = data.resolution.check.dc;
  }
  if (data.craftingMode !== "timed") return view;
  if (show.craftingTime) view.duration = data.craftingSeconds + " s";
  if (data.hasFlexibleIngredients !== false) return view;
  if (show.ingredients)
    view.ingredients = nativeRequirements(
      actor,
      data.ingredientRows.map((item) => ({
        name: item.name,
        itemUuid: itemUuid(item.options?.[0]),
        sourceRequired: item.options?.[0]?.matchMode !== "legacy",
        img: item.img,
        quantity: show.ingredientQuantities ? item.quantity : undefined,
        available: show.ingredientQuantities ? item.available : undefined,
      })),
    );
  view.blocked = !data.canCraft || busy || broaderMatch(view.ingredients);
  if (api.requestCraft && !data.artisanSignature?.enabled && !view.blocked && game.users.activeGM) {
    view.start = async () => {
      const result = await api.requestCraft!(actor, recipe.id);
      if (result.cancelled) return "cancelled";
      if (result.outcome === "failure") return "failure";
      if (result.outcome === "success") return data.craftingSeconds > 0 ? "started" : "success";
    };
  }
  return view;
}
const tab = '[data-action="tab"][data-tab="crafting"]';

const definition: CraftingDefinition = {
  id: "dnd5e-crafting-core",
  testedVersion: "0.7.3",
  capabilities: ["catalog", "sheet", "confirm", "checks", "outcomes"],
  name: "Crafting Core DnD 5e",
  icon: "fa-dice-d20",
  systems: ["dnd5e"],
  shortcuts: ".actor:has(.crafting-core-tab) " + tab,
  connect() {
    const api = (game.modules.get(this.id) as { api?: Core } | undefined)?.api;
    const knowledge = api?.knowledge;
    if (typeof knowledge?.knownRecipes !== "function") return;
    return {
      capabilities: this.capabilities.filter(
        (key) =>
          !["confirm", "outcomes"].includes(key) ||
          !!(api?.crafting?.prepareRecipeForActor && api.crafting.requestCraft),
      ),
      accepts: (actor) => actor.type === "character",
      recipes({ actor, station }) {
        const shared = new Set(knowledge.knownRecipes(station).map((r) => r.id));
        return knowledge.knownRecipes(actor).map((recipe) => ({
          id: recipe.id,
          name: recipe.name,
          img: recipe.img,
          personal: true,
          station: shared.has(recipe.id),
          preview: () => preview(api?.crafting, actor, recipe),
        }));
      },
      async open(context, recipeId) {
        // api.open() is GM-only. The player sheet owns ingredient choices, checks and projects.
        const button = await sheetControl(context, tab);
        const panel = button?.closest(".application")?.querySelector(".crafting-core-tab");
        if (!button || !panel) return false;
        button.click();
        if (!recipeId) return;
        const recipe = Array.from(panel.querySelectorAll<HTMLElement>('[data-action="select-recipe"]')).find(
          (element) => element.dataset.recipeId === recipeId,
        );
        if (!recipe) return false;
        recipe.click();
      },
    };
  },
};
export default definition;
