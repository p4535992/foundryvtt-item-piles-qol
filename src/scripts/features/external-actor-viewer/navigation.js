import { canInspect, isCharacter, translationKey } from "./host.js";
import { mobileProvider } from "./integrations/registry.js";

export const rootOf = (sheet) => (sheet.element?.nodeType === 1 ? sheet.element : sheet.element?.[0]);

function shown(element) {
  if (getComputedStyle(element).display === "contents" && element.firstElementChild)
    return shown(element.firstElementChild);
  return (
    element.clientWidth > 0 &&
    element.clientHeight > 0 &&
    getComputedStyle(element).visibility === "visible" &&
    !element.closest(
      '[hidden],[inert],[aria-hidden="true"],.editor,.editor-content,.journal-entry-content,.enriched-content,[contenteditable="true"]',
    )
  );
}

export function nativeTabs(root, provider, item = false) {
  const controls = [];
  const mobile = root.dataset.qolLayout === provider.id;
  const hasProfile = mobile && root.querySelector(provider.profile);
  if (hasProfile)
    controls.push({
      kind: "profile",
      key: "profile",
      label: game.i18n.localize(translationKey("MobileSheet.profile")),
      active: !root.classList.contains("qol-condensed"),
      /** Expand or collapse the summary for the current section. */
      select: () => {
        root.classList.toggle("qol-condensed");
        resetScroll(root, provider);
      },
    });
  const navs = new Set();
  for (const tab of root.querySelectorAll(item && provider.itemTabs ? provider.itemTabs : provider.tabs)) {
    if (
      !shown(tab) ||
      !tab.matches("a, button[type=button]") ||
      tab.matches('[href]:not([href="#"]):not([href=""])') ||
      (tab.dataset.action && tab.dataset.action !== "tab")
    )
      continue;
    const id = tab.dataset.tabId ?? tab.dataset.tab;
    if (!id) continue;
    navs.add(tab.parentElement);
    const group = Array.from(navs).indexOf(tab.parentElement);
    const key = "tab:" + group + ":" + id;
    if (controls.some((control) => control.key === key)) continue;
    const label =
      tab.getAttribute("aria-label") ||
      tab.title ||
      tab.innerText.trim() ||
      game.i18n.localize(tab.dataset.tooltip || id);
    controls.push({
      kind: "tab",
      key,
      group,
      label,
      active: tab.classList.contains("active") || tab.getAttribute("aria-selected") === "true",
      /** Activate the tab using the system's own click handler. */
      select: () => {
        tab.click();
        if (hasProfile && group === 0) root.classList.add("qol-condensed");
        if (mobile) resetScroll(root, provider);
      },
    });
  }
  return controls;
}

function resetScroll(root, provider) {
  for (const node of root.querySelectorAll(provider.scroll + ", .window-content")) node.scrollTop = 0;
}

// Only the visible name opens a summary. The server resolves the native toggle again on every tap.
function previewSummary(root, provider, row, doc) {
  const name = row.querySelector(provider.summaryName);
  if (!name || name.closest("[data-item-id]") !== row || !shown(name)) return;
  const toggle = provider.summaryToggle ? row.querySelector(provider.summaryToggle) : name;
  if (!toggle || toggle.matches(":disabled") || !shown(toggle)) return;
  const frame = root.getBoundingClientRect();
  const box = name.getBoundingClientRect();
  if (!name.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) return;
  const left = Math.max(box.left, frame.left),
    top = Math.max(box.top, frame.top);
  const width = Math.min(box.right, frame.right) - left,
    height = Math.min(box.bottom, frame.bottom) - top;
  if (width <= 0 || height <= 0) return;
  return {
    kind: "summary",
    key: "summary:" + doc.id,
    label: doc.name,
    bounds: [
      (left - frame.left) / frame.width,
      (top - frame.top) / frame.height,
      width / frame.width,
      height / frame.height,
    ],
    select: () => toggle.click(),
  };
}

// Read only controls present on this rendered sheet. Never accept caller-supplied DOM selectors or click positions.
export function sheetNavigation(actor, item) {
  if (!isCharacter(actor) || (item && (actor.items.get(item.id) !== item || !canInspect(item)))) return [];
  const provider = mobileProvider(game, actor);
  const sheet = (item ?? actor).sheet;
  const root = sheet && rootOf(sheet);
  if (!provider || !root?.isConnected || sheet.isVisible === false || !sheet.rendered) return [];
  const controls = nativeTabs(root, provider, !!item);
  if (item) {
    // The parent window can become inert while the native item sheet is in front.
    // Offer Back only after rechecking the embedded document and its visibility.
    controls.unshift({ kind: "back", key: "back", label: item.name, select: () => sheet.close({ submit: false }) });
  } else {
    const seen = new Set();
    const summaries = new Set();
    for (const element of root.querySelectorAll("[data-item-id]")) {
      const id = element.dataset.itemId;
      if (!shown(element) && !(element.firstElementChild && shown(element.firstElementChild))) continue;
      const doc = actor.items.get(id);
      if (!canInspect(doc)) continue;
      if (!seen.has(id)) {
        seen.add(id);
        controls.push({ kind: "item", key: "item:" + id, label: doc.name, select: () => doc });
      }
      if (!summaries.has(id) && root.classList.contains("qol-preview") && provider.summaryName) {
        const summary = previewSummary(root, provider, element, doc);
        if (summary) {
          summaries.add(id);
          controls.push(summary);
        }
      }
    }
  }
  const panes = root.querySelectorAll(provider.scroll + ", .window-content");
  const pane = Array.from(panes)
    .filter((p) => shown(p) && p.scrollHeight > p.clientHeight + 3 && /auto|scroll/.test(getComputedStyle(p).overflowY))
    .sort((a, b) => b.clientWidth - a.clientWidth)[0];
  if (pane)
    for (const step of [-1, 1]) {
      if (step < 0 ? pane.scrollTop < 1 : pane.scrollHeight - pane.scrollTop <= pane.clientHeight + 1) continue;
      controls.push({
        kind: "scroll",
        key: "scroll:" + step,
        label: step < 0 ? "↑" : "↓",
        /** Scroll the currently visible pane by one page with overlap. */
        select: () => {
          pane.scrollTop += step * pane.clientHeight * 0.8;
        },
      });
    }
  return controls;
}
