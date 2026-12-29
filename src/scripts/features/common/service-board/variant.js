import { MODULE_ID } from "../../../constants.ts";
import { serviceEnabled } from "../feature-settings.js";

const kinds = ["merchant", "container"];

// Item Piles tests the literal native type for prices, physical access and locks.
// Only QoL's own actor flag selects the extra service. Always persist a usable native pile.
export function variant(actor, kind) {
  const id = kind + "-qol";
  return kinds.includes(kind) && actor?.getFlag?.(MODULE_ID, "service") === id && serviceEnabled(id) ? id : kind;
}

function normalize(data, actor) {
  const pile = data?.flags?.["item-piles"]?.data;
  if (!pile || !kinds.some((kind) => kind + "-qol" === pile.type)) return;
  const id = pile.type;
  pile.type = id.slice(0, -4);
  if (actor) {
    data.flags[MODULE_ID] ??= {};
    data.flags[MODULE_ID].service = id;
  }
}

// The type selector is an entry point. Normalize only our explicit aliases, never world data on startup.
export function registerAliases() {
  const updateActor = (_doc, change) => {
    normalize(change, true);
    normalize(change.prototypeToken, false);
  };
  const updateToken = (_doc, change) => {
    normalize(change, false);
    normalize(change.delta, true);
  };
  for (const [kind, update] of [
    ["Actor", updateActor],
    ["Token", updateToken],
  ]) {
    Hooks.on("preUpdate" + kind, update);
    Hooks.on("preCreate" + kind, (doc, data) => {
      const patch = {};
      for (const field of ["flags", kind === "Actor" ? "prototypeToken" : "delta"]) {
        const flags = field === "flags" ? data.flags : data[field]?.flags;
        const type = flags?.["item-piles"]?.data?.type;
        if (!kinds.some((name) => type === name + "-qol")) continue;
        const changed = { "item-piles": { data: { type } } };
        if (field === "flags") patch.flags = changed;
        else patch[field] = { flags: changed };
      }
      if (Object.keys(patch).length) {
        update(doc, patch);
        doc.updateSource(patch);
      }
    });
  }
}
