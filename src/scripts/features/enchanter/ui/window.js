import { MODULE_ID } from "../../../constants.ts";
import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { reportError } from "../../../logger.ts";
import { editableActor, ownedActors } from "../../common/documents.js";
import { changeHook, serviceAllowed } from "../../common/service-access.js";
import { isStation } from "../../common/station-access.js";
import { serviceProfile } from "../../common/service-profile.js";
import { groupStorageChanged, isGroupInventory } from "../../common/group-storage.js";
import { providers, type } from "../integrations/registry.js";
import { selection, keyFor, permits, policyFor, operations } from "../operations.js";
import { session } from "../session.js";
import { label } from "../labels.js";
import { settingsChanged } from "../settings.js";
import Enchanter from "./enchanter.svelte";

const available = (station) => isStation(station, type) && serviceAllowed(station, type, game.user, false);
function manage(station, token) {
  const ids = selection(station);
  const rows = providers.flatMap((p) => {
    const mod = game.modules.get(p.id);
    if (!mod?.active) return [];
    const result = p.diagnose();
    const status = !result.ok ? result.reason : !p.isEnabled() ? "disabled" : "ready";
    return [
      {
        id: p.id,
        name: p.name,
        icon: p.icon,
        selected: ids == null || ids.includes(p.id),
        operations: operations(p).map((name) => ({ name, key: keyFor(p, name), enabled: permits(station, p, name) })),
        stationOption: result.ok ? p.stationOption?.(station, token) : undefined,
        version: mod.version,
        tested: p.version,
        status,
        requires: p.requires
          ?.map((id) => game.modules.get(id))
          .filter(Boolean)
          .map((dep) => dep.title + " " + dep.version),
        dependency: result.moduleId !== p.id ? result.moduleId : undefined,
      },
    ];
  });
  return {
    providers: rows,
    async save(checked, actions, options) {
      if (!editableActor(station) || !available(station)) return;
      const allowed = providers.filter((p) =>
        rows.some((r) => r.id === p.id) ? checked.includes(p.id) : ids?.includes(p.id),
      );
      const modules = providers.filter((p) => rows.some((r) => r.id === p.id));
      const updates = {
        ["flags." + MODULE_ID + ".enchanterProviders"]: allowed.map((p) => p.id),
        ["flags." + MODULE_ID + ".enchanterOperations"]: policyFor(station, modules, actions),
      };
      for (const row of rows) {
        const o = row.stationOption;
        if (o && options.includes(o.key) !== o.checked) updates[o.path] = options.includes(o.key);
      }
      await station.update(updates);
    },
    configure: () => editableActor(station) && game.itempiles.API.showItemPileConfig(station),
  };
}

class EnchanterWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 830, height: 680 },
    window: { icon: "fa-solid fa-wand-magic-sparkles", resizable: true },
  };
  component = Enchanter;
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
      station: { ...serviceProfile(station), note: station.getFlag("item-piles", "data").enchanterNote },
      actors,
      source,
      ...session(station, actor, token, visiting),
      choose: (uuid) => {
        this.source = uuid;
        return this.refresh();
      },
      refresh: () => this.refresh(),
      manage: editableActor(station) ? manage(station, token) : undefined,
    };
  }
}

export async function open(station, source, token) {
  if (!available(station)) return;
  const id = type + "-" + station.uuid.replaceAll(".", "-");
  const existing = foundry.applications.instances.get(id);
  const app = existing ?? new EnchanterWindow({ id, window: { title: station.name } });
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
    settingsChanged,
    groupStorageChanged,
    "canvasReady",
    "updateUser",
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
        ["banker", "banker-qol", "vault", "quartermaster-qol"].includes(owner?.flags?.["item-piles"]?.data?.type) ||
        doc === station ||
        owner === station ||
        owner?.uuid === app.source ||
        doc === app.token ||
        changes?.ownership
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
