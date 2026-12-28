import type { CraftingDefinition } from "../types.ts";
import { renderSheet } from "../../../common/document-sheet.ts";

// This release exposes the player workflow on the actor. Never invoke an undocumented craft method.
const definition: CraftingDefinition = {
  id: "crafting-system",
  capabilities: ["external"],
  name: "Crafting System",
  icon: "fa-compass-drafting",
  connect() {
    return {
      open({ actor }) {
        return renderSheet(actor);
      },
    };
  },
};
export default definition;
