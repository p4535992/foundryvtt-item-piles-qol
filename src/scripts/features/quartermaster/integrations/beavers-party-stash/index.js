import { renderSheet } from "../../../common/document-sheet.ts";
import { isGroupInventory } from "../../../common/group-storage.js";
import { quantity } from "../../../common/documents.js";
import { protectedItem } from "../../inventory.js";
import { stashMove } from "../../../item-stacking/integrations/beavers-party-stash.js";

const id = "beavers-party-stash";
const api = () => game.modules.get(id)?.api;
const system = () => globalThis.beaversSystemInterface;
function coins(source) {
  const amounts = isGroupInventory(source) ? api().data().coins : system().actorCurrenciesGet(source);
  const excluded = new Set();
  if (isGroupInventory(source))
    for (const item of source.items) {
      const currency = item.flags?.[id]?.currency;
      if (currency && protectedItem(item)) excluded.add(currency);
    }
  return (system().configCurrencies ?? [])
    .filter((c) => !excluded.has(c.id))
    .map((c) => ({
      id: "coin:" + c.id,
      name: c.label || c.id,
      img: c.component?.img,
      coin: true,
      quantity: Number(amounts?.[c.id] ?? 0),
    }));
}
function balanceText(value) {
  const currencies = system().currencyToCurrencies(Math.round(Math.abs(value)));
  return (
    (value < 0 ? "−" : "") +
    ((system().configCurrencies ?? [])
      .filter((c) => currencies[c.id])
      .map((c) => currencies[c.id] + " " + (c.label || c.id))
      .join(", ") || "0")
  );
}
function details() {
  const { members, log } = api().data();
  const totals = new Map();
  for (const entry of log) {
    if (entry.actor)
      totals.set(entry.actor, (totals.get(entry.actor) ?? 0) + (entry.op === "out" ? -1 : 1) * entry.value);
  }
  return {
    members: members.flatMap((m) => {
      const doc = foundry.utils.fromUuidSync(m.uuid);
      return doc ? [{ name: doc.name, share: m.share, balance: balanceText(totals.get(m.uuid) ?? 0) }] : [];
    }),
    history: log
      .slice(-100)
      .reverse()
      .map((e) => ({
        time: new Date(e.at).toLocaleString(),
        name: e.actorName || e.user,
        op: e.op,
        description: e.coins ? e.name : e.qty + " × " + e.name,
      })),
  };
}
export default {
  id,
  name: "Beaver’s Party Stash",
  icon: "fa-people-group",
  version: "1.0.1",
  suppliesMaterials: true,
  requires: [{ moduleId: "beavers-system-interface", minimum: "2.8.2" }],
  ready: () =>
    ["stash", "data", "putIn", "takeOut", "coinsIn", "coinsOut"].every((k) => typeof api()?.[k] === "function") &&
    ["actorCurrenciesGet", "currencyToCurrencies", "objectAttributeGet"].every(
      (k) => typeof system()?.[k] === "function",
    ),
  sources() {
    const stash = api().stash();
    return isGroupInventory(stash) && game.actors.get(stash.id) === stash ? [stash] : [];
  },
  access(vault, actor) {
    const view =
      vault.isOwner &&
      (game.user.isGM ||
        api()
          .data()
          .members.some((m) => m.uuid === actor?.uuid));
    return { view, deposit: view, withdraw: view, coinsIn: view, coinsOut: view };
  },
  accepts(item) {
    if (
      item.flags?.[id]?.currency ||
      Number(system().objectAttributeGet(item, system().itemQuantityAttribute, 1)) !== quantity(item)
    )
      return false;
    const currencies = (system().configCurrencies ?? []).filter((c) => c.component);
    if (!currencies.length) return true;
    const component = system().componentFromEntity(item);
    return !currencies.some((c) => system().componentIsSame(c.component, component));
  },
  coins,
  details,
  async move(vault, actor, direction, row, amount) {
    const deposit = direction === "deposit";
    const source = deposit ? actor : vault;
    const key = row.id.slice(5);
    const before = api().data().log.length;
    if (row.coin) {
      await api()[deposit ? "coinsIn" : "coinsOut"](actor, { [key]: amount });
      if (coins(source).find((c) => c.id === row.id)?.quantity !== row.quantity - amount) return false;
    } else {
      const item = source.items.get(key);
      const done = await stashMove(item, deposit ? vault : actor, amount, () =>
        deposit ? api().putIn(item, amount) : api().takeOut(item, actor, amount),
      );
      if (done === false) return false;
      const left = source.items.get(key);
      if ((left ? quantity(left) : 0) !== row.quantity - amount) return false;
    }
    // The API returns void and can clamp an amount. Require the module's matching receipt as well.
    return api()
      .data()
      .log.slice(before)
      .some(
        (e) =>
          e.actor === actor.uuid &&
          e.op === (deposit ? "in" : "out") &&
          (row.coin ? e.amounts?.[key] === amount : !e.coins && e.name === row.name && e.qty === amount),
      );
  },
  open: (vault) => renderSheet(vault),
};
