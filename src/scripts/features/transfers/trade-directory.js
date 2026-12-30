import { allScenes } from "../common/publication.js";
import { MODULE_ID, translationKey } from "../../constants.ts";
import { directoryEnabled, serviceEnabled } from "../common/feature-settings.js";
import { reportError } from "../../logger.ts";
import { SvelteApplication } from "../../applications/svelte-application.ts";
import TradeDirectory from "../../applications/components/trade-directory.svelte";
import { openSelection, ownedActors } from "./selection.js";
import { resolveDocument } from "./inventory.js";
import { label, notify } from "./dialogs.js";
import { sceneAccess } from "./scene-access.js";
import { published } from "./directory-availability.js";
import { openDirectoryService } from "./directory-service.js";
import { openUniversalMerchant, universalMerchantEnabled } from "../universal-merchant/index.js";
import { allow, tileStatus } from "../closing-time/runtime/access.js";
import { isPileWindowOpening } from "../common/service-access.js";
import { directoryPanel, directoryPanels, serviceFamily } from "../common/native-service.js";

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
  const sections = new Map([...new Set(directoryPanels.values())].map((key) => [key, { key, tiles: [] }]));
  const publishedIds = new Set();
  for (const actor of game.actors) {
    if (!published(actor)) continue;
    const section = sections.get(directoryPanel(game.itempiles.API.getActorFlagData(actor).type));
    section.tiles.push({
      id: actor.uuid,
      actorId: actor.id,
      name: actor.name,
      img: actor.img,
      allScenes: allScenes(actor),
      selectedScene: !allScenes(actor),
      ...tileStatus(actor),
    });
    publishedIds.add(actor.uuid);
  }
  for (const token of globalThis.canvas?.ready ? canvas.tokens.placeables : []) {
    if (publishedIds.has(token.actor?.uuid)) continue;
    const state = access(token);
    if (!state) continue;
    const variant = game.itempiles.API.getActorFlagData(token.document).type;
    if (!serviceEnabled(variant)) continue;
    const type = serviceFamily(variant);
    const section = sections.get(directoryPanel(variant));
    if (!section) continue;
    const src = token.document.texture.src;
    const modes = CONST.TOKEN_DISPLAY_MODES;
    const showName =
      game.user.isGM || token.isOwner || [modes.HOVER, modes.ALWAYS].includes(token.document.displayName);
    section.tiles.push({
      id: token.document.uuid,
      localToken: true,
      actorId: token.document.actorId,
      name: showName
        ? token.name
        : ["workbench", "enchanter", "quartermaster", "appraiser", "composter"].includes(type)
          ? label("PileTypes." + variant)
          : ["banker", "auctioneer"].includes(type)
            ? label("PileTypes." + type)
            : game.i18n.localize("ITEM-PILES.Types." + type),
      img: src || token.actor.img,
      ...tileStatus(token.document),
      ...(!state.reachable && { blocked: true, distant: true }),
    });
  }
  for (const section of sections.values()) section.tiles.sort((a, b) => a.name.localeCompare(b.name));
  return [...sections.values()];
}

function interact(token, source, event, onSheet) {
  // When the user's Item Piles modifier selects the ordinary sheet, retain Foundry's view check.
  const pressed = game.keybindings
    .get("item-piles", "force-open-item-pile-inventory")
    .some((binding) => game.keyboard.downKeys.has(binding.key));
  if (pressed !== Boolean(game.settings.get("item-piles", "invertSheetOpen"))) {
    if (!token._canView(game.user, event)) return notify("PileModifier", true);
    onSheet(token.actor.sheet);
    return token._onClickLeft2(event);
  }
  return openDirectoryService(token.document, source);
}

function tradeSource(uuid) {
  const actor = resolveDocument(uuid);
  return actor?.documentName === "Actor" && actor.isOwner && ownedActors().some((a) => a.uuid === uuid) ? actor : null;
}

function fixTradeActor(app, actor) {
  app.svelte.applicationShell.actor = actor;
  const root = app.element?.[0] ?? app.element;
  const picker = root.querySelector(".item-piles-actor-container")?.parentElement;
  if (picker) picker.inert = true;
}

let directory;

function isServiceWindow(app) {
  return (
    app.options?.bankerActor ||
    app.options?.auctioneer ||
    /^(?:item-pile-(?:merchant|inventory|vault)|bank-(?:teller|management)-qol|auctioneer-qol|workbench-qol|enchanter-qol|quartermaster-qol|appraiser-qol|composter-qol|merchant-qol|universal-merchant-qol|container-qol)-/.test(
      app.id,
    )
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
    // Several Item Piles windows keep their show() promise pending. Once the window renders,
    // canSelect tracks the open application itself. A veto can finish without a window.
    const actor = doc.actor ?? doc;
    const mounted = Promise.withResolvers();
    const onRender = (app) => {
      if (isServiceWindow(app) || app.document === actor) mounted.resolve();
    };
    const hooks = ["renderApplication", "renderApplicationV1", "renderApplicationV2"].map((key) => [
      key,
      Hooks.on(key, onRender),
    ]);
    try {
      await Promise.race([open(), mounted.promise]);
    } finally {
      for (const [key, hook] of hooks) Hooks.off(key, hook);
    }
  }
  async request(user, source) {
    if (this.requesting) return;
    this.requesting = user;
    // An unlinked token is a different inventory from its world actor. Force the native chooser
    // for that case so Item Piles cannot take its single-world-actor shortcut.
    const forcePrompt = source.isToken;
    let prompt;
    const hook = Hooks.on("renderTradePromptDialog", (app) => {
      const shell = app.svelte?.applicationShell;
      if (!shell || (!forcePrompt && shell.user !== user) || prompt) return;
      prompt = app;
      shell.user = user;
      fixTradeActor(app, source);
      // Item Piles 3.4's chooser returns isPrivate, while its trade service reads private.
      const resolve = app.options.resolve;
      if (typeof resolve === "function")
        app.options.resolve = (result) => {
          if (!result) return resolve(result);
          const actor = tradeSource(source.uuid);
          if (!actor) notify("NoSourceActor", true);
          return resolve(actor && { ...result, user, actor, private: result.private ?? result.isPrivate });
        };
      showParticipant(app, user, "InviteUser");
    });
    const close = Hooks.on("closeTradePromptDialog", (app) => {
      // Some Item Piles releases leave the request pending when the chooser is dismissed via its title bar.
      if (app === prompt) app.options.resolve?.(null);
    });
    try {
      if (this.rendered) await this.render();
      await game.itempiles.API.requestTrade(forcePrompt ? undefined : user);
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
      universalMerchant: universalMerchantEnabled()
        ? (source) => {
            if (!directoryEnabled() || !this.canSelect()) return;
            const actor = tradeSource(source);
            if (!actor) return notify("NoSourceActor", true);
            return openUniversalMerchant(actor);
          }
        : undefined,
      preferred: game.user.character?.uuid,
      groups: sceneGroups,
      trading,
      outgoing: this.requesting?.name,
      invitations: Object.values(ui.windows)
        .filter((app) => app.rendered && app.tradeId && app.svelte?.applicationShell?.tradingUser)
        .map((app) => ({ id: app.appId, name: app.svelte.applicationShell.tradingUser.name })),
      review: (id, source) => {
        const app = ui.windows[id];
        const sender = app?.svelte?.applicationShell?.tradingUser;
        if (app?.tradeId && sender && this.canSelect(id)) {
          const actor = tradeSource(source);
          if (!actor) return notify("NoSourceActor", true);
          fixTradeActor(app, actor);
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
      refresh: () => (directoryEnabled() ? this.render() : this.close()),
      canSelect: () => this.canSelect(),
      choose: async (source, event, destination) => {
        if (!this.canSelect()) return;
        this.starting = true;
        try {
          if (!directoryEnabled()) return this.close();
          if (!destination) {
            const actors = ownedActors();
            if (!actors.some((actor) => actor.uuid === source)) return notify("Changed", true);
            const other = actors.find((actor) => actor.uuid !== source);
            if (!other) return notify("NoTargets", true);
            return await openSelection(resolveDocument(source), other.uuid);
          }
          const { kind, id, locate } = destination;
          const inspectingTarget = tradeSource(source);
          if (!inspectingTarget && (source || !game.user.isGM || kind === "user")) return notify("NoSourceActor", true);
          if (kind === "pile") {
            const doc = resolveDocument(id);
            if (!locate && doc?.documentName === "Actor" && published(doc)) {
              return await this.visit(doc, () => openDirectoryService(doc, inspectingTarget));
            }
            const token = doc?.documentName === "Token" && doc.object;
            const state = sceneAccess(source)(token, true, !locate);
            if (!state?.reachable) {
              await this.render();
              return notify(state ? "OutOfReach" : "Unavailable", true);
            }
            if (locate) {
              const { x, y } = token.center;
              return await Promise.all([
                this.minimize(),
                canvas.animatePan({ x, y, scale: Math.max(canvas.stage.scale.x, 1.5) }),
              ]);
            }
            if (!allow(doc)) return;
            return await this.visit(doc, () =>
              interact(token, inspectingTarget, event, (sheet) => {
                this.visitedSheet = sheet;
              }),
            );
          }
          if (!game.settings.get("item-piles", "enableTrading")) return notify("Disabled", true);
          const user = game.users.get(id);
          if (!user?.active || user.id === game.user.id) return notify("Unavailable", true);
          return await this.request(user, inspectingTarget);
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
  if (!directoryEnabled()) return;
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
