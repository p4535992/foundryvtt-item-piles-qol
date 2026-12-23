/** A separate queue per caller. A rejected request must not block later operations. */
export function serialQueue() {
  let tail = Promise.resolve();
  return (operation) => {
    const pending = tail.then(operation);
    tail = pending.catch(() => {});
    return pending;
  };
}

/** Resolve the authenticated sender on the active GM, including requests made by the GM locally. */
export function registerGMRequest(handler, callback) {
  CONFIG.queries[handler] = (data, { user }) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) throw new Error("An active GM is required.");
    const sender = game.users.get(typeof user === "string" ? user : user?.id);
    if (!sender || sender.active === false) throw new Error("An active sender is required.");
    return callback(data, { user: sender });
  };
}

export async function requestGM(handler, data) {
  const gm = game.users.activeGM;
  if (!gm) throw new Error(`No active GM available to handle ${handler}`);
  if (gm === game.user) return CONFIG.queries[handler](data, { user: game.user });
  return gm.query(handler, data);
}
