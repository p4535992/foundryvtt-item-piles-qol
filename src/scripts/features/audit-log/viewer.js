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
  const data = events.map((row) => ({ ...row, time: new Date(row.time).toISOString() }));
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

export function renderAudit(root, read = rows) {
  if (!game.user.isGM) return;
  root.replaceChildren();
  const bar = element(root, "div");
  bar.className = "flexrow";
  bar.style.gap = "6px";
  const search = element(bar, "input");
  search.type = "search";
  search.placeholder = text("search");
  search.setAttribute("aria-label", text("search"));
  const date = element(bar, "input");
  date.type = "date";
  date.title = text("time");
  const filters = ["user", "actor", "result", "source"].map((key) => {
    const select = element(bar, "select");
    select.setAttribute("aria-label", text(key));
    return { key, select };
  });
  const actions = element(root, "div");
  actions.className = "flexrow";
  actions.style.cssText = "gap:6px;margin:8px 0";
  const count = element(actions, "span");
  count.style.flex = "2";
  const viewport = element(root, "div");
  viewport.style.cssText = "height:52vh;overflow:auto";
  const table = element(viewport, "table");
  const head = element(element(table, "thead"), "tr");
  for (const key of columns) element(head, "th", text(key));
  const body = element(table, "tbody");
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
  for (const [format, mime] of Object.entries({ log: "text/plain", csv: "text/csv", json: "application/json" })) {
    button(format.toUpperCase(), () => {
      if (game.user.isGM)
        foundry.utils.saveDataToFile(
          serialize(filtered, format),
          mime,
          MODULE_ID + "-" + day(Date.now()) + "." + format,
        );
    });
  }
  function draw() {
    body.replaceChildren();
    viewport.scrollTop = 0;
    count.textContent = filtered.length
      ? first + 1 + "–" + Math.min(filtered.length, first + limit) + " / " + filtered.length
      : text("empty");
    prev.disabled = first <= 0;
    next.disabled = first + limit >= filtered.length;
    for (const row of filtered.slice(first, first + limit)) {
      const tr = element(body, "tr");
      for (const key of columns) {
        const value = key === "time" ? new Date(row.time).toLocaleString() : row[key];
        const cell = element(tr, "td", value ?? "");
        cell.style.cssText = "padding:4px;overflow-wrap:anywhere;min-width:60px";
      }
    }
  }
  function filter() {
    const query = search.value.trim().toLocaleLowerCase();
    filtered = all.filter(
      (row) =>
        (!date.value || date.value === day(row.time - new Date(row.time).getTimezoneOffset() * 60000)) &&
        filters.every(({ key, select }) => !select.value || row[key] === select.value) &&
        (!query || Object.values(row).join(" ").toLocaleLowerCase().includes(query)),
    );
    first = 0;
    draw();
  }
  function refresh() {
    all = read().sort((a, b) => b.time - a.time);
    for (const { key, select } of filters) {
      const current = select.value;
      select.replaceChildren();
      element(select, "option", text(key)).value = "";
      for (const value of [...new Set(all.map((row) => row[key]))].sort()) {
        element(select, "option", value).selected = value === current;
      }
    }
    filter();
  }
  bar.addEventListener("input", filter);
  refresh();
}
