import type { CraftOutcome } from "../../outcomes.ts";

type Prompt = { title: string; element: HTMLElement };
const errors = () => Array.from(document.querySelectorAll("#notifications > .notification.error"));
const title = "mastercrafted.craftDialog.title";
let watching = false;

/** Mastercrafted 7.0.5 returns before the quantity prompt closes. Observe only this local attempt. */
export async function observeCraft(recipe: object, actor: Actor, start: () => Promise<unknown>): Promise<CraftOutcome> {
  const unknown: CraftOutcome = { status: "unknown" };
  if (watching) return { status: "refused" };
  watching = true;
  const controller = new AbortController();
  const { signal } = controller;
  let prompt: Prompt | undefined;
  let before: Set<Element> | undefined;
  let cancelled = false;
  let ambiguous = false;
  let finish!: (value: CraftOutcome) => void;
  const result = new Promise<CraftOutcome>((resolve) => {
    finish = resolve;
  });
  const success = Hooks.on(
    "mastercraftedCrafted",
    (made: object, data: { actor?: Actor; count?: number; timed?: boolean }) => {
      if (made !== recipe || data.actor?.uuid !== actor.uuid) return;
      finish({
        status: data.timed ? "started" : "success",
        count: Number.isSafeInteger(data.count) ? data.count : undefined,
      });
    },
  );
  const render = Hooks.on("renderApplicationV2", (app: Prompt) => {
    if (app.title !== game.i18n.localize(title) || !app.element?.matches("dialog")) return;
    const craft = app.element.querySelector('button[data-action="craft"]');
    const cancel = app.element.querySelector('button[data-action="cancel"]');
    if (!craft || !cancel) return;
    if (prompt && prompt !== app) {
      ambiguous = true;
      return;
    }
    if (prompt) return;
    prompt = app;
    craft.addEventListener(
      "click",
      () => {
        before = new Set(errors());
      },
      { capture: true, signal },
    );
    cancel.addEventListener(
      "click",
      () => {
        cancelled = true;
      },
      { capture: true, signal },
    );
  });
  const close = Hooks.on("closeApplicationV2", (app: Prompt) => {
    if (!prompt || app !== prompt) return;
    if (ambiguous) return finish(unknown);
    if (cancelled) return finish({ status: "cancelled" });
    // There is no failure hook. Accept only a new, explicit localized failure shown to the player.
    if (before) {
      const messages = errors()
        .filter((el) => !before?.has(el))
        .map((el) => el.textContent?.trim());
      const matches = ["craftFailConsumed", "craftFailNotConsumed"].filter((key) =>
        messages.includes(game.i18n.localize("mastercrafted.recipeApp." + key)),
      );
      if (matches.length === 1) return finish({ status: "failure", materialsLost: matches[0] === "craftFailConsumed" });
    }
    finish(unknown);
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await start();
    if (!game.i18n.has?.(title)) finish(unknown);
    timer = setTimeout(() => {
      if (!prompt) finish(unknown);
      else timer = setTimeout(() => finish(unknown), 180000);
    }, 1250);
    return await result;
  } finally {
    clearTimeout(timer);
    controller.abort();
    Hooks.off("mastercraftedCrafted", success);
    Hooks.off("renderApplicationV2", render);
    Hooks.off("closeApplicationV2", close);
    watching = false;
  }
}
