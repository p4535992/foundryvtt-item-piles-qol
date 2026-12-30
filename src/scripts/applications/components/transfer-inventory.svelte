<script lang="ts">
    import { untrack } from "svelte";
    import { translationKey } from "../../constants.ts";
    import type { Selection, TransferItem } from "../reviews.ts";

    let {
        name,
        direction,
        items,
        blocked,
        changed,
    }: {
        name: string;
        direction: string;
        items: TransferItem[];
        blocked: boolean;
        changed: (entries: Selection["entries"] | null) => void;
    } = $props();
    const text = (key: string) => game.i18n.localize(translationKey(`Transfer.${key}`));
    let filter = $state("");
    let searchField: HTMLInputElement;
    let rows = $state(
        untrack(() => items.map((item) => ({ ...item, checked: false, amount: item.quantity as number | undefined }))),
    );
    const query = $derived(filter.trim().toLocaleLowerCase());
    const visible = $derived(
        rows.filter(
            (row) =>
                row.name.toLocaleLowerCase().includes(query) ||
                row.aliases?.some((alias) => alias.toLocaleLowerCase().includes(query)),
        ),
    );
    const checked = $derived(rows.filter((row) => row.checked));
    function clearSelection() {
        for (const row of checked) row.checked = false;
        searchField.focus();
    }
    $effect(() => {
        const entries: Selection["entries"] = [];
        for (const row of checked) {
            const amount = row.amount;
            if (amount === undefined || !Number.isSafeInteger(amount) || amount < 1 || amount > row.quantity) {
                changed(null);
                return;
            }
            entries.push({ _id: row.id, quantity: amount });
        }
        changed(entries);
    });
</script>

<section aria-label={name}>
    <header><strong>{name}</strong><span>{direction}</span></header>
    <input
        type="search"
        aria-label={text("Search") + " · " + name}
        placeholder={text("Search")}
        bind:this={searchField}
        bind:value={filter}
    />
    <div class="inventory">
        {#if visible.length}
            <table>
                <thead><tr><th>{text("Item")}</th><th>{text("Amount")}</th></tr></thead>
                <tbody
                    >{#each visible as row (row.id)}
                        <tr class:chosen={row.checked}>
                            <td
                                ><label
                                    ><input
                                        name="item"
                                        type="checkbox"
                                        value={row.id}
                                        disabled={blocked}
                                        bind:checked={row.checked}
                                    />
                                    {#if row.img}<img
                                            src={row.img}
                                            alt=""
                                            width="24"
                                            height="24"
                                        />{/if}{row.name}</label
                                ></td
                            >
                            <td
                                ><input
                                    type="number"
                                    aria-label={text("Amount") + " · " + row.name}
                                    min="1"
                                    max={row.quantity}
                                    step="1"
                                    required
                                    disabled={!row.checked || blocked}
                                    bind:value={row.amount}
                                />
                                / {row.quantity}</td
                            >
                        </tr>
                    {/each}</tbody
                >
            </table>
        {:else}<p>{text(rows.length ? "NoMatches" : "NoSelectionItems")}</p>{/if}
    </div>
    <div class="selection-summary">
        <output aria-live="polite">{text("Selected")} · {checked.length} / {rows.length}</output>
        {#if checked.length}
            <button type="button" class="clear-selection" onclick={clearSelection}>{text("ClearStacks")}</button>
        {/if}
    </div>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        min-width: 0;
        border: 1px solid var(--color-border-light-2, #8886);
        padding: 0.6rem;
        border-radius: 4px;
    }
    header {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.3rem;
    }
    header span {
        font-size: 0.85em;
    }
    .inventory {
        max-height: 37vh;
        overflow: auto;
        min-height: 4rem;
    }
    table {
        margin: 0;
        width: 100%;
    }
    th,
    td {
        padding: 0.3rem;
        text-align: left;
    }
    td label {
        display: flex;
        align-items: center;
        gap: 0.3rem;
        overflow-wrap: anywhere;
    }
    img {
        object-fit: cover;
        border: 0;
    }
    td:last-child {
        white-space: nowrap;
    }
    input[type="number"] {
        width: 3.4rem;
    }
    .chosen {
        background-color: color-mix(in srgb, currentColor 9%, transparent);
    }
    .selection-summary {
        margin-top: auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem;
    }
    .clear-selection {
        width: auto;
    }
    output {
        font-size: 0.9em;
        font-weight: 600;
    }
</style>
