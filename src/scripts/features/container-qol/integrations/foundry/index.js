import { stockEntry, tableItems } from "../../../common/table-items.js";
import { rewardProvider } from "../reward.js";

const ready = () => typeof game.itempiles.API.addItems === "function";
export const fixed = rewardProvider("item", ready, async (item, quantity) =>
  item.documentName === "Item" && !item.parent ? [{ ...stockEntry(item), quantity }] : [],
);
export const table = rewardProvider("rolltable", ready, async (table, draws) =>
  table.documentName === "RollTable" ? (await tableItems(table, draws, false)).entries : [],
);
