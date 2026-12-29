import type { CraftingDefinition, CraftPreview } from "../types.ts";
import type { CraftOutcome } from "../../outcomes.ts";
import { hiddenPileItem } from "../../../common/documents.js";
import { usableItem } from "../../../identification/index.js";
import { broaderMatch, nativeRequirements } from "../inventory.ts";

type Product = { name: string; img?: string; quantity: number; uuid?: string; sourceUuid?: string };
const product = ({ name, img, quantity, sourceUuid, uuid }: Product) => ({
  name,
  img,
  quantity,
  itemUuid: sourceUuid || uuid,
});
type Formula = {
  isRecipe?: boolean;
  recipeId?: string;
  showToPlayers?: boolean;
  permissions?: { visibility?: string };
  time?: string;
  toolName?: string;
  dc?: number;
  craftingMethods?: { toolName?: string; dc?: number }[];
  results?: Product[];
  ingredients?: { name: string; img?: string; uuid?: string; quantity?: number; optional?: boolean }[];
};
type Table = {
  open(actor: Actor): Promise<{ element?: HTMLElement } | null>;
  hooks?: { resolveOutcome: string; outcomeQueued: string; outcomeResolved: string };
};
type TableEvent = { actor?: Actor; recipe?: Formula; outcomeType?: string; result?: { resolved?: boolean } };

type Step = "work-craft" | "finish-craft" | "craft";
type Selection = {
  uuid: string;
  recipeId: string;
  known: boolean;
  primaryAction: Step;
  primaryActionDisabled: boolean;
  progress: { defaultWorkHours: number; text: string; started?: boolean };
  hasAlternativeMethods: boolean;
  hasOptionalIngredients: boolean;
  hasIngredientChoiceGroups: boolean;
  timeLabel: string;
  hasAdjustedTime: boolean;
  results: Product[];
  totalWorkHours: number;
  toolName: string;
  toolImg?: string;
  hasTool: boolean;
  dc: number;
  costGp: number;
  requiredIngredients: (Product & { owned: number; matchMode?: string })[];
};
type Bench = {
  selectedUuid: string;
  _prepareSelectedRecipe?(): Promise<Selection | null>;
};
type BenchClass = {
  new (actor: Actor): Bench;
  DEFAULT_OPTIONS: { actions?: Partial<Record<Step, (this: Bench) => Promise<unknown>>> };
};

type RecipeSource = Pick<Item, "_stats" | "getFlag"> & { uuid: string | null };
function sources(item: RecipeSource) {
  return [
    item._stats?.compendiumSource,
    item._stats?.duplicateSource,
    item.getFlag("core", "sourceId"),
    item.uuid,
  ].filter((id): id is string => typeof id === "string" && !!id);
}

// API v1 only opens the table. The exported application class also exposes the same actions
// as its buttons. Let the module compute the step and perform all checks on each invocation.
async function prepare(
  actor: Actor,
  item: RecipeSource,
  data: Formula,
  hooks: Table["hooks"],
): Promise<CraftPreview | undefined> {
  if (!data.recipeId) return;
  const path = foundry.utils.getRoute("modules/crafting-table/scripts/crafting-table.js");
  const { CraftingBenchApp: App } = (await import(/* @vite-ignore */ path)) as { CraftingBenchApp?: BenchClass };
  if (!App) return;
  const bench = new App(actor);
  // The table can collapse an owned copy into its world or compendium source.
  let row: Selection | null | undefined;
  for (const uuid of new Set(sources(item))) {
    bench.selectedUuid = uuid;
    row = await bench._prepareSelectedRecipe?.();
    if (row?.uuid === uuid && row.known && row.recipeId === data.recipeId) break;
    row = undefined;
  }
  if (
    !row ||
    row.hasAlternativeMethods ||
    row.hasOptionalIngredients ||
    row.hasIngredientChoiceGroups ||
    row.costGp > 0
  )
    return;
  const step = row.primaryAction;
  if (!["work-craft", "finish-craft", "craft"].includes(step)) return;
  const action = App.DEFAULT_OPTIONS.actions?.[step];
  if (!action) return;
  const work = step === "work-craft";
  const ingredients = nativeRequirements(
    actor,
    row.requiredIngredients.map((item) => ({
      ...product(item),
      itemUuid: item.matchMode === "tag" ? false : item.sourceUuid || item.uuid,
      sourceRequired: item.matchMode === "uuid",
      available: item.owned,
    })),
    { allowNameOnly: true },
  );
  const disabled = row.primaryActionDisabled !== false || broaderMatch(ingredients);
  return {
    ingredients,
    tools: data.toolName ? [{ name: row.toolName, img: row.toolImg, quantity: 1, available: row.hasTool ? 1 : 0 }] : [],
    result: row.results.map(product),
    dc: row.dc,
    duration: row.totalWorkHours > 0 ? (row.hasAdjustedTime ? row.timeLabel : (data.time ?? row.timeLabel)) : undefined,
    session: work ? { hours: row.progress.defaultWorkHours, progress: row.progress.text } : undefined,
    inProgress: row.progress?.started === true || step === "finish-craft",
    blocked: disabled,
    start: disabled
      ? undefined
      : async () => {
          if (work || !hooks?.resolveOutcome) {
            await action.call(bench);
            if (work) {
              const next = await bench._prepareSelectedRecipe?.();
              if (
                next &&
                next.recipeId === data.recipeId &&
                next.progress?.started &&
                next.progress.text !== row.progress.text
              )
                return "started";
            }
            return undefined;
          }
          const outcome: CraftOutcome = { status: "unknown" };
          const subscriptions: [string, number][] = [];
          for (const name of [hooks.resolveOutcome, hooks.outcomeQueued, hooks.outcomeResolved]) {
            if (!name) continue;
            subscriptions.push([
              name,
              Hooks.on(name, (event: TableEvent) => {
                if (event.actor?.uuid !== actor.uuid || event.recipe?.recipeId !== data.recipeId) return;
                if (name === hooks.outcomeQueued) outcome.status = "gm";
                else if (event.result?.resolved !== false) {
                  if (["criticalFailure", "failure"].includes(event.outcomeType ?? "")) outcome.status = "failure";
                  if (["criticalSuccess", "success"].includes(event.outcomeType ?? "")) outcome.status = "success";
                  if (event.outcomeType === "partialSuccess") outcome.status = "partial";
                }
              }),
            ]);
          }
          try {
            await action.call(bench);
            return outcome;
          } finally {
            for (const [name, id] of subscriptions) Hooks.off(name, id);
          }
        },
  };
}

function visible(item: Pick<Item, "getFlag">) {
  if (hiddenPileItem(item) || !usableItem(item, "Workbench")) return;
  const data = item.getFlag("crafting-table", "recipe") as Formula | undefined;
  if (!data?.isRecipe || data.showToPlayers === false || data.permissions?.visibility === "hidden") return;
  return data;
}

// The package page slug differs from the module.json ID.
const definition: CraftingDefinition = {
  id: "crafting-table",
  testedVersion: "1.13.3",
  capabilities: ["catalog", "sheet", "confirm", "checks", "deposit", "sessions", "outcomes"],
  name: "Crafting Table 5e",
  icon: "fa-screwdriver-wrench",
  systems: ["dnd5e"],
  shortcuts: ".crafting-table-sheet-button, .crafting-table-rail-button",
  connect() {
    const api = (game.modules.get(this.id) as { api?: Table } | undefined)?.api;
    if (typeof api?.open !== "function") return;
    return {
      accepts: (actor) => actor.type === "character",
      recipes({ actor, station }) {
        const shared = new Set(Array.from(station.items, (i) => visible(i)?.recipeId).filter(Boolean));
        const ongoing = actor.getFlag?.("crafting-table", "ongoingCrafts");
        const started = new Set(
          Array.isArray(ongoing) ? ongoing.filter((c) => c?.workedHours > 0).map((c) => c.recipeId) : [],
        );
        return Array.from(actor.items).flatMap((item) => {
          const data = visible(item);
          const uuid = item.uuid;
          if (!uuid || !data) return [];
          return [
            {
              id: uuid,
              name: item.name,
              img: item.img ?? undefined,
              personal: true,
              station: shared.has(data.recipeId),
              prepare: () => prepare(actor, item, data, api.hooks),
              preview: () => ({
                inProgress: !!data.recipeId && started.has(data.recipeId),
                duration: data.time,
                tools: (data.craftingMethods?.length ? data.craftingMethods : [data]).flatMap((method, index) =>
                  method.toolName ? [{ name: method.toolName, alternative: index > 0 }] : [],
                ),
                dc: (data.craftingMethods?.length ?? 0) > 1 ? undefined : (data.craftingMethods?.[0]?.dc ?? data.dc),
                checks:
                  data.craftingMethods?.length && data.craftingMethods.length > 1
                    ? data.craftingMethods.map((method, index) => ({
                        name: method.toolName ?? "",
                        dc: method.dc,
                        alternative: index > 0,
                      }))
                    : undefined,
                ingredients: data.ingredients
                  ?.filter((part) => part.name && !part.optional)
                  .map(({ name, img, quantity, uuid }) => ({ name, img, quantity, itemUuid: uuid })),
                result: data.results?.map(product),
              }),
              items: [{ uuid, name: item.name }],
            },
          ];
        });
      },
      async open({ actor, valid }, recipeId) {
        const app = await api.open(actor);
        if (!app || !valid()) return false;
        if (!recipeId || !app.element) return;
        const item = Array.from(actor.items).find((i) => i.uuid === recipeId);
        if (!item) return false;
        const ids = sources(item);
        const buttons = app.element.querySelectorAll<HTMLElement>(".ct-p__recipe[data-recipe-uuid]");
        Array.from(buttons)
          .find((b) => b.dataset.recipeUuid && ids.includes(b.dataset.recipeUuid))
          ?.click();
      },
    };
  },
};
export default definition;
