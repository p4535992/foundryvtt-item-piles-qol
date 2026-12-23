import assert from "node:assert/strict";
import test from "node:test";
import { requireItemPiles } from "../src/scripts/integrations/index.ts";
import { createNewVault, getVaults, vaultItemRightClicked } from "../src/scripts/features/bankers/lib.js";
import BankerSocket from "../src/scripts/features/bankers/sockets.js";
import {
  formatAuctionPrice,
  dateNumberToRelativeString,
  getAuctioneerData,
  getAuctionMigrationData,
  getLogData,
  getUserAuctions,
  getUserBids,
  getUserBuyouts,
} from "../src/scripts/features/auctioneer/lib.js";
import { MODULE_ID } from "../src/scripts/constants.ts";
import { openDirectoryService } from "../src/scripts/features/transfers/directory-service.js";
import { directoryVisitor } from "../src/scripts/features/pile-windows/open.js";

test("scene and global visits pass the same chosen actor and a veto stops local interaction", async (t) => {
  const service = { documentName: "Actor", uuid: "Actor.shop" };
  const token = { documentName: "Token", actor: service };
  const source = { uuid: "Actor.courier" };
  const calls = [];
  let allowed = true;
  const globals = {
    Hooks: {
      call: (key, doc, actor) => {
        calls.push([key, doc, actor]);
        return allowed;
      },
    },
    game: {
      user: { isGM: false, character: { uuid: "Actor.other" } },
      itempiles: {
        hooks: { PILE: { PRE_CLICK: "preClick" } },
        API: {
          getActorFlagData: () => ({ type: "merchant" }),
          isItemPileLootable: () => false,
          renderItemPileInterface: (doc, options) => {
            assert.equal(directoryVisitor(service), source);
            calls.push(["open", doc, options.inspectingTarget]);
          },
        },
      },
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() =>
      original ? Object.defineProperty(globalThis, key, original) : Reflect.deleteProperty(globalThis, key),
    );
  }
  await openDirectoryService(token, source);
  assert.equal(directoryVisitor(service), undefined);
  await openDirectoryService(service, source);
  allowed = false;
  await openDirectoryService(token, source);
  assert.deepEqual(calls, [
    ["preClick", token, source],
    ["open", token, source],
    ["open", service, source],
    ["preClick", token, source],
  ]);
});

test("auction logs show the price of each denomination independently of the wallet balance", () => {
  const currencies = [
    { abbreviation: "{#}gp", cost: 65, quantity: 0 },
    { abbreviation: "{#}sp", cost: 3, quantity: 100 },
    { abbreviation: "{#}cp", cost: 0, quantity: 8 },
  ];
  assert.equal(formatAuctionPrice(currencies), "65 gp 3 sp");
});

function auctionWorld(t) {
  const amounts = [];
  const users = ["seller", "bidder", "buyer"].map((id) => ({
    id,
    active: true,
    flags: {},
    getFlag(scope, key) {
      assert.equal(scope, MODULE_ID);
      return this.flags[key];
    },
    async update(changes) {
      for (const [path, value] of Object.entries(changes)) this.flags[path.split(".").at(-1)] = value;
      return this;
    },
  }));
  const [seller, bidder, buyer] = users;
  users.get = (id) => users.find((u) => u.id === id);
  seller.isGM = true;
  users.activeGM = seller;
  const house = { uuid: "Actor.house", documentName: "Actor", getFlag: () => undefined };
  const config = { enabled: true, type: "auctioneer-qol", auctionFee: 5 };
  const uuid = "listing-Actor.house-seller";
  const listing = {
    id: "listing",
    uuid,
    userId: seller.id,
    expiryDate: Date.now() + 60000,
    startPrice: "10 gp",
    buyoutPrice: "90 gp",
  };
  seller.flags.auctions = [listing];
  const payer = { uuid: "Actor.payer", documentName: "Actor", testUserPermission: () => true };
  const api = {
    getActorFlagData: () => config,
    getPaymentData: (price) => ({
      finalPrices: [],
      totalCurrencyCost: parseFloat(price),
      basePriceString: price,
      canBuy: true,
    }),
    calculateCurrencies: (a, b, subtract = true) =>
      (typeof b === "number" ? parseFloat(a) * b : parseFloat(a) + (subtract ? -1 : 1) * parseFloat(b)) + " gp",
    removeCurrencies: async (_actor, n) => {
      amounts.push(-parseFloat(n));
      return true;
    },
    addCurrencies: async (_actor, n) => {
      amounts.push(parseFloat(n));
      return true;
    },
  };
  let id = 0;
  globalThis.game = { users, user: seller, itempiles: { API: api }, i18n: { localize: (k) => k } };
  globalThis.foundry = {
    utils: {
      mergeObject: Object.assign,
      deepClone: structuredClone,
      randomID: () => String(++id),
      isEmpty: (o) => !Object.keys(o).length,
    },
  };
  globalThis.Item = { implementation: class {} };
  globalThis.fromUuidSync = (key) => [payer, house].find((a) => a.uuid === key);
  globalThis.window = {};
  t.after(() => {
    for (const key of ["game", "foundry", "Item", "fromUuidSync", "window"]) delete globalThis[key];
  });
  return {
    house,
    payer,
    seller,
    bidder,
    buyer,
    config,
    listing,
    api,
    amounts,
    current: () => getAuctioneerData(house, bidder).auctions[0],
  };
}

test("reserve is inclusive and buyouts retain competing bids for refunds", (t) => {
  const { listing, bidder, buyer, current } = auctionWorld(t);
  listing.expiryDate = 1;
  listing.reservePrice = "50 gp";
  for (const [price, won] of [
    [40, false],
    [50, true],
    [60, true],
  ]) {
    bidder.flags.bids = [{ id: "b", auctionUuid: listing.uuid, userId: bidder.id, price: price + " gp" }];
    assert.equal(!!current().won, won, String(price));
  }
  buyer.flags.buyouts = [{ id: "sale", auctionUuid: listing.uuid, userId: buyer.id, price: "90 gp" }];
  assert.equal(current().won.user, buyer);
  assert.equal(current().highestOwnedBid.price, "60 gp");
});

test("archiving a refunded hidden bid cannot turn it into the winning bid on a tie", async (t) => {
  const { listing, house, bidder, buyer, current, payer, amounts } = auctionWorld(t);
  const { refundBids, won } = await import("../src/scripts/features/auctioneer/settlement.js");
  Object.assign(listing, { bidVisibility: "hidden", expiryDate: 3 });
  const bid = { auctionUuid: listing.uuid, price: "50 gp" };
  bidder.flags.bids = [{ ...bid, id: "first", userId: bidder.id, date: 1 }];
  buyer.flags.bids = [{ ...bid, id: "last", userId: buyer.id, date: 2 }];
  globalThis.game.user = bidder;
  assert.equal(current().won.user, buyer);
  await refundBids(house, payer, [listing]);
  assert.deepEqual(amounts, [50]);
  const { actorUpdates, userUpdates } = getAuctionMigrationData(house);
  house.getFlag = (scope, key) => actorUpdates[`flags.${scope}.${key}`];
  await bidder.update(userUpdates[0]);
  assert.equal(current().won.user, buyer);
  globalThis.game.user = buyer;
  assert.equal(won(current()), true);
});

test("simultaneous blind bids keep the same winner regardless of client user order", (t) => {
  const { listing, bidder, buyer, current } = auctionWorld(t);
  Object.assign(listing, { bidVisibility: "hidden", expiryDate: 3 });
  const bid = { auctionUuid: listing.uuid, price: "50 gp", date: 1 };
  bidder.flags.bids = [{ ...bid, id: "z", userId: bidder.id }];
  buyer.flags.bids = [{ ...bid, id: "a", userId: buyer.id }];
  const winner = current().won.id;
  globalThis.game.users.reverse();
  assert.equal(current().won.id, winner);
});

test("archiving older lots without an id preserves each distinct listing and its log", (t) => {
  const { listing, house, seller } = auctionWorld(t);
  delete listing.id;
  Object.assign(listing, { expiryDate: 1, claimed: true, toMigrate: true });
  seller.flags.auctions.push({ ...listing, uuid: "second-Actor.house-seller" });
  assert.equal(getLogData(house).length, 2);
  const { actorUpdates, userUpdates } = getAuctionMigrationData(house);
  assert.equal(actorUpdates[`flags.${MODULE_ID}.auctions`].length, 2);
  assert.deepEqual(userUpdates[0][`flags.${MODULE_ID}.auctions`], []);
});

test("the seller can hide a reserve while it still determines the winner", (t) => {
  const { listing, house, bidder, seller, current, config } = auctionWorld(t);
  config.reserveLimitVisibility = "user";
  Object.assign(listing, { reservePrice: "70 gp", reserveLimitVisibility: "hidden", expiryDate: 1 });
  bidder.flags.bids = [{ id: "b", auctionUuid: listing.uuid, userId: bidder.id, price: "60 gp" }];
  assert.equal(current().won, false);
  assert.equal(current().reserveHidden, true);
  assert.equal(current().reservePriceData.totalPrice, 0);
  assert.equal(getAuctioneerData(house, seller).auctions[0].reservePrice, "70 gp");
  config.reserveLimitVisibility = "visible";
  assert.equal(current().reservePrice, "70 gp");
  config.reserveLimitVisibility = "hidden";
  listing.reserveLimitVisibility = "visible";
  assert.equal(current().reserveHidden, true);
});

test("relisting charges one new deposit and never carries an unpaid deposit forward", async (t) => {
  const { listing, house, payer, seller, config, amounts } = auctionWorld(t);
  const { relist } = await import("../src/scripts/features/auctioneer/settlement.js");
  Object.assign(listing, { expiryDate: 1, duration: "1hours", depositPrice: "2 gp" });
  config.auctionDeposit = "";
  assert.equal(await relist(house, payer, listing.uuid, false), true);
  const [expired, free] = seller.flags.auctions;
  assert.equal(expired.depositPrice, "2 gp");
  assert.equal(expired.claimed, true);
  assert.equal(free.depositPrice, false);
  assert.deepEqual(amounts, []);
  const paid = { ...listing, uuid: "paid-Actor.house-seller", id: "paid" };
  seller.flags.auctions.push(paid);
  config.auctionDeposit = "2";
  assert.equal(await relist(house, payer, paid.uuid, "1 gp"), false);
  assert.deepEqual(
    await Promise.all([relist(house, payer, paid.uuid, "2 gp"), relist(house, payer, paid.uuid, "2 gp")]),
    [true, false],
  );
  assert.deepEqual(amounts, [-2]);
  assert.equal(seller.flags.auctions.length, 4);
  assert.equal(seller.flags.auctions.at(-1).depositPrice, "2 gp");
  assert.equal(seller.flags.pendingAuction, null);
});

test("a failed relist debit keeps the original lot available for collection", async (t) => {
  const { listing, house, payer, seller, api, current } = auctionWorld(t);
  const { relist, unsold } = await import("../src/scripts/features/auctioneer/settlement.js");
  Object.assign(listing, { expiryDate: 1, duration: "1hours", depositPrice: "2 gp" });
  api.removeCurrencies = async () => false;
  assert.equal(await relist(house, payer, listing.uuid, "2 gp"), false);
  assert.equal(unsold(current()), true);
  assert.equal(seller.flags.pendingAuction, null);
  assert.equal(seller.flags.auctions.length, 1);
});

test("posting rejects fractional lot counts even when their product is a whole quantity", async () => {
  const { listingQuantity } = await import("../src/scripts/features/auctioneer/lib.js");
  assert.equal(listingQuantity(1.5, 2, 4), 0);
  assert.equal(listingQuantity(2, 1.5, 4), 0);
  assert.equal(listingQuantity(-2, -2, 4), 0);
  assert.equal(listingQuantity(3, 2, 5), 0);
  assert.equal(listingQuantity(3, 2, 6), 6);
});

test("calendar seconds and real milliseconds give the same duration label", (t) => {
  const { house, config } = auctionWorld(t);
  const expected = dateNumberToRelativeString(house, Date.now() + 86400000);
  config.timeType = "simpleCalendar";
  globalThis.window.SimpleCalendar = { api: { timestamp: () => 5000 } };
  assert.deepEqual(dateNumberToRelativeString(house, 5000 + 86400), expected);
  globalThis.window.SimpleCalendar.api.getTimeConfiguration = () => ({
    hoursInDay: 10,
    minutesInHour: 60,
    secondsInMinute: 60,
  });
  assert.equal(dateNumberToRelativeString(house, 5000 + 72000).label, "2 days");
});

test("three bids and a buyout only debit the outstanding balance", async (t) => {
  const { house, payer, listing, bidder, amounts, api, current } = auctionWorld(t);
  const { placeOffer } = await import("../src/scripts/features/auctioneer/offers.js");
  const offer = (price) => placeOffer(house, payer, bidder, listing.uuid, price);
  assert.equal(await offer("65 gp"), true);
  const original = api.getPaymentData;
  api.getPaymentData = (price, { target }) => ({ ...original(price), canBuy: !target || parseFloat(price) <= 15 });
  assert.equal(await offer("70 gp"), true);
  assert.equal(await offer("75 gp"), true);
  assert.equal(await offer(null), true);
  assert.deepEqual(amounts, [-65, -5, -5, -15]);
  assert.equal(current().won.price, "90 gp");
  assert.equal(await offer(null), "Changed");
  assert.equal(bidder.flags.pendingAuction, null);
});

test("expired, refused and overlapping offers cannot change the balance twice", async (t) => {
  const { house, payer, listing, bidder, buyer, amounts, api } = auctionWorld(t);
  const { placeOffer } = await import("../src/scripts/features/auctioneer/offers.js");
  const offer = (user, price) => placeOffer(house, payer, user, listing.uuid, price);
  listing.expiryDate = 1;
  assert.equal(await offer(bidder, "60 gp"), "Changed");
  assert.equal(await offer(bidder, null), "Changed");
  listing.expiryDate = Date.now() + 60000;
  const debit = api.removeCurrencies;
  api.removeCurrencies = async () => false;
  assert.equal(await offer(bidder, "60 gp"), "Funds");
  assert.equal(bidder.flags.bids, undefined);
  api.removeCurrencies = debit;
  assert.deepEqual(await Promise.all([offer(bidder, null), offer(buyer, null)]), [true, "Changed"]);
  assert.deepEqual(amounts, [-90]);
});

test("other buyouts, cancelled auctions and unmet reserves refund the last escrow once", async (t) => {
  const { listing, bidder, buyer, house, payer, amounts, api } = auctionWorld(t);
  const { refundBids } = await import("../src/scripts/features/auctioneer/settlement.js");
  globalThis.game.user = bidder;
  const rows = ["sale", "cancel", "reserve", "live"].map((id) => ({
    ...listing,
    id,
    uuid: id + "-Actor.house-seller",
  }));
  rows[1].cancelled = true;
  rows[2].expiryDate = 1;
  rows[2].reservePrice = "70 gp";
  globalThis.game.users[0].flags.auctions = rows;
  buyer.flags.buyouts = [{ id: "sale", auctionUuid: rows[0].uuid, userId: buyer.id, price: "90 gp" }];
  bidder.flags.bids = rows.flatMap((row, i) => [
    { id: "old" + i, auctionUuid: row.uuid, userId: bidder.id, price: "30 gp", toMigrate: true },
    { id: "b" + i, auctionUuid: row.uuid, userId: bidder.id, price: "60 gp" },
  ]);
  const credit = api.addCurrencies;
  api.addCurrencies = async () => false;
  assert.equal(await refundBids(house, payer, rows), false);
  assert.equal(bidder.flags.bids[1].claimed, undefined);
  api.addCurrencies = credit;
  await Promise.all([refundBids(house, payer, [rows[0]]), refundBids(house, payer, rows)]);
  await refundBids(house, payer, rows);
  assert.deepEqual(amounts, [60, 120]);
  assert.equal(bidder.flags.bids.at(-1).claimed, undefined);
});

test("commission follows the winning price, deposits are retained once on failed auctions", async (t) => {
  const { listing, bidder, seller, house, payer, amounts, current, config } = auctionWorld(t);
  const { collectSales } = await import("../src/scripts/features/auctioneer/settlement.js");
  listing.expiryDate = 1;
  listing.depositPrice = "2 gp";
  bidder.flags.bids = [{ id: "b", auctionUuid: listing.uuid, userId: bidder.id, price: "60 gp" }];
  const snapshot = current();
  await collectSales(house, payer, [snapshot]);
  await collectSales(house, payer, [snapshot]);
  assert.deepEqual(amounts, [59]);
  config.auctionFee = 10;
  seller.flags.auctions.push({
    ...listing,
    uuid: "second-Actor.house-seller",
    id: "second",
    claimed: true,
    toMigrate: true,
  });
  const result = getAuctionMigrationData(house);
  assert.equal(result.recipientCurrencies, "5 gp");
  house.getFlag = (_scope, key) => result.actorUpdates["flags." + MODULE_ID + "." + key];
  assert.equal(getAuctionMigrationData(house).recipientCurrencies, "");
});

test("vault purchase rejects refused payments, refunds failed creation and serializes the last slot", async (t) => {
  const { seller: gm, bidder: user, api, amounts, payer } = auctionWorld(t);
  const bank = {
    documentName: "Actor",
    id: "bank",
    uuid: "Actor.bank",
    getFlag: () => ({ type: "banker-qol", enabled: true, maxVaults: 1, vaultCostFormula: "10" }),
  };
  user.viewedScene = "scene";
  user.uuid = "User.bidder";
  globalThis.game.actors = [];
  globalThis.CONFIG = { queries: {} };
  globalThis.fromUuid = async (key) => [bank, payer].find((a) => a.uuid === key);
  globalThis.Roll = class {
    static replaceFormulaData() {
      return "10";
    }
    evaluateSync() {
      return { total: 10 };
    }
  };
  globalThis.foundry.utils.duplicate = structuredClone;
  t.after(() => {
    for (const key of ["CONFIG", "fromUuid", "Roll"]) delete globalThis[key];
  });
  api.CURRENCIES = [{ primary: true, abbreviation: "{#} gp" }];
  BankerSocket.initialize();
  t.mock.method(BankerSocket.BINDINGS, BankerSocket.HANDLERS.GET_VAULT_FOLDER, async () => "folder");
  const request = (name) =>
    globalThis.CONFIG.queries[MODULE_ID + ".bankers.purchase"](
      { bankerActorUuid: bank.uuid, actorUuid: payer.uuid, name, quote: "10 gp" },
      { user: user.id },
    );
  const debit = api.removeCurrencies;
  api.removeCurrencies = async () => false;
  let creates = 0;
  api.createItemPile = async () => {
    creates++;
    return false;
  };
  assert.equal(await request("unpaid"), false);
  assert.equal(creates, 0);
  api.removeCurrencies = debit;
  assert.equal(await request("failed"), false);
  assert.deepEqual(amounts, [-10, 10]);
  api.createItemPile = async (options) => {
    assert.equal(options.itemPileFlags.vaultAccess[0].uuid, user.uuid);
    const link = options.actorOverrides["flags." + MODULE_ID + ".bankVault"];
    assert.equal(link.vaultUserId, user.id);
    globalThis.game.actors.push({ name: options.actor, flags: { [MODULE_ID]: { bankVault: link } } });
    return { actorUuid: "Actor.new" };
  };
  payer.testUserPermission = () => false;
  assert.equal(await request("not owned"), false);
  payer.testUserPermission = () => true;
  assert.deepEqual(await Promise.all([request("first"), request("second")]), [{ uuid: "Actor.new" }, false]);
  assert.deepEqual(amounts, [-10, 10, -10]);
  assert.equal(globalThis.game.actors.length, 1);
  assert.equal(globalThis.game.user, gm);
  assert.equal(user.flags.pendingVault, null);
});

test("a refused house payout survives archiving and is paid exactly once on retry", async (t) => {
  const { listing, house, config, amounts, api, payer, seller } = auctionWorld(t);
  const { migrateData } = await import("../src/scripts/features/auctioneer/lib.js");
  Object.assign(listing, { expiryDate: 1, claimed: true, toMigrate: true, depositPrice: "2 gp" });
  config.owner = { uuid: payer.uuid };
  house.id = "house";
  const flags = {};
  house.getFlag = (scope, key) => (scope === "item-piles" ? config : flags[key]);
  house.update = async (changes) => {
    for (const [path, value] of Object.entries(changes))
      if (path.startsWith("flags.")) flags[path.split(".").at(-1)] = value;
    return house;
  };
  globalThis.game.actors = [house];
  globalThis.User = { updateDocuments: async (updates) => Promise.all(updates.map((update) => seller.update(update))) };
  t.after(() => delete globalThis.User);
  const credit = api.addCurrencies;
  api.addCurrencies = async () => false;
  await migrateData();
  assert.equal(flags.auctions.length, 1);
  assert.equal(seller.flags.auctions.length, 0);
  assert.equal(flags.pendingFees.amount, "2 gp");
  api.addCurrencies = async (recipient, value) => {
    assert.equal(recipient, payer);
    return credit(recipient, value);
  };
  await migrateData();
  await migrateData();
  assert.deepEqual(amounts, [2]);
  assert.equal(flags.pendingFees, null);
});

test("unconfirmed payment retains the receipt and blocks another debit", async (t) => {
  const { house, payer, listing, bidder, api } = auctionWorld(t);
  const { placeOffer } = await import("../src/scripts/features/auctioneer/offers.js");
  let calls = 0;
  api.removeCurrencies = async () => {
    calls++;
    throw Error("Lost response");
  };
  const offer = () => placeOffer(house, payer, bidder, listing.uuid, "50 gp");
  await assert.rejects(offer, /Lost response/);
  assert.equal(bidder.flags.pendingAuction.cost, "50 gp");
  assert.equal(bidder.flags.pendingAuction.uuid, listing.uuid);
  await assert.rejects(offer, /Inspect/);
  assert.equal(calls, 1);
});

test("a lot expiring while reserving payment cannot debit a stale bid", async (t) => {
  const { house, payer, listing, bidder, amounts } = auctionWorld(t);
  const { placeOffer } = await import("../src/scripts/features/auctioneer/offers.js");
  const save = bidder.update.bind(bidder);
  bidder.update = (changes) => {
    listing.expiryDate = 1;
    return save(changes);
  };
  assert.equal(await placeOffer(house, payer, bidder, listing.uuid, "50 gp"), "Changed");
  assert.equal(bidder.flags.pendingAuction, null);
  assert.deepEqual(amounts, []);
});

test("GM-less payments use the Item Piles transaction and return the buyer's change", async (t) => {
  const { seller, payer, bidder, api } = auctionWorld(t);
  const { removeCurrencies, addCurrencies } = await import("../src/scripts/features/auctioneer/lib.js");
  globalThis.game.user = bidder;
  seller.active = false;
  globalThis.game.users.activeGM = null;
  payer.isOwner = true;
  const changes = [];
  api.getPaymentData = (_price, { target }) => ({
    canBuy: target === payer,
    finalPrices: [
      { quantity: 5, cost: 4 },
      { quantity: 0, cost: 1 },
    ],
    buyerChange: [{ quantity: 1 }],
  });
  api.getCurrenciesFromString = () => [{ quantity: 8 }];
  globalThis.game.itempiles.Transaction = class {
    constructor(actor) {
      assert.equal(actor, payer);
    }
    appendCurrencyChanges(rows, { remove = false } = {}) {
      for (const r of rows) changes.push((remove ? -1 : 1) * r.quantity);
    }
    prepare() {
      this.prepared = true;
    }
    commit() {
      return this.prepared;
    }
  };
  assert.equal(await removeCurrencies(payer, "4 GP 1 EP"), true);
  assert.equal(await addCurrencies(payer, "8 GP"), true);
  assert.deepEqual(changes, [-5, 1, 8]);
});

test("Item Piles must be active and provide the inventory API before QoL activates", (t) => {
  const prior = globalThis.game;
  const host = { active: false };
  globalThis.game = { modules: new Map([["item-piles", host]]) };
  t.after(() => {
    if (prior === undefined) delete globalThis.game;
    else globalThis.game = prior;
  });
  assert.throws(requireItemPiles, /must be enabled/);
  host.active = true;
  assert.throws(requireItemPiles, /inventory API/);
  globalThis.game.itempiles = { API: { isValidItemPile() {} } };
  assert.throws(requireItemPiles, /inventory API/);
  globalThis.game.itempiles.API.transferItems = () => {};
  assert.equal(requireItemPiles(), globalThis.game.itempiles);
});

test("QoL confiscation logs committed quantities without reclassifying other withdrawals", async (t) => {
  const history = [{ action: "withdrew", name: "Coin", qty: -1, date: Date.now() }];
  const banker = { name: "Bank", getFlag: () => ({ type: "banker-qol" }), sheet: { render() {} } };
  const owner = { id: "player", name: "Player" };
  const vault = {
    name: "Vault",
    flags: { item_piles_bankers: { bankerActorId: "bank", vaultUserId: owner.id } },
    getFlag: () => history,
    setFlag(scope, key, value) {
      assert.equal(scope, "item-piles");
      assert.equal(key, "log");
      this.log = value;
    },
  };
  const item = { name: "Coin" };
  let delta = false;
  const game = {
    user: { id: "gm", isGM: true },
    users: new Map([[owner.id, owner]]),
    actors: new Map([["bank", banker]]),
    itempiles: {
      API: {
        transferItems(from, to, items, options) {
          assert.equal(from, vault);
          assert.equal(to, banker);
          assert.deepEqual(items, [item]);
          assert.deepEqual(options, { skipVaultLogging: true });
          return delta;
        },
      },
    },
  };
  globalThis.game = game;
  globalThis.ui = { notifications: { warn() {} } };
  t.after(() => {
    delete globalThis.game;
    delete globalThis.ui;
  });
  const menu = [{ label: "Confiscate", icon: "fas fa-handcuffs" }];
  vaultItemRightClicked(item, menu, vault);
  assert.equal(menu.length, 1);
  await menu[0].onPress();
  assert.equal(vault.log, undefined);
  delta = [{ item, quantity: 3 }];
  await menu[0].onPress();
  assert.equal(vault.log[0].action, "confiscated");
  assert.equal(vault.log[0].qty, -3);
  assert.equal(vault.log[0].user, "gm");
  assert.deepEqual(vault.log.slice(1), history);
  assert.equal(history[0].action, "withdrew");
  banker.getFlag = () => ({ type: "banker" });
  const upstream = { ...menu[0] };
  const upstreamMenu = [upstream];
  vaultItemRightClicked(item, upstreamMenu, vault);
  assert.deepEqual(upstreamMenu, [upstream]);
});

test("new QoL vaults use a private bank link and old vaults remain discoverable", async (t) => {
  const bank = {
    documentName: "Actor",
    id: "bank",
    uuid: "Actor.bank",
    getFlag: () => ({ enabled: true, type: "banker-qol", maxVaults: 4, vaultCostFormula: "0" }),
  };
  const user = { id: "owner", uuid: "User.owner", viewedScene: "scene", isGM: true };
  const link = { bankerActorId: bank.id, vaultUserId: user.id };
  const legacy = { flags: { item_piles_bankers: Object.freeze({ ...link }) } };
  const linked = { flags: { [MODULE_ID]: { bankVault: { ...link } } } };
  const other = { flags: { ...legacy.flags, [MODULE_ID]: { bankVault: { ...link, vaultUserId: "other" } } } };
  let created;
  globalThis.game = {
    user,
    actors: [legacy, linked, other],
    itempiles: {
      API: {
        createItemPile(options) {
          created = options;
          return { actorUuid: "Actor.new" };
        },
      },
    },
  };
  globalThis.foundry = { utils: { duplicate: structuredClone } };
  globalThis.Roll = class {
    static replaceFormulaData() {
      return "0";
    }
    evaluateSync() {
      return { total: 0 };
    }
  };
  globalThis.game.users = Object.assign(new Map([[user.id, user]]), { activeGM: user });
  globalThis.CONFIG = { queries: {} };
  globalThis.fromUuid = async () => bank;
  BankerSocket.initialize();
  t.mock.method(BankerSocket.BINDINGS, BankerSocket.HANDLERS.GET_VAULT_FOLDER, async () => "folder");
  t.after(() => {
    for (const key of ["game", "foundry", "Roll", "CONFIG", "fromUuid"]) delete globalThis[key];
  });
  assert.deepEqual(getVaults({ bankerActor: bank, userId: user.id }), [legacy, linked]);
  assert.deepEqual(await createNewVault(bank, "New vault"), { uuid: "Actor.new" });
  assert.deepEqual(created.actorOverrides, {
    folder: "folder",
    img: "icons/svg/item-bag.svg",
    [`flags.${MODULE_ID}.bankVault`]: link,
  });
  assert.equal(created.itemPileFlags.type, "vault");
  assert.equal(created.itemPileFlags.vaultAccess[0].uuid, user.uuid);
});

test("bank folder queries match Actor folders by parent and serialize overlapping creations", async (t) => {
  const user = {
    id: "player",
    name: "Rin",
    toObject() {
      return { name: this.name };
    },
  };
  const gm = { id: "gm", isGM: true };
  const folders = [{ id: "unrelated", name: "Rin", type: "Actor", folder: null }];
  const bank = {
    documentName: "Actor",
    name: "Branch",
    getRollData: () => ({}),
    getFlag: () => ({ type: "banker-qol" }),
  };
  globalThis.game = { user: gm, users: Object.assign(new Map([[user.id, user]]), { activeGM: gm }), folders };
  globalThis.CONFIG = { queries: {} };
  globalThis.fromUuid = async () => bank;
  globalThis.Roll = {
    replaceFormulaData: (part, data) =>
      part.replace("@banker.name", data.banker.name).replace("@user.name", data.user.name),
  };
  globalThis.Folder = {
    async create(data) {
      await Promise.resolve();
      const folder = { ...data, id: String(folders.length) };
      folders.push(folder);
      return folder;
    },
  };
  t.after(() => {
    for (const key of ["game", "CONFIG", "fromUuid", "Roll", "Folder"]) delete globalThis[key];
  });
  BankerSocket.initialize();
  const query = globalThis.CONFIG.queries[`${MODULE_ID}.bankers.getVaultFolder`];
  const request = () => query({ bankerActorUuid: "Actor.bank" }, { user: user.id });
  assert.deepEqual(await Promise.all([request(), request()]), ["3", "3"]);
  assert.deepEqual(
    folders.slice(1).map(({ name, folder }) => [name, folder]),
    [
      ["Bank Vaults", undefined],
      ["Branch", "1"],
      ["Rin", "2"],
    ],
  );
  bank.getFlag = () => ({ type: "banker" });
  await assert.rejects(request, /this banker/);
});

test("QoL reads its own auction lists on a user who also uses standalone Auctioneer", (t) => {
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  t.after(() => {
    delete globalThis.foundry;
  });
  const user = {
    getFlag(scope, key) {
      assert.equal(scope, MODULE_ID);
      return [key];
    },
  };
  assert.deepEqual(getUserAuctions(user), ["auctions"]);
  assert.deepEqual(getUserBids(user), ["bids"]);
  assert.deepEqual(getUserBuyouts(user), ["buyouts"]);
});
