import { get, writable } from "svelte/store";
import { serviceAllowed, changeHook } from "../../../common/service-access.js";
import { TJSDocument } from "#runtime/svelte/store/fvtt/document";
import CONSTANTS from "~/constants.js";
import * as lib from "~/lib.js";
import { submitOffer } from "~/offers.js";
import { collectItems, collectSales, refundBids, sold, unsold } from "~/settlement.js";
import { completed } from "../../../common/payments.js";
import { getCurrencies } from "~/lib.js";
import Browse from "~/applications/auctioneer/Browse/Browse.svelte";
import Bids from "~/applications/auctioneer/Bids/Bids.svelte";
import Auctions from "~/applications/auctioneer/Auctions/Auctions.svelte";
import Winnings from "~/applications/auctioneer/Winnings/Winnings.svelte";
import Logs from "~/applications/auctioneer/Logs/Logs.svelte";

const dialogs = foundry.applications.api.DialogV2;

export function createStore(auctioneer, playerActor = null) {
	const available = (notify = true) => serviceAllowed(auctioneer, CONSTANTS.AUCTIONEER, game.user, notify);
    const store = writable({
		itemsPerPage: 12,
		currentPage: 1,
		totalPages: 1,
		access: true,
		closed: false,
		tabs: {
			"browse": {
				label: "Browse",
				component: Browse,
				selected: "",
				sortBy: "name",
				sortByInverse: false,
				switch: "price",
				sortByColumns: {
					"name": { label: "Name", sort: (a, b) => a.item?.name > b.item?.name ? 1 : -1 },
					"time": { label: "Time", sort: (a, b) => b.timeLeft.value - a.timeLeft.value },
					"seller": { label: "Seller", sort: (a, b) => a.actor?.name > b.actor?.name ? 1 : -1 },
					"bid-type": { label: "Type", sort: (a, b) => a.bidVisibility > b.bidVisibility ? 1 : -1 },
					"price": {
						label: "Price / Buyout",
						sort: (a, b) => b.bidPriceData.totalPrice - a.bidPriceData.totalPrice,
						tooltip: "Current Bid Price & Buyout Price",
						visible: (_, store) => {
							return store.tabs.browse.switch === "price";
						},
						switch: "reserve",
						showSwitch: (flags) => {
							return flags.reserveLimitVisibility !== "hidden";
						},
					},
					"reserve": {
						label: "Reserve",
						tooltip: "Reserve Price - price must reach this before getting sold",
						visible: (flags, store) => {
							return flags.reserveLimitVisibility !== "hidden"
								&& store.tabs.browse.switch === "reserve"
						},
						switch: "price",
						sort: (a, b) => b.reservePriceData.totalPrice - a.reservePriceData.totalPrice
					},
				}
			},
			"bids": {
				label: "Bids",
				component: Bids,
				selected: "",
				sortBy: "name",
				sortByInverse: false,
				sortByColumns: {
					"name": { label: "Name", sort: (a, b) => a.auction.item.name > b.auction.item.name ? 1 : -1 },
					"time": { label: "Time", sort: (a, b) => b.auction.timeLeft.value - a.auction.timeLeft.value },
					"price": {
						label: "Buyout Price", sort: (a, b) => {
							if (!b.auction.buyoutPrice && a.auction.buyoutPrice) {
								return 1;
							} else if (b.auction.buyoutPrice && !a.auction.buyoutPrice) {
								return -1;
							}
							return b.auction.buyoutPriceData.totalPrice - a.auction.buyoutPriceData.totalPrice;
						}
					},
					"bid-type": { label: "Bid", sort: (a, b) => a.auction.bidVisibility > b.auction.bidVisibility ? 1 : -1 },
					"bid-status": { label: "Status", sort: (a, b) => b.bidStatus.value - a.bidStatus.value },
					"bid": {
						label: "Current Bid",
						sort: (a, b) => b.priceData.totalPrice - a.priceData.totalPrice
					},
				}
			},
			"auctions": {
				label: "Auctions",
				component: Auctions,
				selected: "",
				sortBy: "name",
				sortByInverse: false,
				switch: "start-price",
				sortByColumns: {
					"name": { label: "Name", sort: (a, b) => a.item.name > b.item.name ? 1 : -1 },
					"time": { label: "Time", sort: (a, b) => b.timeLeft.value - a.timeLeft.value },
					"high-bidder": { label: "High Bidder", sort: (a, b) => a.actor.name > b.actor.name ? 1 : -1 },
					"bid-type": { label: "Type", sort: (a, b) => a.bidVisibility > b.bidVisibility ? 1 : -1 },
					"start-price": {
						label: "Current Bid / Reserve",
						sort: (a, b) => {
							return b.bidPriceData.totalPrice - a.bidPriceData.totalPrice
						},
						tooltip: "Current Bid Price & Reserve Price",
						visible: (_, store) => {
							return store.tabs.auctions.switch === "start-price";
						},
						switch: "price"
					},
					"price": {
						label: "Start Price / Buyout",
						sort: (a, b) => b.totalPrice - a.totalPrice,
						tooltip: "Start Price & Buyout Price",
						visible: (_, store) => {
							return store.tabs.auctions.switch === "price";
						},
						switch: "start-price"
					},
				}
			},
			"wins": {
				label: "Winnings",
				component: Winnings,
				selected: "",
				sortBy: "name",
				sortByInverse: false,
				sortByColumns: {
					"name": { label: "Name", sort: (a, b) => a.item.name > b.item.name ? 1 : -1 },
					"seller": { label: "Seller", sort: (a, b) => a.actor.name > b.actor.name ? 1 : -1 },
					"original-price": {
						label: "Orig. Price",
						sort: (a, b) => b.totalPrice - a.totalPrice
					},
					"price": {
						label: "Winning Price",
						sort: (a, b) => b.won.totalPrice - a.won.totalPrice
					},
				}
			},
			"logs": {
				label: "Logs",
				hidden: () => !game.user.isGM,
				component: Logs
			}
		},
		activeTab: "browse",
		auctionData: {
			auctionsMap: {},
			auctions: [],
			bids: [],
			buyouts: []
		},
		filteredAuctions: [],
		visibleAuctions: [],
		sortedBids: [],
		bidCurrencies: [],
	});

	/**
	 * @type {TJSDocument<Item>}
	 */
	const auctionItemStore = new TJSDocument();
	const newAuctionStore = writable({
		uuid: false,
		numAuctions: 1,
		quantityPerAuction: 1,
		hiddenQuantity: false,
		itemData: false,
		itemCost: false,
		depositPrice: false,
	});
	const { set, update, subscribe } = store;

	/**
	 * Handles drag and drop data, specifically items being dropped into the auction
	 * @param dropData
	 * @returns {Promise<void>}
	 */
	async function onDropData(dropData) {

		// Create item and check whether the item has a parent; only GMs can add items to the auctioneer without an owner
		const item = await Item.implementation.fromDropData(dropData);
		if (!item?.parent?.isOwner && !game.user.isGM) return;

		// Switch to the auctions tab, as that is the only place items can be added
		update(data => {
			data.activeTab = "auctions";
			return data;
		})

		// If the dropped item is exactly the same as a currency, bail out;
		const currencies = getCurrencies(auctioneer);
		if (currencies.some(currency => {
			return currency.data.item
				&& currency.data.item.name === item.name
				&& currency.data.item.type === item.type
				&& currency.data.item.img === item.img
		})) {
			return;
		}

		// If item piles has been configured to consider this item a non-physical item (ie, spells, classes), bail out
		if (game.itempiles.API.isItemInvalid(item)) {
			return;
		}

		// Determine the deposit cost & item cost
		const itemCost = game.itempiles.API.getCostOfItem(item);
		let depositPrice = 0;
		const flags = get(auctioneerFlags);
		if (flags?.auctionDeposit) {
			const auctionDepositRoll = lib.evaluateFormula(flags?.auctionDeposit, { itemCost });
			depositPrice = auctionDepositRoll ? auctionDepositRoll.total : flags?.auctionDeposit;
		}

		// Set up new auction store to reflect this newly dropped item
		const canItemStack = game.itempiles.API.canItemStack(item);
		const itemQuantity = game.itempiles.API.getItemQuantity(item);
		auctionItemStore.set(item);
		newAuctionStore.set({
			uuid: dropData.uuid,
			numAuctions: 1,
			quantityPerAuction: canItemStack ? itemQuantity : 1,
			hiddenQuantity: !canItemStack,
			itemData: item.toObject(),
			itemCost,
			depositPrice,
		});
	}

	// Debounced method to update the auctioneer's auction data when data is changed
	let timer;
	let disposed = false;
	function updateAuctionData() {
		if (disposed) return;
		clearTimeout(timer);
		update((data) => {
			data.auctionData = lib.getAuctioneerData(auctioneer);
			if (lib.getAuctioneerActorFlags(auctioneer).timeType === CONSTANTS.AUCTION_TIME_TYPE_KEYS.REAL_TIME) {
				const pending = data.auctionData.auctions.filter(a => !a.expired && !a.won && !a.cancelled && !a.claimed);
				if (pending.length) {
					const next = Math.min(...pending.map(a => a.expiryDate));
					timer = setTimeout(updateAuctionData, Math.max(1, Math.min(next - Date.now(), 60000)));
				}
			}
			return data;
		});
	}

	const debounceUpdateAuctionData = foundry.utils.debounce(() => {
		updateAuctionData();
	}, 100);

	const userHookId = Hooks.on("updateUser", (doc, data) => {
		if (!(foundry.utils.hasProperty(data, CONSTANTS.FLAG) || foundry.utils.hasProperty(data, CONSTANTS.DELETE_FLAG))) return false;
		debounceUpdateAuctionData();
	});

	const clockChanged = () => {
		if (get(auctioneerFlags).timeType === CONSTANTS.AUCTION_TIME_TYPE_KEYS.SIMPLE_CALENDAR)
			debounceUpdateAuctionData();
	};
	const calendarHookId = Hooks.on("updateWorldTime", clockChanged);
	const dateHookId = Hooks.on("simple-calendar-date-time-change", clockChanged);

	updateAuctionData();

	// Used when clicking the titles in the header of any item list
	function setSortBy(sortBy, forcedInverse) {
		update(data => {
			const activeTab = data.tabs[data.activeTab];
			activeTab.sortByInverse = forcedInverse ?? (sortBy === activeTab.sortBy ? !activeTab.sortByInverse : false);
			activeTab.sortBy = sortBy;
			return data;
		});
	}

	// Selection method that runs when clicking on an item in a given tab
	function entryClicked(id) {
		update(data => {
			data.tabs[data.activeTab].selected = data.tabs[data.activeTab].selected !== id ? id : "";
			return data;
		});
	}

	function decrementPage() {
		update(data => {
			data.currentPage = Math.max(data.currentPage - 1, 1);
			return data;
		})
	}

	function incrementPage() {
		update(data => {
			data.currentPage = Math.min(data.currentPage + 1, data.totalPages);
			return data;
		})
	}

	const search = writable("");
	const searchRegex = writable("");

	function searchClicked() {
		const searchValue = get(search)
		searchRegex.update(() => {
			return searchValue
				? new RegExp(searchValue.toLowerCase(), "g")
				: "";
		})
	}

	const systemCategories = game.itempiles.API.getItemCategories();
	const itemFilters = game.itempiles.API.ITEM_FILTERS;
	const categories = writable(Object.entries(systemCategories).map(([key, value]) => {
		if (itemFilters.some(filter => filter.path === "type" && filter.filters.includes(key))) return false;
		return {
			value: key,
			label: value
		}
	}).filter(Boolean));
	const selectedCategories = writable([]);

	async function offer(auction, price) {
		if (!available()) return false;
		const result = await submitOffer(auctioneer, get(actorDoc), auction.uuid, price);
		updateAuctionData();
		if (result !== true) {
			ui.notifications.warn(game.i18n.localize(CONSTANTS.MODULE_NAME + ".Payments." + result));
			return false;
		}
		ui.notifications.notify(price === null
			? `You have successfully bought out the auction for ${auction.item.name}! Claim it from the winnings tab.`
			: `You have successfully bid on the auction for ${auction.item.name}! Check the bids tab to see all of your bids.`);
		return true;
	}

	const bidOnAuction = (auction, price) => price ? offer(auction, price) : false;
	const buyoutAuction = auction => offer(auction, null);

	/**
	 * @type {TJSDocument<Actor>}
	 */
	const auctioneerDoc = new TJSDocument(auctioneer);

	/**
	 * {ActorFlagDefaults}
	 */
	const auctioneerFlags = writable(lib.getAuctioneerActorFlags(auctioneer));

	const selectedActorUuids = game.user.getFlag(CONSTANTS.MODULE_NAME, CONSTANTS.USER_AUCTIONEER_FLAGS) ?? {};

	const selectedCharacterUuid = playerActor?.uuid ?? selectedActorUuids?.[auctioneer.id] ?? game.user.character?.uuid;
	const actorUuid = writable("");

	/**
	 * @type {TJSDocument<Actor>}
	 */
	const actorDoc = new TJSDocument();
	const actorCurrencies = writable([]);

	const actorUuidUnsubscribe = actorUuid.subscribe((uuid) => {
		if (!uuid) return;
		const actor = fromUuidSync(uuid);
		if (!actor) return;
		actorDoc.set(actor);
		if (!playerActor) game.user.setFlag(CONSTANTS.MODULE_NAME, CONSTANTS.USER_AUCTIONEER_FLAGS, {
			[auctioneer.id]: uuid
		});
		updateActorCurrencies();
		evaluateAccess();
	});

	const auctioneerUnsubscribe = auctioneerDoc.subscribe(() => {
		updateActorCurrencies();
		auctioneerFlags.set(lib.getAuctioneerActorFlags(auctioneer));
		updateAuctionData();
		evaluateAccess();
	});

	actorUuid.set(selectedCharacterUuid);
	const hoursHook = Hooks.on(changeHook, evaluateAccess);

	function updateActorCurrencies() {
		const doc = get(actorDoc);
		if (!doc) return;
		const flags = lib.getAuctioneerActorFlags(auctioneer);
		actorCurrencies.set(game.itempiles.API.getActorCurrencies(doc, {
			getAll: true,
			secondary: flags.allowSecondaryCurrencies
		}));
	}

	function evaluateAccess() {
		update(data => {
			const flags = get(auctioneerFlags);
			const doc = get(actorDoc);
			if (flags.entryItem?.data && doc) {
				const foundSimilarItem = game.itempiles.API.findSimilarItem(doc.items, flags.entryItem.data);
				data.access = !!foundSimilarItem || game.user.isGM;
			}
			data.closed = (flags.auctioneerClosed && !game.user.isGM) || !available(false);
			return data;
		})
	}

	const actorDocUnsubscribe = actorDoc.subscribe((doc) => {
		if (!doc) return;
		updateActorCurrencies();
	})

	function unsubscribe() {
		disposed = true;
		clearTimeout(timer);
		Hooks.off("simple-calendar-date-time-change", dateHookId);
		Hooks.off(changeHook, hoursHook);
		Hooks.off("updateUser", userHookId);
		Hooks.off("updateWorldTime", calendarHookId);
		actorDocUnsubscribe();
		actorUuidUnsubscribe();
		auctioneerUnsubscribe();
	}

	async function createAuctions(data) {
		if (!available()) return false;

		let bidPriceString = lib.turnCurrenciesIntoString(data.bidCurrencies);
		let bidPriceData = false;
		if (bidPriceString) {
			if (data.priceIsPerQuantity) {
				bidPriceString = game.itempiles.API.calculateCurrencies(bidPriceString, data.quantityPerAuction);
			}
			bidPriceData = lib.getPriceFromData(bidPriceString);
		}

		let buyoutPriceString = lib.turnCurrenciesIntoString(data.buyoutCurrencies);
		let buyoutPriceData = false;
		if (buyoutPriceString) {
			if (data.priceIsPerQuantity) {
				buyoutPriceString = game.itempiles.API.calculateCurrencies(buyoutPriceString, data.quantityPerAuction);
			}
			buyoutPriceData = lib.getPriceFromData(buyoutPriceString);
		}

		if (!bidPriceString && !buyoutPriceString) {
			ui.notifications.error("The item cannot be free - the auction must have a start bid price or a buyout price!");
			return false;
		}

		if (bidPriceData && buyoutPriceData && lib.isPriceHigherThan(bidPriceData, buyoutPriceData)) {
			ui.notifications.error("The buyout price cannot be lower or equal to the starting bid price!")
			return false;
		}

		let reservePriceString = lib.turnCurrenciesIntoString(data.reserveCurrencies);
		let reservePriceData = false;
		if (reservePriceString) {
			if (data.priceIsPerQuantity) {
				reservePriceString = game.itempiles.API.calculateCurrencies(reservePriceString, data.quantityPerAuction);
			}
			reservePriceData = lib.getPriceFromData(reservePriceString);
		}

		if (bidPriceData && reservePriceData && lib.isPriceHigherThan(bidPriceData, reservePriceData)) {
			ui.notifications.error("The reserve price cannot be lower or equal to the starting bid price!")
			return false;
		}

		let minBidPriceString = lib.turnCurrenciesIntoString(data.minBidCurrencies);
		if (minBidPriceString && data.priceIsPerQuantity) {
			minBidPriceString = game.itempiles.API.calculateCurrencies(minBidPriceString, data.quantityPerAuction);
		}

		const actor = get(actorDoc);

		foundry.utils.setProperty(data.itemData, game.itempiles.API.ITEM_QUANTITY_ATTRIBUTE, data.quantityPerAuction);

		const baseFlagData = {
			userId: game.userId,
			actorUuid: actor.uuid,
			itemData: data.itemData,
			startPrice: bidPriceString,
			buyoutPrice: buyoutPriceString,
			minBidPrice: minBidPriceString,
			reservePrice: reservePriceString,
			depositPrice: data.baseDepositPrice,
			quantity: data.quantityPerAuction,
			bidVisibility: data.bidVisibility,
			reserveLimitVisibility: data.reserveLimitVisibility,
			duration: data.duration,
			date: lib.evaluateFoundryTime(auctioneer),
			expiryDate: lib.evaluateFoundryTime(auctioneer, data.duration)
		}

		const auctions = lib.getUserAuctions();

		for (let i = 0; i < data.numAuctions; i++) {
			auctions.push(lib.newListing(auctioneer, baseFlagData));
		}

		const item = await fromUuid(data.uuid);
		if (!available() || !item || !actor || (!item.parent && !game.user.isGM)) return false;
		if (item.parent) {
			const quantity = data.quantityPerAuction * data.numAuctions;
			if (item.parent.uuid !== actor.uuid || !Number.isSafeInteger(quantity) || quantity <= 0 ||
				quantity > (game.itempiles.API.getItemQuantity(item) ?? 1)) return false;
			if (data.depositPrice && !completed(await lib.removeCurrencies(actor, data.depositPrice))) return false;
			if (!completed(await lib.removeItems(actor, [{_id: item.id, quantity}]))) {
				if (data.depositPrice && !completed(await lib.addCurrencies(actor, data.depositPrice)))
					throw new Error(game.i18n.localize(CONSTANTS.MODULE_NAME + ".Payments.Inspect"));
				return false;
			}
		} else {
			for (const listing of auctions.slice(-data.numAuctions)) listing.depositPrice = false;
		}
		const saved = await game.user.setFlag(CONSTANTS.MODULE_NAME, CONSTANTS.AUCTIONS_FLAG, auctions);
		if (saved) ui.notifications.notify(`You have successfully created auction${data.numAuctions > 1 ? "s" : ""} for ${data.itemData.name}`);
		return saved;

	}

	async function collect(rows, settle, winners) {
		if (!rows.length || !available()) return false;
		const actor = get(actorDoc);
		const result = await settle(auctioneer, actor, rows, winners);
		updateAuctionData();
		if (!result) {
			ui.notifications.warn(game.i18n.localize(CONSTANTS.MODULE_NAME + ".Payments.Changed"));
			return false;
		}
		if (result.count) ui.notifications.info(`${result.count === 1 ? rows[0].item.name : result.count + " items"} added to ${actor.name}`);
		else if (result.currencies) ui.notifications.info(`${result.currencies} added to ${actor.name}`);
		return true;
	}

	const claimWonAuctions = rows => collect(rows, collectItems, true);
	const claimFailedBids = rows => collect(rows, refundBids);
	const claimFailedAuctions = rows => collect(rows, collectItems, false);
	const claimSuccessfulAuctions = rows => collect(rows, collectSales);
	async function claimAuctions(auctions) {
		const failed = auctions.filter(unsold);
		const successful = auctions.filter(sold);
		if (failed.length && !await claimFailedAuctions(failed)) return false;
		return successful.length ? claimSuccessfulAuctions(successful) : !!failed.length;
	}

	async function cancelAuctions(auctions) {
		if (!available()) return false;

		const auctionsToCancel = auctions.filter(auction => auction.user === game.user && !auction.expired && !auction.claimed && !auction.toMigrate && !auction.won);
		if (!auctionsToCancel.length) return false;
		const actor = get(actorDoc);
		const flags = get(auctioneerFlags);

		let content = `<p>Are you sure you want to cancel this auction?</p>`;
		content += flags.auctionDeposit && auctionsToCancel[0].depositPrice
			? `<p>You will lose the deposit of <strong>${foundry.utils.escapeHTML(auctionsToCancel[0].depositPrice)}</strong>.</p>`
			: '';
		const proceed = await dialogs.confirm({
			window: { title: "Cancel Auction" },
			content,
			classes: ["dialog", "item-piles-auctioneer-qol"],
			yes: { default: true },
			no: { default: false }
		});
		if (!proceed || !available()) return;

		const live = lib.getAuctioneerData(auctioneer).auctionsMap;
		if (!actor || auctionsToCancel.some(({uuid}) => !live[uuid] || live[uuid].won || live[uuid].claimed || live[uuid].expired)) return false;
		const itemsToCreate = auctionsToCancel.map(auction => {
			return {
				item: auction.item,
				quantity: auction.quantity
			}
		});

		const ownAuctions = lib.getUserAuctions().map(existingAuction => {
			if (existingAuction.claimed || !auctionsToCancel.some(cancelledAuction => cancelledAuction.uuid === existingAuction.uuid)) {
				return existingAuction;
			}
			return {
				...existingAuction,
				claimed: true,
				toMigrate: true,
				cancelled: true,
				claimedDate: lib.evaluateFoundryTime(auctioneer)
			}
		});

		if (actor && itemsToCreate.length) {
			if (!completed(await lib.addItems(actor, itemsToCreate))) return false;
			if(itemsToCreate.length === 1){
				ui.notifications.info(`Auction cancelled - ${itemsToCreate[0].item.name} was added to ${actor.name}`);
			}else {
				ui.notifications.info(`Auction cancelled - ${itemsToCreate.length} items were added to ${actor.name}`);
			}
		}

		return game.user.update({
			[`flags.${CONSTANTS.MODULE_NAME}.${CONSTANTS.AUCTIONS_FLAG}`]: ownAuctions,
		});

	}

	async function relistAuction(auction) {
		if (!available()) return false;
		if (!unsold(lib.getAuctioneerData(auctioneer).auctionsMap[auction.uuid] ?? {})) return false;
		const existingAuctions = lib.getUserAuctions();
		const indexToRefresh = existingAuctions.findIndex(existingAuction => existingAuction.uuid === auction.uuid);
		if (indexToRefresh === -1) {
			ui.notifications.warn(`The auction for ${auction.item.name} cannot be relisted, as it no longer exists.`);
			return false;
		}
		const duplicatedAuction = foundry.utils.deepClone(existingAuctions[indexToRefresh]);
		Object.assign(existingAuctions[indexToRefresh], { claimed: true, toMigrate: true, claimedDate: lib.evaluateFoundryTime(auctioneer) });
		duplicatedAuction.id = foundry.utils.randomID();
		duplicatedAuction.uuid = `${duplicatedAuction.id}-${auctioneer.uuid}-${game.user.id}`
		duplicatedAuction.date = lib.evaluateFoundryTime(auctioneer);
		duplicatedAuction.expiryDate = lib.evaluateFoundryTime(auctioneer, duplicatedAuction.duration);
		const actor = get(actorDoc);
		const flags = get(auctioneerFlags);
		if (flags.auctionDeposit && duplicatedAuction.depositPrice) {
			const depositPriceData = lib.getPriceFromData(duplicatedAuction.depositPrice, actor);
			if (!depositPriceData.canBuy) {
				if (game.user.isGM) {
					const proceed = await dialogs.confirm({
						window: { title: "Relist Failed Auction" },
						content: `<p>${foundry.utils.escapeHTML(actor.name)} can't afford the deposit of <strong>${foundry.utils.escapeHTML(duplicatedAuction.depositPrice)}</strong> - are you sure you want to relist this auction?</p>`,
						classes: ["dialog", "item-piles-auctioneer-qol"],
						yes: { default: true },
						no: { default: false }
					});
					if (!proceed || !available()) return;
					duplicatedAuction.depositPrice = false;
				} else {
					return dialogs.prompt({
						window: { title: "Cannot Relist Failed Auction" },
						content: `<p>You cannot relist this auction, as ${foundry.utils.escapeHTML(actor.name)} cannot afford the deposit of <strong>${foundry.utils.escapeHTML(duplicatedAuction.depositPrice)}</strong> to do so.</p>`,
						classes: ["dialog", "item-piles-auctioneer-qol"]
					});
				}
			} else {
				if (game.user.isGM) {
					let ignoreDeposit = false;
					const proceed = await dialogs.confirm({
						window: { title: "Relist Failed Auction" },
						content: `
							<p>By relisting this auction, ${foundry.utils.escapeHTML(actor.name)} must pay <strong>${foundry.utils.escapeHTML(duplicatedAuction.depositPrice)}</strong> - are you sure you want to do this?</p>
							<p class="dialog-center"><input type="checkbox"><span>Ignore deposit payment</span></p>
						`,
						classes: ["dialog", "item-piles-auctioneer-qol"],
						yes: {
							default: true,
							callback: (event, button) => {
								ignoreDeposit = !!button.form?.querySelector("input[type=checkbox]")?.checked;
								return true;
							}
						},
						no: { default: false }
					});
					if (!proceed || !available()) return;
					if (ignoreDeposit) duplicatedAuction.depositPrice = false;
					else if (!completed(await lib.removeCurrencies(actor, duplicatedAuction.depositPrice))) return false;
				} else {
					const proceed = await dialogs.confirm({
						window: { title: "Relist Failed Auction" },
						content: `<p>By relisting this auction, ${foundry.utils.escapeHTML(actor.name)} must pay <strong>${foundry.utils.escapeHTML(duplicatedAuction.depositPrice)}</strong> - are you sure you want to do this?</p>`,
						classes: ["dialog", "item-piles-auctioneer-qol"],
						yes: { default: true },
						no: { default: false }
					});
					if (!proceed || !available()) return;
					if (!completed(await lib.removeCurrencies(actor, duplicatedAuction.depositPrice))) return false;
				}
			}
		}
		existingAuctions.push(duplicatedAuction);
		ui.notifications.notify(`The auction for ${auction.item.name} has been relisted.`);
		return game.user.setFlag(CONSTANTS.MODULE_NAME, CONSTANTS.AUCTIONS_FLAG, existingAuctions);
	}

	return {
		set,
		update,
		subscribe,
		unsubscribe,

		onDropData,
		auctionItemStore,
		newAuctionStore,

		searchClicked,
		decrementPage,
		incrementPage,
		setSortBy,
		entryClicked,
		bidOnAuction,
		buyoutAuction,

		createAuctions,
		claimAuctions,
		claimSuccessfulAuctions,
		claimFailedAuctions,
		claimFailedBids,
		claimWonAuctions,
		cancelAuctions,
		relistAuction,

		auctioneer,
		playerActor,
		auctioneerDoc,
		auctioneerFlags,

		actorDoc,
		actorUuid,
		actorCurrencies,

		categories,
		selectedCategories,
		search,
		searchRegex,
	}

}
