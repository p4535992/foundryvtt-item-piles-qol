import { MODULE_ID, translationKey } from "../../constants.ts";
import { interfaceFlag, nativeServices, serviceInterface } from "./native-service.js";

const providers = { banker: "item_piles_bankers", auctioneer: "item_piles_auctioneer" };
const typePath = "flags.item-piles.data.type";
const pileType = (doc) => doc?.flags?.["item-piles"]?.data?.type;
const message = (key, data = {}) => game.i18n.format(translationKey("Transition." + key), data);
let busy = false;

function resolveService(value, source) {
  const uuid = value.trim();
  const match = /^Actor\.([^.\s]+)$/.exec(uuid);
  if (!match) throw new Error(message("WorldActor"));
  const actor = game.actors.get(match[1]);
  if (!actor || actor.uuid !== uuid || actor.documentName !== "Actor" || actor.parent || actor.pack || actor.isToken)
    throw new Error(message("MissingActor", { uuid }));
  if (!actor.flags?.["item-piles"]?.data?.enabled || serviceInterface(actor) !== source)
    throw new Error(message("WrongType", { name: actor.name, source }));
  return actor;
}

function planConversion(actor, source, target) {
  const updates = [];
  function plan(doc, patch) {
    if (!Object.keys(patch).length) return;
    updates.push({
      action: "update",
      documentName: doc.documentName,
      parent: doc.parent,
      updates: [{ _id: doc.id, ...patch }],
    });
  }
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      if (token.actorId !== actor.id || (!token.actorLink && pileType(token.actor) !== source)) continue;
      const patch = {};
      if (pileType(token) === source) patch[typePath] = target;
      if (!token.actorLink && pileType(token.delta) === source) patch["delta." + typePath] = target;
      plan(token, patch);
    }
  }
  const patch = { [typePath]: target };
  if (pileType(actor.prototypeToken) === source) patch["prototypeToken." + typePath] = target;
  plan(actor, patch);
  return updates;
}

/** Run one explicitly requested GM conversion after the world actor UUID is confirmed. */
export async function transitionService(kind, toQoL) {
  const native = nativeServices.has(kind);
  if (!game.user.isGM || !(native || Object.hasOwn(providers, kind)) || typeof toQoL !== "boolean") return false;
  if (busy) return false;
  busy = true;
  try {
    const source = toQoL ? kind : kind + "-qol";
    const target = toQoL ? kind + "-qol" : kind;
    const escape = foundry.utils.escapeHTML;
    const inactive = !native && !toQoL && !game.modules.get(providers[kind])?.active;
    const title = message("Title", { source, target });
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title },
      modal: true,
      rejectClose: false,
      content:
        `<p>${escape(message("Scope"))}</p><p>${escape(message(native ? "Native" : kind === "banker" ? "Vaults" : "Auctions"))}</p>` +
        `<label>${escape(message("ActorUuid"))}<input type="text" name="service" placeholder="Actor.ID" required autofocus spellcheck="false" autocomplete="off" aria-describedby="qol-service-feedback"></label>` +
        `<p id="qol-service-feedback" data-service-feedback role="status" aria-live="polite"></p>` +
        (inactive ? `<p>${escape(message("Inactive", { module: providers[kind] }))}</p>` : ""),
      ok: { label: message("Convert"), callback: (_event, button) => button.form.elements.service.value },
      render: (_event, dialog) => {
        const input = dialog.element.querySelector('input[name="service"]');
        const feedback = dialog.element.querySelector("[data-service-feedback]");
        const submit = dialog.element.querySelector('[data-action="ok"]');
        const validate = () => {
          try {
            feedback.textContent = resolveService(input.value, source).name;
            submit.disabled = false;
            input.setAttribute("aria-invalid", "false");
          } catch (error) {
            feedback.textContent = input.value.trim() ? error.message : "";
            submit.disabled = true;
            input.setAttribute("aria-invalid", String(Boolean(input.value.trim())));
          }
        };
        input.addEventListener("input", validate);
        validate();
      },
    });
    if (!id) return false;
    const actor = resolveService(id, source);
    if (native) {
      if (toQoL) await actor.setFlag(MODULE_ID, interfaceFlag, target);
      else await actor.unsetFlag(MODULE_ID, interfaceFlag);
      ui.notifications.info(message("Done", { name: actor.name, target }));
      return true;
    }
    // Keep the world actor, prototype and placed tokens consistent in one Foundry batch.
    const operations = planConversion(actor, source, target);
    const results = await foundry.documents.modifyBatch(operations);
    if (results?.length !== operations.length || results.some((documents) => documents?.length !== 1)) {
      throw new Error(message("Changed"));
    }
    ui.notifications.info(message("Done", { name: actor.name, target }));
    return true;
  } catch (error) {
    ui.notifications.error(message("Failed", { error: error.message }));
    return false;
  } finally {
    busy = false;
  }
}
