import { MODULE_ID, translationKey } from "../../../constants.ts";
import { editableActor } from "../../pile-builder/index.js";
import { resolve } from "../targets/resolve.js";
import { tileStatus, label } from "../runtime/access.js";

const canEdit = (actor) => editableActor(actor) && !!resolve(actor, false);
const open = (actor) => canEdit(actor) && import("./editor.ts").then(({ edit }) => edit(actor));
export function registerEditor() {
  const title = translationKey("ClosingTime.title");
  const icon = "fa-solid fa-clock";
  Hooks.on("getActorContextOptions", (app, options) => {
    if (app.collection !== game.actors || !game.user?.isGM) return;
    const actor = (row) => game.actors.get((row?.[0] ?? row)?.closest("[data-entry-id]")?.dataset.entryId);
    options.push({
      label: title,
      icon,
      visible: (row) => canEdit(actor(row)),
      onClick: (_event, row) => open(actor(row)),
    });
  });
  Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
    if (canEdit(app.document))
      controls.push({ action: MODULE_ID + "-hours", label: title, icon, onClick: () => open(app.document) });
  });
}
export function renderHours(app, header, doc) {
  header.querySelector("[data-closing-time]")?.remove();
  const target = resolve(doc);
  if (!target) return;
  const { blocked, hours } = tileStatus(doc);
  const edit = canEdit(target.actor);
  if (!edit && !hours) return;
  const badge = document.createElement(edit ? "button" : "span");
  badge.dataset.closingTime = "";
  badge.textContent = hours ?? label("title");
  if (edit) {
    badge.type = "button";
    badge.title = label("title");
    badge.addEventListener("click", () => open(target.actor));
  }
  header.append(badge);
  if (blocked && !game.user.isGM) void app.close();
}
