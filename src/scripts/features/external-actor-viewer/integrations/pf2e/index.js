export const pf2e = {
  id: "pf2e",
  isActive: ({ system }, actor) => system.id === "pf2e" && actor.type === "character",
  tabs: 'nav.sheet-navigation > [data-tab],nav.tabs > [data-tab],nav[role="tablist"] > [role="tab"][data-tab]',
  itemTabs: 'nav [data-tab],.sheet-tabs > [data-tab],[role="tablist"] > [role="tab"][data-tab]',
  width: 530,
  profile: ".sidebar",
  summaryName: 'a[data-action="toggle-summary"]',
  scroll: ".inventory-pane, .tab.active, .sidebar",
};
