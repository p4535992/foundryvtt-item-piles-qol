<script lang="ts">
    import type { Readable } from "svelte/store";
    import { translationKey } from "../../constants.ts";

    type Table = { uuid: string; name: string; source: string; img?: string };
    type Stock = { item: { name: string; img?: string }; quantity: number };
    type Preview = { entries: Stock[]; empty: string[]; skipped: string[] };
    type Catalog = { browse: (query: string) => Table[] };
    let {
        view,
    }: {
        view: Readable<{
            name: string;
            img: string;
            brt: boolean;
            auctioneer: boolean;
            catalog: () => Promise<Catalog>;
            draw: (selection: { uuid: string; draws: number }[]) => Promise<Preview>;
            apply: (type: string, entries: Stock[]) => Promise<void>;
        }>;
    } = $props();
    const text = (key: string, data: Record<string, string> = {}) =>
        game.i18n.format(translationKey("Builder." + key), data);
    const kinds = [
        { id: "merchant", icon: "fa-store" },
        { id: "auctioneer-qol", icon: "fa-gavel" },
        { id: "pile", icon: "fa-coins" },
    ];
    let useTables = $state(false),
        busy = $state(false),
        error = $state("");
    let catalog = $state.raw<Catalog>(),
        loading = $state(false);
    let query = $state(""),
        limit = $state(35);
    let tables = $state<{ table: Table; draws: number }[]>([]);
    let preview = $state.raw<Preview>();
    const matches = $derived(
        (catalog?.browse(query) ?? []).filter((t) => !tables.some((s) => s.table.uuid === t.uuid)),
    );
    async function load() {
        if (catalog || loading) return;
        loading = true;
        error = "";
        try {
            catalog = await $view.catalog();
        } catch (e) {
            error = String(e);
        } finally {
            loading = false;
        }
    }
    async function run(task: () => Promise<unknown>) {
        if (busy) return;
        busy = true;
        error = "";
        try {
            await task();
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
        } finally {
            busy = false;
        }
    }
</script>

<div class="builder">
    <header><img src={$view.img} alt="" /><strong>{$view.name}</strong></header>
    <label class="mode"
        ><input
            type="checkbox"
            disabled={busy}
            bind:checked={useTables}
            onchange={(event) => {
                error = "";
                if (event.currentTarget.checked) void load();
            }}
        />{text("UseTables")}</label
    >
    {#if useTables}
        {#if preview}
            <section>
                <h3>{text("Drawn")}</h3>
                <ul class="results">
                    {#each preview.entries as row (row)}<li>
                            <span>{row.item.name}</span><strong>× {row.quantity}</strong>
                        </li>{/each}
                </ul>
                {#if preview.empty.length}<p>{text("Empty", { names: preview.empty.join(", ") })}</p>{/if}
                {#if preview.skipped.length}<p>{text("Skipped", { names: preview.skipped.join(", ") })}</p>{/if}
                <button
                    type="button"
                    disabled={busy}
                    onclick={() => {
                        preview = undefined;
                        error = "";
                    }}>{text("Edit")}</button
                >
            </section>
        {:else}
            <section>
                <label>{text("Search")}<input type="search" bind:value={query} oninput={() => (limit = 35)} /></label>
                {#if loading}<p role="status">{text("Loading")}</p>
                {:else if catalog}
                    <div class="results choices">
                        {#each matches.slice(0, limit) as table (table.uuid)}
                            <button type="button" disabled={busy} onclick={() => tables.push({ table, draws: 1 })}
                                ><span>{table.name}<small>{table.source}</small></span><i
                                    class="fa-solid fa-plus"
                                    aria-hidden="true"
                                ></i></button
                            >
                        {:else}<p>{text("NoMatches")}</p>{/each}
                        {#if matches.length > limit}<button type="button" onclick={() => (limit += 35)}
                                >{text("More")}</button
                            >{/if}
                    </div>
                {:else}<button type="button" onclick={load}>{text("Retry")}</button>{/if}
                {#if tables.length}
                    <ul class="selected">
                        {#each tables as row (row.table.uuid)}
                            <li>
                                <span>{row.table.name}<small>{row.table.source}</small></span>
                                <label
                                    >{text("Draws")}<input
                                        type="number"
                                        min="1"
                                        step="1"
                                        disabled={busy}
                                        bind:value={row.draws}
                                    /></label
                                >
                                <button
                                    type="button"
                                    disabled={busy}
                                    aria-label={text("Remove", { name: row.table.name })}
                                    onclick={() => (tables = tables.filter((r) => r.table.uuid !== row.table.uuid))}
                                    ><i class="fa-solid fa-xmark" aria-hidden="true"></i></button
                                >
                            </li>
                        {/each}
                    </ul>
                {/if}
                <button
                    type="button"
                    disabled={busy ||
                        !tables.length ||
                        tables.some((r) => !Number.isSafeInteger(r.draws) || r.draws < 1)}
                    onclick={() =>
                        run(async () => {
                            preview = await $view.draw(tables.map((r) => ({ uuid: r.table.uuid, draws: r.draws })));
                        })}
                >
                    <i class="fa-solid fa-dice" aria-hidden="true"></i>{text($view.brt ? "DrawBRT" : "Draw")}
                </button>
            </section>
        {/if}
    {/if}
    {#if error}<p role="alert">{error}</p>{/if}
    {#if !useTables || preview?.entries.length}
        <section>
            <h3>{text("Convert")}</h3>
            <div class="actions">
                {#each kinds.filter((kind) => kind.id !== "auctioneer-qol" || $view.auctioneer) as kind (kind.id)}
                    <button
                        type="button"
                        data-kind={kind.id}
                        disabled={busy}
                        onclick={() => run(() => $view.apply(kind.id, useTables ? preview!.entries : []))}
                        ><i class={"fa-solid " + kind.icon} aria-hidden="true"></i>{text(kind.id)}</button
                    >
                {/each}
            </div>
        </section>
    {/if}
</div>

<style>
    .builder,
    section,
    .selected {
        display: grid;
        gap: 0.6rem;
        min-width: 0;
    }
    .builder {
        max-height: 70vh;
        overflow: auto;
        padding: 0.25rem;
    }
    header,
    .mode,
    .actions,
    li,
    .choices button,
    .selected label {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    header img {
        width: 3rem;
        height: 3rem;
        object-fit: cover;
        border: 0;
        border-radius: 4px;
    }
    header strong {
        font-size: 1.15em;
    }
    section > label {
        display: grid;
        gap: 0.25rem;
    }
    .results,
    .selected {
        max-height: 12rem;
        overflow: auto;
        list-style: none;
        padding: 0.2rem;
        margin: 0;
    }
    .choices {
        display: grid;
        gap: 0.25rem;
    }
    .choices button,
    li {
        justify-content: space-between;
    }
    .choices button {
        text-align: start;
        white-space: normal;
        height: auto;
        min-height: 2.7rem;
        line-height: 1.2;
        padding: 0.35rem 0.5rem;
    }
    li > span,
    .choices span {
        flex: 1;
        overflow-wrap: anywhere;
    }
    li {
        padding: 0.2rem 0;
    }
    small {
        display: block;
        color: var(--color-text-secondary);
    }
    .selected input {
        width: 3.8rem;
    }
    .selected button {
        width: auto;
    }
    h3,
    p {
        margin: 0;
    }
    .actions {
        flex-wrap: wrap;
    }
    .actions button {
        flex: 1 1 8rem;
        height: auto;
        min-height: 2rem;
        white-space: normal;
    }
</style>
