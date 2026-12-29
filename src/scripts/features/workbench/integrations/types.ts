import type { ModuleRequirement, ModuleCheck } from "../../common/module-requirement.ts";
import type { CraftOutcome, CraftResponse } from "../outcomes.ts";

export type WorkbenchContext = {
  actor: Actor;
  station: Actor;
  token?: TokenDocument;
  /** Check ownership, station, active integration and opening hours after asynchronous UI work. */
  valid(): boolean;
};
/** A physical document in the crafter's inventory. One book can grant several recipes. */
export type RecipeItem = {
  uuid: string;
  name: string;
  book?: boolean;
  remaining?: number;
  destroyedWhenSpent?: boolean;
  consumedOnLearn?: boolean;
};
/** A visible ingredient, tool or product. Missing counts remain unknown. */
export type CraftPart = {
  name: string;
  img?: string;
  /** Native item reference, when available. False marks a non-item requirement. */
  itemUuid?: string | false;
  /** GM-side recipes can require the original source even when the name matches. */
  sourceRequired?: boolean;
  /** Visible same-name stock when the provider accepts fewer units. */
  namedStock?: number;
  /** The provider can also debit items outside the visible exact-name pool. */
  broaderMatch?: boolean;
  quantity?: number;
  available?: number;
  alternative?: boolean;
};
/** Only player-visible facts from the selected module, projected on demand. */
export type CraftPreview = {
  result?: CraftPart[];
  duration?: string;
  tools?: CraftPart[];
  ingredients?: CraftPart[];
  currencies?: { label: string; affordable?: boolean; unavailable?: boolean }[];
  check?: string;
  dc?: number;
  checks?: { name: string; dc?: number; alternative?: boolean }[];
  inProgress?: boolean;
  /** Identity of the existing native job and its reviewed step. */
  continuation?: { id: string; step: number };
  maxCrafts?: number;
  session?: { hours: number; progress: string };
  hint?: string;
  blocked?: boolean;
  /** Called on a fresh projection after an explicit confirmation. */
  start?(): Promise<CraftResponse>;
};
/** One native experimentation system. Some providers only expose their own window. */
export type Experiment = {
  id: string;
  name: string;
  components?: { id: string; name: string; img?: string; held: number }[];
  /** Launch this provider's own experimentation window for the selected character. */
  open(): unknown;
  /** Submit the reviewed mixture once, repeating each component ID for each selected unit. */
  mix?(components: string[]): Promise<CraftOutcome>;
};
export type Recipe = {
  id: string;
  name: string;
  img?: string;
  /** Read visible facts for search and the sheet without opening a native window. */
  preview?(): CraftPreview;
  /** Load additional provider state only for the selected recipe. */
  prepare?(): Promise<CraftPreview | undefined>;
  personal: boolean;
  station?: boolean;
  items?: RecipeItem[];
  costsOnFailure?: boolean;
  detail?: string;
  requires?: string;
  costs?: string;
};
export type CraftingClient = {
  /** Restrict the adapter's advertised features if an optional native API is absent. */
  capabilities?: readonly CraftCapability[];
  /** Some engines only accept world actor IDs or a specific sheet type. */
  accepts?(actor: Actor): boolean;
  /** Open the module's own player interface. No inventory changes on visit. */
  open(context: WorkbenchContext, recipeId?: string, search?: string): unknown;
  /** Only recipes the module exposes to this actor and user. */
  recipes?(context: WorkbenchContext): Recipe[] | Promise<Recipe[]>;
  /** Recheck a non-inventory recipe against the visiting user's native permissions. */
  canLink?(user: User, recipeId: string): boolean;
  /** A direct action requires a separate player confirmation. */
  craft?(
    context: WorkbenchContext,
    recipeId: string,
    continuation?: CraftPreview["continuation"],
  ): Promise<CraftResponse | false>;
  /** Player-visible systems only. Visiting must never submit a combination. */
  experiments?(context: WorkbenchContext): Experiment[];
};
/** Features the adapter can offer for eligible recipes. The live recipe decides each action. */
export type CraftCapability =
  | "catalog"
  | "sheet"
  | "confirm"
  | "deposit"
  | "link"
  | "checks"
  | "batch"
  | "sessions"
  | "outcomes"
  | "experimentation"
  | "recipeDiscovery"
  | "checkResults"
  | "consumptionReport"
  | "external";
export type CraftingDefinition = {
  id: string;
  name: string;
  icon: string;
  capabilities: readonly CraftCapability[];
  testedVersion?: string;
  systems?: readonly string[];
  requires?: readonly ModuleRequirement[];
  /** Static, module-specific entry points that can be hidden from players. */
  shortcuts?: string;
  /** Tag a native sheet menu icon when Foundry omits its action from the rendered menu. */
  headerAction?: string;
  /** Refresh shortcut visibility when a provider finishes initializing after Item Piles. */
  readyHook?: string;
  /** Other Foundry documents that can change the list or permissions while browsing. */
  refreshHooks?: readonly string[];
  /** Native compendium offered to the GM on the indicated system. */
  recipePack?: { system: string; id: string };
  /** Return an adapter only when the necessary entry points are ready. */
  connect(): CraftingClient | undefined;
};
export type CraftingCheck =
  | { ok: true; capabilities: readonly CraftCapability[] }
  | Extract<ModuleCheck, { ok: false }>
  | { ok: false; reason: "api-unavailable"; moduleId: string };
export type CraftingProvider = CraftingDefinition & {
  /** Report the first unavailable dependency, system or native API. */
  diagnose(): CraftingCheck;
  /** Check whether the installed integration is usable on the current system. */
  isActivable(): boolean;
  /** Read the GM's world preferences independently of installation status. */
  isEnabled(): boolean;
  /** Require both compatibility and the GM's permission for this integration. */
  isActive(): boolean;
};
