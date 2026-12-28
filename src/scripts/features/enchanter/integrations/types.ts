/** Stable IDs are local to one provider and one item. Only display data enters Svelte. */
export type Target = { uuid: string; name: string; img?: string; methods: string[] };
export type Material = { uuid: string; name: string; img?: string; quantity: number; revision?: number };
export type Option = { id: string; label: string; index?: number; materials?: Material[]; warning?: string };
export type Panel = {
  id: string;
  name: string;
  icon: string;
  hint: string;
  tool?: string;
  slots?: { index: number; filled: boolean; label?: string }[];
  facts?: string[];
  actions: Option[];
  revision?: number;
};
export type Request = { provider: string; item: string; action: string; material?: string; snapshot: string };
export type Outcome = "success" | "failed" | "cancelled" | "refused" | "changed" | "unknown";
export type Context = {
  actor: Actor;
  item: Item;
  inventory: Item[];
  /** Recheck this visit, provider and item after awaiting a native window. */
  valid(): boolean;
};
/** A module supplies an item inspector or character-level tools. Only apply can request a mutation. */
export type Provider = {
  id: string;
  name: string;
  icon: string;
  system?: string;
  version?: string;
  /** Check that the installed module exposes the entry points needed by this adapter. */
  ready?(): boolean;
  requires?: string[];
  itemTool?: string;
  /** Limit the equipment list to supported item types without changing a document. */
  accepts?(item: Item): boolean;
  /** Describe the current slots and available actions for one owned item. */
  inspect?(context: Context): Promise<Partial<Panel>> | Partial<Panel>;
  /** Delegate one confirmed action to the module using the reviewed documents. */
  apply?(context: Context, choice: Option, material?: Item): Promise<Outcome>;
  /** Focus the original item controls when the provider supplies a sheet tab. */
  open?(context: Context): Promise<unknown>;
  tools?: string[];
  /** Open a native workflow where the module chooses its targets. */
  launch?(context: Pick<Context, "actor" | "valid">, action: string): Promise<unknown>;
};
export type View = {
  source: string;
  actors: { uuid: string; name: string; img?: string }[];
  name: string;
  img?: string;
  note?: string;
  usable: boolean;
  methods: { id: string; name: string; icon: string; tools?: string[] }[];
  targets: Target[];
  /** Select a character by UUID and rebuild the visit. */
  choose(uuid: string): unknown;
  /** Read every available provider for the selected equipment. */
  inspect(item: string): Promise<Panel[]>;
  /** Review the selected action again before and after confirmation. */
  perform(request: Request): Promise<Outcome | undefined>;
  /** Open an allowed character tool or the native item sheet. */
  launch(provider: string, tool: string, item?: string): Promise<void>;
  /** Refresh the station or close a visit that is no longer allowed. */
  refresh(): Promise<unknown>;
  manage?: {
    providers: {
      id: string;
      name: string;
      icon: string;
      selected: boolean;
      version?: string;
      tested?: string;
      status: string;
      dependency?: string;
      requires?: string[];
    }[];
    /** Save the providers offered at this station. */
    save(ids: string[]): Promise<void>;
    /** Open the Item Piles configuration for the station. */
    configure(): unknown;
  };
};
