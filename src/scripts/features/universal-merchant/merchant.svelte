<script lang="ts">
    import { onMount } from "svelte";
    import type { Readable } from "svelte/store";
    import { translationKey } from "../../constants.ts";
    import { pageSize } from "../common/name-filter.ts";

    type Row = {
        uuid: string;
        name: string;
        aliases: string[];
        img?: string;
        type: string;
        source: string;
        pack?: string;
        variant?: string;
    };
    type Action = () => Promise<unknown>;
    type Offer = Row & {
        description?: string;
        stackable: boolean;
        show: Action;
        quote: (quantity: number) => { label?: string; give: Action; buy?: Action };
    };
    type Catalog = {
        skipped: string[];
        browse: (query: string) => Row[];
        inspect: (uuid: string) => Promise<Offer>;
    };

    let { view }: { view: Readable<{ name: string; img: string; catalog: () => Promise<Catalog> }> } = $props();
    const text = (key: string, values: Record<string, string> = {}) =>
        game.i18n.format(translationKey("UniversalMerchant." + key), values);
    function typeLabel(type: string) {
        const key = CONFIG.Item.typeLabels[type as keyof typeof CONFIG.Item.typeLabels];
        return key ? game.i18n.localize(key) : type;
    }
    function fallbackImage(event: Event) {
        const img = event.currentTarget;
        if (img instanceof HTMLImageElement && !img.src.endsWith("/icons/svg/item-bag.svg"))
            img.src = "icons/svg/item-bag.svg";
    }
    let catalog = $state.raw<Catalog>();
    let offer = $state.raw<Offer>();
    let query = $state(""),
        search = $state(""),
        source = $state(""),
        type = $state("");
    let error = $state(""),
        busy = $state(false),
        limit = $state(pageSize),
        quantity = $state(1);
    let list: HTMLDivElement;
    const items = $derived(catalog?.browse("") ?? []);
    const sources = $derived(
        [...new Map(items.map((row) => [row.pack ?? "world", row.source]))].sort((a, b) => a[1].localeCompare(b[1])),
    );
    const types = $derived(
        [...new Set(items.map((row) => row.type))].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b))),
    );
    const matches = $derived(
        (catalog?.browse(search) ?? []).filter(
            (row) => (!source || (row.pack ?? "world") === source) && (!type || row.type === type),
        ),
    );
    const quote = $derived(Number.isSafeInteger(quantity) && quantity > 0 ? offer?.quote(quantity) : undefined);

    $effect(() => {
        const value = query;
        const timer = setTimeout(() => {
            search = value.trim();
        }, 180);
        return () => clearTimeout(timer);
    });
    function reset() {
        offer = undefined;
        error = "";
        limit = pageSize;
        list?.scrollTo(0, 0);
    }
    async function run(action: Action) {
        if (busy) return;
        busy = true;
        error = "";
        try {
            await action();
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
        } finally {
            busy = false;
        }
    }
    function load() {
        return run(async () => {
            reset();
            catalog = undefined;
            catalog = await $view.catalog();
            if (!sources.some(([key]) => key === source)) source = "";
            if (!types.includes(type)) type = "";
        });
    }
    function choose(uuid: string) {
        return run(async () => {
            offer = undefined;
            quantity = 1;
            offer = await catalog?.inspect(uuid);
        });
    }
    function deliver(action: Action) {
        return run(async () => {
            await action();
            offer = undefined;
        });
    }
    onMount(() => {
        void load();
    });
</script>

<div class="catalog" aria-busy={busy}>
    <div class="filters">
        <input
            type="search"
            aria-label={text("Search")}
            placeholder={text("Search")}
            disabled={busy}
            bind:value={query}
            oninput={reset}
        />
        <select aria-label={text("AllSources")} disabled={busy} bind:value={source} onchange={reset}>
            <option value="">{text("AllSources")}</option>
            {#each sources as [id, label] (id)}
                <option value={id}>{label}</option>
            {/each}
        </select>
        <select aria-label={text("AllTypes")} disabled={busy} bind:value={type} onchange={reset}>
            <option value="">{text("AllTypes")}</option>
            {#each types as id (id)}
                <option value={id}>{typeLabel(id)}</option>
            {/each}
        </select>
        <button type="button" aria-label={text("Refresh")} title={text("Refresh")} disabled={busy} onclick={load}>
            <i class="fa-solid fa-rotate" class:fa-spin={busy}></i>
        </button>
    </div>
    {#if catalog?.skipped.length}<p role="status">{text("Skipped", { names: catalog.skipped.join(", ") })}</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="panes">
        <section>
            <strong role="status"
                >{!catalog && busy ? text("Loading") : text("Count", { count: String(matches.length) })}</strong
            >
            <div class="results" bind:this={list}>
                {#each matches.slice(0, limit) as row (row.uuid)}
                    <button
                        class="result"
                        type="button"
                        disabled={busy || query.trim() !== search}
                        title={row.uuid}
                        aria-pressed={row.uuid === offer?.uuid}
                        onclick={() => choose(row.uuid)}
                    >
                        <img src={row.img || "icons/svg/item-bag.svg"} alt="" loading="lazy" onerror={fallbackImage} />
                        <span
                            ><strong>{row.name}</strong>
                            {#if row.aliases.length}<small>{row.aliases.join(" · ")}</small>{/if}
                            <small>{row.source} · {typeLabel(row.type)}</small>
                        </span>
                        {#if row.variant}<small class="variant">{row.variant}</small>{/if}
                    </button>
                {/each}
                {#if matches.length > limit}
                    <button type="button" disabled={busy} onclick={() => (limit += pageSize)}>{text("More")}</button>
                {:else if catalog && !matches.length}
                    <p>{text("Empty")}</p>
                {/if}
            </div>
        </section>
        <aside>
            <header>
                <img src={$view.img} alt="" /><span
                    ><small>{text("Recipient")}</small><strong>{$view.name}</strong></span
                >
            </header>
            {#if offer}
                <div class="preview">
                    <img src={offer.img || "icons/svg/item-bag.svg"} alt="" onerror={fallbackImage} />
                    <strong>{offer.name}</strong>
                    <small>{offer.source} · {typeLabel(offer.type)}</small>
                    {#if offer.variant}<small>{offer.variant}</small>{/if}
                    <button type="button" disabled={busy} onclick={() => offer && run(offer.show)}
                        ><i class="fa-solid fa-book-open"></i>{text("Sheet")}</button
                    >
                    {#if offer.description}<p>{offer.description}</p>{/if}
                </div>
                <label
                    >{text("Quantity")}<input
                        type="number"
                        min="1"
                        step="1"
                        disabled={busy || !offer.stackable}
                        bind:value={quantity}
                    /></label
                >
                {#if quote?.label}
                    <button
                        type="button"
                        data-action="buy"
                        disabled={busy || !quote.buy}
                        onclick={() => quote?.buy && deliver(quote.buy)}
                        ><i class="fa-solid fa-coins"></i>{text("Buy", { price: quote.label })}</button
                    >
                    {#if !quote.buy}<small>{text("CannotPay")}</small>{/if}
                {:else}
                    <small>{quote ? text("NoPrice") : text("InvalidQuantity")}</small>
                {/if}
                <button
                    type="button"
                    data-action="give"
                    disabled={busy || !quote}
                    onclick={() => quote && deliver(quote.give)}><i class="fa-solid fa-gift"></i>{text("Give")}</button
                >
            {:else}
                <p class="hint">{text("Hint")}</p>
            {/if}
        </aside>
    </div>
</div>

<style>
    .catalog,
    section,
    aside {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        min-width: 0;
        min-height: 0;
    }
    .catalog {
        height: 100%;
        container-type: inline-size;
    }
    .filters,
    .panes {
        display: grid;
        gap: 0.65rem;
    }
    .filters {
        grid-template-columns: minmax(0, 1.65fr) minmax(0, 1.25fr) minmax(0, 1fr) auto;
    }
    .filters > * {
        min-width: 0;
        width: 100%;
    }
    .panes {
        grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
        min-height: 0;
        flex: 1;
    }
    aside,
    .results {
        overflow: auto;
        padding: 0.4rem;
        border: 1px solid var(--color-border-light-2, #8886);
        border-radius: 4px;
    }
    .results {
        flex: 1;
    }
    button,
    header,
    label {
        display: flex;
        gap: 0.55rem;
        align-items: center;
        height: auto;
        min-height: var(--button-size, 2rem);
        white-space: normal;
    }
    button {
        width: 100%;
        padding: 0.35rem;
    }
    .result {
        justify-content: flex-start;
        text-align: start;
        margin-bottom: 0.25rem;
    }
    .result[aria-pressed="true"] {
        border-color: #db8326;
        box-shadow: inset 0 0 0 1px #db8326;
    }
    img {
        width: 2.55rem;
        height: 2.55rem;
        object-fit: cover;
        border: 0;
        border-radius: 3px;
    }
    span,
    .preview {
        min-width: 0;
        overflow-wrap: anywhere;
        line-height: 1.25;
    }
    small,
    strong {
        display: block;
    }
    small {
        font-size: 0.88em;
        color: var(--color-text-secondary);
    }
    header {
        padding-bottom: 0.5rem;
        border-bottom: 1px solid var(--color-border-light-2, #8886);
    }
    .preview {
        flex: 1 0 7rem;
        overflow: auto;
        text-align: center;
    }
    .preview img {
        margin: 0 auto 0.4rem;
        width: 4.5rem;
        height: 4.5rem;
    }
    .variant {
        margin-inline-start: auto;
        font-family: monospace;
        overflow-wrap: anywhere;
    }
    button[data-action="buy"] {
        border-color: #db8326;
    }
    .preview button {
        margin: 0.5rem auto;
        width: auto;
    }
    p {
        margin: 0;
        white-space: pre-line;
        text-align: start;
        overflow-wrap: anywhere;
    }
    p[role] {
        max-height: 4rem;
        overflow: auto;
    }
    .hint {
        margin: auto 0;
        text-align: center;
    }
    label {
        justify-content: space-between;
    }
    input[type="number"] {
        width: 6rem;
    }
    @container (max-width: 34rem) {
        .filters {
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
        }
        input[type="search"] {
            grid-column: 1/-1;
        }
        .panes {
            grid-template-columns: 1fr;
            grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
        }
    }
</style>
