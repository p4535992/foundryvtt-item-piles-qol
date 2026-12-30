import { translationKey } from "../../../constants.ts";
import { nextChange } from "../core/evaluate.ts";
import { sameSelector } from "../core/rules.ts";

const text = (key, values) => game.i18n.format(translationKey("ClosingTime." + key), values ?? {});

function reasonFor(schedule, provider, events, decision) {
  switch (decision.reasonKey) {
    case "event": {
      const rule = schedule.rules.find((r) => r.id === decision.winningRuleId);
      const entry =
        provider.capabilities().visibility === "public" &&
        events?.catalog.find((c) => sameSelector(c.selector, rule.selector));
      return entry?.label ? text("publicEvent", { name: entry.label }) : text("specialEvent");
    }
    case "range":
    case "date":
      return text("specialHours");
    case "weekly":
      return text(decision.status === "open" ? "regularHours" : "outsideHours");
    case "defaultState":
      if (decision.status === "closed" && schedule.rules.some((r) => r.kind === "weekly" && r.effect === "open"))
        return text("outsideHours");
      if (decision.status === "closed" && schedule.rules.some((r) => r.kind === "event" && r.effect === "open"))
        return text("eventOnly");
      return;
    case "alwaysOpen":
      return text("alwaysOpen");
    case "forceOpen":
    case "forceClosed":
      return text("overrideHours");
  }
}

function describeChange(provider, now, entry) {
  if (!entry) return;
  const { clock, date } = entry.moment;
  const units = [clock.hour, clock.minute];
  if (clock.second) units.push(clock.second);
  const time = units.map((n) => String(n).padStart(2, "0")).join(":");
  const key = entry.decision.status === "open" ? "opens" : "closes";
  if (date.year === now.date.year && date.monthKey === now.date.monthKey && date.day === now.date.day)
    return text(key + "Today", { time });
  const month = provider.listMonths(date.year).find((m) => m.key === date.monthKey);
  if (!month) return;
  return text(key + "On", {
    date: [date.day, month.label, date.year !== now.date.year ? date.year : undefined]
      .filter((n) => n !== undefined)
      .join(" "),
    time,
  });
}

/** Only display public text and a verified boundary. A failed projection cannot change access. */
export function publicHours(schedule, provider, now, events, decision) {
  const details = {};
  try {
    details.reason = reasonFor(schedule, provider, events, decision);
    details.next = describeChange(provider, now, nextChange(schedule, provider, now, events));
  } catch {
    // The calendar may not support conversion beyond its last valid day.
  }
  return details;
}
