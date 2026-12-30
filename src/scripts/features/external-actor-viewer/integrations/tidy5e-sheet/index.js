import { dnd5e } from "../dnd5e/index.js";

// The currently assigned sheet determines which tab strips are present.
export const tidy5e = {
  tabs: '.tidy-tabs[role="tablist"] > [role="tab"][data-tab-id]',
  itemTabs: dnd5e.itemTabs,
  summaryName: ":scope > .tidy-table-row > .item-label > .item-name:has(.row-detail-expand-indicator)",
  width: 486,
  profile: ".sheet-header-content",
  scroll: ".tidy-tab.active, .tab-content, .sidebar",
  id: "tidy5e-sheet",
  isActive(runtime, actor) {
    if (!dnd5e.isActive(runtime, actor) || !runtime.modules.get("tidy5e-sheet")?.active) return false;
    const cls = actor.sheet?.constructor;
    return (
      !!cls &&
      (cls.name.startsWith("Tidy5e") ||
        Object.entries(CONFIG.Actor.sheetClasses.character).some(
          ([id, entry]) => /tidy5e/i.test(id) && entry.cls === cls,
        ))
    );
  },
};
