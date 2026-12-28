import { translationKey } from "../../constants.ts";

export const key = (name) => translationKey("Enchanter." + name);
export const label = (name) => game.i18n.localize(key(name));
