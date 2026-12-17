/** Render module-owned Handlebars templates for Foundry 14 dialogs. @module */
import { MODULE_PATH } from "../constants.js";

/** Preserve form attributes and data selectors inside a DialogV2 content element. */
export async function renderDialogContent(template, context) {
  const content = document.createElement("div");
  content.innerHTML = await foundry.applications.handlebars.renderTemplate(
    `${MODULE_PATH}/templates/${template}.hbs`,
    context,
  );
  return content;
}
