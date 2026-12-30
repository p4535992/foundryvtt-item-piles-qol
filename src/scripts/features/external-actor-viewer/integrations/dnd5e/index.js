export const dnd5e = {
  id: "dnd5e",
  isActive: ({ system }, actor) => system.id === "dnd5e" && actor.type === "character",
  tabs: 'nav.tabs > [data-action="tab"][data-tab]',
  itemTabs: 'nav.tabs > [data-action="tab"][data-tab],.tidy-tabs[role="tablist"] > [role="tab"][data-tab-id]',
  scroll: ".main-content, .tab-body, .tab.active .scrollable",
  width: 510,
  profile: ".main-content > .sidebar",
  summaryName: ":scope > .item-row > .item-name .name",
  summaryToggle: ':scope > .item-row > .item-controls button[data-action="toggleExpand"]',
  // The standard sheet makes the entire name a Use button. Keep Use on the icon.
  onRowClick(event) {
    const name = event.target.closest('.item-row > .item-name[data-action="use"]');
    if (!name || event.target.closest(".item-image, a, button, input, [data-action]:not(.item-name)")) return;
    const expand = name.parentElement.querySelector('button[data-action="toggleExpand"]:not(:disabled)');
    if (!expand || expand.closest("[inert]")) return;
    event.preventDefault();
    event.stopPropagation();
    expand.click();
  },
};
