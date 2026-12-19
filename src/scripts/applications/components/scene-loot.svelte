<script lang="ts">
    import { untrack } from "svelte";
    import { translationKey } from "../../constants.ts";
    import type { Inventory, LootSelection, LootView, ReviewProps } from "../reviews.ts";

    let { view, update }: ReviewProps<LootView, LootSelection> = $props();
    const text = (key: string) => game.i18n.localize(translationKey("SceneLoot." + key));
    let pile = $state(untrack(() => view.choices[0].inventory));
    let recipients = $state(untrack(() => view.rows.filter((row) => row.selected).map((row) => row.inventory)));
    let method = $state("public");
    let pileSearch = $state("");
    let rowSearch = $state("");
    const choice = $derived(view.choices.find((entry) => entry.inventory === pile));
    const rows = $derived(view.rows.filter((entry) => entry.inventory !== pile));
    const included = $derived(rows.filter((entry) => !view.split || recipients.includes(entry.inventory)));
    const contents = $derived(view.contents(pile));
    const matches = (entry: Inventory, filter: string) =>
        entry.name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase());
    function toggle(id: string) {
        recipients = recipients.includes(id) ? recipients.filter((r) => r !== id) : [...recipients, id];
    }
    $effect(() => {
        update(
            choice && included.length
                ? { pile, rows: included.map((entry) => entry.inventory), publish: view.split && method === "public" }
                : null,
        );
    });
</script>

{#snippet portrait(entry: Inventory)}
    {#if entry.img && /\.(webm|mp4)(\?|$)/i.test(entry.img)}
        <video src={entry.img} muted aria-hidden="true"></video>
    {:else}<img src={entry.img || "icons/svg/mystery-man.svg"} alt="" />{/if}
    <span>{entry.name}</span>
{/snippet}

<div class="loot-review" data-scene-loot>
    <div class="panels" class:collect={!view.split}>
        <section class="piles">
            <h3>{text(view.split ? "Source" : "Destination")}</h3>
            <input
                type="search"
                bind:value={pileSearch}
                placeholder={text("SearchPiles")}
                aria-label={text("SearchPiles")}
            />
            <div class="cards">
                {#each view.choices.filter((e) => matches(e, pileSearch)) as entry (entry.inventory)}
                    <button
                        type="button"
                        class="tile"
                        data-pile={entry.inventory}
                        aria-pressed={pile === entry.inventory}
                        onclick={() => (pile = entry.inventory)}>{@render portrait(entry)}</button
                    >
                {:else}<small>{text("NoMatches")}</small>{/each}
            </div>
            {#if choice}
                <h4>{text("Contents")} · {choice.name}</h4>
                <ul class="contents">
                    {#each contents as item (item.id)}
                        <li>
                            <img src={item.img || "icons/svg/item-bag.svg"} alt="" />{item.name}<b>×{item.quantity}</b>
                        </li>
                    {:else}<li>{text("Empty")}</li>{/each}
                </ul>
            {/if}
        </section>
        <section class="targets">
            <h3>{text(view.split ? "Recipients" : "Sources")} · {included.length}</h3>
            <input
                type="search"
                bind:value={rowSearch}
                placeholder={text(view.split ? "SearchCharacters" : "SearchPiles")}
                aria-label={text(view.split ? "SearchCharacters" : "SearchPiles")}
            />
            <div class="cards">
                {#each rows.filter((entry) => matches(entry, rowSearch)) as entry (entry.inventory)}
                    {#if view.split}
                        <button
                            type="button"
                            class="tile"
                            data-recipient={entry.inventory}
                            aria-pressed={recipients.includes(entry.inventory)}
                            onclick={() => toggle(entry.inventory)}>{@render portrait(entry)}</button
                        >
                    {:else}
                        <div class="tile" data-source={entry.inventory}>{@render portrait(entry)}</div>
                    {/if}
                {:else}<small>{text("NoMatches")}</small>{/each}
            </div>
            {#if view.split}
                <fieldset>
                    <legend>{text("Method")}</legend>
                    <label
                        ><input type="radio" name="loot-method" value="public" bind:group={method} />{text(
                            "Public",
                        )}</label
                    >
                    <label
                        ><input type="radio" name="loot-method" value="equal" bind:group={method} />{text(
                            "Equal",
                        )}</label
                    >
                </fieldset>
            {/if}
        </section>
    </div>
    {#if view.split && !choice?.shareItems}<p>{text("CurrencyOnly")}</p>{/if}
    {#if view.split ? choice?.cleanup : included.some((row) => row.cleanup)}
        <p>
            <strong
                >{view.split
                    ? choice?.name
                    : included
                          .filter((r) => r.cleanup)
                          .map((r) => r.name)
                          .join(", ")}</strong
            >
            · {text("Cleanup")}
        </p>
    {/if}
</div>

<style>
    .loot-review {
        max-height: 65vh;
        overflow-y: auto;
    }
    .panels {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
    }
    .collect .targets {
        grid-column: 1;
        grid-row: 1;
    }
    .collect .piles {
        grid-column: 2;
    }
    section {
        padding: 0.8rem;
        border: 1px solid var(--color-border-light-2, #8886);
        border-radius: 4px;
        min-width: 0;
    }
    h3,
    h4 {
        margin: 0 0 0.45rem;
    }
    h4,
    fieldset {
        margin-top: 0.8rem;
    }
    input[type="search"] {
        width: 100%;
        margin-bottom: 0.4rem;
    }
    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(8rem, 100%), 1fr));
        gap: 0.4rem;
        max-height: 23vh;
        overflow-y: auto;
        padding: 2px;
        align-content: start;
    }
    .tile {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        height: auto;
        min-width: 0;
        padding: 0.35rem;
        white-space: normal;
        text-align: start;
        justify-content: start;
        overflow-wrap: anywhere;
    }
    .tile img,
    .tile video {
        width: 2.5rem;
        height: 2.5rem;
        object-fit: cover;
        border: 0;
        flex: none;
    }
    .tile[aria-pressed="true"] {
        border-color: #c98033;
        box-shadow: inset 0 0 0 1px #c98033;
    }
    .tile[aria-pressed="false"]:focus:not(:focus-visible) {
        outline: none;
        border-color: var(--color-border-light-2, #8886);
        box-shadow: none;
    }
    .piles .tile[aria-pressed="true"] {
        border-color: #41825b;
        box-shadow: inset 0 0 0 1px #41825b;
    }
    .contents {
        list-style: none;
        margin: 0;
        padding: 0;
        max-height: 20vh;
        overflow: auto;
    }
    .contents li {
        display: flex;
        gap: 0.5rem;
        align-items: center;
        padding: 0.2rem 0;
    }
    .contents img {
        width: 1.6rem;
        height: 1.6rem;
        object-fit: cover;
        border: 0;
    }
    .contents b {
        margin-inline-start: auto;
    }
    fieldset label {
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }
    p {
        margin: 0.6rem 0 0;
    }
    @media (max-width: 620px) {
        .panels {
            grid-template-columns: 1fr;
        }
        .collect .piles {
            grid-column: 1;
            grid-row: 2;
        }
    }
</style>
