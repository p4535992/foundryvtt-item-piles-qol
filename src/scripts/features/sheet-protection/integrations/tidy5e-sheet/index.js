import { dnd5e } from "../dnd5e/index.js";

// Only select this adapter for a Tidy application. Standard sheets may still be open in the same world.
export const tidy5e = {
  ...dnd5e,
  id: "tidy5e-sheet",
  isActive: (runtime) => dnd5e.isActive(runtime) && runtime.modules?.get("tidy5e-sheet")?.active === true,
  sheets: ["Tidy5eCharacterSheetQuadrone", "Tidy5eCharacterSheet"],
  controls: {
    ...dnd5e.controls,
    mode: ".header-sheet-edit-mode-toggle",
    currency: dnd5e.controls.currency + ',.currency-container input,[data-action="transfer-currency"]',
    inventory:
      dnd5e.controls.inventory +
      ',[data-action="editDocument"],[data-action="deleteDocument"],.tidy-table-header-row .tidy-table-button:has(.fa-plus)',
  },
};
