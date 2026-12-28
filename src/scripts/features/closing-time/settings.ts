import { MODULE_ID, translationKey } from "../../constants.ts";
import { providerRegistry } from "./integrations/registry.ts";
import { controller, label, reconnect } from "./runtime/access.js";
import { matchesVersion } from "../common/module-requirement.ts";

/** Register the off-by-default calendar choice and append diagnostics to GM settings. */
export function registerSelection() {
  const key = (id: string) => translationKey("ClosingTime." + id);
  game.settings.register(MODULE_ID, "closingTimeProvider", {
    name: key("selection"),
    hint: key("hint"),
    scope: "world",
    type: String,
    default: "off",
    get config() {
      return !!game.user?.isGM;
    },
    choices: {
      off: key("off"),
      ...Object.fromEntries(Object.entries(providerRegistry).map(([id, d]) => [id, key(d.labelKey)])),
    },
    onChange: (value: string) => {
      void reconnect(value);
    },
  });
  Hooks.on("renderSettingsConfig", (_app, element: HTMLElement) => {
    if (!game.user?.isGM) return;
    const select = element.querySelector<HTMLSelectElement>('[name="' + MODULE_ID + '.closingTimeProvider"]');
    if (!select) return;
    for (const entry of controller.catalog()) {
      const option = Array.from(select.options).find((o) => o.value === entry.id);
      if (!option) continue;
      // Keep a saved calendar visible for diagnosis, even after its module was disabled.
      const primary = entry.definition.requires[0];
      if (primary && !option.selected && !primary.anyOf.some(({ moduleId }) => game.modules.get(moduleId)?.active)) {
        option.remove();
        continue;
      }
      const diagnosis = entry.diagnose();
      const reason = diagnosis.ok ? "" : label(diagnosis.reason === "conflict" ? "calendarConflict" : diagnosis.reason);
      const rule = primary?.anyOf[0];
      const version = rule && game.modules.get(rule.moduleId)?.version;
      const required =
        rule?.minimum && rule.minimum === rule.maximum && !matchesVersion(version ?? undefined, rule)
          ? label("requiredVersion") + " " + rule.minimum
          : "";
      option.textContent = [label(entry.definition.labelKey), version, reason, required].filter(Boolean).join(" · ");
    }
    const group = select.closest(".form-group");
    if (!group || group.querySelector("[data-closing-status]")) return;
    const details = document.createElement("p");
    details.dataset.closingStatus = "";
    details.className = "hint";
    const p = controller.current;
    const summary = [
      label("selected") + " " + controller.selected,
      label("active") + " " + (p?.id ?? "–"),
      p?.name ?? (p ? game.time.calendar.name : ""),
    ];
    if (p) {
      try {
        const { date, clock } = p.snapshot();
        const month = p.listMonths(date.year).find((m) => m.key === date.monthKey)?.label ?? date.monthKey;
        const time = [clock.hour, clock.minute, clock.second]
          .map((n) => String(Math.floor(n)).padStart(2, "0"))
          .join(":");
        summary.push([date.day, month, date.year, time].join(" "));
        const capabilities = p.capabilities();
        if (capabilities.weekdays) summary.push(label("weekly"));
        if (capabilities.dates) summary.push(label("date"), label("range"));
        summary.push(...capabilities.eventKinds.map(label));
        if (!capabilities.eventKinds.length) summary.push(label("noEvents"));
        for (const group of providerRegistry[p.id].requires)
          for (const { moduleId } of group.anyOf) {
            const mod = game.modules.get(moduleId);
            if (mod?.active) summary.push(moduleId + " " + mod.version);
          }
      } catch {
        summary.push(label("unavailable"));
      }
    }
    details.textContent = summary.filter(Boolean).join(" · ");
    group.append(details);
  });
}
