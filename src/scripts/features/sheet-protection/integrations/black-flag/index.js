/** Tales of the Valiant uses PC actors, progression records and embedded currency items. */
export const blackFlag = {
  id: "black-flag",
  isActive: ({ system }) => system?.id === "black-flag",
  actorType: "pc",
  sheets: ["PCSheet"],
  fields: {
    abilities: /^system\.(abilities\.[^.]+\.(value|mod|base|max|bonuses)|progression\.abilities)(\.|$)/,
    skills: /^system\.(proficiencies|abilities\.[^.]+\.(proficient|save))(\.|$)/,
    level: /^system\.progression\.(levels?|advancement|classes)(\.|$)/,
    xp: /^system\.progression\.xp(\.|$)/,
    hp: /^system\.attributes\.hp\.(max|override|bonus|bonuses)(\.|$)/,
  },
  progression: ["class", "subclass"],
  isCurrency: (item) => item.type === "currency",
  controls: {
    mode: ".mode-toggle",
    abilities: '[data-action="assignAbilities"],[data-action="resetAbilities"]',
    skills: '[name^="system.proficiencies."]',
    level: '[data-action="toggleProgression"],[data-action="levelUp"],[data-action="levelDown"]',
    xp: '[name^="system.progression.xp."],[data-action="awardXP"]',
    currency: 'blackflag-currency button,blackflag-currency input,[data-action="addCurrency"]',
    hp: '[name="system.attributes.hp.max"],[name="system.attributes.hp.override"]',
    inventory:
      '[data-item-id] :is([data-action="edit"],[data-action="delete"]),[data-property="system.quantity"],.main-add-button[data-action="add"],[data-action="editItem"],[data-action="deleteItem"],[data-action="createItem"],[data-action="duplicateItem"]',
  },
};
