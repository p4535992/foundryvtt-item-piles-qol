import { MODULE_ID, translationKey } from "../../constants.ts";

const defaults = {
  enableItemValuation: false,
  itemValuationPrices: true,
  itemValuationWeights: true,
  itemValuationHomebrew: true,
  itemValuationCurrency: "auto",
  itemValuationWeightUnit: "auto",
  itemValuationEstimates: true,
  itemValuationOverwrite: false,
};

const key = (name) => translationKey("ItemValuation." + name);
const supported = () => ["dnd5e", "black-flag"].includes(game.system?.id);

// Black Flag registers currencies after init. Resolve the labels and rates on each render.
function choices(name) {
  const config = game.system.id === "dnd5e" ? CONFIG.DND5E : CONFIG.BlackFlag;
  const units = name === "itemValuationCurrency" ? config?.currencies : config?.weightUnits;
  const entries = Object.entries(units ?? {}).filter(([, u]) => Number.isFinite(u?.conversion) && u.conversion > 0);
  return Object.fromEntries([
    ["auto", key("Automatic")],
    ...entries.map(([id, u]) => [id, u.label ? game.i18n.localize(u.label) + " (" + id + ")" : id]),
  ]);
}

function groupSettings(_app, element) {
  if (!game.user?.isGM || element.querySelector("[data-item-valuation-settings]")) return;
  const groups = Object.keys(defaults).map((name) =>
    element.querySelector('[name="' + MODULE_ID + "." + name + '"]')?.closest(".form-group"),
  );
  if (groups.some((group) => !group)) return;
  const section = element.ownerDocument.createElement("fieldset");
  section.dataset.itemValuationSettings = "";
  const legend = element.ownerDocument.createElement("legend");
  legend.textContent = game.i18n.localize(key("Title"));
  groups[0].before(section);
  section.append(legend, ...groups);
}

export const itemValuation = {
  registerSettings() {
    if (!supported()) return;
    for (const [name, value] of Object.entries(defaults)) {
      const select = typeof value === "string";
      game.settings.register(MODULE_ID, name, {
        name: key(name + ".Name"),
        hint: key(name + ".Hint"),
        scope: "world",
        get config() {
          return !!game.user?.isGM;
        },
        type: select ? String : Boolean,
        default: value,
        get choices() {
          return select ? choices(name) : undefined;
        },
      });
    }
    Hooks.on("renderSettingsConfig", groupSettings);
  },
};

export function preferences() {
  const get = (name) => game.settings.get(MODULE_ID, name);
  if (!supported()) throw Error("Unsupported valuation system");
  if (!get("enableItemValuation")) throw Error("Item Valuation is disabled");
  return {
    price: get("itemValuationPrices"),
    weight: get("itemValuationWeights"),
    homebrew: get("itemValuationHomebrew"),
    denomination: get("itemValuationCurrency"),
    weightUnit: get("itemValuationWeightUnit"),
    estimates: get("itemValuationEstimates"),
    overwrite: get("itemValuationOverwrite"),
  };
}
