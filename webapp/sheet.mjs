import { randomUUID } from "node:crypto";

// Keep the registered sheet alive between previews so that the system owns tab selection,
// scroll positions and the item sheet. Only opaque, per-frame choices go over HTTP.
export function createSheetViewer(page) {
  let current;
  let choices = new Map();

  async function close() {
    choices.clear();
    if (!current) return;
    const { view } = current;
    current = null;
    try {
      await view.evaluate(async (state) => {
        await state.item?.sheet.close({ submit: false });
        await state.sheet.close({ submit: false });
      });
    } finally {
      await view.dispose();
    }
  }

  async function preview(id, token, piece) {
    const command = token ? choices.get(token) : null;
    if (token && (!command || current?.id !== id || current?.piece !== piece)) throw Error("stale");
    if (current?.id !== id || current?.piece !== piece) {
      await close();
      const view = await page.evaluateHandle(async ({id,piece}) => {
        const game=globalThis.game;
        const actor=piece && game.user.role===4 ? game.scenes.active?.tokens.get(piece)?.actor : game.actors.get(id);
        if (actor?.id!==id) throw Error("sheet");
        if (!actor?.isOwner || !actor.sheet || actor.sheet.isVisible === false) throw Error("sheet");
        const sheet = actor.sheet;
        const api = globalThis.game.modules.get("item-piles-qol").api;
        if (!(await api.openMobileSheet?.(actor, { preview: true }))) await sheet.render({ force: true });
        return { actor, sheet, item: null, piece };
      }, {id,piece});
      current = { id, view, piece };
    }
    const { view } = current;
    const element = await page.evaluateHandle(
      async ({ state, key }) => {
        const { game } = globalThis;
        const { actor, sheet } = state;
        const api = game.modules.get("item-piles-qol").api;
        if (!actor.isOwner || (state.piece?game.scenes.active?.tokens.get(state.piece)?.actor:game.actors.get(actor.id)) !== actor || actor.sheet !== sheet || sheet.isVisible === false)
          throw Error("sheet");
        if (key) {
          const choice = api.getSheetNavigation?.(actor, state.item)?.find((c) => c.key === key);
          if (!choice) throw Error("stale");
          if (choice.kind === "back") {
            await choice.select();
            state.item = null;
            sheet.bringToFront?.();
          } else if (choice.kind === "item") {
            const item = choice.select();
            if (!item?.sheet || item.sheet.isVisible === false) throw Error("item");
            state.item = item;
            await item.sheet.render({ force: true });
          } else await choice.select();
        }
        const app = state.item?.sheet ?? sheet;
        // Native sheets may defer tab layout and legacy rendering until the next frame.
        for (let i = 0; i < 80; i++) {
          await new Promise((resolve) => globalThis.setTimeout(resolve, 40));
          const el = app.element?.nodeType === 1 ? app.element : app.element?.[0];
          if (
            app.rendered &&
            app.isVisible !== false &&
            el?.isConnected &&
            el !== globalThis.document.body &&
            el.clientHeight
          ) {
            el.dataset.qolPreview = "";
            return el;
          }
        }
        throw Error("sheet");
      },
      { state: view, key: command },
    );
    try {
      const data = await element.asElement().screenshot({
        animations: "disabled",
        type: "png",
        timeout: 10000,
        style: `
          body *:not([data-qol-preview], [data-qol-preview] *, :has([data-qol-preview])) { visibility:hidden !important; }
          [data-qol-preview] { opacity:1 !important; }
        `,
      });
      const entries = await view.evaluate((state) => {
        const { actor, sheet, item } = state;
        const { game } = globalThis;
        if (!actor.isOwner || (state.piece?game.scenes.active?.tokens.get(state.piece)?.actor:game.actors.get(actor.id)) !== actor || actor.sheet !== sheet || sheet.isVisible === false)
          throw Error("sheet");
        const api = game.modules.get("item-piles-qol").api;
        const controls = api.getSheetNavigation?.(actor, item) ?? [];
        if (item && !controls.some((c) => c.kind === "back")) throw Error("item");
        return controls.map(({ key, kind, group, label, active, bounds }) => ({
          key,
          kind,
          group,
          label,
          active,
          bounds,
        }));
      });
      choices.clear();
      if (!entries.length) return data;
      const controls = entries.map(({ key, ...row }) => {
        const token = randomUUID();
        choices.set(token, key);
        return { ...row, token };
      });
      return { image: data.toString("base64"), controls };
    } finally {
      await element.evaluate((el) => delete el.dataset.qolPreview).catch(() => {});
      await element.dispose();
    }
  }

  return { close, preview };
}
