import { canVisit } from "../common/station-access.js";
import { confirmation } from "../common/confirmation.js";
import { logger } from "../../logger.ts";
import { linked } from "./catalog.js";
import { allowed, stock } from "./inventory.js";
import { type } from "./integrations/registry.js";
import { label } from "./labels.js";
import { execute } from "./storage.js";

export function session(station, actor, token, visiting) {
  const valid = () =>
    visiting() && actor && foundry.utils.fromUuidSync(actor.uuid) === actor && canVisit(type, station, actor, token);
  const online = () => !!game.users.activeGM && (game.user.isGM || game.user.can("QUERY_USER"));
  const find = (key) => valid() && linked(station, actor).find((s) => s.key === key);
  const usable = valid();
  const stores = usable
    ? linked(station, actor).flatMap(({ key, vault, access, provider, native }) => {
        try {
          return [
            {
              uuid: key,
              name: vault.name,
              provider: provider.name,
              icon: provider.icon,
              access,
              native,
              left: stock(provider, actor, vault),
              right: stock(provider, vault, actor),
              details: provider.details?.(vault),
            },
          ];
        } catch (error) {
          logger.debug("Reading inventory", error);
          return [];
        }
      })
    : [];
  return {
    usable,
    stores,
    online: online(),
    async open(key) {
      const entry = find(key);
      if (entry?.native) await entry.provider.open(entry.vault, actor);
    },
    async move(key, direction, reviewed, amount) {
      const entry = find(key);
      if (
        !entry ||
        !online() ||
        !allowed(entry.access, direction, reviewed) ||
        !Number.isSafeInteger(amount) ||
        amount < 1 ||
        amount > reviewed.quantity
      )
        return "storageChanged";
      const { vault } = entry;
      const { line, show } = confirmation(label, "confirm", direction);
      line("strong", amount + " × " + reviewed.name);
      line("p", (direction === "deposit" ? [actor.name, vault.name] : [vault.name, actor.name]).join(" → "));
      if ((await show()) !== true) return "";
      return execute(vault, [{ station, actor, direction, reviewed, amount, resolve: () => online() && find(key) }]);
    },
  };
}
