<script lang="ts">
    import { untrack } from "svelte";
    import { translationKey } from "../../constants.ts";
    import type { ReviewProps, Selection, TransferView } from "../reviews.ts";

    let { view, update }: ReviewProps<TransferView, Selection> = $props();
    const text = (key: string) => game.i18n.localize(translationKey(`Transfer.${key}`));
    let target = $state(untrack(() => view.targets[0].uuid));
    let filter = $state("");
    let rows = $state(
        untrack(() =>
            view.items.map((item) => ({
                ...item,
                checked: false,
                amount: item.quantity as number | undefined,
            })),
        ),
    );
    const query = $derived(filter.trim().toLocaleLowerCase());
    const visible = $derived(rows.filter((row) => row.name.toLocaleLowerCase().includes(query)));
    const selected = $derived(rows.filter((row) => row.checked));

    $effect(() => {
        const entries: Selection["entries"] = [];
        for (const row of selected) {
            const amount = row.amount;
            if (amount === undefined || !Number.isSafeInteger(amount) || amount < 1 || amount > row.quantity) {
                update(null);
                return;
            }
            entries.push({ _id: row.id, quantity: amount });
        }
        update(entries.length && view.targets.some((actor) => actor.uuid === target) ? { target, entries } : null);
    });
</script>

<section data-transfer-selection>
    <strong>{view.source}</strong>
    <label>
        {text("Target")}
        <select name="target" bind:value={target} required>
            {#each view.targets as actor (actor.uuid)}
                <option value={actor.uuid}>{actor.name}</option>
            {/each}
        </select>
    </label>
    <p>{text("BatchHint")}</p>
    <input type="search" aria-label={text("Search")} placeholder={text("Search")} bind:value={filter} />
    <div class="inventory">
        <table>
            <thead>
                <tr>
                    <th scope="col">{text("Item")}</th>
                    <th scope="col">{text("Amount")}</th>
                </tr>
            </thead>
            <tbody>
                {#each visible as row (row.id)}
                    <tr class:chosen={row.checked}>
                        <td>
                            <label>
                                <input name="item" type="checkbox" value={row.id} bind:checked={row.checked} />
                                {row.name}
                            </label>
                        </td>
                        <td>
                            <input
                                type="number"
                                aria-label={`${text("Amount")} · ${row.name}`}
                                min="1"
                                max={row.quantity}
                                step="1"
                                required
                                disabled={!row.checked}
                                bind:value={row.amount}
                            />
                            / {row.quantity}
                        </td>
                    </tr>
                {:else}
                    <tr><td colspan="2">{text("NoMatches")}</td></tr>
                {/each}
            </tbody>
        </table>
    </div>
    <output aria-live="polite">{text("Selected")} · {selected.length} / {rows.length}</output>
</section>

<style>
    section {
        display: grid;
        gap: 0.6rem;
    }
    section > label {
        display: grid;
        gap: 0.25rem;
    }
    .inventory {
        max-height: 40vh;
        overflow-y: auto;
    }
    table {
        margin: 0;
        width: 100%;
    }
    th,
    td {
        padding: 0.4rem;
        text-align: left;
    }
    td label {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        overflow-wrap: anywhere;
    }
    td:last-child {
        white-space: nowrap;
    }
    input[type="number"] {
        width: 5rem;
    }
    .chosen {
        background-color: color-mix(in srgb, currentColor 9%, transparent);
    }
    output {
        font-weight: bold;
        text-align: right;
    }
</style>
