import { getVaultLink } from "../../../common/vault-link.js";
import { isGroupInventory } from "../../../common/group-storage.js";
import { vaultPermissions } from "../../../common/vault-storage.js";
const api = () => game.itempiles.API;

export default {
  id: "item-piles",
  name: "Item Piles Vault",
  icon: "fa-vault",
  version: "3.4.0",
  ready: () =>
    [
      "isItemPileVault",
      "getActorFlagData",
      "getActorItems",
      "getActorCurrencies",
      "transferItems",
      "transferAttributes",
      "renderItemPileInterface",
    ].every((k) => typeof api()?.[k] === "function"),
  sources: () =>
    Array.from(game.actors.values()).filter(
      (v) =>
        !v.pack &&
        v.flags?.["item-piles"]?.data?.type === "vault" &&
        !getVaultLink(v) &&
        !isGroupInventory(v) &&
        api().isItemPileVault(v),
    ),
  access: (vault, actor) => vaultPermissions(vault, api().getActorFlagData(vault), actor, game.user, true),
  coins(source) {
    return api()
      .getActorCurrencies(source)
      .flatMap((c) => {
        const attr = c.type === "attribute";
        const id = attr ? (c.path ?? c.data?.path) : c.id;
        return id
          ? [
              {
                id: (attr ? "attribute:" : "item:") + id,
                name: game.i18n.localize(c.name),
                img: c.img,
                quantity: c.quantity,
                coin: true,
              },
            ]
          : [];
      });
  },
  async move(vault, actor, direction, row, amount) {
    const [source, target] = direction === "deposit" ? [actor, vault] : [vault, actor];
    const id = row.id.slice(row.id.indexOf(":") + 1);
    if (row.id.startsWith("attribute:")) {
      const moved = await api().transferAttributes(source, target, { [id]: amount });
      return moved?.[id] === amount;
    }
    const moved = await api().transferItems(source, target, [{ _id: id, quantity: amount }]);
    return (
      Array.isArray(moved) &&
      moved.reduce((n, d) => (d.item?.name === row.name || row.coin ? n + d.quantity : n), 0) === amount
    );
  },
  open: (vault, actor) => api().renderItemPileInterface(vault, { inspectingTarget: actor }),
};
