<script lang="ts">
    import type { Readable } from "svelte/store";
    import type { SettingsView } from "../module-settings.ts";
    import { translationKey } from "../../constants.ts";
    import { reportError } from "../../logger.ts";
    import { getDebugEnabled, setDebugEnabled } from "../../settings.ts";
    import { debugEnabled } from "../../stores/debug.ts";

    let { view }: { view: Readable<SettingsView> } = $props();
    let saving = $state(false);

    function localize(key: string) {
        return game.i18n.localize(translationKey(key));
    }

    async function toggleDebug() {
        if (saving) return;
        saving = true;
        try {
            await setDebugEnabled(!getDebugEnabled());
        } catch (error) {
            reportError("Updating debug logging", error);
        } finally {
            saving = false;
        }
    }
</script>

<div class="module-settings">
    <header class="module-settings__header">
        <img class="module-settings__icon" src={$view.icon} alt="" width="56" height="56" />
        <div>
            <p class="module-settings__eyebrow">{$view.moduleTitle}</p>
            <h2>{localize("Application.Title")}</h2>
        </div>
    </header>

    <p class="module-settings__description">{localize("Application.Description")}</p>

    <div class="module-settings__setting">
        <span>{localize("Application.DebugLabel")}</span>
        <strong class:enabled={$debugEnabled} aria-live="polite">
            {localize($debugEnabled ? "Application.Enabled" : "Application.Disabled")}
        </strong>
    </div>

    <button type="button" onclick={toggleDebug} disabled={saving} aria-pressed={$debugEnabled}>
        <i class="fa-solid fa-bug" aria-hidden="true"></i>
        {localize($debugEnabled ? "Application.DisableDebug" : "Application.EnableDebug")}
    </button>

    {#if $view.issueTrackerUrl}
        <a href={$view.issueTrackerUrl} target="_blank" rel="noopener noreferrer">{localize("Settings.ReportIssue")}</a>
    {/if}

    <footer class="module-settings__footer">
        <span>{localize("Application.Note")}</span>
        <span>{$view.version}</span>
    </footer>
</div>

<style>
    .enabled {
        color: var(--color-level-success, #34815c);
    }

    button:disabled {
        cursor: progress;
    }
</style>
