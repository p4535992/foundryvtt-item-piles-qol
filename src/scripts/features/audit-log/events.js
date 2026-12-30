import { setting } from "./settings.js";

const string = (v, max = 160) => (typeof v === "string" ? v.replace(/[\r\n\t]/g, " ").slice(0, max) : "");
export const validId = (id) => typeof id === "string" && /^[a-zA-Z0-9]{16}$/.test(id);
export const activeWriter = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
export const day = (time) => new Date(time).toISOString().slice(0, 10);

// Rebuild the event from a small allow-list. A pending page can be edited by a character owner.
export function eventData(input, actor, user, source, now = Date.now()) {
  if (
    !input ||
    !validId(input.id) ||
    !actor?.id ||
    !user?.id ||
    typeof input.action !== "string" ||
    !/^[A-Z_]{2,40}$/.test(input.action)
  )
    return;
  const reported = source === "PLAYER_REPORTED";
  const time = reported && Number.isSafeInteger(input.time) && input.time > 0 && input.time <= now ? input.time : now;
  const result = string(input.result, 32) || "done";
  return {
    id: input.id,
    time,
    source,
    userId: user.id,
    user: string(user.name),
    actorId: actor.id,
    actor: string(actor.name),
    actorUuid: string(actor.uuid),
    action: input.action,
    result,
    item: string(input.item),
    itemUuid: string(input.itemUuid),
    quantity: Number.isFinite(input.quantity) ? input.quantity : null,
    value: string(input.value, 240),
    station: string(input.station),
    stationUuid: string(input.stationUuid),
    provider: string(input.provider, 80),
    interaction: string(input.interaction, 80),
  };
}

export function accepts(event) {
  if (!event || !setting("enableAuditLog")) return false;
  if (!setting("auditGM") && game.users.get(event.userId)?.isGM) return false;
  if (event.result === "blocked") return setting("auditBlocked");
  if (
    ["failure", "failed", "error", "declined", "refused", "inspect", "changed", "busy", "noMatch"].includes(
      event.result,
    )
  )
    return setting("auditFailures");
  return true;
}
