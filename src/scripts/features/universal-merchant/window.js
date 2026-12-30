import { MODULE_ID, translationKey } from "../../constants.ts";
import { SvelteApplication } from "../../applications/svelte-application.ts";
import { catalog, checkActor } from "./catalog.js";
import Merchant from "./merchant.svelte";

class MerchantWindow extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 820, height: 590 },
    window: { title: translationKey("UniversalMerchant.Title"), icon: "fa-solid fa-store", resizable: true },
  };
  component = Merchant;

  async _renderHTML() {
    const actor = this.actor;
    checkActor(actor);
    return { name: actor.token?.name ?? actor.name, img: actor.img, catalog: () => catalog(actor) };
  }
}

export function open(actor) {
  checkActor(actor);
  const id = "universal-merchant-qol-" + actor.uuid.replaceAll(".", "-");
  const app = foundry.applications.instances.get(id) ?? new MerchantWindow({ id });
  app.actor = actor;
  return app.render({ force: true });
}
