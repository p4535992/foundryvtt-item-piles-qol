import { MODULE_ID, translationKey } from "../../constants.ts";
import { SvelteApplication } from "../../applications/svelte-application.ts";
import Distribution from "../../applications/components/loot-distribution.svelte";
import { distributionView } from "./distribution.js";

export class LootDistribution extends SvelteApplication {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 720 },
    window: { title: translationKey("SceneLoot.Distribution"), icon: "fa-solid fa-box-open", resizable: true },
  };
  component = Distribution;
  constructor(message, onClose) {
    super({ id: MODULE_ID + "-loot-" + message.id });
    this.message = message;
    this.onClose = onClose;
  }
  async _renderHTML() {
    return distributionView(this.message);
  }
  _tearDown(options) {
    this.onClose();
    return super._tearDown(options);
  }
}
