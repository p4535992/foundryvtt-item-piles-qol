import { MODULE_ID } from "../../../constants.ts";
import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { reportError } from "../../../logger.ts";
import { editableActor, ownedActors } from "../../common/documents.js";
import { changeHook } from "../../common/service-access.js";
import { available, manage } from "../catalog.js";
import { serviceProfile } from "../../common/service-profile.js";
import { groupStorageChanged, isGroupInventory } from "../../common/group-storage.js";
import { type } from "../integrations/registry.js";
import { session } from "../session.js";
import { label } from "../labels.js";
import Quartermaster from "./quartermaster.svelte";

class QuartermasterWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 890, height: 650 },
    window: { icon: "fa-solid fa-boxes-stacked", resizable: true },
  };
  component = Quartermaster;
  subscriptions = [];
  disposed = false;
  unsubscribe() {
    this.disposed = true;
    for (const [hook, key] of this.subscriptions.splice(0)) Hooks.off(hook, key);
  }
  _tearDown(options) {
    this.unsubscribe();
    super._tearDown(options);
  }
  refresh() {
    return available(this.station) ? this.render() : this.close();
  }
  async _renderHTML() {
    const { station, token, source } = this;
    const actors = ownedActors();
    const actor = actors.some((a) => a.uuid === source) && foundry.utils.fromUuidSync(source);
    // Svelte mounts during the first Foundry render, before ApplicationV2 marks it rendered.
    const visiting = () => !this.disposed && this.source === source && this.token === token;
    return {
      station: { ...serviceProfile(station), note: station.getFlag("item-piles", "data").quartermasterNote },
      actors,
      source,
      ...session(station, actor, token, visiting),
      choose: (uuid) => {
        this.source = uuid;
        return this.refresh();
      },
      refresh: () => this.refresh(),
      manage: editableActor(station) ? manage(station) : undefined,
    };
  }
}

export async function open(station, source, token) {
  if (!available(station)) return;
  const id = type + "-" + station.uuid.replaceAll(".", "-");
  const existing = foundry.applications.instances.get(id);
  const app = existing ?? new QuartermasterWindow({ id, window: { title: station.name } });
  app.station = station;
  app.token = token;
  const actors = ownedActors();
  app.source = actors.find((a) => a.uuid === source?.uuid)?.uuid ?? (actors.length === 1 ? actors[0].uuid : "");
  if (existing) {
    await app.render({ force: true });
    app.bringToFront();
    return;
  }
  const update = () => {
    if (app.rendered) void app.refresh().catch((e) => reportError(label("title"), e));
  };
  const listen = (hook, fn) => app.subscriptions.push([hook, Hooks.on(hook, fn)]);
  for (const hook of [
    changeHook,
    groupStorageChanged,
    "canvasReady",
    "updateUser",
    "userConnected",
    "createActor",
    "deleteActor",
  ])
    listen(hook, update);
  for (const hook of [
    "updateActor",
    "createItem",
    "updateItem",
    "deleteItem",
    "createToken",
    "updateToken",
    "deleteToken",
  ]) {
    listen(hook, (doc, changes) => {
      const owner = doc.actor ?? doc.parent ?? doc;
      if (
        isGroupInventory(owner) ||
        ["vault", type].includes(owner?.flags?.["item-piles"]?.data?.type) ||
        doc === station ||
        owner === station ||
        owner?.uuid === app.source ||
        doc === app.token ||
        changes?.ownership ||
        (hook === "updateActor" && (changes?.flags?.["item-piles"] || changes?.flags?.["beavers-party-stash"]))
      )
        update();
    });
  }
  try {
    return await app.render({ force: true });
  } catch (error) {
    app.unsubscribe();
    throw error;
  }
}
