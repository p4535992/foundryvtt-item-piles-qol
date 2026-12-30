import { MODULE_ID } from "../../constants.ts";
import { day } from "./events.js";
import { rows } from "./journal.js";
import { text } from "./settings.js";

const columns = [
  "time",
  "user",
  "actor",
  "action",
  "item",
  "quantity",
  "value",
  "station",
  "provider",
  "result",
  "source",
];
const csvCell = (value) => {
  const data = String(value ?? "");
  const prefix = typeof value === "string" && /^\s*[=+@-]/.test(data) ? "'" : "";
  return '"' + prefix + data.replaceAll('"', '""') + '"';
};

export function serialize(events, format) {
  const data = events.map((row) => ({ ...row, time: row.calendarTime ?? new Date(row.time).toISOString() }));
  if (format === "json") return JSON.stringify(data, null, 2);
  if (format === "log") return data.map((row) => MODULE_ID + "|" + JSON.stringify(row)).join("\n");
  const fields = [...columns, "id", "stationUuid", "actorUuid", "itemUuid", "userId", "interaction"];
  return [fields.join(","), ...data.map((row) => fields.map((k) => csvCell(row[k])).join(","))].join("\r\n");
}

function element(parent, tag, label = "") {
  const node = document.createElement(tag);
  node.textContent = label;
  parent.append(node);
  return node;
}

function actionLabel(key) {
  const name = "actionNames." + key;
  return game.i18n.has?.(MODULE_ID + ".Audit." + name) ? text(name) : key;
}

export function renderAudit(root, read = rows, { history = "" } = {}) {
  if (!game.user.isGM) return;
  root.replaceChildren();
  const bar = element(root, "div");
  root.classList.add("qol-activity");
  bar.className = "activity-filters";
  const search = element(bar, "input");
  search.type = "search";
  search.placeholder = text("search");
  search.setAttribute("aria-label", text("search"));
  function dateInput(key) {
    const label = element(bar, "label", text(key));
    const input = element(label, "input");
    input.type = "date";
    return input;
  }
  const start = dateInput("from"),
    end = dateInput("to");
  const clear = element(bar, "button", text("reset"));
  clear.type = "button";
  const bank = history === "banker-qol";
  const fields = history
    ? ["user", "actor", "action", ...(bank ? ["station"] : [])]
    : ["user", "actor", "action", "result", "source"];
  const heading = (key) => text(bank && key === "station" ? "vault" : key);
  const filters = fields.map((key) => {
    const select = element(bar, "select");
    select.setAttribute("aria-label", heading(key));
    return { key, select };
  });
  clear.addEventListener("click", () => {
    search.value = start.value = end.value = "";
    for (const { select } of filters) select.value = "";
    filter();
  });
  const actions = element(root, "div");
  actions.className = "flexrow";
  actions.style.cssText = "gap:6px;margin:8px 0";
  const count = element(actions, "span");
  count.style.flex = "2";
  const viewport = element(root, "div");
  viewport.style.cssText = "height:min(52vh,22rem);overflow:auto";
  const table = element(viewport, "table");
  const head = element(element(table, "thead"), "tr");
  const visibleColumns = history
    ? [
        "time",
        ...(bank ? ["station"] : []),
        "user",
        "actor",
        "action",
        "item",
        "quantity",
        ...(bank || history === "vault" ? [] : ["value"]),
      ]
    : columns;
  for (const key of visibleColumns) element(head, "th", heading(key));
  const body = element(table, "tbody");
  const vaultLabels = new Map();
  const searchText = new WeakMap();
  let all = [],
    filtered = [],
    first = 0;
  const limit = 100;
  function button(label, callback) {
    const button = element(actions, "button", label);
    button.type = "button";
    button.addEventListener("click", callback);
    return button;
  }
  const prev = button(text("previous"), () => {
    first -= limit;
    draw();
  });
  const next = button(text("next"), () => {
    first += limit;
    draw();
  });
  button(text("refresh"), refresh);
  const exports = [];
  for (const [format, mime] of Object.entries({ log: "text/plain", csv: "text/csv", json: "application/json" })) {
    exports.push(
      button(format.toUpperCase(), () => {
        if (history) refresh();
        if (game.user.isGM && filtered.length)
          foundry.utils.saveDataToFile(
            serialize(filtered, format),
            mime,
            MODULE_ID + (history ? "-" + history : "") + "-" + day(Date.now()) + "." + format,
          );
      }),
    );
  }
  function draw() {
    body.replaceChildren();
    viewport.scrollTop = 0;
    count.textContent = filtered.length
      ? first + 1 + "–" + Math.min(filtered.length, first + limit) + " / " + filtered.length
      : text("empty");
    prev.disabled = first <= 0;
    next.disabled = first + limit >= filtered.length;
    for (const button of exports) button.disabled = !filtered.length;
    for (const row of filtered.slice(first, first + limit)) {
      const tr = element(body, "tr");
      for (const key of visibleColumns) {
        const value =
          key === "time"
            ? (row.calendarTime ?? new Date(row.time).toLocaleString())
            : key === "action"
              ? actionLabel(row.action)
              : row[key];
        const cell = element(tr, "td", value ?? "");
        if (bank && key === "station") {
          cell.textContent = vaultLabels.get(row.stationUuid) ?? row.station;
          cell.title = row.stationUuid;
        }
        if (key === "action") cell.dataset.actionName = row.action;
        if (key === "quantity") cell.className = "activity-quantity";
      }
    }
  }
  function filter() {
    const parts = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const from = start.value,
      to = end.value;
    const selected = filters
      .map(({ key, select }) => [key === "station" ? "stationUuid" : key, select.value])
      .filter(([, value]) => value);
    filtered = all.filter((row) => {
      if (selected.some(([key, value]) => row[key] !== value)) return false;
      if (!row.calendarTime && (from || to)) {
        const date = day(row.time - new Date(row.time).getTimezoneOffset() * 60000);
        if ((from && date < from) || (to && date > to)) return false;
      }
      if (!parts.length) return true;
      let words = searchText.get(row);
      if (words === undefined) {
        words = [...Object.values(row), actionLabel(row.action)].join(" ").toLocaleLowerCase();
        searchText.set(row, words);
      }
      return parts.every((part) => words.includes(part));
    });
    first = 0;
    draw();
  }
  function refresh() {
    all = read()
      .filter((row) => Number.isFinite(row?.time) && (row.calendarTime || Math.abs(row.time) < 8640000000000000))
      .sort((a, b) => b.time - a.time);
    const calendar = all.some((row) => row.calendarTime);
    vaultLabels.clear();
    start.parentElement.hidden = end.parentElement.hidden = calendar;
    if (calendar) start.value = end.value = "";
    for (const { key, select } of filters) {
      const current = select.value;
      const currentLabel = select.selectedOptions[0]?.textContent;
      select.replaceChildren();
      element(select, "option", heading(key)).value = "";
      const choices = new Map();
      for (const row of all) {
        const value = key === "station" ? row.stationUuid : row[key];
        if (value && !choices.has(value)) choices.set(value, key === "action" ? actionLabel(value) : row[key]);
      }
      const names = new Set();
      const duplicates = new Set();
      for (const name of choices.values()) {
        if (names.has(name)) duplicates.add(name);
        names.add(name);
      }
      for (const [value, name] of [...choices].sort((a, b) => a[1].localeCompare(b[1]))) {
        const label = duplicates.has(name) ? name + " · " + value : name;
        if (key === "station") vaultLabels.set(value, label);
        const option = element(select, "option", label);
        option.value = value;
        option.selected = value === current;
      }
      // A disappearing vault or user must not silently broaden a filtered export.
      if (current && !choices.has(current)) {
        const option = element(select, "option", currentLabel);
        option.value = current;
        option.selected = true;
      }
      select.hidden = !choices.size && !current;
    }
    filter();
  }
  bar.addEventListener("input", filter);
  refresh();
  return refresh;
}
