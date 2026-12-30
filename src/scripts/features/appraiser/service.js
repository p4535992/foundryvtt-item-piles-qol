import { audit } from "../common/audit.js";
import { publishedFor } from "../common/publication.js";
import { MODULE_ID, translationKey } from "../../constants.ts";
import { reportError } from "../../logger.ts";
import { confirmation } from "../common/confirmation.js";
import { enabled } from "../common/feature-settings.js";
import { isGroupCarrier } from "../common/group-storage.js";
import { quantity } from "../common/documents.js";
import { canVisit } from "../common/station-access.js";
import { appraisable, providerFor, publicItem, unidentified } from "../identification/index.js";

export const type = "appraiser-qol";
export const key = (name) => translationKey("Appraiser." + name);
export const label = (name) => game.i18n.localize(key(name));
export const handler = MODULE_ID + ".appraise";
export const approvalSetting = "appraiserRequireGMApproval";
export const settingsChanged = MODULE_ID + ".appraiserSettingsChanged";
const pending = new Set();

// A provider that only opens a GM window still needs the request details and a manual selection.
export function automatic(provider) {
  return typeof provider?.identify === "function" && !provider.open && !enabled(approvalSetting);
}

export function candidate(actor, item) {
  return (
    item?.parent === actor &&
    actor.items.get(item.id) === item &&
    !isGroupCarrier(item) &&
    appraisable(item) &&
    quantity(item) > 0
  );
}

function resolve(uuid, kind) {
  if (typeof uuid !== "string" || !/^(?:Actor|Scene)\./.test(uuid)) return;
  const doc = foundry.utils.fromUuidSync(uuid);
  if (doc?.documentName === kind && doc.uuid === uuid) return doc;
}

// Resolve ownership, service access and the exact stack on the GM and repeat after any review.
function inspect(request, user) {
  if (!game.user.isGM || game.users.activeGM !== game.user || !user.active || game.users.get(user.id) !== user) return;
  const station = resolve(request.station, "Actor"),
    actor = resolve(request.actor, "Actor");
  const token = request.token && resolve(request.token, "Token");
  if (!station || !actor || (request.token && (!token || token.actor !== station))) return;
  if (!token && !user.isGM && !publishedFor(station, user)) return;
  if (!canVisit(type, station, actor, token, user)) return;
  const item = actor.items.get(request.item);
  if (!item || !candidate(actor, item) || item._stats.modifiedTime !== request.revision) return;
  const provider = providerFor(item);
  if (provider) return { station, actor, item, provider };
}

export async function receive(request, { user }) {
  const initial = request && inspect(request, user);
  if (!initial) return "changed";
  const { station, actor, item, provider } = initial;
  const name = publicItem(item).name;
  const result = await identify(request, user, initial);
  audit(actor, "APPRAISE", { station, item: name, itemUuid: item.uuid, provider: provider.id, result }, user);
  return result;
}

async function identify(request, user, initial) {
  const { station, actor, item, provider } = initial;
  const direct = automatic(provider);
  // A stale button must never turn a request for review into an immediate reveal.
  if (request.automatic !== undefined && request.automatic !== direct) return "changed";
  if (pending.has(item.uuid)) return "busy";
  pending.add(item.uuid);
  try {
    if (!direct) {
      const { line, show } = confirmation(label, "review", provider.open ? "open" : "identify");
      line("p", user.name + " · " + actor.name + " → " + station.name);
      line("strong", publicItem(item).name + " → " + (item._source?.name || item.name) + " × " + quantity(item));
      line("p", label(provider.open ? "nativeHint" : "whole"));
      if ((await show()) !== true) return "declined";
      const live = inspect(request, user);
      if (live?.item !== item || live.provider !== provider || live.station !== station || live.actor !== actor)
        return "changed";
      if (provider.open) {
        await provider.open();
        return "opened";
      }
    }
    await provider.identify(item);
    return unidentified(item) ? "changed" : "done";
  } catch (error) {
    // Keep provider diagnostics, including possible real names, on the reviewing GM.
    reportError(label("error"), error);
    return "error";
  } finally {
    pending.delete(item.uuid);
  }
}
