import { MODULE_ID, translationKey } from "../../constants.ts";
import { SvelteApplication } from "../../applications/svelte-application.ts";
import Builder from "../../applications/components/pile-builder.svelte";
import { documentSearch } from "../../lib/document-search.js";
import { applyStock, drawStock, message } from "./stock.js";
import { enabled, serviceEnabled } from "../common/feature-settings.js";

const applying = new Set();
class BuilderWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 570, height: "auto" },
    window: {
      title: translationKey("Builder.Title"),
      icon: "fa-solid fa-box-open",
      resizable: true,
    },
  };
  component = Builder;
  async _renderHTML() {
    const actor = this.actor;
    return {
      name: actor.name,
      img: actor.img,
      brt: !!game.modules.get("better-rolltables")?.active,
      auctioneer: serviceEnabled("auctioneer-qol"),
      catalog: () => documentSearch("RollTable", message("World")),
      draw: (selections) => drawStock(actor, selections),
      apply: async (type, entries) => {
        if (!enabled("enablePileBuilder") || !serviceEnabled(type)) throw new Error(message("ActorUnavailable"));
        if (applying.has(actor.uuid)) throw new Error(message("Busy"));
        applying.add(actor.uuid);
        try {
          if (type === "auctioneer-qol" && entries.length) {
            const { chooseAuctionDelivery, publishLots } = await import("./auction.js");
            const terms = await chooseAuctionDelivery(actor);
            if (!terms || typeof terms !== "object") return;
            await applyStock(actor, type, terms.publish ? [] : entries);
            if (terms.publish) await publishLots(actor, entries, terms);
          } else await applyStock(actor, type, entries);
          ui.notifications.info(message("Done", { actor: actor.name, type: message(type) }));
          await this.close();
        } finally {
          applying.delete(actor.uuid);
        }
      },
    };
  }
}

export function openBuilder(actor) {
  if (!enabled("enablePileBuilder")) return;
  const id = MODULE_ID + "-builder-" + actor.uuid.replaceAll(".", "-");
  const app = foundry.applications.instances.get(id) ?? new BuilderWindow({ id });
  app.actor = actor;
  return app.render({ force: true });
}
