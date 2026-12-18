<script lang="ts">
    import { untrack } from "svelte";
    import { translationKey } from "../../constants.ts";
    import type { LootView, ReviewProps } from "../reviews.ts";

    let { view, update }: ReviewProps<LootView, string> = $props();
    const text = (key: string) => game.i18n.localize(translationKey(`SceneLoot.${key}`));
    let pile = $state(untrack(() => view.choices[0].inventory));
    const choice = $derived(view.choices.find((entry) => entry.inventory === pile));
    const rows = $derived(view.rows.filter((entry) => entry.inventory !== pile));

    $effect(() => {
        update(choice && rows.length ? choice.inventory : null);
    });
</script>

<section data-scene-loot>
    <label>
        {text(view.split ? "Source" : "Destination")}
        <select name="pile" bind:value={pile} required>
            {#each view.choices as entry (entry.inventory)}
                <option value={entry.inventory}>{entry.name}</option>
            {/each}
        </select>
    </label>
    <div aria-live="polite">
        <strong>{text(view.split ? "Recipients" : "Sources")} · {rows.length}</strong>
        <ul>
            {#each rows as row (row.inventory)}
                <li>
                    {row.name}{#if row.cleanup}<small>{text("Cleanup")}</small>{/if}
                </li>
            {/each}
        </ul>
        {#if view.split && choice}
            {#if !choice.shareItems}<p>{text("CurrencyOnly")}</p>{/if}
            {#if choice.cleanup}<p>{text("Cleanup")}</p>{/if}
        {/if}
    </div>
</section>

<style>
    section,
    label {
        display: grid;
        gap: 0.5rem;
    }
    ul {
        max-height: 40vh;
        overflow-y: auto;
        margin: 0.5rem 0;
    }
    li {
        padding: 0.25rem;
        overflow-wrap: anywhere;
    }
    small {
        display: block;
        font-style: italic;
    }
    p {
        border-inline-start: 3px solid var(--color-level-warning, #b57824);
        padding-inline-start: 0.6rem;
    }
</style>
