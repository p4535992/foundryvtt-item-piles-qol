import { moduleSocket } from "../../socket/module-socket.ts";
import { logger } from "../../logger.ts";

/** Each feature keeps an independent reservation table and socket action. */
export function createCoordinator(action, permits = (actor, user) => actor.testUserPermission(user, "OWNER")) {
  const reservations = new Map();
  const duration = 90000;
  const authorized = (user) => !!user?.active && game.user.isGM && game.users.activeGM?.id === game.user.id;

  // The GM arbitrates the actor only. Provider actions always run on the original visitor's client.
  function reserve({ uuid, operation, ticket }, { user }) {
    if (!authorized(user) || typeof uuid !== "string" || !/^(Actor|Scene)\./.test(uuid)) return false;
    const actor = foundry.utils.fromUuidSync(uuid);
    if (actor?.documentName !== "Actor" || actor.pack || actor.uuid !== uuid || !permits(actor, user)) return false;
    const now = Date.now();
    for (const [key, entry] of reservations) if (entry.expires <= now) reservations.delete(key);
    const current = reservations.get(uuid);
    if (operation === "acquire") {
      if (current) return false;
      const id = foundry.utils.randomID();
      reservations.set(uuid, { user: user.id, ticket: id, expires: now + duration });
      return id;
    }
    if (!current || current.ticket !== ticket || current.user !== user.id) return false;
    if (operation === "release") return reservations.delete(uuid);
    if (operation !== "renew") return false;
    current.expires = now + duration;
    return true;
  }

  function registerReservations() {
    moduleSocket.register(action, reserve, { authorize: authorized });
  }

  /** Keep other owners out while the native module is rolling or moving stock. */
  async function coordinate(actor, run) {
    const gm = game.users?.activeGM;
    const shared = () => game.users?.some?.((u) => u.active && u !== game.user && actor.testUserPermission(u, "OWNER"));
    if (!gm) return shared() ? "noCoordinator" : run(() => !game.users?.activeGM && !shared());
    const local = game.user.id === gm.id;
    if (!local && !game.user.can("QUERY_USER")) return "noCoordinator";
    const ask = async (operation, ticket = null) => {
      const payload = { uuid: actor.uuid, operation, ticket };
      try {
        return local
          ? reserve(payload, { user: game.user })
          : await moduleSocket.executeAsUser(action, gm.id, payload, { timeout: 5000 });
      } catch (error) {
        logger.debug("Coordinating a shared actor", error);
        return null;
      }
    };
    const ticket = await ask("acquire");
    if (typeof ticket !== "string") return ticket === false ? "occupiedActor" : "noCoordinator";
    let valid = true;
    const timer = setInterval(async () => {
      if (!(await ask("renew", ticket))) valid = false;
    }, duration / 3);
    try {
      return await run(() => valid && game.users.activeGM?.id === gm.id);
    } finally {
      clearInterval(timer);
      await ask("release", ticket);
    }
  }
  return { registerReservations, coordinate };
}
