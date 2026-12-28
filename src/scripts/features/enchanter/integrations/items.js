import { quantity } from "../../common/documents.js";
import { renderSheet } from "../../common/document-sheet.ts";

export const gear = (item) => ["weapon", "equipment"].includes(item.type);

export function material(item) {
  return {
    uuid: item.uuid,
    name: item.name,
    img: item.img,
    quantity: quantity(item),
    revision: item._stats?.modifiedTime,
  };
}

/** Follow the original tab control. The provider owns visibility, editing rights and save actions. */
export async function itemTab({ item, valid }, tab) {
  const root = await renderSheet(item);
  if (!root || !valid()) return false;
  root.querySelector(`nav [data-tab="${tab}"],[data-action="tab"][data-tab="${tab}"]`)?.click();
}
