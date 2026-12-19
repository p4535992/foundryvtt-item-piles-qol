import { MODULE_ID, translationKey } from "../../constants.ts";
import { getSetting } from "../../settings.ts";
import { reportError } from "../../logger.ts";
import { SvelteApplication } from "../../applications/svelte-application.ts";
import TradeDirectory from "../../applications/components/trade-directory.svelte";
import { openSelection, ownedActors } from "./selection.js";
import { resolveDocument } from "./inventory.js";
import { label, notify } from "./dialogs.js";

const groups = {
  Merchants: ["merchant"],
  Banks: ["banker", "banker-qol"],
  Auctions: ["auctioneer", "auctioneer-qol"],
  Loot: ["pile", "container"],
  Vaults: ["vault"],
};

function visiblePile(token) {
  return (
    globalThis.canvas?.ready &&
    token?.document.parent === canvas.scene &&
    token.actor &&
    token.visible &&
    (game.user.isGM || (!token.document.hidden && !token.document.isSecret && !token.detectionFilter)) &&
    game.itempiles.API.isValidItemPile(token.document)
  );
}

function sceneGroups() {
  const sections = Object.keys(groups).map((key) => ({ key, tiles: [] }));
  for (const token of globalThis.canvas?.ready ? canvas.tokens.placeables : []) {
    if (!visiblePile(token)) continue;
    const type = game.itempiles.API.getActorFlagData(token.document).type;
    const section = sections.find(({ key }) => groups[key].includes(type));
    if (!section) continue;
    const src = token.document.texture.src;
    const modes = CONST.TOKEN_DISPLAY_MODES;
    const showName =
      game.user.isGM || token.isOwner || [modes.HOVER, modes.ALWAYS].includes(token.document.displayName);
    section.tiles.push({
      id: token.document.uuid,
      name: showName ? token.name : game.i18n.localize("ITEM-PILES.Types." + type),
      img: src || token.actor.img,
    });
  }
  for (const section of sections) section.tiles.sort((a, b) => a.name.localeCompare(b.name));
  return sections;
}

/** Delegate to the same Item Piles wrapper as a double-click on this scene token. */
function interact(uuid, event) {
  const token = resolveDocument(uuid)?.object;
  if (!visiblePile(token)) return notify("Unavailable", true);
  // When the user's Item Piles modifier selects the ordinary sheet, retain Foundry's view check.
  const pressed = game.keybindings
    .get("item-piles", "force-open-item-pile-inventory")
    .some((binding) => game.keyboard.downKeys.has(binding.key));
  if (pressed !== Boolean(game.settings.get("item-piles", "invertSheetOpen")) && !token._canView(game.user, event))
    return notify("PileModifier", true);
  return token._onClickLeft2(event);
}

let directory;
class TradeDirectoryApplication extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    id: MODULE_ID + "-trade-directory",
    classes: [MODULE_ID],
    position: { width: 720, height: "auto" },
    window: { title: translationKey("Transfer.RequestTradeQoL"), icon: "fa-solid fa-right-left", resizable: true },
  };
  component = TradeDirectory;
  async _renderHTML() {
    const trading = game.settings.get("item-piles", "enableTrading");
    return {
      actors: ownedActors(),
      preferred: game.user.character?.uuid,
      scene: globalThis.canvas?.scene?.name ?? "",
      groups: sceneGroups(),
      trading,
      users: trading
        ? game.users
            .filter((user) => user.active && user.id !== game.user.id)
            .map((user) => ({ id: user.id, name: user.name, img: user.avatar }))
        : [],
      refresh: () => (getSetting("enableTransfers") ? this.render() : this.close()),
      choose: async (kind, id, source, event) => {
        try {
          if (!getSetting("enableTransfers")) return this.close();
          if (kind === "pile") {
            await this.close();
            return await interact(id, event);
          }
          if (kind === "actor") {
            const actors = ownedActors();
            if (id === source || ![source, id].every((uuid) => actors.some((a) => a.uuid === uuid)))
              return notify("Changed", true);
            return await openSelection(resolveDocument(source), id);
          }
          if (!game.settings.get("item-piles", "enableTrading")) return notify("Disabled", true);
          const user = id ? game.users.get(id) : undefined;
          if (id && (!user?.active || user.id === game.user.id)) return notify("Unavailable", true);
          await this.close();
          return await game.itempiles.API.requestTrade(user);
        } catch (error) {
          reportError(label("RequestTradeQoL"), error);
        }
      },
    };
  }
}

export function openTradeDirectory() {
  if (!getSetting("enableTransfers")) return;
  directory ??= new TradeDirectoryApplication();
  return directory.render({ force: true });
}
