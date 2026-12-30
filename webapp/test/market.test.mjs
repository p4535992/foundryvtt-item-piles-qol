import test from "node:test";
import assert from "node:assert/strict";
import { market } from "../market.mjs";

function setup(t) {
  const settings = { enableTransfers: true, enableTradeDirectory: true };
  const actors = new Map();
  const sales = [];
  function actor(id, options = {}) {
    const doc = {
      id,
      name: id,
      items: new Map(),
      getFlag: (key, flag) =>
        key === "item-piles" && flag === "data" ? doc.pile : flag === "availableOnAllScenes" && doc.published,
      ...options,
    };
    actors.set(id, doc);
    return doc;
  }
  function item(parent, id, options = {}) {
    const doc = {
      id,
      name: id,
      type: "loot",
      count: 5,
      price: 8,
      parent,
      getFlag: (_key, flag) => (flag === "item" ? doc.rules : undefined),
      ...options,
    };
    parent.items.set(id, doc);
    return doc;
  }
  const shop = actor("shop", { published: true, pile: { type: "merchant", displayQuantity: "yes" } });
  const player = actor("hero", { isOwner: true });
  const goods = item(shop, "tea");
  const offer = item(player, "herbs");
  const api = {
    isValidItemPile: (a) => !!a.pile,
    isItemPileVault: (a) => a.pile?.type === "vault",
    getActorFlagData: (a) => a.pile,
    getActorItems: (a) => Array.from(a.items.values()),
    getActorCurrencies: () => [],
    ITEM_QUANTITY_ATTRIBUTE: "count",
    getItemQuantity: (i) => i.count,
    getPricesForItem: (i, { quantity }) => [
      { priceString: i.price * quantity + "GC", baseCost: i.price, prices: [{}], maxQuantity: i.limit ?? 10 },
    ],
    tradeItems: (seller, buyer, [line]) => {
      sales.push([seller.id, buyer.id, line]);
      return { itemDeltas: [{ quantity: line.quantity, item: seller.items.get(line.item) }] };
    },
  };
  const game = {
    world: { id: "world" },
    user: { id: "player", role: 1, character: player },
    users: { activeGM: {} },
    ready: true,
    itempiles: { API: api },
    modules: new Map([["item-piles-qol", { api: { ready: true } }]]),
    actors: { get: (id) => actors.get(id), [Symbol.iterator]: () => actors.values() },
    settings: { get: (_module, k) => settings[k] },
    socket: { connected: true },
  };
  const hooks = { call: (_name, merchant) => !merchant.blocked };
  Object.assign(globalThis, {
    game,
    Hooks: hooks,
    foundry: { utils: { getProperty: (o, k) => o[k], hasProperty: (o, k) => k in o } },
  });
  t.after(() => {
    delete globalThis.game;
    delete globalThis.Hooks;
    delete globalThis.foundry;
  });
  function run(action = "catalog", selection = {}, expected) {
    return market({
      action,
      world: "world",
      user: "player",
      selection: { actor: "hero", shop: "shop", direction: "buy", item: "tea", quantity: 2, ...selection },
      expected,
    });
  }
  return { actor, item, shop, player, goods, offer, game, run, sales, settings };
}

test("the catalog excludes scene-only merchants, unauthorized inventories and hidden goods", async (t) => {
  const { actor, item, shop, run } = setup(t);
  actor("local", { pile: { type: "merchant" } });
  actor("bank", { published: true, pile: { type: "banker-qol" } });
  actor("token", { isToken: true, published: true, pile: { type: "merchant" } });
  actor("compendium", { pack: "npcs", published: true, pile: { type: "merchant" } });
  actor("other");
  actor("group", { isOwner: true, flags: { "beavers-party-stash": { stash: true } } });
  for (const [id, options] of Object.entries({
    hidden: { rules: { hidden: true } },
    reserved: { rules: { notForSale: true } },
    dnd: { system: { identified: false } },
    pf: { system: { identification: { status: "misidentified" } } },
    dh: { flags: { "dh-unidentified": { identified: false } } },
    service: { rules: { isService: true } },
    empty: { count: 0 },
  }))
    item(shop, id, options);
  const c = await run();
  assert.deepEqual(
    c.shops.map((a) => a.id),
    ["shop"],
  );
  assert.deepEqual(
    c.actors.map((a) => a.id),
    ["hero"],
  );
  assert.deepEqual(
    c.items.map((i) => i.id),
    ["tea"],
  );
  for (const invalid of [
    { shop: "bank" },
    { shop: "local" },
    { actor: "other" },
    { item: "hidden" },
    { item: "dnd" },
    { quantity: -1 },
  ])
    assert.equal((await run("quote", invalid)).error, "changed");
});

test("directory uses public biographies and only loads stock after selecting a destination", async (t) => {
  const { actor, shop, run } = setup(t);
  shop.img = "actor.webp";
  shop.pile.merchantImage = "profile.webp";
  shop.pile.description = "Hours @UUID[JournalEntry.private]{today} [[1d6]]{specials}";
  const vault = actor("vault", {
    published: true,
    isOwner: true,
    img: "vault.webp",
    pile: { type: "vault" },
    system: { details: { biography: { value: "private" } } },
  });
  for (const id of [undefined, "withdrawn"]) {
    const result = await run("catalog", { shop: id });
    assert.equal(result.shop, undefined);
    assert.deepEqual(result.items, []);
    assert.equal(result.canSell, false);
    assert.equal(result.shops[0].img, "profile.webp");
    assert.equal(result.shops[0].description, "Hours today specials");
    assert.equal(result.shops[1].img, vault.img);
    assert.equal(result.shops[1].description, undefined);
    assert.equal("stats" in result, false);
  }
});

test("sheet access requires a current owner, and inventory counts exclude unknown and hidden items", async (t) => {
  const { actor, player, item, run } = setup(t);
  actor("other");
  item(player, "tea");
  item(player, "mystery", { system: { identified: false } });
  item(player, "hidden", { rules: { hidden: true } });
  const data = await run();
  assert.deepEqual(
    data.contents.map((r) => r.id),
    ["herbs", "tea"],
  );
  assert.equal(data.items[0].carried, 5);
  assert.equal((await run("sheet")).ok, true);
  for (const id of ["other", "shop", "missing"]) assert.equal((await run("sheet", { actor: id })).error, "changed");
  player.isOwner = false;
  assert.equal((await run("sheet")).error, "changed");
});

test("published vaults require the selected actor's own view grant and never accept merchant operations", async (t) => {
  const { actor, player, item, run, game } = setup(t);
  player.uuid = "Actor.hero";
  actor("second", { isOwner: true, uuid: "Actor.second" });
  const vault = actor("vault", {
    published: true,
    pile: { type: "vault", restrictVaultAccess: true, vaultAccess: [{ uuid: player.uuid, view: true }] },
  });
  item(vault, "tea");
  item(vault, "secret", { rules: { hidden: true } });
  const result = await run("catalog", { shop: "vault" });
  assert.equal(result.shop, "vault");
  assert.deepEqual(
    result.items.map((row) => row.id),
    ["tea"],
  );
  assert.equal(result.canSell, false);
  for (const direction of ["buy", "sell"])
    assert.equal((await run("quote", { shop: "vault", direction })).error, "changed");
  assert.equal((await run("catalog", { actor: "second" })).shops.length, 1);
  vault.published = false;
  assert.equal((await run()).shops.length, 1);
  vault.published = true;
  const bank = actor("bank", { pile: { type: "banker-qol" }, blocked: true });
  vault.flags = { "item-piles-qol": { bankVault: { bankerActorId: "bank", vaultUserId: game.user.id } } };
  assert.equal((await run()).shops.length, 1);
  bank.blocked = false;
  assert.equal((await run()).shops.length, 2);
  vault.flags["item-piles-qol"].bankVault.vaultUserId = "other";
  assert.equal((await run()).shops.length, 1);
});

test("confirmation rechecks prices, publication, GM, hours, quantities, ownership and player role", async (t) => {
  const { goods, shop, game, run, sales, settings, player } = setup(t);
  const { fingerprint } = await run("quote");
  for (const [object, key, value] of [
    [goods, "count", 1],
    [goods, "price", 9],
    [goods, "limit", 0],
    [shop, "published", false],
    [shop, "blocked", true],
    [shop.pile, "openTimes", { status: "closed" }],
    [player, "isOwner", false],
    [settings, "enableTradeDirectory", false],
    [game.users, "activeGM", null],
    [game.user, "role", 4],
    [game.world, "id", "other"],
  ]) {
    const before = object[key];
    object[key] = value;
    assert.ok((await run("confirm", {}, fingerprint)).error, key);
    object[key] = before;
  }
  assert.equal(sales.length, 0);
  assert.ok((await run("confirm", {}, fingerprint)).ok);
  assert.deepEqual(sales, [["shop", "hero", { item: "tea", quantity: 2, paymentIndex: 0 }]]);
});

test("a sale reverses the actors and respects purchaseOnly, required properties and item flags", async (t) => {
  const { shop, offer, run, sales } = setup(t);
  const sell = { direction: "sell", item: "herbs" };
  shop.pile.purchaseOnly = true;
  assert.equal((await run("quote", sell)).error, "changed");
  shop.pile.purchaseOnly = false;
  shop.pile.requiredItemProperties = [{ path: "type", filters: "weapon" }];
  assert.equal((await run("quote", sell)).error, "changed");
  shop.pile.requiredItemProperties[0].filters = "loot, weapon";
  offer.rules = { cantBeSoldToMerchants: true };
  assert.equal((await run("quote", sell)).error, "changed");
  offer.rules = {};
  const { quote, fingerprint } = await run("quote", sell);
  assert.equal(quote.price, "16GC");
  assert.ok((await run("confirm", sell, fingerprint)).ok);
  assert.deepEqual(sales, [["hero", "shop", { item: "herbs", quantity: 2, paymentIndex: 0 }]]);
});

test("hidden counts and infinite goods respect Item Piles flags", async (t) => {
  const { shop, goods, run } = setup(t);
  shop.pile.displayQuantity = "alwaysno";
  const [row] = (await run()).items;
  assert.equal(row.stock, null);
  assert.equal(row.max, 10);
  assert.ok((await run("quote", { quantity: 6 })).error);
  shop.pile.infiniteQuantity = true;
  shop.pile.displayQuantity = "yes";
  assert.equal((await run()).items[0].stock, "∞");
  assert.ok((await run("quote", { quantity: 6 })).quote);
  goods.rules = { infiniteQuantity: "no" };
  assert.ok((await run("quote", { quantity: 6 })).error);
});
