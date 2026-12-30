/** Stable IDs are local to one provider and one item. Only display data enters Svelte. */
export type Target = {
  uuid: string;
  name: string;
  aliases?: string[];
  img?: string;
  methods: string[];
  equipped: boolean;
};
export type Check = { name: string; dc: number; failure?: string; chance?: number };
export type Detail = { applied?: boolean; name?: string; img?: string; detail?: string };
export type Slot = Detail & { index: number; filled: boolean; label?: string; locked?: boolean };
export type Material = Detail & {
  source?: string;
  sourceName?: string;
  check?: Check;
  uuid: string;
  name: string;
  img?: string;
  quantity: number;
  revision?: number;
};
export type Option = {
  id: string;
  label: string;
  index?: number;
  materials?: Material[];
  warning?: string;
  check?: Check;
};
export type Panel = {
  id: string;
  name: string;
  icon: string;
  hint: string;
  tool?: string;
  sheet?: boolean;
  slots?: Slot[];
  facts?: string[];
  details?: Detail[];
  blocked?: boolean;
  actions: Option[];
  revision?: number;
};
export type Request = {
  provider: string;
  item: string;
  action: string;
  material?: string;
  snapshot: string;
  withdraw?: boolean;
};
export type Outcome =
  | "success"
  | "failed"
  | "cancelled"
  | "refused"
  | "changed"
  | "unknown"
  | "occupiedActor"
  | "noCoordinator"
  | "withdrawn"
  | "storageChanged"
  | "partial";
export type Context = {
  actor: Actor;
  item: Item;
  inventory: Item[];
  station: Actor;
  token?: TokenDocument;
  summary?: boolean;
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
  actions?: string[];
  materials?: boolean;
  /** Return visible character-wide benefits that are independent of equipment. */
  benefits?(actor: Actor): { label: string; names: string[] }[];
  /** Read an optional native station property that the GM can change. */
  stationOption?(
    station: Actor,
    token?: TokenDocument,
  ): { key: string; active: boolean; checked: boolean; path: string };
  /** Limit the equipment list to supported item types without changing a document. */
  accepts?(item: Item, allowed: (operation: string) => boolean): boolean;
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
  station: { name: string; img?: string; description?: string; note?: string };
  usable: boolean;
  methods: { id: string; name: string; icon: string; tools?: string[] }[];
  targets: Target[];
  benefits: { label: string; names: string[] }[];
  /** Summarize the selected batch of equipment without scanning storage. */
  states(uuids: string[]): Promise<Record<string, string[]>>;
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
      operations: { key: string; name: string; enabled: boolean }[];
      stationOption?: { key: string; checked: boolean; active: boolean };
    }[];
    /** Save the providers offered at this station. */
    save(ids: string[], actions: string[], options: string[]): Promise<void>;
    /** Open the Item Piles configuration for the station. */
    configure(): unknown;
  };
};
