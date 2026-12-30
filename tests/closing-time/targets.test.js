import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { harness } from "./fixtures/calendar.js";
import { controller, decisionFor, reconnect } from "../../src/scripts/features/closing-time/runtime/access.js";
import {
  visibilityPatch,
  manualVisibility,
  reconcile,
} from "../../src/scripts/features/closing-time/runtime/effects.js";
import { enqueueSave } from "../../src/scripts/features/closing-time/runtime/gm.js";
import { resolve, scheduleOf } from "../../src/scripts/features/closing-time/targets/resolve.js";
import { registerGuards, guardRattle } from "../../src/scripts/features/closing-time/targets/guards.js";
import { serviceAllowed } from "../../src/scripts/features/common/service-access.js";
import { openDirectoryService } from "../../src/scripts/features/transfers/directory-service.js";
import { createNewVault } from "../../src/scripts/features/bankers/lib.js";
import BankerSocket from "../../src/scripts/features/bankers/sockets.js";

const { actor, clock, at, hooks, user, users, writes } = harness();
const { game, Hooks } = globalThis;
const host = {
  hooks: {
    PILE: { PRE_CLICK: "click", PRE_OPEN: "open" },
    ITEM: { PRE_TRADE: "buy", PRE_DROP: "drag", PRE_TRANSFER: "move" },
    CURRENCY: { PRE_TRANSFER: "pay" },
    PRE_RENDER_INTERFACE: "render",
  },
  API: { getActorFlagData: (a) => (a.actor ?? a).flags["item-piles"].data, isItemPileLootable: () => false },
};
game.itempiles = host;
const player = { id: "player", active: true, isGM: false };
users.set(player.id, player);
registerGuards(host);
const merchant = actor("merchant");
const box = actor("container");
const bank = actor("banker-qol");
const house = actor("auctioneer-qol");
const go = (d, h) => {
  clock.worldTime = at(d, h).instant;
  Hooks.call("updateWorldTime");
};

test("CT01 off does not subscribe or touch documents", () => {
  assert.equal(Hooks.call("buy", merchant, {}, box), true);
  assert.equal(hooks.get("updateWorldTime"), undefined);
  assert.equal(writes(), 0);
});
test("N01 N05 CT10 native guard for all services, published, token, retained client", async () => {
  await reconnect("foundry-native");
  assert.equal(controller.current.id, "foundry-native");
  for (const h of [9, 18, 8, 14]) {
    go(0, h);
    for (const doc of [
      merchant,
      box,
      bank,
      house,
      actor("banker"),
      actor("auctioneer"),
      actor("workbench-qol"),
      actor("enchanter-qol"),
      actor("quartermaster-qol"),
      actor("appraiser-qol"),
      actor("composter-qol"),
    ]) {
      for (const u of [user, player])
        assert.equal(decisionFor(doc, "visit", u).status, h >= 9 && h < 18 ? "open" : "closed");
      game.user = player;
      assert.equal(Hooks.call("render", { actor: doc }), h >= 9 && h < 18);
      game.user = user;
      if (doc === bank) assert.equal(Hooks.call("render", doc), true);
    }
    assert.equal(Hooks.call("buy", null, {}, merchant), h >= 9 && h < 18);
  }
  assert.equal(writes(), 0);
});
test("CT11 no sound, opening, deposits or withdrawals outside shifts", async () => {
  go(0, 19);
  let touched = 0;
  const flags = box.flags["item-piles"].data;
  flags.closed = true;
  host.API.openItemPile = host.API.rattleItemPile = () => touched++;
  for (const locked of [true, false]) {
    flags.locked = locked;
    await openDirectoryService(box, null);
    assert.equal(guardRattle(host.API.rattleItemPile, box), false);
  }
  for (const pair of [
    [null, box],
    [box, null],
  ]) {
    assert.equal(Hooks.call("move", pair[0], {}, pair[1]), false);
    assert.equal(Hooks.call("drag", ...pair), false);
  }
  go(1, 10);
  assert.equal(flags.closed, true);
  assert.equal(touched, 0);
});
test("CT12 linked vaults, legacy reference and creation veto before folder", async () => {
  go(0, 20);
  const single = actor("vault", "legacy");
  single.flags.item_piles_bankers = { vaultUserId: user.id, bankerActorId: bank.id };
  const other = actor("vault", "qol");
  other.flags["item-piles-qol"].bankVault = single.flags.item_piles_bankers;
  for (const doc of [single, other]) {
    assert.equal(Hooks.call("render", doc), false);
    assert.equal(Hooks.call("pay", null, {}, doc), false);
    assert.equal(Hooks.call("pay", doc, {}, null), false);
  }
  assert.equal(Hooks.call("render", actor("vault")), true);
  assert.equal(await createNewVault(bank, "demo"), false);
  await assert.rejects(
    BankerSocket.BINDINGS[BankerSocket.HANDLERS.GET_VAULT_FOLDER]({ bankerActorUuid: bank.uuid }, { user }),
  );
});
test("CT13 closed during confirmation blocks new operations, preserves completion", async () => {
  const log = [];
  async function submit(confirm, commit) {
    if (!serviceAllowed(house, "auctioneer-qol")) return;
    await confirm();
    if (!serviceAllowed(house, "auctioneer-qol")) return;
    log.push("debit");
    await commit();
    log.push("deliver");
  }
  for (const action of ["bid", "buyout", "claim", "list", "relist", "cancel"]) {
    go(0, 17);
    await submit(
      () => go(0, 18),
      () => log.push(action),
    );
  }
  assert.deepEqual(log, []);
  go(1, 14);
  await submit(
    () => {},
    () => go(1, 20),
  );
  assert.deepEqual(log, ["debit", "deliver"]);
});
test("CT14 shared linked, synthetic separation, same-family conversion", () => {
  go(0, 20);
  assert.equal(resolve({ actor: bank }).uuid, resolve(bank).uuid);
  const local = actor("banker-qol", "other");
  local.isToken = true;
  local.token = { uuid: "Scene.a.Token.b" };
  scheduleOf(local).enabled = false;
  assert.equal(decisionFor({ actor: local }).status, "unmanaged");
  assert.notEqual(resolve(local).uuid, resolve(bank).uuid);
  bank.flags["item-piles"].data.type = "banker";
  assert.equal(decisionFor(bank).status, "closed");
  assert.equal(serviceAllowed(bank, "banker-qol"), false);
  bank.flags["item-piles"].data.type = "merchant";
  assert.equal(decisionFor(bank).status, "unavailable");
});
test("CT15 CT17 only active GM, preserve manual visibility at reset", async () => {
  go(0, 19);
  scheduleOf(box).hideTokenWhenClosed = true;
  let changes = [];
  const scene = { tokens: new Map(), updateEmbeddedDocuments: (_type, updates) => changes.push(updates) };
  const token = { id: "id", actor: box, uuid: "Scene.s.Token.t", parent: scene, hidden: true, flags: {} };
  scene.tokens.set(token.id, token);
  assert.equal(visibilityPatch(token), undefined);
  token.hidden = false;
  for (const gm of [null, { id: "other", isGM: true }]) {
    users.activeGM = gm;
    await reconcile([token]);
    assert.equal(changes.length, 0);
    assert.equal(decisionFor(box).status, "closed");
  }
  users.activeGM = user;
  await reconcile([token]);
  const patch = changes[0][0];
  assert.equal(patch.hidden, true);
  token.hidden = true;
  const mark = patch["flags.item-piles-qol.closingTimeHidden"];
  token.flags["item-piles-qol"] = { closingTimeHidden: mark };
  go(1, 9);
  assert.equal(visibilityPatch(token).hidden, false);
  const manual = { hidden: false };
  manualVisibility(token, manual, {});
  mark.manual = manual["flags.item-piles-qol.closingTimeHidden.manual"];
  await reconnect("off");
  assert.equal(visibilityPatch(token).hidden, undefined);
  assert.equal(hooks.get("updateWorldTime").size, 0);
});
test("CT18 CT19 merchant manual, auto conflict, calendar identity and recovery", async () => {
  await reconnect("foundry-native");
  const data = merchant.flags["item-piles"].data;
  data.openTimes = { enabled: true, status: "auto" };
  assert.equal(decisionFor(merchant).reasonKey, "conflict");
  data.openTimes.status = "closed";
  assert.equal(decisionFor(merchant).status, "closed");
  delete data.openTimes;
  clock.calendar.name = "Next calendar";
  await reconnect();
  assert.equal(decisionFor(merchant).reasonKey, "remap");
  clock.calendar.name = "Islands";
  await reconnect();
  assert.equal(decisionFor(merchant).status, "open");
  assert.equal(writes(), 0);
});
test("CT15 CT20 actor revision serialized, unauthorized and cancelled edits write nothing, translation keys", async () => {
  const draft = structuredClone(scheduleOf(merchant));
  const request = { uuid: merchant.uuid, type: "merchant", data: draft };
  assert.equal(await enqueueSave(request, { user: player }), "denied");
  assert.equal(writes(), 0);
  const results = await Promise.all([enqueueSave(request, { user }), enqueueSave(request, { user })]);
  assert.deepEqual(results, [true, "revision"]);
  assert.equal(writes(), 1);
  const keys = (lang) =>
    Object.keys(
      JSON.parse(readFileSync(new URL("../../src/lang/" + lang + ".json", import.meta.url)))["item-piles-qol"]
        .ClosingTime,
    ).sort();
  assert.deepEqual(keys("it"), keys("en"));
  await reconnect("off");
});
