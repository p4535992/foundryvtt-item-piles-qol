import { translationKey } from "../../constants.ts";
import { auctionTransition } from "../auctioneer/transition.js";

const providers = { banker: "item_piles_bankers", auctioneer: "item_piles_auctioneer" };
const typePath = "flags.item-piles.data.type";
const pileType = (doc) => doc?.flags?.["item-piles"]?.data?.type;
const message = (key, data = {}) => game.i18n.format(translationKey("Transition." + key), data);
let busy = false;

/** Group a world service with its placed copies. A token with a different service is a separate choice. */
function candidates(source) {
  const choices = new Map();
  for (const actor of game.actors) {
    if (pileType(actor) === source) choices.set(actor.uuid, { actor, name: actor.name, tokens: [] });
  }
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      const base = choices.get("Actor." + token.actorId);
      if (token.actorLink) {
        if (base) base.tokens.push(token);
        continue;
      }
      if (pileType(token.actor) !== source) continue;
      if (base) base.tokens.push(token);
      else choices.set(token.uuid, { name: scene.name + " / " + token.name, tokens: [token] });
    }
  }
  return choices;
}

function planConversion(choice, source, target) {
  const { actor, tokens } = choice;
  const houses = [actor, ...tokens.filter((token) => !token.actorLink).map((token) => token.actor)].filter(Boolean);
  const ledger = (doc) =>
    source.startsWith("auctioneer") ? auctionTransition(doc?.flags, houses, target.endsWith("-qol")) : {};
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
  if (source.startsWith("auctioneer")) {
    for (const user of game.users) plan(user, ledger(user));
  }
  for (const token of tokens) {
    const patch = {};
    if (pileType(token) === source) patch[typePath] = target;
    if (!token.actorLink) {
      for (const [path, value] of Object.entries(ledger(token.delta))) patch["delta." + path] = value;
      if (pileType(token.delta) === source || !actor) patch["delta." + typePath] = target;
    }
    plan(token, patch);
  }
  if (actor) {
    const patch = { ...ledger(actor), [typePath]: target };
    if (pileType(actor.prototypeToken) === source) patch["prototypeToken." + typePath] = target;
    plan(actor, patch);
  }
  return updates;
}

/** Run one explicitly requested GM conversion after the actor picker is confirmed. */
export async function transitionService(kind, toQoL) {
  if (!game.user.isGM || !Object.hasOwn(providers, kind) || typeof toQoL !== "boolean") return false;
  if (busy) return false;
  busy = true;
  try {
    const source = toQoL ? kind : kind + "-qol";
    const target = toQoL ? kind + "-qol" : kind;
    const choices = candidates(source);
    if (!choices.size) {
      ui.notifications.info(message("None", { source }));
      return false;
    }
    const escape = foundry.utils.escapeHTML;
    const options = [...choices]
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([id, choice]) => `<option value="${escape(id)}">${escape(choice.name)}</option>`)
      .join("");
    const inactive = !toQoL && !game.modules.get(providers[kind])?.active;
    const title = message("Title", { source, target });
    const id = await foundry.applications.api.DialogV2.prompt({
      window: { title },
      modal: true,
      rejectClose: false,
      content:
        `<p>${escape(message("Scope"))}</p><label>${escape(message("Service"))}<select required name="service">${options}</select></label>` +
        (inactive ? `<p>${escape(message("Inactive", { module: providers[kind] }))}</p>` : ""),
      ok: { label: message("Convert"), callback: (_event, button) => button.form.elements.service.value },
    });
    if (!id) return false;
    const choice = candidates(source).get(id);
    if (!choice) throw new Error(message("Changed"));
    // Foundry commits the type, token overrides and user/actor ledger updates in the same request.
    const operations = planConversion(choice, source, target);
    const results = await foundry.documents.modifyBatch(operations);
    if (results?.length !== operations.length || results.some((documents) => documents?.length !== 1)) {
      throw new Error(message("Changed"));
    }
    ui.notifications.info(message("Done", { name: choice.name, target }));
    return true;
  } catch (error) {
    ui.notifications.error(message("Failed", { error: error.message }));
    return false;
  } finally {
    busy = false;
  }
}
