import { registerWrapper } from "../../../wrappers.ts";
import { inventoryView, stackPath, history } from "../../common/item-identity.js";
import { count, incomingHistory, mergeUpdates } from "../compatibility.js";
import { label } from "../dialog.js";
import { active, changed, resolveChoice, review, snapshot, unchanged } from "../service.js";

let installed = false;
let request;

// Party Stash 1.0.1 synchronously delegates the incoming item to BSI before removing stock and logging.
// Bind only that exact call. No global setting or real inventory is swapped while the operation awaits I/O.
function add(wrapped, actor, components, ...args) {
  const operation = request;
  if (!operation || operation.target !== actor || components.length !== 1) return wrapped(actor, components, ...args);
  const { item, amount, decision } = operation;
  const [component] = components;
  if (component.name !== item.name || component.quantity !== amount || (component.uuid && component.uuid !== item.uuid))
    throw changed();
  request = undefined;
  const other = resolveChoice(actor, item, decision, amount);
  const updates = other ? mergeUpdates(item, other, actor, amount, { variant: decision.variant }) : {};
  if (!updates) throw changed();
  const items = new foundry.utils.Collection();
  if (other) items.set(other.id, other);
  const source = snapshot(item);
  function validate() {
    if (
      !unchanged(item.parent, source) ||
      !actor.isOwner ||
      !item.parent.isOwner ||
      (other && !unchanged(actor, decision.destination))
    )
      throw changed();
  }
  const view = inventoryView(actor, items, {
    async createEmbeddedDocuments(type, rows, options) {
      if (!rows.length) return [];
      validate();
      if (other || type !== "Item" || rows.length !== 1 || rows[0].name !== item.name || count(rows[0]) !== amount)
        throw changed();
      const stack = incomingHistory(item, amount);
      if (stack) foundry.utils.setProperty(rows[0], stackPath, stack);
      const created = await actor.createEmbeddedDocuments(type, rows, options);
      if (created?.length !== 1) throw changed();
      return created;
    },
    async updateEmbeddedDocuments(type, rows, options) {
      if (!rows.length) return [];
      validate();
      if (
        !other ||
        type !== "Item" ||
        rows.length !== 1 ||
        rows[0]._id !== other.id ||
        count(rows[0]) !== count(other) + amount
      )
        throw changed();
      const updated = await actor.updateEmbeddedDocuments(type, [{ ...rows[0], ...updates }], options);
      if (updated?.length !== 1) throw changed();
      return updated;
    },
    deleteEmbeddedDocuments(_type, ids) {
      if (ids.length) throw changed();
      return [];
    },
  });
  return wrapped(view, components, ...args);
}

export async function stashMove(item, target, amount, run) {
  if (!active()) return run();
  const choices = await review(target, [{ item, amount }]);
  if (!choices) return false;
  let decision = choices.get(0);
  if (!decision && !history(item).length) return run();
  if (!decision) {
    const matches = target.items.filter((i) => i.name === item.name && i.type === item.type);
    if (matches.length) return run();
    decision = { destination: null };
  }
  if (!installed) {
    if (typeof globalThis.beaversSystemInterface?.actorComponentListAdd !== "function") {
      ui.notifications.warn(label("unsupported"));
      return false;
    }
    registerWrapper("beaversSystemInterface.actorComponentListAdd", add, "WRAPPER");
    installed = true;
  }
  if (!item.parent.isOwner || !target.isOwner || count(item) < amount) throw changed();
  request = { item, target, amount, decision };
  try {
    return run();
  } finally {
    request = undefined;
  }
}
