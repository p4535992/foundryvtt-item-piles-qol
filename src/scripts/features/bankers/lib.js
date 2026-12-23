import { requestGM } from "../common/gm-requests.js";
import { MODULE_ID } from "../../constants.ts";
import {serviceAllowed} from "../common/service-access.js";
import CONSTANTS, { getVaultLink } from "./constants.js";
export function evaluateFormula(formula, data, warn = true) {
	const rollFormula = Roll.replaceFormulaData(formula, data, { warn });
	const roll = new Roll(rollFormula);
	return roll.evaluateSync ? roll.evaluateSync() : roll.evaluate({ async: false });
}

export function getVaults({ userId = false, bankerActor = false } = {}) {
	let bankVaults = false;
	if (userId) {
		bankVaults = (bankVaults || game.actors).filter(actor => getVaultLink(actor)?.vaultUserId === userId);
	}
	if (bankerActor) {
		bankVaults = (bankVaults || game.actors).filter(actor => {
			const link = getVaultLink(actor);
			return link?.bankerUuid ? link.bankerUuid === bankerActor.uuid : link?.bankerActorId === bankerActor.id;
		})
	}
	return bankVaults;
}

export function getCostOfVault(bankerActor, playerActor = game.user.character, user = game.user) {

	const totalVaults = getVaults({ userId: user.id });
	const currentVaults = getVaults({ bankerActor, userId: user.id });
	const flags = bankerActor.getFlag("item-piles", 'data');
	const baseVaultCost = flags?.vaultCostFormula || CONSTANTS.DEFAULT_VAULT_COST_FORMULA;

	const vaultTotal = evaluateFormula(baseVaultCost, {
		vaults: currentVaults.length,
		totalVaults: totalVaults.length
	}).total;

	if (vaultTotal === 0) {
		return { vaultPrice: false, canBuy: true };
	}

	const primary = game.itempiles.API.CURRENCIES.find(currency => currency.primary);
	if (!primary || !Number.isFinite(vaultTotal) || vaultTotal < 0) return { vaultPrice: false, canBuy: false };
	const vaultPrice = primary.abbreviation.replace("{#}", String(vaultTotal));

	const canBuy = (playerActor?.testUserPermission?.(user, "OWNER") ?? playerActor?.isOwner) ? game.itempiles.API.getPaymentData(vaultPrice, {
		target: playerActor
	})?.canBuy : false

	return { vaultPrice, canBuy };

}

export function getVaultFolderPath(bankerActor, user) {

	const flags = bankerActor.getFlag("item-piles", 'data');

	const folderName = flags?.folderName || CONSTANTS.DEFAULT_FOLDER_NAME;

	const bankerData = Object.assign({}, bankerActor.getRollData(), { name: bankerActor.name });

	const folderPath = folderName
		.split("/")
		.map(part => part.trim())
		.filter(part => part.length)
		.map(part => Roll.replaceFormulaData(part, {
			banker: bankerData,
			user: user.toObject()
		}, {
			warn: false
		}))
		.filter(part => part.length);

	if (!folderPath.length) {
		return [bankerActor.name, user.name];
	}

	return folderPath;

}

export async function createNewVault(bankerActor, vaultName, playerActor = game.user.character, quote) {
	if (!serviceAllowed(bankerActor, CONSTANTS.BANKER) || (playerActor && !playerActor.isOwner)) return false;
	const { vaultPrice, canBuy } = getCostOfVault(bankerActor, playerActor);
	if (!canBuy || (quote !== undefined && vaultPrice !== quote)) return false;
	return requestGM(MODULE_ID + ".bankers.purchase", {
		bankerActorUuid: bankerActor.uuid,
		actorUuid: playerActor?.uuid,
		name: vaultName,
		quote: vaultPrice
	});
}

export function vaultItemRightClicked(item, contextMenu, vault) {
	if (!game.user.isGM) return;

	const { bankerActorId, vaultUserId: userId } = getVaultLink(vault) ?? {};
	if (!bankerActorId) return;

	const bankerActor = game.actors.get(bankerActorId);
	if (bankerActor?.getFlag("item-piles", "data")?.type !== CONSTANTS.BANKER) return;

	if (!userId) return;

	const user = game.users.get(userId);
	if (!user) return;

    const action = {
        icon: "fas fa-handcuffs", label: "Confiscate", onPress: async () => {
            const moved = await game.itempiles.API.transferItems(vault, bankerActor, [item], { skipVaultLogging: true });
            if (!moved?.length) return;
            // Use the committed deltas. A system can transfer a container's contents along with it.
            const date = Date.now();
            const entries = moved.map(({ item: transferred, quantity }) => ({
                actor: bankerActor.name, user: game.user.id, name: transferred.name,
                qty: -Math.abs(quantity), action: "confiscated", date
            }));
            await vault.setFlag("item-piles", "log", [...entries, ...(vault.getFlag("item-piles", "log") ?? [])]);
            bankerActor.sheet.render({ force: true, bypassItemPiles: true });
            ui.notifications.warn(`"${item.name}" was confiscated from ${user.name}'s "${vault.name}" vault and put in ${bankerActor.name}'s inventory`, { permanent: true });
        }
    };
    // Both modules recognize legacy vaults and may have contributed this action.
    const index = contextMenu.findIndex(entry => entry.label === action.label && entry.icon === action.icon);
    if (index >= 0) contextMenu[index] = action;
    else contextMenu.push(action);
}
