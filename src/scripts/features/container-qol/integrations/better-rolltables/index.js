import { tableItems, hasBetterTables } from "../../../common/table-items.js";
import { enabled } from "../../../common/feature-settings.js";
import { rewardProvider } from "../reward.js";

export default rewardProvider(
  "better-rolltables",
  () =>
    hasBetterTables() && enabled("container-better-rolltables") && typeof game.itempiles.API.addItems === "function",
  async (table, draws) => (table.documentName === "RollTable" ? (await tableItems(table, draws, true)).entries : []),
);
