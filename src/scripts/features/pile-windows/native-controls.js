import { MODULE_ID, translationKey } from "../../constants.ts";
import { serviceInterface } from "./native-service.js";

export const serviceLabel = (key, data = {}) => game.i18n.format(translationKey("NativeService." + key), data);

/** Add operator shortcuts to the window Item Piles already opened for this actor and recipient. */
export function registerServiceControls({ kind, windowPrefix, actorFor, action, edit }) {
  const variant = kind + "-qol";
  function render(app) {
    if (!app.id?.startsWith?.(windowPrefix)) return;
    const root = app.element?.[0] ?? app.element;
    const actor = actorFor(app);
    const content = root?.querySelector?.(".window-content");
    if (!content) return;
    const previous = root.querySelector("[data-qol-service]");
    if (serviceInterface(actor) !== variant) {
      previous?.remove();
      root.classList.remove(MODULE_ID + "-compact-stock");
      return;
    }
    const bar = document.createElement("section");
    bar.className = MODULE_ID + "-service-controls";
    bar.dataset.qolService = variant;
    const label = document.createElement("strong");
    label.textContent = serviceLabel(kind);
    bar.append(label);
    const compact = document.createElement("button");
    const compactClass = MODULE_ID + "-compact-stock";
    compact.type = "button";
    compact.textContent = serviceLabel("Compact");
    compact.setAttribute("aria-pressed", String(root.classList.contains(compactClass)));
    compact.addEventListener("click", () => {
      compact.setAttribute("aria-pressed", String(root.classList.toggle(compactClass)));
    });
    bar.append(compact);
    if (game.user.isGM) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = serviceLabel(action);
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await edit(actor, () => game.user.isGM && serviceInterface(actor) === variant);
        } catch (error) {
          ui.notifications.error(error.message);
        } finally {
          button.disabled = false;
        }
      });
      bar.append(button);
    }
    if (previous) previous.replaceWith(bar);
    else content.before(bar);
  }
  Hooks.on("renderApplication", render);
  Hooks.on("updateActor", (changed, changes) => {
    if (!changes.flags?.[MODULE_ID] && !changes.flags?.["item-piles"]) return;
    for (const app of Object.values(ui.windows)) {
      if (app.id?.startsWith?.(windowPrefix) && actorFor(app)?.id === changed.id) render(app);
    }
  });
}
