import { MODULE_ID } from "../../../constants.ts";
import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { reportError } from "../../../logger.ts";
import { ownedActors, quantity } from "../../common/documents.js";
import { serviceProfile } from "../../common/service-profile.js";
import { canVisit, isStation } from "../../common/station-access.js";
import { changeHook, serviceAllowed } from "../../common/service-access.js";
import { requestGM } from "../../common/gm-requests.js";
import { providerFor, publicItem, companions } from "../../identification/index.js";
import { type, label, handler, candidate, automatic, settingsChanged } from "../service.js";
import Appraiser from "./appraiser.svelte";

const available = (station) => isStation(station, type) && serviceAllowed(station, type, game.user, false);

class AppraiserWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 670, height: 530 },
    window: { icon: "fa-solid fa-magnifying-glass", resizable: true },
  };
  component = Appraiser;
  subscriptions = [];
  _tearDown(options) {
    for (const [hook, id] of this.subscriptions.splice(0)) Hooks.off(hook, id);
    super._tearDown(options);
  }
  refresh() {
    return available(this.station) ? this.render() : this.close();
  }
  async _renderHTML() {
    const { station, source, token } = this;
    const actors = ownedActors();
    const actor = actors.some((a) => a.uuid === source) && foundry.utils.fromUuidSync(source);
    const usable = !!actor && canVisit(type, station, actor, token);
    const rows = usable
      ? Array.from(actor.items)
          .filter((item) => candidate(actor, item))
          .map((item) => {
            const provider = providerFor(item);
            return {
              ...publicItem(item),
              id: item.id,
              revision: item._stats.modifiedTime,
              quantity: quantity(item),
              provider: provider && (game.modules.get(provider.id)?.title ?? game.system.title),
              native: !!provider?.open,
              automatic: automatic(provider),
            };
          })
      : [];
    return {
      station: { ...serviceProfile(station), note: station.getFlag("item-piles", "data").appraiserNote },
      actors,
      source,
      usable,
      rows,
      gm: game.user.isGM,
      connected: !!game.users.activeGM,
      modules: game.user.isGM ? companions() : [],
      choose: (uuid) => {
        this.source = uuid;
        return this.refresh();
      },
      request: async (row) => {
        const item = actor?.items?.get(row.id);
        const provider = item && providerFor(item);
        if (
          !item ||
          !this.rendered ||
          this.source !== source ||
          this.token !== token ||
          !canVisit(type, station, actor, token) ||
          !candidate(actor, item) ||
          !provider ||
          automatic(provider) !== row.automatic ||
          item._stats.modifiedTime !== row.revision
        )
          return "changed";
        if (!game.users.activeGM) return "offline";
        try {
          return await requestGM(handler, {
            station: station.uuid,
            token: token?.uuid,
            actor: actor.uuid,
            item: item.id,
            revision: row.revision,
            automatic: row.automatic,
          });
        } catch (error) {
          if (!game.users.activeGM) return "offline";
          reportError(label("error"), error);
          return "error";
        }
      },
    };
  }
}

export async function open(station, source, token) {
  if (!available(station)) return;
  const id = type + "-" + station.uuid.replaceAll(".", "-");
  const existing = foundry.applications.instances.get(id);
  const app = existing ?? new AppraiserWindow({ id, window: { title: station.name } });
  const actors = ownedActors();
  app.station = station;
  app.token = token;
  app.source = actors.find((a) => a.uuid === source?.uuid)?.uuid ?? (actors.length === 1 ? actors[0].uuid : "");
  if (!existing) {
    const update = () => {
      if (app.rendered) void app.refresh().catch((e) => reportError(label("title"), e));
    };
    for (const hook of [
      changeHook,
      settingsChanged,
      "canvasReady",
      "userConnected",
      "updateUser",
      "createActor",
      "deleteActor",
      "updateActor",
      "createItem",
      "deleteItem",
      "updateItem",
      "createToken",
      "updateToken",
      "deleteToken",
    ]) {
      app.subscriptions.push([
        hook,
        Hooks.on(hook, (doc) => {
          if (doc?.documentName === "Item" && doc.parent?.uuid !== app.source) return;
          update();
        }),
      ]);
    }
  }
  try {
    await app.render({ force: true });
    app.bringToFront();
  } catch (error) {
    for (const [hook, key] of app.subscriptions.splice(0)) Hooks.off(hook, key);
    throw error;
  }
}
