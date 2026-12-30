import { flushSync, mount, unmount, type Component } from "svelte";
import { translationKey } from "../constants.ts";

export interface TransferItem {
  aliases?: string[];
  id: string;
  name: string;
  img?: string;
  quantity: number;
}

export interface TransferView {
  source: string;
  items: TransferItem[];
  preferredTarget: string;
  /** Read transferable stacks when the owner selects the right-hand inventory. */
  targetItems: (uuid: string) => TransferItem[];
  targets: { uuid: string; name: string }[];
}

export interface Selection {
  reverse: boolean;
  target: string;
  entries: { _id: string; quantity: number }[];
}

export interface Inventory {
  inventory: string;
  name: string;
  img?: string;
  selected?: boolean;
  cleanup?: boolean;
}

export interface LootView {
  split: boolean;
  rows: Inventory[];
  choices: (Inventory & { shareItems: boolean })[];
  /** Read the selected pile's transferable contents for the GM preview. */
  contents: (uuid: string) => TransferItem[];
}

export interface LootSelection {
  pile: string;
  rows: string[];
  publish: boolean;
}

export interface ReviewProps<View, Result> {
  view: View;
  /** Enable submission only while this review has a valid selection. */
  update: (result: Result | null) => void;
}

/** Keep Foundry in charge of the modal, focus, keyboard handling and cancellation. */
async function prompt<View, Result>(
  component: Component<ReviewProps<View, Result>>,
  view: View,
  key: string,
  width = 520,
): Promise<Result | null> {
  const title = game.i18n.localize(translationKey(key));
  const content = document.createElement("div");
  let submit: HTMLButtonElement | null = null;
  let selection: Result | null = null;
  function update(value: Result | null) {
    selection = value;
    if (submit) submit.disabled = value === null;
  }
  const instance = mount(component, { target: content, props: { view, update } });
  try {
    flushSync();
    const result = await foundry.applications.api.DialogV2.prompt({
      window: { title },
      position: { width, height: "auto" },
      content,
      modal: true,
      rejectClose: false,
      render(_event, dialog) {
        // DialogV2 serializes content to HTML. Attach the mounted component with its live listeners.
        dialog.element.querySelector(".dialog-content")!.replaceChildren(content);
        submit = dialog.element.querySelector<HTMLButtonElement>('button[data-action="ok"],button[type="submit"]');
        if (submit) submit.disabled = selection === null;
      },
      ok: {
        label: title,
        callback() {
          flushSync();
          return selection;
        },
      },
    });
    // Only the value produced by this component can authorize the caller's operation.
    return result === selection ? selection : null;
  } finally {
    await unmount(instance);
  }
}

/** Load each review only when needed. The service revalidates the submitted IDs against live documents. */
export const reviews = {
  /** Ask the owner for a destination and the amounts to move. */
  async transfer(view: TransferView) {
    const { default: TransferSelection } = await import("./components/transfer-selection.svelte");
    return prompt<TransferView, Selection>(
      TransferSelection,
      view,
      "Transfer.MoveSelection",
      Math.min(880, window.innerWidth - 24),
    );
  },
  /** Ask the GM for the source or destination pile. */
  async sceneLoot(view: LootView) {
    const { default: SceneLoot } = await import("./components/scene-loot.svelte");
    return prompt<LootView, LootSelection>(
      SceneLoot,
      view,
      view.split ? "SceneLoot.Split" : "SceneLoot.Collect",
      Math.min(780, window.innerWidth - 24),
    );
  },
};
