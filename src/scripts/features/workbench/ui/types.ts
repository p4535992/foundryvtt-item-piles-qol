import type { CraftCapability, CraftPart, Experiment, Recipe, RecipeItem } from "../integrations/types.ts";
import type { CraftOutcome } from "../outcomes.ts";
import type { RecipeStatus } from "../catalog.ts";

export type Deposit = RecipeItem & { revision?: number; link?: "add" | "remove" };
export type Row = Recipe & { deposits?: Deposit[] };

export type Provider = { id: string; name: string };
export type ExperimentOption = Pick<Experiment, "id" | "name" | "components"> & { provider: Provider };
export type Method = Provider & {
  icon: string;
  eligible: boolean;
  direct: boolean;
  /** Read native rows on demand for the current visitor. */
  read?(): Promise<Row[]>;
};
export type Entry = Row & { method: Method; key: string; status: RecipeStatus; terms: string[] };
export type CraftAction = "open" | "confirm" | "withdraw";
/** List accessible vaults and their matching material counts for the selected character. */
export type StorageLookup = (
  materials: CraftPart[],
) =>
  | { id: string; name: string; counts: Map<string, number>; amount: number; coverage?: "full" | "partial" }[]
  | undefined;
export type ItemPreview = {
  description?: string;
  fields?: Partial<Record<"type" | "rarity" | "weight" | "value", string>>;
};
export type Management = {
  experiments: string[];
  deposits: boolean;
  withdrawals: boolean;
  providers: (Provider & {
    enabled: boolean;
    status: string;
    dependency: string;
    installed?: string;
    tested?: string;
    verified: boolean;
    capabilities: readonly CraftCapability[];
    pack?: {
      label: string;
      /** Browse the provider's native compendium. */
      open(): void;
    };
  })[];
  /** Show the station's inventory to the GM. */
  sheet(): void;
  /** Open the host's pile configuration. */
  config(): void;
  /** Store the GM's station preferences. */
  save(enabled: string[], deposits: boolean, withdrawals: boolean, experiments: string[]): Promise<boolean>;
};
export type WorkbenchView = {
  station: { name: string; img?: string; description?: string; note?: string };
  actors: { uuid: string; name: string; img?: string }[];
  source: string;
  usable: boolean;
  craftSheet: boolean;
  withdrawals: boolean;
  storage: StorageLookup;
  /** Read the public description and details for a selected part. */
  describe(part: CraftPart): Promise<ItemPreview | undefined>;
  manage: Management | false;
  providers: Method[];
  experiments: ExperimentOption[];
  /** Omit ingredients to open the native interface. */
  experiment(option: ExperimentOption, ingredients?: string[]): Promise<CraftOutcome | true | undefined>;
  /** Resolve the latest access and provider states. */
  refresh(): Promise<unknown>;
  /** Switch to a character owned by this user. */
  select(uuid: string): Promise<unknown>;
  /** Recheck a selection before handing control to its provider. */
  perform(
    id: string,
    recipeId: string | undefined,
    search: string,
    action: CraftAction,
    expected?: string,
    vaultId?: string,
  ): Promise<boolean | CraftOutcome | void>;
  /** Confirm a native item transfer or a change to the station’s recipe links. */
  deposit(id: string, recipeId: string, item: Deposit): Promise<void>;
};
