import { SvelteApplication } from "../../../applications/svelte-application.ts";
import { MODULE_ID, translationKey } from "../../../constants.ts";
import { resolve, scheduleOf, merchantPolicy } from "../targets/resolve.js";
import { submit } from "../runtime/gm.js";
import { changed, controller } from "../runtime/access.js";
import type { Schedule, Family } from "../core/types.ts";
import Editor from "./closing-time.svelte";

/** Collect the current target, schedule and provider diagnostics for the editor. */
export function model(actor: Actor) {
  const target = resolve(actor, false);
  if (!target) throw Error("invalid");
  const p = controller.current;
  const now = p?.snapshot();
  const data: Schedule = structuredClone(
    scheduleOf(actor) ?? {
      schemaVersion: 1,
      revision: 0,
      enabled: false,
      family: target.family,
      binding: { provider: p?.id, calendarKey: now?.calendarKey },
      defaultState: "closed",
      override: "auto",
      hideTokenWhenClosed: false,
      rules: [],
    },
  );
  const family = target.family as Family;
  const catalog = controller.catalog().map((entry) => {
    const diagnostic = entry.diagnose();
    const format = (dep: { moduleId: string }) => dep.moduleId + " " + (game.modules.get(dep.moduleId)?.version ?? "–");
    return {
      id: entry.id,
      name: entry.definition.labelKey,
      reason: diagnostic.ok ? "ready" : diagnostic.reason === "conflict" ? "calendarConflict" : diagnostic.reason,
      moduleId: diagnostic.ok ? undefined : diagnostic.moduleId,
      required: entry.definition.requires.map((group) => group.anyOf.map(format).join(" / ")).join(", "),
      optional: entry.definition.optional.map(format).join(", "),
    };
  });
  return {
    p,
    now,
    catalog,
    selected: controller.selected,
    type: String(target.type),
    family,
    policy: merchantPolicy(target),
    uuid: String(target.uuid),
    name: actor.name,
    calendar: p?.name ?? game.time.calendar?.name,
    data,
    /** Submit a draft with its original revision for active GM validation. */
    save: (draft: Schedule, remap: boolean) => submit(actor, target.type, draft, remap),
  };
}
export type EditorView = ReturnType<typeof model> & {
  /** Close the window without submitting the draft. */
  cancel: () => void;
};
class EditorApplication extends SvelteApplication<EditorView> {
  static override DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    tag: "section",
    position: { width: 720, height: 700 },
    window: { title: translationKey("ClosingTime.title"), icon: "fa-solid fa-clock", resizable: true },
  };
  protected component = Editor;
  actor!: Actor;
  listener?: number;
  clock?: number;
  protected override async _renderHTML() {
    this.listener ??= Hooks.on(changed, () => {
      if (this.rendered) void this.render();
    });
    this.clock ??= Hooks.on(MODULE_ID + ".closingTimeClock", () => {
      if (this.rendered) void this.render();
    });
    return {
      ...model(this.actor),
      cancel: () => {
        void this.close();
      },
    };
  }
  protected override _tearDown(options: Parameters<SvelteApplication<EditorView>["_tearDown"]>[0]) {
    if (this.listener !== undefined) Hooks.off(changed, this.listener);
    if (this.clock !== undefined) Hooks.off(MODULE_ID + ".closingTimeClock", this.clock);
    super._tearDown(options);
  }
}
/** Open a fresh schedule editor for the given actor. */
export async function edit(actor: Actor) {
  const app = new EditorApplication();
  app.actor = actor;
  await app.render({ force: true });
}
