import type { ProviderDefinition } from "../../core/types.ts";
import { probeClock } from "./clock.ts";
export { eventKinds } from "./events.ts";
const definition: ProviderDefinition = {
  labelKey: "simple-calendar",
  requires: [{ anyOf: [{ moduleId: "foundryvtt-simple-calendar" }] }],
  optional: [],
  check: probeClock,
  async create() {
    throw Error("incompatible");
  },
};
export default definition;
