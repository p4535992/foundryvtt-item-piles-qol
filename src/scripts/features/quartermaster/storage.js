import { audit } from "../common/audit.js";
import { logger } from "../../logger.ts";
import { createCoordinator } from "../common/coordination.js";
import { canVisit } from "../common/station-access.js";
import { catalog, linked } from "./catalog.js";
import { type } from "./integrations/registry.js";
import { allowed, items, matches, stock } from "./inventory.js";

const reservations = createCoordinator("quartermasterReservation", (vault, user) => {
  if (!catalog().some((s) => s.vault === vault)) return false;
  if (user.isGM || vault.testUserPermission(user, "OWNER")) return true;
  return game.itempiles.API.getActorFlagData(vault).vaultAccess?.some(
    (g) => g.uuid === user.uuid || foundry.utils.fromUuidSync(g.uuid)?.testUserPermission?.(user, "OWNER"),
  );
});
export const registerReservations = reservations.registerReservations;

// The GM grants a short lock. Only the original client calls the provider.
export async function execute(vault, requests) {
  if (!game.users.activeGM || !requests.length) return "storageChanged";
  let started = false;
  try {
    return await reservations.coordinate(vault, async (valid) => {
      for (const request of requests) {
        const { resolve, actor, direction, reviewed, amount } = request;
        const entry = resolve();
        if (!valid() || entry?.vault !== vault) return started ? "partial" : "storageChanged";
        const { provider, access } = entry;
        const [from, to] = direction === "deposit" ? [actor, vault] : [vault, actor];
        const row = stock(provider, from, to).find((r) => r.id === reviewed.id);
        if (!matches(row, reviewed, amount) || !allowed(access, direction, row))
          return started ? "partial" : "storageChanged";
        started = true;
        const moved = await provider.move(vault, actor, direction, row, amount);
        if (request.station)
          audit(actor, direction === "deposit" ? "DEPOSIT" : "WITHDRAW", {
            station: request.station,
            provider: provider.id,
            item: row.name,
            quantity: amount,
            value: vault.name,
            result: moved ? "done" : "partial",
          });
        if (!moved) return "partial";
      }
      return "completed";
    });
  } catch (error) {
    logger.debug("Moving shared stock", error);
    return started ? "partial" : "storageChanged";
  }
}

function materials(station, entry, actor) {
  const { vault, provider, key } = entry;
  const resolve = () =>
    foundry.utils.fromUuidSync(actor.uuid) === actor &&
    canVisit(type, station, actor) &&
    linked(station, actor, "materials").find((s) => s.key === key);
  return {
    vault,
    name: vault.name,
    items: items(provider, vault, actor),
    async withdraw(lines) {
      const rows = stock(provider, vault, actor);
      const requests = [];
      for (const line of lines) {
        const reviewed = rows.find((r) => !r.coin && r.id === "item:" + line._id);
        if (
          !reviewed ||
          reviewed.name !== line.name ||
          (line.stock != null && (line.stock !== reviewed.quantity || line.revision !== reviewed.revision))
        )
          return "storageChanged";
        requests.push({ station, actor, resolve, direction: "withdraw", reviewed, amount: line.quantity });
      }
      const result = await execute(vault, requests);
      return result === "completed" ? "withdrawn" : result === "partial" ? result : "storageChanged";
    },
  };
}

function destination(station, entry) {
  const { vault, key, provider } = entry;
  return {
    vault,
    name: station.name + " · " + vault.name,
    async collect(sources) {
      const requests = [];
      for (const { actor, valid, contents } of sources) {
        const rows = stock(provider, actor, vault);
        // Never silently omit a container, a protected item or an unsupported currency.
        const amounts = contents.map((r) => r.quantity).sort((a, b) => a - b);
        const offered = rows.map((r) => r.quantity).sort((a, b) => a - b);
        if (
          !rows.length ||
          rows.length !== contents.length ||
          offered.some((n, i) => n !== amounts[i]) ||
          rows.some((r) => !r.coin && !contents.some((c) => c.id === r.id && c.quantity === r.quantity))
        )
          return "unsupported";
        const resolve = () => game.user.isGM && valid() && linked(station, null, "collect").find((s) => s.key === key);
        for (const reviewed of rows) {
          if (!allowed(entry.access, "deposit", reviewed)) return "unsupported";
          requests.push({ station, resolve, actor, direction: "deposit", reviewed, amount: reviewed.quantity });
        }
      }
      return execute(vault, requests);
    },
  };
}

/** Offer linked providers once. Item Piles already supplies personal and shared Vault materials. */
export function discover(purpose, actor) {
  if (purpose === "collect" ? !game.user.isGM : purpose !== "materials" || !actor?.isOwner) return [];
  const stores = new Map();
  const stations = Array.from(game.actors.values()).filter((s) => s.flags?.["item-piles"]?.data?.type === type);
  if (!stations.length) return [];
  const entries = catalog();
  for (const station of stations) {
    if (purpose === "materials" && !canVisit(type, station, actor)) continue;
    for (const entry of linked(station, actor, purpose, entries)) {
      const { vault, access } = entry;
      if (stores.has(vault.uuid)) continue;
      if (purpose === "collect" && access.deposit) stores.set(vault.uuid, destination(station, entry));
      if (purpose === "materials" && entry.provider.suppliesMaterials && access.withdraw) {
        try {
          stores.set(vault.uuid, materials(station, entry, actor));
        } catch (error) {
          logger.debug("Reading shared materials", error);
        }
      }
    }
  }
  return [...stores.values()];
}
