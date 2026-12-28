import type { CraftingDefinition, CraftPreview, Recipe, RecipeItem } from "../types.ts";
import { hiddenPileItem } from "../../../common/documents.js";

type Summary = Pick<Recipe, "id" | "name" | "img"> & {
  redaction?: { redacted: boolean };
  systemId: string;
  systemName?: string;
  categoryLabel?: string;
};
type Book = {
  id: string;
  recipeIds?: string[];
  caps?: {
    item?: { limitUses?: boolean; maxUses?: number; whenSpent?: string; destroyWhenExhausted?: boolean };
    learn?: { consumeOnLearn?: boolean; destroyWhenSpent?: boolean };
  };
};
type Selection = { actorId: string; recipeId: string; componentSourceActorIds: string[] };
type Detail = {
  id: string;
  modeToken: string;
  stepCount: number;
  browseStatus: string;
  redaction?: { redacted?: boolean; hiddenFields?: string[] };
  result?: { items?: { name: string; img?: string; qty: number; itemUuid?: string }[]; timeLabel?: string };
  ingredientSets?: {
    id: string;
    craftability?: {
      canCraft: boolean;
      ingredientStates?: {
        name: string;
        img?: string;
        need: number;
        have?: number;
        hasChoice?: boolean;
        itemUuid?: string;
        isCurrency?: boolean;
      }[];
      ingredientChoices?: unknown[];
      essenceStates?: unknown[];
      toolStates?: unknown[];
    };
  }[];
};
type Fabricate = {
  ready?: boolean;
  api?: {
    getFabricateAppClass?(): {
      show(tab: string, options: { actorId: string; recipeId?: string }): Promise<{ element?: HTMLElement } | false>;
    };
  };
  listCraftingForActor?(options: { rememberedActorId: string; componentSourceActorIds: string[] }): {
    selectedActorId: string;
    summaries: Summary[];
  };
  getCraftingSystemManager?(): { getSystem(id: string): { recipeItemDefinitions?: Book[] } | undefined };
  hydrateCraftingRecipe?(options: Selection): Detail | null;
  craftRecipe?(options: Selection & { ingredientSetId: string; interactive: true }): Promise<{
    success: boolean;
    cancelled?: boolean;
    waiting?: boolean;
    terminal?: boolean;
  }>;
};

function preview(engine: Fabricate, actor: Actor, recipeId: string): CraftPreview {
  const selection = { actorId: actor.id, recipeId, componentSourceActorIds: [actor.id] };
  const detail = engine.hydrateCraftingRecipe?.(selection);
  if (
    !detail ||
    detail.id !== recipeId ||
    detail.redaction?.redacted !== false ||
    detail.redaction.hiddenFields?.length
  )
    return {};
  const view: CraftPreview = {
    result: detail.result?.items?.map((item) => ({
      name: item.name,
      img: item.img,
      quantity: item.qty,
      itemUuid: item.itemUuid,
    })),
    duration: detail.result?.timeLabel ?? undefined,
  };
  // Keep alternative sets, essence allocation, tools and multi-step runs in Fabricate.
  if (detail.modeToken !== "simple" || detail.stepCount !== 1 || detail.ingredientSets?.length !== 1) return view;
  const set = detail.ingredientSets[0];
  const state = set.craftability;
  if (
    !state?.ingredientStates ||
    state.ingredientChoices?.length ||
    state.essenceStates?.length ||
    state.toolStates?.length ||
    state.ingredientStates.some((item) => item.hasChoice)
  )
    return view;
  view.ingredients = state.ingredientStates.map((item) => ({
    name: item.name,
    itemUuid: item.isCurrency ? false : item.itemUuid,
    img: item.img,
    quantity: item.need,
    available: item.have,
  }));
  view.blocked = !state.canCraft;
  if (engine.craftRecipe && !view.blocked && detail.browseStatus === "available" && set.id) {
    view.start = async () => {
      const result = await engine.craftRecipe!({ ...selection, ingredientSetId: set.id, interactive: true });
      if (result.cancelled) return "cancelled";
      if (result.waiting) return "started";
      if (!result.success) return "failure";
      return result.terminal ? "success" : "started";
    };
  }
  return view;
}

/** Keep each physical book and its own usage counter. Only visible summaries may reference it. */
function bookRecipes(books: Book[], owner: Actor, systemId: string) {
  const ids = new Map<string, RecipeItem[]>();
  for (const item of owner.items) {
    if (!item.uuid || hiddenPileItem(item)) continue;
    const roles = item.getFlag("fabricate", "roles") as Record<string, { recipeItemDefinitionId?: string }> | undefined;
    const id = roles?.[systemId]?.recipeItemDefinitionId ?? item.getFlag("fabricate", "recipeItemDefinitionId");
    const book = books.find((b) => b.id === id);
    if (!book) continue;
    const caps = book.caps?.item;
    const learn = book.caps?.learn;
    const usage = item.getFlag("fabricate", "recipeItemUsage") as { timesUsed?: number } | undefined;
    const copy: RecipeItem = {
      uuid: item.uuid,
      name: item.name,
      book: true,
      remaining: caps?.limitUses && caps.maxUses ? Math.max(0, caps.maxUses - (usage?.timesUsed ?? 0)) : undefined,
      destroyedWhenSpent:
        caps?.limitUses && (caps.whenSpent ? caps.whenSpent === "destroyed" : caps.destroyWhenExhausted),
      consumedOnLearn: learn?.consumeOnLearn || learn?.destroyWhenSpent,
    };
    for (const recipeId of new Set(book.recipeIds ?? [])) ids.set(recipeId, [...(ids.get(recipeId) ?? []), copy]);
  }
  return ids;
}

const definition: CraftingDefinition = {
  id: "fabricate",
  testedVersion: "1.14.6",
  capabilities: ["catalog", "sheet", "confirm", "deposit"],
  name: "Fabricate",
  icon: "fa-flask",
  readyHook: "fabricate.ready",
  shortcuts: 'button.create-document[data-fabricate-action="craft"]',
  connect() {
    const engine = (game as typeof game & { fabricate?: Fabricate }).fabricate;
    if (engine?.ready === false) return;
    const app = engine?.api?.getFabricateAppClass?.();
    if (!engine || typeof app?.show !== "function") return;
    const listForActor = engine.listCraftingForActor?.bind(engine);
    return {
      capabilities: this.capabilities.filter(
        (key) => key !== "confirm" || !!(engine.hydrateCraftingRecipe && engine.craftRecipe),
      ),
      accepts: (actor) => !actor.isToken,
      async open({ actor, valid }, recipeId) {
        const window = await app.show("crafting", { actorId: actor.id, recipeId });
        if (window === false) return false;
        // Releases before the starting-selection API still render a player-filtered recipe list.
        if (recipeId && window?.element && valid()) {
          const entries = window.element.querySelectorAll<HTMLElement>("[data-recipe-id]");
          const row = Array.from(entries).find((entry) => entry.dataset.recipeId === recipeId);
          if (row && row.dataset.selected !== "true")
            row.querySelector<HTMLElement>(".crafting-recipe-row-main")?.click();
        }
      },
      recipes:
        listForActor &&
        (({ actor, station }) => {
          const list = listForActor({
            rememberedActorId: actor.id,
            componentSourceActorIds: [actor.id],
          });
          if (list?.selectedActorId !== actor.id) return [];
          const index = (systemId: string) => {
            const definitions = engine.getCraftingSystemManager?.().getSystem(systemId)?.recipeItemDefinitions ?? [];
            return {
              local: bookRecipes(definitions, station, systemId),
              personal: bookRecipes(definitions, actor, systemId),
            };
          };
          const books = new Map<string, ReturnType<typeof index>>();
          return list.summaries
            .filter((r) => r.id && !r.redaction?.redacted)
            .map((r) => {
              const found = books.get(r.systemId) ?? index(r.systemId);
              books.set(r.systemId, found);
              return {
                id: r.id,
                name: r.name,
                img: r.img,
                personal: true,
                station: found.local.has(r.id),
                items: found.personal.get(r.id),
                detail: [r.systemName, r.categoryLabel].filter(Boolean).join(" · "),
                preview: () => preview(engine, actor, r.id),
              };
            });
        }),
    };
  },
};
export default definition;
