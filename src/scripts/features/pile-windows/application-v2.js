/** Foundry supplies the V2 frame. The body and its subscriptions belong to Svelte 4. */
export class PileWindowV2 extends foundry.applications.api.ApplicationV2 {
  static #open = new Map();
  #body;
  #component;
  #Shell;
  #actor;
  #playerActor;
  #controls;

  get station() {
    return this.#actor;
  }

  static async show(definition, options) {
    const actor = options.bankerActor ?? options.auctioneer;
    const id = `${definition.id}-${actor.uuid.replaceAll(".", "-")}`;
    const existing = this.#open.get(id);
    if (existing) {
      existing.bringToFront();
      return existing;
    }
    const app = new this({
      id,
      classes: [definition.css],
      position: definition.position,
      window: { title: actor.name, resizable: definition.resizable, minimizable: true },
    });
    app.#Shell = definition.Shell;
    app.#actor = actor;
    app.#playerActor = options.playerActor;
    app.#controls = definition.controls;
    this.#open.set(id, app);
    try {
      await app.render({ force: true });
      return app;
    } catch (error) {
      this.#open.delete(id);
      app.#component?.$destroy();
      throw error;
    }
  }

  async _renderHTML() {
    if (!this.#component) {
      this.#body = document.createElement("div");
      this.#body.style.display = "contents";
      this.#component = new this.#Shell({
        target: this.#body,
        props: {
          actor: this.#actor,
          ...(this.#playerActor ? { playerActor: this.#playerActor } : {}),
          closeWindow: () => this.close(),
        },
      });
    }
    return this.#body;
  }

  _replaceHTML(body, content) {
    if (body.parentElement !== content) content.replaceChildren(body);
  }

  _getHeaderControls() {
    const controls = super._getHeaderControls();
    if (!this.#controls || !game.user.isGM) return controls;
    return [
      {
        action: "open-sheet",
        icon: "fas fa-user",
        label: "ITEM-PILES.Inspect.OpenSheet",
        onClick: () => this.#actor.sheet.render({ force: true, bypassItemPiles: true }),
      },
      {
        action: "configure-pile",
        icon: "fas fa-box-open",
        label: "ITEM-PILES.HUD.Configure",
        onClick: () => game.itempiles.API.showItemPileConfig(this.#actor),
      },
      ...controls,
    ];
  }

  _tearDown(options) {
    try {
      this.#component?.$destroy();
    } finally {
      this.#component = undefined;
      PileWindowV2.#open.delete(this.id);
      super._tearDown(options);
    }
  }
}
