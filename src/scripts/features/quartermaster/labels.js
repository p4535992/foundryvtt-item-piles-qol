import { translationKey } from "../../constants.ts";

export const key = (name) => translationKey("Quartermaster." + name);
export const label = (name) => game.i18n.localize(key(name));
