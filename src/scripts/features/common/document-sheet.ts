/** System sheets can still supply an ApplicationV1 with a jQuery root. */
export async function renderSheet(document: Actor | Item) {
  const sheet: Actor["sheet"] | Item["sheet"] | foundry.applications.api.ApplicationV2 = document.sheet;
  if (!sheet) return;
  if (sheet instanceof foundry.applications.api.ApplicationV2) {
    await sheet.render({ force: true });
    return sheet.element;
  }
  await sheet.render(true);
  return sheet.element?.[0];
}

/** Sheet extensions may insert a tab asynchronously after the Foundry render completes. */
export async function sheetControl(context: { actor: Actor; valid(): boolean }, selector: string) {
  const root = await renderSheet(context.actor);
  if (!root?.querySelector || !context.valid()) return;
  const find = () => root.querySelector<HTMLElement>(selector);
  if (!find()) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        observer.disconnect();
        clearTimeout(timeout);
        resolve();
      };
      const observer = new MutationObserver(() => {
        if (find()) finish();
      });
      const timeout = setTimeout(finish, 1500);
      observer.observe(root, { subtree: true, childList: true });
    });
  }
  if (root.isConnected && context.valid()) return find();
}
