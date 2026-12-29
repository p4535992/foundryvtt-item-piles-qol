import { MODULE_ID } from "../../../constants.ts";
import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { reportError } from "../../../logger.ts";
import { ownedActors } from "../documents.js";
import { serviceProfile } from "../service-profile.js";
import { confirmation } from "../confirmation.js";
import { requestGM } from "../gm-requests.js";
import { changeHook } from "../service-access.js";
import { enabled } from "../feature-settings.js";
import { isStation } from "../station-access.js";
import { variant } from "./variant.js";
import { openNative } from "./index.js";
import { offers, state, visitor, visitable, handler, text } from "./data.js";
import Board from "./board.svelte";

function receipt(job) {
  const name = foundry.utils.fromUuidSync(job.actor)?.name ?? job.actor;
  return {
    id: job.id,
    description: [name, text(job.mode), job.title + " × " + job.amount, game.users.get(job.user)?.name]
      .filter(Boolean)
      .join(" · "),
  };
}

class BoardWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 740, height: 575 },
    window: { icon: "fa-solid fa-clipboard-list", resizable: true },
  };
  component = Board;
  subscriptions = [];
  _tearDown(options) {
    this.unsubscribe();
    super._tearDown(options);
  }
  unsubscribe() {
    for (const [name, id] of this.subscriptions.splice(0)) Hooks.off(name, id);
  }
  refresh() {
    const { station, service } = this;
    const active = isStation(station, service.kind) && variant(station, service.kind) !== service.kind;
    return active && (game.user.isGM || visitable(service, station)) ? this.render() : this.close();
  }
  async _renderHTML() {
    const { station, source, service, token } = this;
    const actors = ownedActors();
    const actor = actors.some((a) => a.uuid === source) && foundry.utils.fromUuidSync(source);
    const usable = !!actor && visitor(service, station, actor, token);
    const board = state(service, station);
    const gm = game.user.isGM;
    const manage = gm && this.manage;
    const rows = usable && !manage ? offers(service, station, actor, board) : [];
    return {
      profile: serviceProfile(station),
      kind: service.kind,
      actors,
      source,
      usable,
      gm,
      manage,
      rows,
      connected: !!game.users.activeGM,
      reviewing:
        !gm &&
        board.pending?.user === game.user.id &&
        enabled("enableItemStacking") &&
        enabled("stackExactNames") &&
        enabled("confirmItemStacking"),
      native: visitable(service, station) && (usable || gm),
      modes: service.modes,
      providers: service.providers.filter((p) => p.id !== "item-piles" && p.isActivable()).map((p) => p.id),
      entries: manage
        ? board.entries.map((e) => ({ ...e, audience: actors.find((a) => a.uuid === e.audience)?.name ?? e.audience }))
        : [],
      log: manage ? board.log.map(receipt) : [],
      pending: manage && board.pending ? receipt(board.pending) : null,
      choose: (uuid) => {
        this.source = uuid;
        return this.refresh();
      },
      toggle: () => {
        this.manage = !manage;
        return this.refresh();
      },
      openNative: async () => {
        if (!this.rendered || !visitable(service, station) || (!gm && !visitor(service, station, actor, token))) return;
        await this.close();
        void openNative(station, actor || undefined, token).catch((error) => reportError(text("error"), error));
      },
      submit: async (action, data) => {
        if (!game.users.activeGM) return "offline";
        if (action !== "add") {
          const title = action === "perform" ? data.mode : action;
          const { line, show } = confirmation(text, title, "confirm");
          if (action === "perform") {
            const entry = board.entries.find((e) => e.id === data.entry);
            const choice = rows.find((r) => r.id === data.entry)?.options.find((o) => o.item === data.item);
            if (!entry || !choice) return "changed";
            const provider = service.providers.find((p) => p.id === entry.provider);
            const total = provider?.total?.({ station, actor, entry, choice, amount: data.amount });
            if (choice.price && !total) return "changed";
            line(
              "strong",
              actor.name + " · " + data.title + " × " + (entry.mode === "reward" ? entry.target : data.amount),
            );
            if (total) line("p", text("total") + " · " + total);
            line("p", text(data.mode + "Hint"));
          } else {
            line("strong", data.title ?? station.name);
            line("p", text(action + "Hint"));
          }
          if ((await show()) !== true) return "";
        }
        if (
          !this.rendered ||
          this.station !== station ||
          this.source !== source ||
          this.token !== token ||
          state(service, station).revision !== board.revision
        )
          return "changed";
        if (action === "perform" && !visitor(service, station, actor, token)) return "changed";
        try {
          if (!game.users.activeGM) return "offline";
          const result = await requestGM(handler(service), {
            ...data,
            action,
            station: station.uuid,
            token: token?.uuid,
            actor: actor?.uuid,
            revision: board.revision,
          });
          if (this.rendered) await this.refresh();
          return result;
        } catch (error) {
          if (!game.users.activeGM) return "offline";
          reportError(text("error"), error);
          return "error";
        }
      },
    };
  }
}
export async function open(service, station, actor, token, manage) {
  if (variant(station, service.kind) === service.kind || (!(manage && game.user.isGM) && !visitable(service, station)))
    return;
  const id = service.kind + "-qol-" + station.uuid.replaceAll(".", "-");
  const existing = foundry.applications.instances.get(id);
  const app =
    existing ??
    new BoardWindow({
      id,
      position: { height: game.user.isGM ? Math.min(window.innerHeight - 30, 690) : 575 },
      window: { title: text(service.kind) + " · " + station.name },
    });
  const actors = ownedActors();
  app.service = service;
  app.station = station;
  app.token = token;
  app.manage = game.user.isGM && (manage || !state(service, station).entries.length);
  app.source = actors.find((a) => a.uuid === actor?.uuid)?.uuid ?? (actors.length === 1 ? actors[0].uuid : "");
  if (!existing) {
    const refresh = (doc) => {
      if (!app.rendered) return;
      if (doc?.documentName === "Item" && ![app.source, station.uuid].includes(doc.parent?.uuid)) return;
      void app.refresh().catch((e) => reportError(text("error"), e));
    };
    for (const name of [
      changeHook,
      "canvasReady",
      "userConnected",
      "updateUser",
      "updateWorldTime",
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
      app.subscriptions.push([name, Hooks.on(name, refresh)]);
    }
  }
  try {
    await app.render({ force: true });
    app.bringToFront();
  } catch (error) {
    app.unsubscribe();
    throw error;
  }
}
