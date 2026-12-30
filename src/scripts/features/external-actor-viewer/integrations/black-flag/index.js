export const blackFlag = {
  id: "black-flag",
  isActive: ({ system }, actor) => system.id === "black-flag" && actor.type === "pc",
  tabs: 'nav [data-tab][data-action="tab"],nav.tabs > [data-tab]',
  width: 500,
  profile: ".sheet-header",
  summaryName: ':scope > th.name button[data-action="expand"]',
  scroll: ".sheet-body, .tab.active, .scrollable",
};
