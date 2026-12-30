export const pf2e = {
  id: "pf2e",
  isActive: ({ system }) => system?.id === "pf2e",
  actorType: "character",
  sheets: ["CharacterSheetPF2e"],
  fields: {
    abilities: /^system\.(abilities|build\.attributes)(\.|$)/,
    skills: /^system\.(skills|proficiencies|saves\.[^.]+\.rank|perception\.rank)(\.|$)/,
    level: /^system\.details\.level(\.|$)/,
    xp: /^system\.details\.xp(\.|$)/,
    hp: /^system\.attributes\.hp\.(max|bonus|recoveryMultiplier)(\.|$)/,
  },
  progression: ["class"],
  // Conditions and rules effects are temporary play state, not inventory.
  playItems: ["condition", "effect"],
  // PF2e stores the casting configuration on an embedded item. Slot values and
  // prepared spells still change during play, including when the actor rests.
  inventoryFields: {
    spellcastingEntry:
      /^(type|system\.(ability|tradition|prepared|proficiency|autoHeightenLevel|validItems|slots\.slot\d+\.max))(\.|$)/,
  },
  isCurrency: (item) => item.type === "treasure" && (item.isCoinage === true || item.system?.stackGroup === "coins"),
  controls: {
    mode: '[data-action="toggle-edit-mode"]',
    abilities: '[data-action="edit-attribute-boosts"],[data-action="select-apex-attribute"]',
    skills:
      '[data-action="edit-skills"],[data-action="add-attack-proficiency"],[data-action="delete-attack-proficiency"],[data-property$=".rank"]',
    level: '[name="system.details.level.value"]',
    xp: '[name^="system.details.xp."]',
    currency:
      '[data-action="add-coins"],[data-action="remove-coins"],[data-action="sell-all-treasure"],[data-action="sell-treasure"],[data-action="distribute-coins"]',
    hp: '[name="system.attributes.hp.max"]',
    inventory: [
      '[data-action="edit-item"],[data-action="delete-item"],[data-action="create-item"],[data-action="create-feat"]',
      '[data-action="increase-quantity"],[data-action="decrease-quantity"]',
      '[data-action="spellcasting-create"],[data-action="spellcasting-edit"],[data-action="spellcasting-remove"]',
      'input[data-item-property^="system.slots.slot"][data-item-property$=".max"]',
    ].join(","),
  },
};
