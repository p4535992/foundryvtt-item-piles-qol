import type { CraftingDefinition, Recipe } from "../types.ts";
import { hiddenPileItem } from "../../../common/documents.js";
import { sheetControl } from "../sheet.ts";
import { inventoryCount } from "../inventory.ts";

type Action = { recipeUuid: string; name: string; img?: string; atOnce: boolean; ready: boolean };
type Slots = {
  options: { name: string; qty: number; img?: string; ref?: string; kind?: string; data?: { actor?: string } }[];
}[];
const parts = (slots?: Slots, actor?: Actor) =>
  slots?.flatMap((slot) =>
    slot.options.map((o, index) => ({
      name: o.name,
      img: o.img,
      itemUuid: o.kind && o.kind !== "item" ? (false as const) : o.ref,
      quantity: o.qty,
      available: actor && o.kind === "item" && !o.data?.actor ? inventoryCount(actor, o.name) : undefined,
      alternative: index > 0,
    })),
  );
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
type Beaver = {
  craft(actor: string, recipe: string, options?: { token: string }): Promise<unknown>;
  recipeOf?(uuid: string): Promise<Blueprint>;
  tokenActions?(token: string, actor: string): Promise<Action[]>;
};
const launch = ".beavers-crafting.actor-tab button.addCrafting";

function skillName(skill: string) {
  const config = globalThis.CONFIG as { DND5E?: { skills?: Record<string, { label?: string }> } } | undefined;
  const name = game.system.id === "dnd5e" && config?.DND5E?.skills?.[skill]?.label;
  return name ? game.i18n.localize(name) : skill;
}

// Beaver's learning guard compares native sources, falling back to names only for unsourced items.
type SourceItem = Pick<Item, "_stats" | "getFlag" | "name">;
function sameRecipe(a: SourceItem, b: SourceItem) {
  const sources = (item: SourceItem) =>
    [item._stats?.compendiumSource, item._stats?.duplicateSource, item.getFlag("core", "sourceId")].filter(Boolean);
  const left = sources(a);
  const right = sources(b);
  return left.length && right.length ? left.some((id) => right.includes(id)) : a.name === b.name;
}

const definition: CraftingDefinition = {
  id: "beavers-crafting",
  testedVersion: "5.6.0",
  capabilities: ["catalog", "sheet", "confirm", "checks", "deposit"],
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
              !Array.from(station.items).some((i) => i.uuid === action.recipeUuid && hiddenPileItem(i))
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
        const shared: { item: SourceItem; index: number }[] = [];
        for (const owner of [station, actor]) {
          for (const item of owner.items) {
            if (
              !item.uuid ||
              item.getFlag("beavers-crafting", "subtype") !== "Recipe" ||
              hiddenPileItem(item) ||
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
                tools: parts(data.requires, actor),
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
      craft({ actor, token }, recipeId) {
        if (!actor.uuid) return false;
        if (!recipeId.startsWith("token:")) return api.craft(actor.uuid, recipeId);
        if (!token?.object) return false;
        return api.craft(actor.uuid, recipeId.slice(6), { token: token.uuid });
      },
    };
  },
};
export default definition;
