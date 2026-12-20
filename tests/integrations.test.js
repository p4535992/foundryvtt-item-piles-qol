import assert from "node:assert/strict";
import test from "node:test";
import { requireItemPiles } from "../src/scripts/integrations/index.ts";
import { createNewVault, getVaults, vaultItemRightClicked } from "../src/scripts/features/bankers/lib.js";
import BankerSocket from "../src/scripts/features/bankers/sockets.js";
import {
  formatAuctionPrice,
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
  const bank = { id: "bank", uuid: "Actor.bank", getFlag: () => ({ maxVaults: 4, vaultCostFormula: "0" }) };
  const user = { id: "owner", uuid: "User.owner", viewedScene: "scene" };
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
  t.mock.method(BankerSocket.FUNCTIONS, "GET_VAULT_FOLDER", async () => "folder");
  t.after(() => {
    for (const key of ["game", "foundry", "Roll"]) delete globalThis[key];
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
