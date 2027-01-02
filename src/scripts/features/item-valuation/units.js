/** Map a native denomination or weight unit to its value in the catalog's unit. */
export function rates(config, defaults, convert) {
  if (!config) return new Map(Object.entries(defaults));
  const result = new Map();
  for (const [unit, definition] of Object.entries(config)) {
    if (!Number.isFinite(definition?.conversion) || definition.conversion <= 0) continue;
    const rate = convert(definition);
    if (Number.isFinite(rate) && rate > 0) result.set(unit, rate);
  }
  return result;
}

// Remove floating-point noise around whole multiples of a native field's step.
function exact(value, step) {
  const ticks = value / step;
  const count = Math.round(ticks);
  if (!Number.isSafeInteger(count) || count < 1 || Math.abs(ticks - count) > Number.EPSILON * ticks * 4) return;
  return count / (1 / step);
}

/** Preserve the total. Never round a price to fit a denomination. */
function price(amount, settings, current, requested) {
  const { rates, preferred, step, world } = settings;
  if (!requested && rates.has(world)) {
    const converted = amount / rates.get(world);
    const value = step ? exact(converted, step) : converted;
    if (value > 0 && Number.isFinite(value)) return { value, denomination: world };
  }
  const coins = [...rates.keys()].sort((a, b) => rates.get(b) - rates.get(a));
  if (!requested) {
    for (const denomination of [current, preferred, ...coins]) {
      if (!rates.has(denomination)) continue;
      const value = exact(amount / rates.get(denomination), 1);
      if (value) return { value, denomination };
    }
  }
  const denomination = requested ?? coins.at(-1);
  if (!denomination) return;
  const converted = amount / rates.get(denomination);
  const value = step ? exact(converted, step) : converted;
  if (value > 0 && Number.isFinite(value)) return { value, denomination };
  if (requested) throw new Error("Price exceeds native precision for " + requested);
}

function weight(amount, settings, current, requested) {
  const { rates, preferred, step, smaller } = settings;
  const unit = requested ?? (rates.has(settings.world) ? settings.world : (current ?? preferred));
  if (!rates.has(unit)) return;
  const converted = amount / rates.get(unit);
  if (!Number.isFinite(converted) || converted <= 0) return;
  if (!step) return { value: converted, unit };
  const value = exact(converted, step);
  if (value) return { value, unit };

  // Prefer an exact smaller unit to rounding a light item to zero.
  if (!requested && rates.has(smaller?.[unit])) {
    const subunit = smaller[unit];
    const precise = exact(amount / rates.get(subunit), step);
    if (precise) return { value: precise, unit: subunit };
  }
  const rounded = Math.round(converted / step) / (1 / step);
  if (rounded > 0) return { value: rounded, unit };
  if (requested) throw new Error("Weight exceeds native precision for " + unit);
}

export function nativeAmount(key, amount, settings, current, requested) {
  if (!(amount > 0)) return;
  return key === "price" ? price(amount, settings, current, requested) : weight(amount, settings, current, requested);
}
