import { requirement } from "../../common/module-requirement.ts";
import { enabled, serviceEnabled } from "../../common/feature-settings.js";
import type { CraftingDefinition, CraftingCheck, CraftingProvider } from "./types.ts";
import fabricate from "./fabricate/index.ts";
import beaver from "./beavers-crafting/index.ts";
import mastercrafted from "./mastercrafted/index.ts";
import core from "./dnd5e-crafting-core/index.ts";
import table from "./crafting-table-5e/index.ts";
import system from "./crafting-system/index.ts";
import morelord from "./morelord-craftworks/index.ts";

export const type = "workbench-qol";
/** World switch for a single engine across all stations. */
export const preference = (id: string) => "workbench-" + id;

/** Probe availability without opening a window, changing a setting or choosing a fallback. */
function provider(def: CraftingDefinition): CraftingProvider {
  const diagnose = (): CraftingCheck => {
    try {
      for (const dep of [{ moduleId: def.id, systems: def.systems }, ...(def.requires ?? [])]) {
        const result = requirement(dep);
        if (!result.ok) return result;
      }
      const client = def.connect();
      if (client)
        return { ok: true, capabilities: client.recipes ? (client.capabilities ?? def.capabilities) : ["external"] };
    } catch {
      // A late or broken optional API must not disable unrelated providers.
    }
    return { ok: false, reason: "api-unavailable", moduleId: def.id };
  };
  const isActivable = () => diagnose().ok;
  const isEnabled = () => serviceEnabled(type) && enabled(preference(def.id));
  return { ...def, diagnose, isActivable, isEnabled, isActive: () => isEnabled() && isActivable() };
}

export const providers: readonly CraftingProvider[] = Object.freeze(
  [fabricate, beaver, mastercrafted, core, table, system, morelord].map(provider),
);

/** Each station can offer any subset of the enabled engines, including none. */
export function catalog(selection?: readonly string[]) {
  return providers.filter((p) => (!selection || selection.includes(p.id)) && p.isActive());
}
