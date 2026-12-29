import type { CraftingDefinition, Recipe } from "../types.ts";
import type { CraftOutcome } from "../../outcomes.ts";
import { hiddenPileItem, quantity } from "../../../common/documents.js";
import { sheetControl } from "../../../common/document-sheet.ts";
import { ingredientPools, stackByName, withInventory, type StockItem } from "../inventory.ts";
import { sources } from "../../../common/item-identity.js";
import { usableItem } from "../../../identification/index.js";

type Action = { recipeUuid: string; name: string; img?: string; atOnce: boolean; ready: boolean };
type Ingredient = {
  name: string;
  qty: number;
  img?: string;
  ref?: string;
  kind?: string;
  data?: { actor?: string; component?: Record<string, unknown> };
};
type Slots = { options: Ingredient[] }[];
type SystemInterface = {
  itemListComponentFind(items: StockItem[], component: Record<string, unknown>): { quantity: number };
};

function parts(slots?: Slots, actor?: Actor, byName?: boolean) {
  const rows = slots?.flatMap((slot) =>
    slot.options.map((o, index) => ({
      name: o.name,
      img: o.img,
      itemUuid: o.kind === "item" && !o.data?.actor ? o.ref : (false as const),
      quantity: o.qty,
      alternative: index > 0,
    })),
  );
  if (!actor || !slots || !rows?.length) return rows;
  const system = (globalThis as { beaversSystemInterface?: SystemInterface }).beaversSystemInterface;
  if (byName === false || !stackByName() || !system?.itemListComponentFind) return withInventory(actor, rows, byName);
  // Beaver also checks the item type and extensions. An exact name alone can overstate the usable stock.
  const pools = ingredientPools(actor, rows, true);
  const options = slots.flatMap((slot) => slot.options);
  return rows.map((row, i) => {
    if (row.itemUuid === false) return row;
    const items = pools.get(row.name) ?? [];
    const namedStock = items.reduce((sum, item) => sum + quantity(item), 0);
    if (!namedStock) return { ...row, available: 0 };
    const option = options[i];
    const component = option.data?.component ?? {
      type: "Item",
      uuid: option.ref,
      id: option.ref?.split(".").at(-1),
      name: option.name,
      img: option.img,
    };
    const { quantity: available } = system.itemListComponentFind(items, { ...component, quantity: option.qty });
    if (!Number.isFinite(available) || available < 0) return row;
    return available < namedStock
      ? { ...row, available, namedStock, sourceRequired: true }
      : { ...row, available: namedStock };
  });
}
const describe = (slots?: Slots) =>
  slots?.map((slot) => slot.options.map((o) => o.qty + " × " + o.name).join(" / ")).join(", ");
type Blueprint = {
  kind: string;
  activation?: string[];
  modules?: string[];
  requires?: Slots;
  costs?: Slots;
  results?: Slots;
  checks?: { steps?: { options?: { type: string; data?: { skill?: string; dc?: number } }[] }[] };
  consumeOnFail?: boolean;
};
type Attempt = {
  refused?: { reasons?: string[] };
  notNow?: boolean;
  crafting?: {
    status: string;
    recipeUuid?: string;
    crafter?: string;
    failure?: { reason: string };
    checks?: { log?: CraftOutcome["checks"] };
    ledger?: { actor: string; kind: string; name: string; qty: number; state: string; op: string }[];
  };
};
function outcome(attempt: Attempt | undefined, actor: string): CraftOutcome {
  const run = attempt?.crafting;
  if (!run) return { status: attempt?.refused ? "refused" : "unknown" };
  const items = (op: string) =>
    run.ledger
      ?.filter(
        (line) =>
          line.state === "done" &&
          line.actor === actor &&
          line.op === op &&
          line.kind === "item" &&
          line.name &&
          line.qty > 0,
      )
      .map(({ name, qty }) => ({ name, quantity: qty }));
  const report: CraftOutcome = {
    status: "unknown",
    checks: run.checks?.log?.map(({ success, fail, margin }) => ({ success, fail, margin })),
    consumed: items("take"),
    produced: items("give"),
  };
  if (run.status === "running") report.status = attempt?.notNow ? "check" : "started";
  if (run.status === "succeeded") report.status = "success";
  if (run.status === "failed" && run.failure?.reason === "check") report.status = "failure";
  return report;
}
type Beaver = {
  craft(actor: string, recipe: string, options?: { token: string }): Promise<Attempt | undefined>;
  craftingsOf?(actor: Actor): Record<string, NonNullable<Attempt["crafting"]>>;
  rollCheck?(actor: string, id: string): Promise<Attempt>;
  recipeOf?(uuid: string): Promise<Blueprint>;
  tokenActions?(token: string, actor: string): Promise<Action[]>;
};
function running(api: Beaver, actor: Actor) {
  const jobs = new Map<string, { id: string; step: number }[]>();
  for (const [id, run] of Object.entries(api.craftingsOf?.(actor) ?? {})) {
    if (run.status !== "running" || run.crafter !== actor.uuid || !run.recipeUuid) continue;
    const active = jobs.get(run.recipeUuid) ?? [];
    active.push({ id, step: run.checks?.log?.length ?? 0 });
    jobs.set(run.recipeUuid, active);
  }
  return jobs;
}
const launch = ".beavers-crafting.actor-tab button.addCrafting";

function skillName(skill: string) {
  const config = globalThis.CONFIG as { DND5E?: { skills?: Record<string, { label?: string }> } } | undefined;
  const name = game.system.id === "dnd5e" && config?.DND5E?.skills?.[skill]?.label;
  return name ? game.i18n.localize(name) : skill;
}

// Beaver's learning guard compares native sources, falling back to names only for unsourced items.
type SourceItem = Pick<Item, "_stats" | "getFlag" | "name">;
function sameRecipe(a: SourceItem, b: SourceItem) {
  const left = sources(a);
  const right = sources(b);
  return left.length && right.length ? left.some((id) => right.includes(id)) : a.name === b.name;
}

const definition: CraftingDefinition = {
  id: "beavers-crafting",
  testedVersion: "5.6.0",
  capabilities: ["catalog", "sheet", "confirm", "checks", "deposit", "outcomes", "checkResults", "consumptionReport"],
  name: "Beaver’s Crafting",
  icon: "fa-hammer",
  requires: [{ moduleId: "beavers-system-interface" }],
  recipePack: { system: "dnd5e", id: "beavers-crafting.dnd5e-tool-recipes" },
  shortcuts: launch,
  readyHook: "beavers-crafting.ready",
  connect() {
    const api = (game as typeof game & { "beavers-crafting"?: Beaver })["beavers-crafting"];
    if (typeof api?.craft !== "function") return;
    return {
      capabilities: api.recipeOf
        ? this.capabilities
        : api.tokenActions
          ? ["catalog", "sheet", "confirm"]
          : ["external"],
      async open(context) {
        const button = await sheetControl(context, launch);
        if (!button) return false;
        button.click();
      },
      async recipes({ actor, station, token }) {
        const rows: Recipe[] = [];
        if (token?.object && api.tokenActions) {
          const actions = await api.tokenActions(token.uuid, actor.uuid);
          for (const action of actions) {
            if (
              action.atOnce &&
              action.ready &&
              !Array.from(station.items).some(
                (i) => i.uuid === action.recipeUuid && (hiddenPileItem(i) || !usableItem(i, "Workbench")),
              )
            )
              rows.push({
                id: "token:" + action.recipeUuid,
                name: action.name,
                img: action.img,
                station: true,
                personal: false,
              });
          }
        }
        if (!api.recipeOf) return rows;
        const jobs = running(api, actor);
        const shared: { item: SourceItem; index: number }[] = [];
        for (const owner of [station, actor]) {
          for (const item of owner.items) {
            if (
              !item.uuid ||
              item.getFlag("beavers-crafting", "subtype") !== "Recipe" ||
              hiddenPileItem(item) ||
              !usableItem(item, "Workbench") ||
              rows.some((r) => r.id === "token:" + item.uuid)
            )
              continue;
            const data = await api.recipeOf(item.uuid);
            if (
              !data ||
              (owner === station && data.kind !== "recipe") ||
              (data.activation?.length && !data.activation.includes("craftingWindow")) ||
              data.modules?.some((id) => !game.modules.get(id)?.active)
            )
              continue;
            const personal = owner === actor;
            const active = jobs.get(item.uuid);
            const continuation = active?.length === 1 && api.rollCheck ? active[0] : undefined;
            const match =
              personal && shared.find((entry) => !rows[entry.index].personal && sameRecipe(entry.item, item));
            const row: Recipe = {
              id: item.uuid,
              name: item.name,
              img: item.img ?? undefined,
              personal,
              station: !personal || !!match,
              items:
                personal &&
                data.kind === "recipe" &&
                !Array.from(station.items).some(
                  (other) => other.getFlag("beavers-crafting", "subtype") === "Recipe" && sameRecipe(other, item),
                )
                  ? [{ uuid: item.uuid, name: item.name }]
                  : undefined,
              requires: describe(data.requires),
              costs: describe(data.costs),
              preview: () => ({
                inProgress: !!active,
                continuation,
                blocked: !!active && !continuation,
                hint: continuation ? "continueHint" : undefined,
                tools: parts(data.requires, actor, false),
                ingredients: parts(data.costs, actor),
                result: parts(data.results),
                checks: data.checks?.steps?.flatMap(({ options = [] }) =>
                  options
                    .filter((option) => option.type !== "IncrementStep")
                    .map((option, index) => ({
                      name: option.data?.skill ? skillName(option.data.skill) : option.type,
                      dc: option.data?.dc,
                      alternative: index > 0,
                    })),
                ),
              }),
              costsOnFailure: !!data.consumeOnFail && !!data.costs?.length,
            };
            if (!personal) shared.push({ item, index: rows.length });
            if (match) rows[match.index] = row;
            else rows.push(row);
          }
        }
        return rows;
      },
      async craft({ actor, token }, recipeId, continuation) {
        if (!actor.uuid) return false;
        if (continuation) {
          const active = running(api, actor).get(recipeId);
          if (
            !api.rollCheck ||
            active?.length !== 1 ||
            active[0].id !== continuation.id ||
            active[0].step !== continuation.step
          )
            return false;
          return outcome(await api.rollCheck(actor.uuid, continuation.id), actor.uuid);
        }
        if (!recipeId.startsWith("token:")) return outcome(await api.craft(actor.uuid, recipeId), actor.uuid);
        if (!token?.object) return false;
        return outcome(await api.craft(actor.uuid, recipeId.slice(6), { token: token.uuid }), actor.uuid);
      },
    };
  },
};
export default definition;
