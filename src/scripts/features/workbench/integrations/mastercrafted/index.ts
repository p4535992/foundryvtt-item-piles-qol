import { logger } from "../../../../logger.ts";
import { withInventory } from "../inventory.ts";
import { stackedInventory } from "./inventory.js";
import { observeCraft } from "./outcome.ts";
import type { CraftingDefinition, CraftPart, CraftPreview, Recipe } from "../types.ts";

type Choice = { ingredients: Record<string, string>; productId: string };
type NativeRecipe = {
  pageUuid: string;
  time?: number;
  maxCraftable?(actor: Actor): number;
  craft?(actor: Actor, inventory: Actor, choice: Choice, quick: false): Promise<unknown>;
};
type RecipeBooks = {
  open(actor: Actor, tab?: string, search?: string): unknown;
  prototype?: { toRecipe?(page: unknown): NativeRecipe };
};
type Tests = {
  parse(value: string): { check?: string; dc?: number };
  getCheckChoices(): { key: string; label: string }[];
};

// Mastercrafted may finish opening before the directory has rendered.
function selectPage(recipeId: string, valid: () => boolean) {
  const find = (element: HTMLElement) => {
    const entries = element.querySelectorAll<HTMLElement>('[data-action="activateEntry"][data-page-id]');
    return Array.from(entries).find(
      (entry) => entry.dataset.bookId + ".JournalEntryPage." + entry.dataset.pageId === recipeId,
    );
  };
  const app = foundry.applications.instances.get("mastercrafted");
  const select = (row: HTMLElement) => {
    if (valid() && visiblePages().some((page) => page.id === recipeId)) row.click();
  };
  const existing = app?.rendered && find(app.element);
  if (existing) return select(existing);
  const hook = Hooks.on("renderApplicationV2", (window, element) => {
    if (window.id !== "mastercrafted") return;
    const row = find(element);
    if (!row) return;
    clearTimeout(timer);
    Hooks.off("renderApplicationV2", hook);
    select(row);
  });
  const timer = setTimeout(() => Hooks.off("renderApplicationV2", hook), 3000);
}

type Component = {
  id?: string;
  uuid?: string;
  itemUuid?: string;
  name: string;
  img?: string;
  quantity?: number;
  visibility?: string;
  tags?: string[];
  resourcePath?: string;
  currency?: string;
};
type Group = { id?: string; components?: Component[] };
type PageData = { ingredients?: Group[]; products?: Group[]; checks?: string[]; time?: number };

// Never use the page image as a fallback. It can be a secret product's picture.
function visibleParts(groups?: Group[], actor?: Actor): CraftPart[] | undefined {
  if (!Array.isArray(groups) || !groups.length) return;
  const rows: CraftPart[] = [];
  for (const [groupIndex, group] of groups.entries()) {
    if (!Array.isArray(group?.components) || !group.components.length) return;
    for (const [index, item] of group.components.entries()) {
      if (item?.visibility !== "visible" || typeof item.name !== "string" || !item.name) return;
      const row: CraftPart = {
        name: item.name,
        itemUuid: item.tags?.length || item.resourcePath || item.currency ? false : item.uuid || item.itemUuid,
        img: typeof item.img === "string" ? item.img : undefined,
        quantity: item.quantity,
        alternative: actor ? index > 0 : groupIndex > 0 && index === 0,
      };
      rows.push(row);
    }
  }
  return actor ? withInventory(actor, rows) : rows;
}

function recipeChecks(values?: string[]) {
  if (!Array.isArray(values) || !values.length) return;
  const system = game.modules.get("ripper-system-abstraction") as { API?: { tests?: Tests } } | undefined;
  const tests = system?.API?.tests;
  if (!tests?.getCheckChoices || !tests.parse) return;
  const labels = new Map(tests.getCheckChoices().map((c) => [c.key, c.label]));
  return values.flatMap((value) => {
    const parsed = tests.parse(value);
    if (!parsed?.check) return [];
    return [{ name: labels.get(parsed.check) ?? parsed.check, dc: parsed.dc }];
  });
}

function preview(
  books: RecipeBooks,
  actor: Actor,
  page: { uuid: string | null },
  data: PageData,
  result?: CraftPart[],
) {
  const view: CraftPreview = { ingredients: visibleParts(data.ingredients, actor), result };
  if (data.time && data.time > 0) view.duration = data.time + " min";
  try {
    view.checks = recipeChecks(data.checks);
    // The exported model factory needs no rendered book. Keep ambiguous selections in the book.
    const recipe = books.prototype?.toRecipe?.(page);
    if (!recipe || !page.uuid || recipe.pageUuid !== page.uuid) return view;
    if (recipe.time && recipe.time > 0) view.duration = recipe.time + " min";
    if (!result || data.products?.length !== 1 || !data.products[0].id) return view;
    const choice: Choice = { ingredients: {}, productId: data.products[0].id };
    for (const group of data.ingredients ?? []) {
      if (!view.ingredients || !group.id || group.components?.length !== 1 || !group.components[0].id) return view;
      choice.ingredients[group.id] = group.components[0].id;
    }
    const inventory = stackedInventory(actor, view.ingredients, result);
    const max = recipe.maxCraftable?.(inventory);
    if (max != null && Number.isSafeInteger(max) && max >= 0 && view.ingredients?.length) {
      view.maxCrafts = max;
      view.blocked = max === 0;
    }
    if (recipe.craft && !view.blocked) {
      view.hint = "batchHint";
      view.start = () => observeCraft(recipe, actor, () => recipe.craft!(actor, inventory, choice, false));
    }
  } catch (error) {
    logger.debug("Reading Mastercrafted recipe", page.uuid, error);
  }
  return view;
}

function visiblePages(user: User = game.user, actor?: Actor, books?: RecipeBooks) {
  const rows: Recipe[] = [];
  for (const book of game.journal ?? []) {
    if (!book.testUserPermission(user, "OBSERVER")) continue;
    for (const page of book.pages) {
      if (
        page.type !== "mastercrafted.mastercrafted" ||
        !page.uuid ||
        !page.name ||
        !page.testUserPermission(user, "OBSERVER")
      )
        continue;
      const data = (page.flags as { mastercrafted?: PageData } | undefined)?.mastercrafted;
      const products = visibleParts(data?.products);
      rows.push({
        id: page.uuid,
        name: page.name,
        detail: book.name,
        personal: false,
        img: products?.[0]?.img,
        preview: () => (actor && books && data ? preview(books, actor, page, data, products) : {}),
      });
    }
  }
  return rows;
}

const definition: CraftingDefinition = {
  id: "mastercrafted",
  testedVersion: "7.0.5",
  capabilities: ["catalog", "sheet", "confirm", "checks", "link", "batch", "outcomes", "experimentation"],
  name: "Mastercrafted",
  icon: "fa-book-open",
  requires: [{ moduleId: "ripper-system-abstraction" }],
  refreshHooks: [
    "createJournalEntry",
    "updateJournalEntry",
    "deleteJournalEntry",
    "createJournalEntryPage",
    "updateJournalEntryPage",
    "deleteJournalEntryPage",
  ],
  headerAction: "mastercrafted",
  shortcuts:
    '.directory-header button.mastercrafted-open-recipe-app, #context-menu .context-item:has(i.workbench-mastercrafted), .actor .window-header :is([data-action="mastercrafted"], a.mastercrafted, button.mastercrafted)',
  connect() {
    const mod = game.modules.get(this.id) as
      | {
          API?: {
            RecipeBookApplication?: RecipeBooks;
            CauldronApp?: new (actor: Actor) => { render(options: { force: true }): unknown };
          };
        }
      | undefined;
    const books = mod?.API?.RecipeBookApplication;
    if (typeof books?.open !== "function") return;
    const Cauldron = mod?.API?.CauldronApp;
    const enabled =
      typeof Cauldron === "function" &&
      game.settings.settings?.has("mastercrafted.enableCauldron") &&
      (game.settings.get("mastercrafted", "enableCauldron") as unknown) === true;
    return {
      capabilities: this.capabilities.filter((key) =>
        key === "experimentation"
          ? !!enabled
          : !["confirm", "batch", "outcomes"].includes(key) || !!books.prototype?.toRecipe,
      ),
      experiments: enabled
        ? ({ actor }) => [
            {
              id: "cauldron",
              name: game.i18n.localize("mastercrafted.cauldronApp.title"),
              open: () => new Cauldron(actor).render({ force: true }),
            },
          ]
        : undefined,
      recipes: ({ actor }) => visiblePages(game.user, actor, books),
      canLink: (user, id) => visiblePages(user).some((page) => page.id === id),
      async open({ actor, valid }, recipeId, search) {
        if (!recipeId) return books.open(actor, "general", search);
        const recipe = visiblePages().find((page) => page.id === recipeId);
        if (!recipe) return false;
        // The API filters by name. Select only the matching book and page, never the Craft button.
        const opened = await books.open(actor, "general", recipe.name);
        if (opened === false || !valid()) return false;
        selectPage(recipeId, valid);
      },
    };
  },
};
export default definition;
