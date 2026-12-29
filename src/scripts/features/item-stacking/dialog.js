import { translationKey } from "../../constants.ts";
import { enabled } from "../common/feature-settings.js";
import { origin } from "../common/item-identity.js";
import { count, variantDifferences, variantFields } from "./compatibility.js";
import { stackPrice } from "./price.js";

export const label = (key, values = {}) => game.i18n.format(translationKey("Stacking." + key), values);
function element(parent, tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}

function source(item) {
  const uuid = origin(item);
  const pack = uuid?.startsWith("Compendium.") && game.packs?.get(uuid.split(".").slice(1, 3).join("."));
  const text =
    pack?.visible || (pack && game.user.isGM) ? pack.title : label(uuid?.startsWith("Compendium.") ? "pack" : "world");
  return game.user.isGM && item.parent?.name ? text + " · " + item.parent.name : text;
}

function value(x) {
  if (x == null || x === "") return "—";
  if (typeof x !== "object") return String(x);
  if (x.value != null) {
    const text = [value(x.value), x.denomination ?? x.units ?? x.unit].filter((v) => v != null).join(" ");
    return x.per > 1 ? text + " / " + x.per : text;
  }
  return (
    Object.entries(x)
      .filter(([, n]) => typeof n === "number" && n !== 0)
      .map(([unit, n]) => n + " " + unit)
      .join(", ") || (Object.values(x).some((n) => n === 0) ? "0" : "—")
  );
}

function icon(parent, item) {
  const img = element(parent, "img");
  img.alt = "";
  img.src = item.img || "icons/svg/item-bag.svg";
}

function properties(fields) {
  return ["price", "weight", "rarity"]
    .filter((key) => fields[key] != null && fields[key] !== "")
    .map((key) => label(key) + " " + value(fields[key]))
    .join(" · ");
}

function card(parent, item, fields, amount, side, index, variant) {
  const block = element(parent, "label");
  const input = element(block, "input");
  input.type = "radio";
  input.name = "variant" + index;
  input.value = side;
  input.checked = variant === side;
  input.disabled = !variant;
  icon(block, item);
  const info = element(block, "div");
  element(info, "strong", label(side) + " · " + amount + " × " + item.name);
  element(info, "small", source(item));
  const stats = properties(fields);
  if (stats) element(info, "span", stats);
}

function comparison(section, item, other, differences) {
  if (!enabled("showItemDifferences")) return;
  const rows = differences.filter((diff) => diff.key !== "img" && diff.key !== "description");
  if (game.user.isGM && origin(item) !== origin(other)) {
    rows.push({ key: "uuid", incoming: origin(item), existing: origin(other) });
  }
  if (!rows.length) return;
  const details = element(section, "details");
  element(details, "summary", label("differences"));
  const table = element(details, "table");
  const header = element(table, "tr");
  for (const key of ["field", "incoming", "existing"]) element(header, "th", label(key));
  for (const diff of rows) {
    const row = element(table, "tr");
    element(row, "th", diff.key === "uuid" ? "UUID" : label(diff.key));
    if (diff.key === "uuid") row.className = "qol-stack-reference";
    for (const field of [diff.incoming, diff.existing]) element(row, "td", value(field));
  }
}

function showResult(panel, item, total, side, fields, notice) {
  panel.replaceChildren();
  icon(panel, item);
  const info = element(panel, "div");
  element(info, "strong", label("result", { name: item.name, total }));
  element(info, "span", [label("kept", { side: label(side) }), properties(fields)].filter(Boolean).join(" · "));
  if (notice) element(info, "small", label(notice));
  element(info, "small", label("automatic"));
}

function row(parent, line, index, single) {
  const group = element(parent, "fieldset");
  element(group, "legend", line.item.name);
  let select;
  if (!single) {
    const field = element(group, "label", label("action"));
    field.className = "qol-stack-action";
    select = element(field, "select");
    element(select, "option", label("separate")).value = "";
    for (const [i, match] of line.matches.entries()) {
      const { other, reason, amount } = match;
      const title = [
        label("stack") + " " + (i + 1),
        (amount ?? count(other)) + " × " + other.name,
        source(other),
        reason && label(reason),
      ].filter(Boolean);
      const option = element(select, "option", title.join(" · "));
      option.value = String(i);
      option.disabled = !!reason;
    }
  }
  const section = element(group, "section");
  const incoming = variantFields(line.item);
  const choice = () => (single ? 0 : select.value === "" ? null : Number(select.value));
  const variant = () => section.querySelector("input:checked")?.value;
  let cached;
  function refresh(totals) {
    const id = choice();
    if (id === null) {
      section.replaceChildren();
      cached = undefined;
      return;
    }
    const match = line.matches[id];
    const previous = totals.get(match.other);
    const other = previous?.item ?? match.other;
    const existing = previous?.quantity ?? match.amount ?? count(match.other);
    // Keep focus on the active radio. Rebuild a later row only when its input stack changes.
    if (cached?.match !== match || cached.previous !== previous) {
      const current = previous?.fields ?? variantFields(other);
      const side = cached?.match === match ? variant() : "incoming";
      section.replaceChildren();
      const cards = element(section, "div");
      cards.className = "qol-stack-cards";
      card(cards, line.item, incoming, line.amount, "incoming", index, match.reason ? null : side);
      card(cards, other, current, existing, "existing", index, match.reason ? null : side);
      const panel = element(section, "div");
      panel.className = match.reason ? "qol-stack-warning" : "qol-stack-result";
      panel.setAttribute("role", "status");
      if (match.reason) panel.textContent = label(match.reason);
      comparison(section, line.item, other, previous ? variantDifferences(incoming, current) : match.differences);
      cached = { match, previous, current, panel };
    }
    if (match.reason) return;
    const side = variant();
    if (cached.side !== side) {
      const item = side === "existing" ? other : line.item;
      const { price, notice } = stackPrice(incoming.price, cached.current.price);
      const fields = { ...cached.current };
      if (side === "incoming") {
        for (const [key, field] of Object.entries(incoming)) if (field !== undefined) fields[key] = field;
      }
      fields.price = price;
      const quantity = line.amount + existing;
      showResult(cached.panel, item, quantity, side, fields, notice);
      cached.side = side;
      cached.result = { item, quantity, fields };
    }
    totals.set(match.other, cached.result);
  }
  return { refresh, read: () => (choice() === null ? null : { index: choice(), variant: variant() }) };
}

/** Resolve indexes against the reviewed documents. No item or flag values come from the form. */
export async function chooseStacks(target, conflicts) {
  const block = document.createElement("div");
  block.className = "qol-stack-review";
  element(block, "p", label("intro", { name: target.name }));
  const single = conflicts.length === 1 && conflicts[0].matches.length === 1;
  const rows = conflicts.map((line, i) => row(block, line, i, single));
  const refresh = () => {
    const totals = new Map();
    for (const row of rows) row.refresh(totals);
  };
  block.addEventListener("change", refresh);
  refresh();
  const buttons = [{ action: "cancel", label: label("cancel"), callback: () => null }];
  const apply = () => rows.map((row) => row.read());
  if (single) {
    buttons.push({ action: "separate", label: label("separate"), default: true, callback: () => [null] });
    if (!conflicts[0].matches[0].reason) buttons.push({ action: "stack", label: label("stack"), callback: apply });
  } else buttons.push({ action: "apply", label: label("apply"), callback: apply });
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: label("title") },
    position: { width: 670 },
    modal: true,
    rejectClose: false,
    content: block.outerHTML,
    render: (_event, dialog) => dialog.element.querySelector(".dialog-content").replaceChildren(block),
    buttons,
  });
  return Array.isArray(result) ? result : null;
}
