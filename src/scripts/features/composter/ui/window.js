import { MODULE_ID } from "../../../constants.ts";
import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { reportError } from "../../../logger.ts";
import { ownedActors, quantity } from "../../common/documents.js";
import { searchableItem } from "../../common/item-search.js";
import { requestGM } from "../../common/gm-requests.js";
import { serviceProfile } from "../../common/service-profile.js";
import { isStation, canVisit } from "../../common/station-access.js";
import { serviceAllowed, changeHook } from "../../common/service-access.js";
import { confirmation } from "../../common/confirmation.js";
import { inventory, rateFor, unitPrice, quote } from "../pricing.js";
import { type, label, handler } from "../service.js";
import Composter from "./composter.svelte";

const available = (station) => isStation(station, type) && serviceAllowed(station, type, game.user, false);

class ComposterWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 690, height: 525 },
    window: { icon: "fa-solid fa-recycle", resizable: true },
  };
  component = Composter;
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
    const rate = rateFor(station);
    const rows = [];
    if (usable && rate !== undefined)
      for (const item of inventory(actor)) {
        try {
          const unit = unitPrice(actor, item);
          if (unit === undefined) continue;
          rows.push({
            ...searchableItem(item),
            id: item.id,
            revision: item._stats.modifiedTime,
            stock: quantity(item),
            unit,
          });
        } catch {
          // A system-specific item can lack a standard monetary price.
        }
      }
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return {
      station: serviceProfile(station),
      actors,
      source,
      rate,
      rows,
      usable,
      connected: !!game.users.activeGM,
      choose: (uuid) => {
        this.source = uuid;
        return this.refresh();
      },
      convert: async (row, amount, value) => {
        if (!game.users.activeGM) return "offline";
        if (!rows.includes(row) || !actor || !this.rendered || this.source !== source || this.token !== token)
          return "changed";
        const price = quote(row.unit, amount, rate);
        if (!price || price.value !== value || amount > row.stock) return "changed";
        const { line, show } = confirmation(label, "confirm", value ? "convert" : "discard");
        line("strong", actor.name + " · " + row.name + " × " + amount);
        line("p", row.unit === 0 ? label("noPrice") : price.gross + " × " + rate + "% → " + price.net);
        line("p", label(value ? "permanent" : "noReturn"));
        if ((await show()) !== true) return "cancelled";
        if (!this.rendered || this.source !== source || this.token !== token || !canVisit(type, station, actor, token))
          return "changed";
        if (!game.users.activeGM) return "offline";
        try {
          return await requestGM(handler, {
            station: station.uuid,
            token: token?.uuid,
            actor: actor.uuid,
            item: row.id,
            stock: row.stock,
            revision: row.revision,
            rate,
            unit: row.unit,
            amount,
            value,
            discard: value === 0,
          });
        } catch (error) {
          reportError(label("inspect"), error);
          return "inspect";
        }
      },
    };
  }
}

export async function open(station, source, token) {
  if (!available(station)) return;
  const id = type + "-" + station.uuid.replaceAll(".", "-");
  const existing = foundry.applications.instances.get(id);
  const app = existing ?? new ComposterWindow({ id, window: { title: station.name } });
  const actors = ownedActors();
  app.station = station;
  app.token = token;
  app.source = actors.find((a) => a.uuid === source?.uuid)?.uuid ?? (actors.length === 1 ? actors[0].uuid : "");
  if (!existing) {
    for (const hook of [
      changeHook,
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
          if (app.rendered) void app.refresh().catch((error) => reportError(label("title"), error));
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
