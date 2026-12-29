import type { CraftingDefinition, CraftPreview, Experiment, Recipe, RecipeItem } from "../types.ts";
import type { CraftOutcome } from "../../outcomes.ts";
import { hiddenPileItem } from "../../../common/documents.js";
import { usableItem } from "../../../identification/index.js";
import { broaderMatch, nativeRequirements, stackByName } from "../inventory.ts";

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
type Component = { id: string; name: string; registeredItemUuid?: string; originItemUuid?: string };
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
        componentId?: string;
        itemUuid?: string;
        isCurrency?: boolean;
        costLabel?: string;
        affordable?: boolean;
        satisfied?: boolean;
        issue?: string;
      }[];
      ingredientChoices?: unknown[];
      essenceStates?: unknown[];
      toolStates?: unknown[];
    };
  }[];
};
type Resolution = {
  success: boolean;
  cancelled?: boolean;
  waiting?: boolean;
  terminal?: boolean;
  secret?: boolean;
  disposition?: string;
  status?: string;
  reason?: string;
};
type AlchemySelection = { actorId: string; componentSourceActorIds: string[]; craftingSystemId?: string };
type Listing = {
  denied: boolean;
  selectedActorId: string;
  activeSystemId: string;
  systems: { id: string; name: string }[];
  components: { componentId: string; name: string; img?: string; held: number }[];
  recipes: { id: string; name: string }[];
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
  getCraftingSystemManager?(): {
    getSystem(id: string): { recipeItemDefinitions?: Book[]; components?: Component[] } | undefined;
  };
  hydrateCraftingRecipe?(options: Selection): Detail | null;
  getJournalRunAuthorityAvailability?(): { reason?: string } | undefined;
  craftRecipe?(options: Selection & { ingredientSetId: string; interactive: true }): Promise<Resolution>;
  listAlchemyForActor?(options: AlchemySelection): Listing | null;
  submitAlchemyAttempt?(
    options: AlchemySelection & { submittedComponentIds: string[]; interactive: true },
  ): Promise<Resolution>;
};

function resolution(result: Resolution, experiment = false): CraftOutcome {
  if (result.cancelled) return { status: "cancelled" };
  if (
    result.waiting ||
    ["waitingTime", "waitingCheck", "waitingInput", "running"].includes(result.status ?? "") ||
    ["started", "timed-start"].includes(result.disposition ?? "")
  )
    return { status: "started" };
  if (result.secret) return { status: "unknown" };
  if (result.disposition === "no-match") return { status: "noMatch" };
  if (result.disposition === "produced-on-failure") return { status: "partial" };
  if (result.disposition === "error" || result.reason === "recovery-required") return { status: "refused" };
  if (result.status === "failed" || result.disposition === "check-failed") return { status: "failure" };
  if (result.success === true)
    return { status: result.terminal || (experiment && result.terminal !== false) ? "success" : "started" };
  return { status: result.success === false && !result.reason ? "failure" : "unknown" };
}

function experiments(engine: Fabricate, actor: Actor, open: () => unknown): Experiment[] {
  const selection = { actorId: actor.id, componentSourceActorIds: [actor.id] };
  const available = engine.listAlchemyForActor?.(selection);
  if (!available || available.denied || available.selectedActorId !== actor.id) return [];
  return available.systems.flatMap(({ id, name }) => {
    const options = { ...selection, craftingSystemId: id };
    const read = () => {
      const current = engine.listAlchemyForActor?.(options);
      if (current && !current.denied && current.selectedActorId === actor.id && current.activeSystemId === id)
        return current;
    };
    const listing = read();
    if (!listing) return [];
    const mode: Experiment = { id, name, open };
    if (engine.submitAlchemyAttempt) {
      const resolve = componentLookup(engine.getCraftingSystemManager?.().getSystem(id)?.components);
      mode.components = listing.components
        .filter((c) => c.componentId && c.name && Number.isSafeInteger(c.held) && c.held > 0)
        .map(({ componentId, name, img, held }) => ({
          id: componentId,
          name,
          img,
          held,
          itemUuid: resolve({ componentId, name }),
        }));
      mode.mix = async (submittedComponentIds) => {
        const known = new Set(listing.recipes.map((r) => r.id));
        const result = await engine.submitAlchemyAttempt!({ ...options, submittedComponentIds, interactive: true });
        const outcome = resolution(result, true);
        if (["success", "failure", "partial"].includes(outcome.status)) {
          const learned = read()?.recipes.filter((r) => !known.has(r.id));
          if (learned?.length === 1) outcome.discovered = learned[0].name;
        }
        return outcome;
      };
    }
    return [mode];
  });
}
// Hydrated ingredients can omit itemUuid. Resolve only inside the recipe's own system.
function componentLookup(components: Component[] = []) {
  const byId = new Map<string, Component>();
  const byName = new Map<string, Component | undefined>();
  for (const component of components) {
    byId.set(component.id, component);
    byName.set(component.name, byName.has(component.name) ? undefined : component);
  }
  return (item: { componentId?: string; itemUuid?: string; name: string }) => {
    if (item.itemUuid) return item.itemUuid;
    const component = (item.componentId && byId.get(item.componentId)) || (stackByName() && byName.get(item.name));
    if (component && component.name === item.name) return component.registeredItemUuid || component.originItemUuid;
  };
}
function preview(
  engine: Fabricate,
  actor: Actor,
  recipeId: string,
  resolve: ReturnType<typeof componentLookup>,
): CraftPreview {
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
  // Fabricate reports zero in "have" for a currency even when the actor can pay.
  view.currencies = state.ingredientStates
    .filter((item) => item.isCurrency)
    .map((item) => ({
      label: item.costLabel || item.name,
      affordable: item.issue ? undefined : (item.affordable ?? item.satisfied),
      unavailable: !!item.issue,
    }));
  view.ingredients = state.ingredientStates
    .filter((item) => !item.isCurrency)
    .map((item) => ({
      name: item.name,
      itemUuid: resolve(item),
      img: item.img,
      quantity: item.need,
      available: item.have,
    }));
  view.ingredients = nativeRequirements(actor, view.ingredients);
  const recovery = engine.getJournalRunAuthorityAvailability?.()?.reason === "recovery-required";
  if (recovery) view.hint = "fabricateRecovery";
  view.blocked =
    recovery ||
    broaderMatch(view.ingredients) ||
    !state.canCraft ||
    view.currencies.some((cost) => cost.unavailable || cost.affordable === false);
  if (engine.craftRecipe && !view.blocked && detail.browseStatus === "available" && set.id) {
    view.start = async () => {
      const result = await engine.craftRecipe!({ ...selection, ingredientSetId: set.id, interactive: true });
      return resolution(result).status;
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
    // An empty entry distinguishes a protected book from an independently learned recipe.
    if (!usableItem(item, "Workbench")) {
      for (const recipeId of book.recipeIds ?? []) if (!ids.has(recipeId)) ids.set(recipeId, []);
      continue;
    }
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
  capabilities: ["catalog", "sheet", "confirm", "deposit", "outcomes", "experimentation", "recipeDiscovery"],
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
      capabilities: this.capabilities.filter((key) => {
        if (key === "experimentation") return !!engine.listAlchemyForActor;
        if (key === "recipeDiscovery") return !!engine.listAlchemyForActor && !!engine.submitAlchemyAttempt;
        return !["confirm", "outcomes"].includes(key) || !!(engine.hydrateCraftingRecipe && engine.craftRecipe);
      }),
      experiments:
        engine.listAlchemyForActor &&
        (({ actor }) => experiments(engine, actor, () => app.show("alchemy", { actorId: actor.id }))),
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
            const system = engine.getCraftingSystemManager?.().getSystem(systemId);
            const definitions = system?.recipeItemDefinitions ?? [];
            return {
              resolve: componentLookup(system?.components),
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
                station: !!found.local.get(r.id)?.length,
                items: found.personal.get(r.id),
                detail: [r.systemName, r.categoryLabel].filter(Boolean).join(" · "),
                preview: () => preview(engine, actor, r.id, found.resolve),
              };
            })
            .filter((recipe) => recipe.items?.length !== 0);
        }),
    };
  },
};
export default definition;
