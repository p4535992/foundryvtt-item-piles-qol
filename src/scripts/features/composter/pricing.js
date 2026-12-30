import { MODULE_ID } from "../../constants.ts";
import { quantity } from "../common/documents.js";
import { contained } from "../common/vault-storage.js";
import { isGroupCarrier } from "../common/group-storage.js";
import { unidentified } from "../identification/index.js";

export function rateFor(station) {
  const value = station.getFlag("item-piles", "data")?.composterRate ?? 100;
  const rate = typeof value === "string" && value.trim() ? Number(value) : value;
  return Number.isInteger(rate) && rate >= 0 && rate <= 100 ? rate : undefined;
}

function eligible(item, actor) {
  const flags = item.flags?.["item-piles"]?.item;
  const sockets = item.flags?.["sc-simple-sockets"]?.sockets;
  const system = item.system;
  return (
    item.parent === actor &&
    actor.items.get(item.id) === item &&
    ![
      "class",
      "subclass",
      "spell",
      "feat",
      "race",
      "background",
      "species",
      "effect",
      "condition",
      "currency",
      "spellcastingEntry",
    ].includes(item.type) &&
    !item.flags?.[MODULE_ID]?.pending &&
    !(Array.isArray(sockets) && sockets.some((slot) => slot?.gem)) &&
    !isGroupCarrier(item) &&
    !contained(item) &&
    !unidentified(item) &&
    !flags?.hidden &&
    !flags?.vaultExpander &&
    !flags?.isService &&
    !flags?.notForSale &&
    !flags?.cantBeSoldToMerchants &&
    !(item.isEquipped ?? ["held", "worn"].includes(system.equipped?.carryType)) &&
    system.equipped !== true &&
    !system.attuned &&
    !system.invested &&
    !system.equipped?.invested &&
    !item.isCoinage
  );
}

// Item Piles already filters out the system's excluded item types and currency items.
export function inventory(actor) {
  const api = game.itempiles.API;
  return api
    .getActorItems(actor)
    .filter(
      (item) =>
        eligible(item, actor) &&
        !api.isCurrencyHolder?.(item) &&
        !api.isItemCurrency?.(item) &&
        Number.isSafeInteger(quantity(item)) &&
        quantity(item) > 0,
    );
}

export function unitPrice(actor, item) {
  const api = game.itempiles.API;
  const flags = item.flags?.["item-piles"]?.item;
  if (flags?.overheadCost?.length) return;
  const [price] = api.getPricesForItem(item, { seller: actor, quantity: 1 }) ?? [];
  if (!price) {
    // An empty offer can also mean a barter-only item. Never turn that into a free discard.
    if (flags?.disableNormalCost || flags?.prices?.length || flags?.sellPrices?.length) return;
    const raw = api.ITEM_PRICE_ATTRIBUTE && foundry.utils.getProperty(item, api.ITEM_PRICE_ATTRIBUTE);
    if (raw == null || raw === "" || raw === 0 || raw?.value === null) return 0;
    return;
  }
  if (price.prices?.some((part) => part.secondary)) return;
  if (price.free) return 0;
  if (!price.primary || !Number.isFinite(price.totalCost) || price.totalCost < 0) return;
  if (price.totalCost === 0) return 0;
  const path = api.QUANTITY_FOR_PRICE_ATTRIBUTE;
  const bundle = Number(path ? (foundry.utils.getProperty(item, path) ?? 1) : 1);
  if (!Number.isSafeInteger(bundle) || bundle < 1) return;
  return price.totalCost / bundle;
}

// Round only once on the selected stack, down to the smallest denomination the world supports.
export function quote(unit, amount, rate) {
  if (
    !Number.isFinite(unit) ||
    unit < 0 ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isInteger(rate) ||
    rate < 0 ||
    rate > 100
  )
    return;
  if (unit === 0) return { gross: "0", net: "0", value: 0, entries: [] };
  const api = game.itempiles.API;
  const rates = api.CURRENCIES.filter((c) => !c.secondary).map((c) => c.exchangeRate);
  const step = new Set(rates).size === 1 && rates[0] === 1 ? api.CURRENCY_DECIMAL_DIGITS || 1 : Math.min(...rates);
  if (!Number.isFinite(step) || step <= 0) return;
  function coins(percent) {
    const exact = (unit * amount * percent) / (100 * step);
    const ticks = Math.floor(exact + Math.min(1e-7, Number.EPSILON * exact * 4));
    if (!Number.isSafeInteger(ticks)) return;
    if (!ticks) return { value: 0, label: "0", entries: [] };
    const value = Number((ticks * step).toPrecision(15));
    let entries = api
      .getPaymentData(value)
      .finalPrices.filter((c) => !c.secondary && c.cost > 0)
      .map((c) => ({ ...c, quantity: c.cost }));
    // PF2e's item cost transformer expects a system.price object and can drop a numeric payment.
    // Scale one primary coin with Item Piles so item currencies retain their native document data.
    if (!entries.length) {
      const primary = api.CURRENCIES.find((c) => c.primary && !c.secondary);
      if (!primary?.abbreviation || !primary.exchangeRate) return;
      const payout = api.calculateCurrencies(primary.abbreviation.replace("{#}", "1"), value / primary.exchangeRate);
      entries = api
        .getCurrenciesFromString(payout)
        .filter((c) => !c.secondary && c.quantity > 0)
        .map((c) => ({ ...c, cost: c.quantity }));
    }
    const total = entries.reduce((sum, c) => sum + c.quantity * c.exchangeRate, 0);
    if (!entries.length || !Number.isFinite(total) || Math.abs(total - value) > step / 10000) return;
    return { value, label: api.getStringFromCurrencies(entries), entries };
  }
  const gross = coins(100);
  const payout = rate === 100 ? gross : coins(rate);
  if (!gross || !payout) return;
  return { gross: gross.label, net: payout.label, value: payout.value, entries: payout.entries };
}
