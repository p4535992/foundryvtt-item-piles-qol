import { MODULE_ID, translationKey } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { SvelteApplication } from "../../applications/svelte-application.ts";
import TradeDirectory from "../../applications/components/trade-directory.svelte";
import { openSelection, ownedActors } from "./selection.js";
import { resolveDocument } from "./inventory.js";
import { label, notify } from "./dialogs.js";
import { sceneAccess } from "./scene-access.js";
import { published } from "./directory-availability.js";
import { isPileWindowOpening } from "../pile-windows/open.js";

const groups = {
  Merchants: ["merchant"],
  Banks: ["banker", "banker-qol"],
  Auctions: ["auctioneer", "auctioneer-qol"],
  Loot: ["pile", "container"],
  Vaults: ["vault"],
};

// Keep Item Piles' own actor picker and decision buttons connected to the native trade.
function showParticipant(app, user, caption) {
  const form = (app.element?.[0] ?? app.element)?.querySelector(".trade-dialog");
  if (!form || form.querySelector(".qol-participant")) return;
  const header = document.createElement("header");
  header.className = "qol-participant";
  const portrait = document.createElement("img");
  portrait.alt = "";
  portrait.src = user.avatar;
  const title = document.createElement("strong");
  title.textContent = label(caption, { user: user.name });
  header.append(portrait, title);
  form.classList.add(MODULE_ID + "-invite");
  form.prepend(header);
  // The chosen user is displayed in the header. Item Piles keeps the bound selection.
  const picker = form.querySelector('select[name="user"]')?.closest(".item-piles-bottom-divider");
  if (picker) {
    picker.hidden = true;
    if (picker.previousElementSibling?.matches("p")) picker.previousElementSibling.hidden = true;
  }
}

function sceneGroups(source) {
  const access = sceneAccess(source);
  const sections = Object.keys(groups).map((key) => ({ key, tiles: [] }));
  const publishedIds = new Set();
  for (const actor of game.actors) {
    if (!published(actor)) continue;
    const type = game.itempiles.API.getActorFlagData(actor).type;
    const section = sections.find(({ key }) => groups[key].includes(type));
    section.tiles.push({
      id: actor.uuid,
      actorId: actor.id,
      name: actor.name,
      img: actor.img,
      detail: label("AllScenes"),
    });
    publishedIds.add(actor.uuid);
  }
  for (const token of globalThis.canvas?.ready ? canvas.tokens.placeables : []) {
    if (publishedIds.has(token.actor?.uuid)) continue;
    const state = access(token);
    if (!state) continue;
    const type = game.itempiles.API.getActorFlagData(token.document).type;
    const section = sections.find(({ key }) => groups[key].includes(type));
    if (!section) continue;
    const src = token.document.texture.src;
    const modes = CONST.TOKEN_DISPLAY_MODES;
    const showName =
      game.user.isGM || token.isOwner || [modes.HOVER, modes.ALWAYS].includes(token.document.displayName);
    section.tiles.push({
      id: token.document.uuid,
      actorId: token.document.actorId,
      name: showName ? token.name : game.i18n.localize("ITEM-PILES.Types." + type),
      img: src || token.actor.img,
      blocked: !state.reachable,
    });
  }
  for (const section of sections) section.tiles.sort((a, b) => a.name.localeCompare(b.name));
  return sections;
}

/** Delegate to the same Item Piles wrapper as a double-click on this scene token. */
function interact(token, event, onSheet) {
  // When the user's Item Piles modifier selects the ordinary sheet, retain Foundry's view check.
  const pressed = game.keybindings
    .get("item-piles", "force-open-item-pile-inventory")
    .some((binding) => game.keyboard.downKeys.has(binding.key));
  if (pressed !== Boolean(game.settings.get("item-piles", "invertSheetOpen"))) {
    if (!token._canView(game.user, event)) return notify("PileModifier", true);
    onSheet(token.actor.sheet);
  }
  return token._onClickLeft2(event);
}

let directory;

function isServiceWindow(app) {
  return (
    app.options?.bankerActor ||
    app.options?.auctioneer ||
    /^(?:item-pile-(?:merchant|inventory|vault)|bank-(?:teller|management)-qol|auctioneer-qol)-/.test(app.id)
  );
}

class TradeDirectoryApplication extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    id: MODULE_ID + "-trade-directory",
    classes: [MODULE_ID],
    position: { width: 720, height: "auto" },
    window: { title: translationKey("Transfer.RequestTradeQoL"), icon: "fa-solid fa-right-left", resizable: true },
  };
  component = TradeDirectory;
  requesting = null;
  starting = false;
  visitedSheet = null;
  focusActor = null;

  canSelect(reviewId) {
    const windows = [...Object.values(ui.windows), ...foundry.applications.instances.values()];
    const busy =
      this.starting ||
      isPileWindowOpening() ||
      windows.some(
        (app) =>
          isServiceWindow(app) ||
          app === this.visitedSheet ||
          (app.publicTradeId && app.store?.isUserParticipant !== false) ||
          (app.tradeId && reviewId === undefined),
      );
    if (busy) notify("FinishInteraction", true);
    return !busy;
  }

  async visit(doc, open) {
    // Some native show() promises stay pending after their window closes. The close hook
    // also completes this visit. A veto or an error can finish without creating a window.
    const actor = doc.actor ?? doc;
    const closed = Promise.withResolvers();
    const onClose = (app) => {
      if (isServiceWindow(app) || app.document === actor) closed.resolve();
    };
    const hooks = ["closeApplication", "closeApplicationV2"].map((key) => [key, Hooks.on(key, onClose)]);
    try {
      await Promise.race([open(), closed.promise]);
    } finally {
      for (const [key, hook] of hooks) Hooks.off(key, hook);
    }
  }
  async request(user, source) {
    if (this.requesting) return;
    this.requesting = user;
    // The native API accepts a user. Its optional chooser exposes the actors it can trade as.
    let prompt;
    const hook = Hooks.on("renderTradePromptDialog", (app) => {
      const shell = app.svelte?.applicationShell;
      if (shell?.user !== user || prompt) return;
      prompt = app;
      const actor = shell.actors?.find((a) => a.uuid === source && a.isOwner);
      if (actor) shell.actor = actor;
      // Item Piles 3.4's chooser returns isPrivate, while its trade service reads private.
      const resolve = app.options.resolve;
      if (typeof resolve === "function")
        app.options.resolve = (result) =>
          resolve(
            result && "isPrivate" in result && !("private" in result)
              ? { ...result, private: result.isPrivate }
              : result,
          );
      showParticipant(app, user, "InviteUser");
    });
    const close = Hooks.on("closeTradePromptDialog", (app) => {
      // Some Item Piles releases leave the request pending when the chooser is dismissed via its title bar.
      if (app === prompt) app.options.resolve?.(null);
    });
    try {
      if (this.rendered) await this.render();
      await game.itempiles.API.requestTrade(user);
    } finally {
      Hooks.off("renderTradePromptDialog", hook);
      Hooks.off("closeTradePromptDialog", close);
      this.requesting = null;
      if (this.rendered) await this.render();
    }
  }
  async _renderHTML() {
    const trading = game.settings.get("item-piles", "enableTrading");
    return {
      isGM: game.user.isGM,
      focusActor: this.focusActor,
      actors: ownedActors(),
      preferred: game.user.character?.uuid,
      groups: sceneGroups,
      trading,
      outgoing: this.requesting?.name,
      invitations: Object.values(ui.windows)
        .filter((app) => app.rendered && app.tradeId && app.svelte?.applicationShell?.tradingUser)
        .map((app) => ({ id: app.appId, name: app.svelte.applicationShell.tradingUser.name })),
      review: (id) => {
        const app = ui.windows[id];
        const sender = app?.svelte?.applicationShell?.tradingUser;
        if (app?.tradeId && sender && this.canSelect(id)) {
          showParticipant(app, sender, "IncomingFrom");
          app.bringToTop();
        }
      },
      users: trading
        ? game.users
            .filter((user) => user.active && user.id !== game.user.id)
            .map((user) => ({
              id: user.id,
              name: user.name,
              img: user.avatar,
              detail: user.character?.visible ? user.character.name : undefined,
            }))
        : [],
      refresh: () => (getSetting("enableTransfers") ? this.render() : this.close()),
      canSelect: () => this.canSelect(),
      choose: async (source, event, destination) => {
        if (!this.canSelect()) return;
        this.starting = true;
        try {
          if (!getSetting("enableTransfers")) return this.close();
          if (!destination) {
            const actors = ownedActors();
            if (!actors.some((actor) => actor.uuid === source)) return notify("Changed", true);
            const other = actors.find((actor) => actor.uuid !== source);
            if (!other) return notify("NoTargets", true);
            return await openSelection(resolveDocument(source), other.uuid);
          }
          const { kind, id } = destination;
          if (kind === "pile") {
            const doc = resolveDocument(id);
            if (doc?.documentName === "Actor" && published(doc)) {
              const inspectingTarget = resolveDocument(source);
              if (!game.user.isGM && !inspectingTarget?.isOwner) return notify("NoSourceActor", true);
              return await this.visit(doc, () => game.itempiles.API.renderItemPileInterface(doc, { inspectingTarget }));
            }
            const token = doc?.object;
            const state = sceneAccess(source)(token, true);
            if (!state?.reachable) {
              await this.render();
              return notify(state ? "OutOfReach" : "Unavailable", true);
            }
            return await this.visit(doc, () =>
              interact(token, event, (sheet) => {
                this.visitedSheet = sheet;
              }),
            );
          }
          if (!game.settings.get("item-piles", "enableTrading")) return notify("Disabled", true);
          const user = game.users.get(id);
          if (!user?.active || user.id === game.user.id) return notify("Unavailable", true);
          return await this.request(user, source);
        } catch (error) {
          reportError(label("RequestTradeQoL"), error);
        } finally {
          this.starting = false;
        }
      },
    };
  }
}

export function openTradeDirectory(actor) {
  if (!getSetting("enableTransfers")) return;
  directory ??= new TradeDirectoryApplication();
  if (actor && !directory.canSelect()) return;
  directory.focusActor = actor
    ? {
        id: actor.id,
        uuid: actor.uuid,
        userId: game.users.find((user) => user.active && user !== game.user && user.character === actor)?.id,
      }
    : null;
  return directory.render({ force: true });
}
