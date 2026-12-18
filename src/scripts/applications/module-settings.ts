import type { Component } from "svelte";
import type { Readable } from "svelte/store";
import { getModuleVersion, MODULE_ID, MODULE_PATH, MODULE_TITLE } from "../constants.ts";
import { getIssueTrackerUrl } from "../settings.ts";
import { SvelteApplication } from "./svelte-application.ts";
import ModuleSettings from "./components/module-settings.svelte";

/** Values refreshed by Foundry each time the settings window renders. */
export interface SettingsView {
  moduleTitle: string;
  version: string;
  icon: string;
  issueTrackerUrl: string | null;
}

/** Render the client diagnostics component inside a native Foundry window. */
export class ModuleSettingsApplication extends SvelteApplication<SettingsView> {
  static override DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-settings`,
    classes: [MODULE_ID],
    tag: "section",
    position: { width: 460, height: "auto" as const },
    window: { title: MODULE_TITLE, icon: "fa-solid fa-gears", resizable: false },
  };

  protected component: Component<{ view: Readable<SettingsView> }> = ModuleSettings;

  /** Refresh installed metadata without replacing the mounted Svelte component. */
  protected override async _renderHTML(): Promise<SettingsView> {
    return {
      moduleTitle: MODULE_TITLE,
      version: getModuleVersion(),
      icon: `${MODULE_PATH}/assets/module-icon.svg`,
      issueTrackerUrl: getIssueTrackerUrl(),
    };
  }
}
