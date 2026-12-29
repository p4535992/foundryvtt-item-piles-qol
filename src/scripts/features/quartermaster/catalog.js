import { MODULE_ID } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { editableActor } from "../common/documents.js";
import { serviceAllowed } from "../common/service-access.js";
import { isStation } from "../common/station-access.js";
import { providers, type } from "./integrations/registry.js";

const defaults = { deposit: true, withdraw: true, coins: true, native: true, materials: true, collect: false };
export const available = (station) => isStation(station, type) && serviceAllowed(station, type, game.user, false);
function policy(station) {
  const flags = station.getFlag(MODULE_ID, "quartermaster");
  const sources = Array.isArray(flags?.sources) ? flags.sources.filter((s) => typeof s === "string") : [];
  const options = Object.fromEntries(
    Object.entries(defaults).map(([k, v]) => [k, typeof flags?.[k] === "boolean" ? flags[k] : v]),
  );
  return { sources, ...options };
}

function sources(provider) {
  try {
    return provider.sources().map((vault) => ({ provider, vault, key: provider.id + "/" + vault.uuid }));
  } catch (error) {
    logger.debug("Reading shared inventories", error);
    return [];
  }
}

export function manage(station) {
  const { sources: selected, ...options } = policy(station);
  const rows = providers.map((p) => {
    const mod = game.modules.get(p.id);
    const check = p.diagnose();
    const status = !check.ok ? check.reason : !p.isEnabled() ? "disabled" : "ready";
    return {
      name: p.name,
      icon: p.icon,
      version: mod?.version,
      tested: p.version,
      status,
      sources: status === "ready" ? sources(p).map(({ key, vault }) => ({ uuid: key, name: vault.name })) : [],
    };
  });
  return {
    providers: rows,
    selected,
    options: Object.entries(options).map(([key, checked]) => ({ key, checked })),
    async save(checked, enabled) {
      if (!editableActor(station) || !available(station)) return false;
      const visible = rows.flatMap((r) => r.sources.map((s) => s.uuid));
      // Preserve links temporarily unavailable due to a missing module.
      const next = [...selected.filter((id) => !visible.includes(id)), ...visible.filter((id) => checked.includes(id))];
      const flags = Object.fromEntries(Object.keys(options).map((k) => [k, enabled.includes(k)]));
      await station.setFlag(MODULE_ID, "quartermaster", { sources: next, ...flags });
      return true;
    },
    configure: () => editableActor(station) && game.itempiles.API.showItemPileConfig(station),
  };
}

export function catalog() {
  return providers.filter((p) => p.isActive()).flatMap(sources);
}
export function linked(station, actor, purpose, entries = catalog()) {
  if (!available(station)) return [];
  const rules = policy(station);
  if (purpose && !rules[purpose]) return [];
  return entries.flatMap((entry) => {
    const { provider, vault, key } = entry;
    if (!rules.sources.includes(key) || vault === actor || vault === station) return [];
    try {
      const grant = provider.access(vault, actor);
      if (!grant.view) return [];
      const access = {
        view: true,
        deposit: rules.deposit && grant.deposit,
        withdraw: rules.withdraw && grant.withdraw,
        coinsIn: rules.coins && rules.deposit && grant.coinsIn,
        coinsOut: rules.coins && rules.withdraw && grant.coinsOut,
      };
      return [{ ...entry, access, native: rules.native }];
    } catch (error) {
      logger.debug("Checking shared inventory permissions", error);
      return [];
    }
  });
}
