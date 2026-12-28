import type { CraftingDefinition } from "../types.ts";

type Craftworks = { openRecipes(options: { crafterActorUuid: string }): unknown };

const definition: CraftingDefinition = {
  id: "morelord-craftworks",
  capabilities: ["external"],
  name: "Morelord Craftworks",
  icon: "fa-scroll",
  systems: ["dnd5e"],
  requires: [{ moduleId: "morelord-core" }, { moduleId: "socketlib" }],
  shortcuts: '#scene-controls [data-tool="morelordCraftworks"], #scene-controls [data-tool="morelord-craftworks"]',
  connect() {
    const api = (game.modules.get(this.id) as { api?: Craftworks } | undefined)?.api;
    if (typeof api?.openRecipes !== "function") return;
    return { open: ({ actor }) => api.openRecipes({ crafterActorUuid: actor.uuid }) };
  },
};
export default definition;
