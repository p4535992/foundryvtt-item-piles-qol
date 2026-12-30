import { MODULE_ID, translationKey } from "../../constants.ts";

export const text = (key) => game.i18n.localize(translationKey("Audit." + key));
export const setting = (key) => game.settings.get(MODULE_ID, key);

export const switches = {
  enableAuditLog: true,
  auditItemPiles: true,
  auditInventory: true,
  auditCurrency: true,
  auditBlocked: true,
  auditFailures: true,
  auditGM: true,
  auditConsole: false,
};

export function registerSettings() {
  for (const [key, value] of Object.entries(switches)) {
    game.settings.register(MODULE_ID, key, {
      name: translationKey("Audit." + key),
      hint: translationKey("Audit." + key + "Hint"),
      type: Boolean,
      scope: "world",
      config: true,
      default: value,
      requiresReload: key === "enableAuditLog",
    });
  }
  game.settings.register(MODULE_ID, "auditRetentionDays", {
    name: translationKey("Audit.auditRetentionDays"),
    hint: translationKey("Audit.auditRetentionDaysHint"),
    scope: "world",
    config: true,
    type: Number,
    default: 30,
    range: { min: 0, max: 365, step: 1 },
  });
  // Only the active GM manages the mapping. It contains document ids, never the events.
  game.settings.register(MODULE_ID, "auditDirectory", { scope: "world", config: false, type: Object, default: {} });
  game.settings.registerMenu(MODULE_ID, "openAuditLog", {
    name: translationKey("Audit.title"),
    label: translationKey("Audit.open"),
    hint: "",
    restricted: true,
    icon: "fa-solid fa-clipboard-list",
    type: class AuditDialog extends foundry.applications.api.DialogV2 {
      constructor() {
        super({
          window: { title: translationKey("Audit.title"), resizable: true },
          position: { width: 1080 },
          modal: false,
          content: "<section></section>",
          buttons: [{ action: "close", label: translationKey("Audit.close") }],
        });
      }
      async _onRender(context, options) {
        await super._onRender(context, options);
        if (game.user.isGM) (await import("./viewer.js")).renderAudit(this.element.querySelector(".dialog-content"));
      }
    },
  });
}
