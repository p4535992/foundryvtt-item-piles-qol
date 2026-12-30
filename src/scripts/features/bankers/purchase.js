import CONSTANTS from "./constants.js";
import { audit } from "../common/audit.js";
import { getCostOfVault, getVaults } from "./lib.js";
import { serviceAllowed } from "../common/service-access.js";
import { completed, reservePayment } from "../common/payments.js";
import { serialQueue } from "../common/gm-requests.js";
import { MODULE_ID } from "../../constants.ts";

const enqueue = serialQueue();

/** The active GM owns the entire purchase, including the final slot check and issuing the vault. */
export function purchaseVault({ bankerActorUuid, actorUuid, name, quote }, user, getFolder) {
  return enqueue(async () => {
    const bank = await fromUuid(bankerActorUuid);
    const payer = actorUuid ? await fromUuid(actorUuid) : null;
    const sceneId = user.viewedScene ?? game.scenes.current?.id;
    if (!sceneId || typeof name !== "string" || !name.trim() || bank?.documentName !== "Actor" || bank.pack)
      return false;
    name = name.trim();
    const available = () => {
      const flags = bank.getFlag("item-piles", "data");
      return (
        game.users.activeGM === game.user &&
        game.users.get(user.id) === user &&
        user.active !== false &&
        flags?.type === CONSTANTS.BANKER &&
        flags.enabled &&
        serviceAllowed(bank, CONSTANTS.BANKER, user, false) &&
        (!actorUuid || (payer?.documentName === "Actor" && !payer.pack && payer.testUserPermission(user, "OWNER"))) &&
        getVaults({ bankerActor: bank, userId: user.id }).length < (flags.maxVaults ?? 1) &&
        !getVaults({ userId: user.id }).some((a) => a.name?.trim().toLowerCase() === name.toLowerCase())
      );
    };
    if (!available()) return false;
    const folder = await getFolder();
    if (!available()) return false;
    const { vaultPrice, canBuy } = getCostOfVault(bank, payer, user);
    if (!canBuy || quote !== vaultPrice) return false;
    const options = {
      actor: name,
      createActor: true,
      sceneId,
      itemPileFlags: CONSTANTS.GET_VAULT_DEFAULTS(bank, user),
      actorOverrides: {
        folder,
        img: bank.getFlag("item-piles", "data").defaultImage || "icons/svg/item-bag.svg",
        [CONSTANTS.VAULT_LINK_FLAG]: {
          vaultUserId: user.id,
          bankerActorId: bank.id,
          ...(bank.isToken ? { bankerUuid: bank.uuid } : {}),
        },
      },
    };
    const api = game.itempiles.API;
    let finish;
    if (vaultPrice) {
      finish = await reservePayment(user, "pendingVault", { bankerActorUuid, actorUuid, name, cost: vaultPrice });
      if (!available() || !completed(await api.removeCurrencies(payer, vaultPrice))) {
        await finish();
        return false;
      }
    }
    const result = await api.createItemPile(options);
    if (!result?.actorUuid && vaultPrice && !completed(await api.addCurrencies(payer, vaultPrice)))
      throw new Error(game.i18n.localize(MODULE_ID + ".Payments.Inspect"));
    await finish?.();
    if (result?.actorUuid && payer)
      audit(
        payer,
        "OPEN_VAULT",
        { station: bank, item: name, value: String(vaultPrice || 0), provider: "Banker QoL" },
        user,
      );
    return result?.actorUuid ? { uuid: result.actorUuid } : false;
  });
}
