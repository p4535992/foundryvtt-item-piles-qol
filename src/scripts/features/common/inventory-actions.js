// A reviewed transfer belongs to a single local Foundry batch. A caller-supplied flag alone grants nothing.
const batches = new Map();

export async function inventoryBatch(operations) {
  const id = foundry.utils.randomID?.() ?? crypto.randomUUID();
  batches.set(id, operations);
  try {
    return await foundry.documents.modifyBatch(
      operations.map((op) => (op.documentName === "Item" ? { ...op, qolBatch: id } : op)),
    );
  } finally {
    batches.delete(id);
  }
}

export function inBatch(item, action, options) {
  return (
    batches
      .get(options?.qolBatch)
      ?.some(
        (op) =>
          op.parent === item.parent &&
          op.action === action &&
          (action === "create"
            ? op.data.some((row) => row.type === item.type && row.name === item.name)
            : action === "delete"
              ? op.ids.includes(item.id)
              : op.updates.some((row) => row._id === item.id)),
      ) ?? false
  );
}

// Only the named inputs and outputs of a confirmed service operation may change.
// No general unlock while a provider is waiting for a roll or a dialog.
const actions = new WeakMap();
export async function reviewedInventory(actor, inputs, outputs, run) {
  const entries = actions.get(actor) ?? new Set();
  const copy = (parts) => parts?.filter((part) => part && part.itemUuid !== false).map((part) => ({ ...part }));
  const action = { inputs: copy(inputs), outputs: copy(outputs) };
  entries.add(action);
  actions.set(actor, entries);
  try {
    return await run();
  } finally {
    entries.delete(action);
  }
}

export function reviewedChange(item, action, changes) {
  const plans = actions.get(item.parent);
  if (!plans?.size) return false;
  const before = item._source?.system?.quantity ?? item.system?.quantity ?? 1;
  const after = changes?.["system.quantity"] ?? changes?.system?.quantity;
  const delta = action === "delete" ? -before : action === "create" ? before : after - before;
  if (!Number.isSafeInteger(delta) || !delta) return false;
  for (const plan of plans) {
    const parts = delta < 0 ? plan.inputs : plan.outputs;
    const part = parts?.find(
      (p) => p?.name === item.name && (!p.uuid || p.uuid === item.uuid) && (p.quantity ?? 1) >= Math.abs(delta),
    );
    if (part) {
      part.quantity = (part.quantity ?? 1) - Math.abs(delta);
      return true;
    }
  }
  return false;
}
