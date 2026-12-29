import { MODULE_ID, translationKey } from "../../../constants.ts";
import { reportError } from "../../../logger.ts";
import { registerSwitch, serviceEnabled } from "../feature-settings.js";
import { registerGMRequest } from "../gm-requests.js";
import { trackOpening } from "../service-access.js";
import { editableActor } from "../documents.js";
import { confirmation } from "../confirmation.js";
import { handler, text, visitable } from "./data.js";
import { receive } from "./operations.js";
import { variant, registerAliases } from "./variant.js";

const services = new Map();
const native = new WeakMap();

function show(service, station, actor, token, manage = false) {
  return trackOpening(import("./window.js").then(({ open }) => open(service, station, actor, token, manage))).catch(
    (error) => reportError(text("error"), error),
  );
}

// Allow one explicit return to Item Piles. Keep the host macro, locks and PRE_OPEN hooks in that path.
export async function openNative(station, actor, token) {
  const intent = { actor };
  native.set(station, intent);
  try {
    await game.itempiles.API.renderItemPileInterface(token ?? station, { inspectingTarget: actor });
  } finally {
    if (native.get(station) === intent) native.delete(station);
  }
}

async function configure(service, station) {
  if (!editableActor(station) || !serviceEnabled(service.kind + "-qol")) return;
  if (variant(station, service.kind) === service.kind) {
    const { line, show: confirm } = confirmation(text, service.kind, "enable");
    line("strong", station.name);
    line("p", text("enableHint"));
    if (
      (await confirm()) !== true ||
      !editableActor(station) ||
      game.itempiles.API.getActorFlagData(station).type !== service.kind
    )
      return;
    await station.setFlag(MODULE_ID, "service", service.kind + "-qol");
  }
  return show(service, station, null, station.token, true);
}

export function boardControl(bar, actor) {
  if (!editableActor(actor)) return;
  const data = game.itempiles.API.getActorFlagData(actor);
  const service = data?.enabled && services.get(data.type);
  if (!service || !serviceEnabled(data.type + "-qol")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.qolBoard = data.type;
  button.textContent = text(data.type);
  button.addEventListener("click", () => configure(service, actor).catch((e) => reportError(text("error"), e)));
  bar.append(button);
}

export function boardFeature(service) {
  const type = service.kind + "-qol";
  return {
    registerSettings() {
      registerSwitch(service.setting, { requiresReload: true });
      service.registerSettings?.();
      Hooks.on("getActorContextOptions", (app, options) => {
        if (!game.user?.isGM || app.collection !== game.actors) return;
        const actorFor = (row) => game.actors.get((row?.[0] ?? row)?.closest("[data-entry-id]")?.dataset.entryId);
        options.push({
          label: translationKey("Board." + service.kind),
          icon: service.kind === "merchant" ? "fa-solid fa-store" : "fa-solid fa-box-open",
          visible: (row) => {
            const actor = actorFor(row);
            const data = actor?.getFlag?.("item-piles", "data");
            return data?.enabled && data.type === service.kind && serviceEnabled(type) && editableActor(actor);
          },
          onClick: (_event, row) => configure(service, actorFor(row)).catch((e) => reportError(text("error"), e)),
        });
      });
    },
    async activate(host) {
      if (!serviceEnabled(type)) return;
      if (!services.size) registerAliases();
      services.set(service.kind, service);
      registerGMRequest(handler(service), (request, context) => receive(service, request, context));
      if (host.hooks.PRE_OPEN_INTERFACE)
        Hooks.on(host.hooks.PRE_OPEN_INTERFACE, (station, actor, options = {}) => {
          if (
            station?.getFlag?.("item-piles", "data")?.type !== service.kind ||
            variant(station, service.kind) !== type
          )
            return;
          const intent = native.get(station);
          if (intent && (intent.actor ?? null) === (actor || null)) {
            native.delete(station);
            if (service.kind === "container" && options.tokenUuid) options.remote = false;
            return;
          }
          if (!visitable(service, station)) return false;
          const token = options.tokenUuid ? foundry.utils.fromUuidSync(options.tokenUuid) : station.token;
          void show(service, station, actor || game.user.character, token);
          return false;
        });
      return host.API.registerItemPileType(
        type,
        text(service.kind),
        {},
        { kind: service.kind === "merchant" ? "merchant" : "physical" },
      );
    },
  };
}
