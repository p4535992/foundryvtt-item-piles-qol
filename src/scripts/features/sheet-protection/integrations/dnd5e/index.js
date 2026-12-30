/** The standard character sheet and Tidy share D&D documents. */
export const dnd5e = {
  id: "dnd5e",
  isActive: ({ system }) => system?.id === "dnd5e",
  actorType: "character",
  sheets: ["CharacterActorSheet"],
  fields: {
    abilities: /^system\.abilities\.[^.]+\.(value|max|bonuses|check|save)(\.|$)/,
    skills:
      /^system\.(skills|tools|bonuses|traits\.(weaponProf|armorProf|toolProf)|abilities\.[^.]+\.proficient)(\.|$)/,
    level: /^system\.details\.(level|originalClass)(\.|$)/,
    xp: /^system\.details\.xp(\.|$)/,
    currency: /^system\.currency(\.|$)/,
    hp: /^system\.attributes\.hp\.(max|override|bonuses)(\.|$)/,
  },
  progression: ["class", "subclass"],
  controls: {
    mode: ".mode-slider",
    currency: '[data-action="currency"],[name^="system.currency."],[data-name^="system.currency."]',
    level: '[data-action="levelUp"],[data-action="levelDown"],[data-action="manageAdvancement"]',
    xp: '[name^="system.details.xp."]',
    abilities: '[name^="system.abilities."][name$=".value"]',
    skills: '[name^="system.skills."],[name^="system.tools."]',
    hp: '[name="system.attributes.hp.max"],[name="system.attributes.hp.override"]',
    inventory:
      '.item-control:is([data-action="create"],[data-action="edit"],[data-action="delete"],[data-action="deleteDocument"]),[data-action="addDocument"],[data-action="createChild"],[data-action="createItem"],[data-action="editItem"],[data-action="deleteItem"],[data-action="duplicateItem"],[name="system.quantity"],[data-name="system.quantity"],[data-property="system.quantity"]',
  },
};
