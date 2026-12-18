import type { ApplicationClosingOptions, ApplicationRenderOptions } from "@client/applications/_types.mjs";
import { flushSync, mount, unmount, type Component } from "svelte";
import { writable, type Readable, type Writable } from "svelte/store";
import { reportError } from "../logger.ts";

/** Let Foundry manage the window frame and Svelte own its content and subscriptions. */
export abstract class SvelteApplication<State> extends foundry.applications.api.ApplicationV2 {
  protected abstract component: Component<{ view: Readable<State> }>;
  #root?: { target: HTMLElement; instance: object; view: Writable<State> };

  /** Supply a fresh view model for each Foundry render. */
  protected abstract _renderHTML(context: object, options: ApplicationRenderOptions): Promise<State>;

  /** Update the mounted component in place so local input and focus survive a render. */
  protected override _replaceHTML(state: State, content: HTMLElement) {
    if (this.#root?.target === content) {
      this.#root.view.set(state);
    } else {
      this.#unmount();
      const view = writable(state);
      content.replaceChildren();
      const instance = mount(this.component, { target: content, props: { view } });
      this.#root = { target: content, instance, view };
    }
    // Foundry measures auto-sized windows immediately after replacing their content.
    flushSync();
  }

  /** Release the component even if Foundry is closing an already detached frame. */
  protected override _tearDown(options: ApplicationClosingOptions) {
    try {
      this.#unmount();
    } finally {
      super._tearDown(options);
    }
  }

  #unmount() {
    if (!this.#root) return;
    const { instance } = this.#root;
    this.#root = undefined;
    void unmount(instance).catch((error) => reportError("Unmounting the application", error));
  }
}
