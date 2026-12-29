import { boardFeature } from "../common/service-board/index.js";
import { registerSwitch } from "../common/feature-settings.js";
import { fixed, table } from "./integrations/foundry/index.js";
import better from "./integrations/better-rolltables/index.js";
import delivery from "./integrations/item-piles/index.js";

export const containerQoL = boardFeature({
  kind: "container",
  setting: "enableContainerQoL",
  modes: ["reward", "collect"],
  providers: [delivery, fixed, table, better],
  registerSettings: () => registerSwitch("container-better-rolltables", { requiresReload: true }),
});
