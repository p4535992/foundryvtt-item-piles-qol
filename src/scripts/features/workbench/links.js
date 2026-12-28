import { MODULE_ID } from "../../constants.ts";
import { moduleSocket } from "../../socket/module-socket.ts";
import { catalog } from "./integrations/registry.ts";
import { acceptsDeposits, canUse, selectionOf } from "./station.js";

const action = "workbenchLink";
const flag = "workbenchLinks";
const pending = new Map();
const authorized = (user) => !!user?.active && game.user.isGM && game.users.activeGM?.id === game.user.id;

/** The station stores references only. The provider still decides which entries a visitor can read. */
export function linksOf(station) {
  const links = station.getFlag(MODULE_ID, flag);
  return Array.isArray(links) ? links : [];
}

async function updateLink({ stationId, actorId, tokenId, provider, recipeId, remove }, user) {
  if (!authorized(user) || typeof remove !== "boolean" || typeof recipeId !== "string") return false;
  const resolve = (id) => typeof id === "string" && /^(Actor|Scene)\./.test(id) && foundry.utils.fromUuidSync(id);
  const station = resolve(stationId);
  const actor = resolve(actorId);
  const token = tokenId ? resolve(tokenId) : undefined;
  if (!station || actor?.documentName !== "Actor" || (tokenId && token?.documentName !== "Token")) return false;
  if (!canUse(station, actor, token, user) || (remove ? !user.isGM : !acceptsDeposits(station))) return false;
  const client = catalog(selectionOf(station))
    .find((p) => p.id === provider)
    ?.connect();
  if (!client?.canLink?.(user, recipeId) || client.accepts?.(actor) === false) return false;
  const links = linksOf(station);
  const others = links.filter((link) => link.provider !== provider || link.recipeId !== recipeId);
  if (remove !== (links.length !== others.length)) return false;
  return !!(await station.setFlag(MODULE_ID, flag, remove ? others : [...links, { provider, recipeId }]));
}

// Serialize concurrent deposits at the same station and recheck permissions inside the queue.
function enqueue(request, { user }) {
  const key = request.stationId;
  const task = (pending.get(key) ?? Promise.resolve()).then(() => updateLink(request, user)).catch(() => false);
  pending.set(key, task);
  return task.finally(() => {
    if (pending.get(key) === task) pending.delete(key);
  });
}

export function registerLinks() {
  moduleSocket.register(action, enqueue, { authorize: authorized });
}

export function changeLink({ station, actor, token }, provider, recipeId, remove) {
  const request = {
    stationId: station.uuid,
    actorId: actor.uuid,
    tokenId: token?.uuid ?? null,
    provider,
    recipeId,
    remove,
  };
  return authorized(game.user) ? enqueue(request, { user: game.user }) : moduleSocket.executeAsGM(action, request);
}
