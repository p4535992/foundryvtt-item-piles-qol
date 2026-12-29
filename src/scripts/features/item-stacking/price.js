// Only write system price fields. Keep the denomination alongside the amount on systems like D&D 5e.
export function pricePath() {
  const { ITEM_PRICE_ATTRIBUTE: path, ITEM_QUANTITY_ATTRIBUTE: quantity } = game.itempiles.API;
  const field = !path || path === "system.price.value" ? "system.price" : path;
  if (!/^system(?:\.[\w-]+)+$/.test(field) || /(?:^|\.)(?:constructor|__proto__|prototype)(?:\.|$)/.test(field)) return;
  if (quantity === field || quantity?.startsWith(field + ".") || field.startsWith(quantity + ".")) return;
  return field;
}

export function readPrice(data) {
  return pricePath()
    ?.split(".")
    .reduce((object, key) => object?.[key], data);
}

function rate(unit) {
  if (typeof unit !== "string" || !unit) return NaN;
  const currencies = game.itempiles.API.CURRENCIES ?? [];
  const matches = currencies.filter((currency) => {
    const key = currency.data?.path?.split(".").at(-1) ?? currency.abbreviation?.replace("{#}", "").trim();
    return key?.toLowerCase() === unit.toLowerCase();
  });
  const exchange = matches.length === 1 && matches[0].exchangeRate;
  return Number.isFinite(exchange) && exchange > 0 ? exchange : NaN;
}

function amount(value) {
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) return Number(value);
  return Number.isFinite(value) && value >= 0 ? value : NaN;
}

const unit = (price) => price.denomination ?? price.units ?? price.unit;
const coins = (price) => price?.value && typeof price.value === "object" && !Array.isArray(price.value);
const missing = (price) => price == null || price === "";

function unitCost(price, convert) {
  const per = amount(price.per ?? 1);
  if (!Number.isSafeInteger(per) || per < 1) return NaN;
  if (coins(price)) {
    const entries = Object.entries(price.value);
    if (!entries.length) return NaN;
    return entries.reduce((sum, [key, count]) => sum + amount(count) * rate(key), 0) / per;
  }
  return (amount(price.value ?? price) * (convert ? rate(unit(price)) : 1)) / per;
}

/** Preview and commit use the same minimum, independently of which version wins. */
export function stackPrice(incoming, existing) {
  if (missing(incoming)) return { price: existing };
  if (missing(existing)) return { price: incoming };
  const convert = unit(incoming) !== unit(existing) || !!coins(incoming) !== !!coins(existing);
  const a = unitCost(incoming, convert);
  const b = unitCost(existing, convert);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { price: existing, notice: "unpriced" };
  if (a >= b) return { price: existing, notice: "lowest" };
  // Foundry merges nested objects. Clear old denominations and pack sizes absent from the cheaper price.
  let price = incoming;
  if (coins(incoming) && coins(existing)) {
    const zeros = Object.fromEntries(Object.keys(existing.value).map((key) => [key, 0]));
    price = { ...incoming, value: { ...zeros, ...incoming.value } };
  }
  if (existing.per != null && incoming.per == null && typeof price === "object") price = { ...price, per: 1 };
  return { price, notice: "lowest" };
}
