import { boardFeature } from "../common/service-board/index.js";
import provider from "./integrations/item-piles/index.js";

export const merchantQoL = boardFeature({
  kind: "merchant",
  setting: "enableMerchantQoL",
  modes: ["order", "offer"],
  providers: [provider],
});
