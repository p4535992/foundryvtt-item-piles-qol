import type { ModuleRequirement } from "../../common/module-requirement.ts";

export type Access = { view: boolean; deposit: boolean; withdraw: boolean; coinsIn: boolean; coinsOut: boolean };
export type Stock = {
  id: string;
  name: string;
  aliases?: string[];
  img?: string;
  quantity: number;
  coin: boolean;
  revision?: number;
};
export type Details = {
  members: { name: string; share: number; balance: string }[];
  history: { time: string; name: string; description: string; op: string }[];
};
export type Direction = "deposit" | "withdraw";
/** A module owns its stock, currency conversion, history and native interface. */
export interface Provider {
  id: string;
  name: string;
  version: string;
  icon: string;
  requires?: ModuleRequirement[];
  /** Offer materials from stores outside Item Piles' existing Vault discovery. */
  suppliesMaterials?: boolean;
  /** Check for the native API before listing stores. */
  ready(): boolean;
  /** List candidate world actors for the GM to link. */
  sources(): Actor[];
  /** Determine the current visitor's grants. A GM collection has no character. */
  access(vault: Actor, actor: Actor | null): Access;
  /** Read the module's currencies with stable denomination IDs. */
  coins(source: Actor): Stock[];
  /** Reject reserved or incompatible stock specific to this provider. */
  accepts?(item: Item): boolean;
  /** Transfer the exact reviewed amount and verify the provider's result. */
  move(vault: Actor, actor: Actor, direction: Direction, row: Stock, amount: number): Promise<boolean>;
  /** Show the original provider window for this visit. */
  open(vault: Actor, actor: Actor): unknown;
  /** Read optional group shares, balances and recent activity. */
  details?(vault: Actor): Details;
}
export interface Inventory {
  uuid: string;
  name: string;
  provider: string;
  icon: string;
  access: Access;
  native: boolean;
  left: Stock[];
  right: Stock[];
  details?: Details;
}
export interface View {
  station: { name: string; img: string; description: string; note?: string };
  actors: { uuid: string; name: string; img: string }[];
  source: string;
  usable: boolean;
  online: boolean;
  stores: Inventory[];
  /** Switch the inspecting character and recheck all permissions. */
  choose(uuid: string): Promise<unknown>;
  /** Refresh the visitor's inventory and all linked sources. */
  refresh(): Promise<unknown>;
  /** Recheck the station before opening the original interface. */
  open(uuid: string): Promise<unknown>;
  /** Request confirmation and submit the selected stock for validation. */
  move(uuid: string, direction: Direction, row: Stock, amount: number): Promise<string>;
  manage?: {
    providers: {
      name: string;
      icon: string;
      version: string;
      tested: string;
      status: string;
      sources: { uuid: string; name: string }[];
    }[];
    selected: string[];
    options: { key: string; checked: boolean }[];
    /** Store the selected links and station options on the station actor. */
    save(sources: string[], options: string[]): Promise<boolean>;
    /** Open the Item Piles configuration for the station. */
    configure(): unknown;
  };
}
