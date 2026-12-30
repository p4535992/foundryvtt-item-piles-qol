import { babeleNames } from "../../lib/babele.js";
import { publicItem, unidentified } from "../identification/index.js";

/** Inventory filters must not reveal a masked item's name through a search hit. */
export function searchableItem(item) {
  const visible = publicItem(item);
  if (unidentified(item)) return visible;
  const aliases = babeleNames(item);
  return aliases.length ? { ...visible, aliases } : visible;
}
