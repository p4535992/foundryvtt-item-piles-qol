<script lang="ts">
    import type { Readable } from "svelte/store";
    import ServiceProfile from "../../common/service-profile.svelte";
    import { indexNames, pageSize } from "../../common/name-filter.ts";
    import { label } from "../service.js";
    import { quote } from "../pricing.js";
    type Row = {
        id: string;
        name: string;
        img?: string;
        aliases?: string[];
        stock: number;
        unit: number;
        revision: number;
    };
    type View = {
        station: { name: string; img: string; description?: string };
        source: string;
        actors: { uuid: string; name: string }[];
        usable: boolean;
        connected: boolean;
        rate?: number;
        rows: Row[];
        choose: (uuid: string) => void;
        convert: (row: Row, amount: number, value: number) => Promise<string>;
    };
    let { view }: { view: Readable<View> } = $props();
    let pending = $state(false),
        status = $state(""),
        receipt = $state(""),
        query = $state(""),
        selected = $state("");
    let amount = $state(1),
        limit = $state(pageSize);
    const index = $derived(indexNames($view.rows, (r) => [r.name, ...(r.aliases ?? [])], { expandLabels: false }));
    const matches = $derived(index(query));
    const current = $derived(matches.find((r) => $view.source + "." + r.id === selected));
    const price = $derived.by(() => {
        if (!current || amount > current.stock) return;
        try {
            return quote(current.unit, amount, $view.rate);
        } catch {
            return undefined;
        }
    });
    function select(id = "") {
        selected = id;
        amount = 1;
        status = receipt = "";
    }
    async function convert() {
        if (pending || !current || !price || !$view.connected) return;
        const summary = current.name + " × " + amount + " → " + price.net;
        pending = true;
        status = "working";
        receipt = "";
        try {
            const result = await $view.convert(current, amount, price.value);
            if (result === "done") receipt = summary;
            if (result !== "cancelled") selected = "";
            status = result;
        } catch {
            status = "error";
        } finally {
            pending = false;
        }
    }
</script>

<div class="composter">
    <header>
        <ServiceProfile profile={$view.station} />
        <label
            >{label("character")}
            <select
                value={$view.source}
                disabled={pending}
                onchange={(e) => {
                    select();
                    query = "";
                    limit = pageSize;
                    $view.choose(e.currentTarget.value);
                }}
            >
                <option value="" disabled>{label("choose")}</option>
                {#each $view.actors as actor (actor.uuid)}<option value={actor.uuid}>{actor.name}</option>{/each}
            </select>
        </label>
    </header>
    {#if !$view.usable}<p class="empty">{label("choose")}</p>
    {:else if $view.rate === undefined}<p class="empty">{label("invalidRate")}</p>
    {:else}
        <div class="columns">
            <section>
                <h3><i class="fa-solid fa-box-open"></i> {label("items")} · {matches.length}</h3>
                <input
                    type="search"
                    bind:value={query}
                    disabled={pending}
                    oninput={() => {
                        select();
                        limit = pageSize;
                    }}
                    aria-label={label("search")}
                    placeholder={label("search")}
                />
                <div class="scroll">
                    {#each matches.slice(0, limit) as row (row.id)}
                        <button
                            class="entry"
                            type="button"
                            disabled={pending}
                            aria-pressed={current === row}
                            onclick={() => select($view.source + "." + row.id)}
                        >
                            <img src={row.img} alt="" width="34" height="34" loading="lazy" />
                            <span>{row.name}</span><small>× {row.stock}</small>
                        </button>
                    {:else}<p class="empty">{label($view.rows.length ? "noMatches" : "empty")}</p>{/each}
                    {#if limit < matches.length}<button type="button" onclick={() => (limit += pageSize)}
                            >{label("more")}</button
                        >{/if}
                </div>
            </section>
            <section class="summary">
                <h3><i class="fa-solid fa-recycle"></i> {label("title")}</h3>
                {#if current}
                    <div class="item">
                        <img src={current.img} alt="" width="44" height="44" /><strong>{current.name}</strong>
                    </div>
                    <label class="line"
                        >{label("quantity")}<input
                            type="number"
                            bind:value={amount}
                            min="1"
                            step="1"
                            max={current.stock}
                            disabled={pending}
                        /></label
                    >
                    <div class="line">
                        {label("gross")}<strong>{current.unit === 0 ? label("noPrice") : (price?.gross ?? "—")}</strong>
                    </div>
                    <div class="line">{label("rate")}<strong>{current.unit === 0 ? 0 : $view.rate}%</strong></div>
                    <div class="line net">{label("net")}<strong>{price?.net ?? "—"}</strong></div>
                    <small>{label(!price ? "invalid" : price.value ? "permanent" : "noReturn")}</small>
                    <button
                        class="submit"
                        type="button"
                        data-action="compost"
                        disabled={!price || pending || !$view.connected}
                        onclick={convert}
                    >
                        <i class={"fa-solid " + (price?.value === 0 ? "fa-trash" : "fa-coins")}></i>
                        {label(price?.value === 0 ? "discard" : "convert")}
                    </button>
                {:else}
                    <div class="line">{label("rate")}<strong>{$view.rate}%</strong></div>
                    <p class="empty">{label("hint")}</p>
                {/if}
            </section>
        </div>
    {/if}
    <footer role="status">
        {!$view.connected ? label("offline") : status ? label(status) + " " + receipt : label("protected")}
    </footer>
</div>

<style>
    .composter,
    section {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
        min-height: 0;
        min-width: 0;
    }
    .composter {
        height: 100%;
        container-type: inline-size;
    }
    header,
    .line,
    .item,
    .entry {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        justify-content: space-between;
    }
    header {
        flex-wrap: wrap;
    }
    header label {
        display: grid;
        gap: 0.2rem;
        flex: 0 1 14rem;
    }
    .columns {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.7rem;
        flex: 1;
        min-height: 0;
    }
    section {
        border: 1px solid var(--color-border-light-2, #777);
        border-radius: 5px;
        padding: 0.7rem;
    }
    .summary,
    .scroll {
        overflow: auto;
        overflow-wrap: anywhere;
    }
    .scroll {
        flex: 1;
    }
    .summary > * {
        flex-shrink: 0;
    }
    h3,
    p {
        margin: 0;
    }
    h3 {
        font-size: 1.04rem;
    }
    .entry,
    .submit {
        height: auto;
        min-height: 40px;
        width: 100%;
        padding: 0.35rem;
        white-space: normal;
    }
    .entry {
        margin-bottom: 0.25rem;
        text-align: start;
    }
    .entry span {
        flex: 1;
        overflow-wrap: anywhere;
    }
    .entry[aria-pressed="true"] {
        border-color: #db8326;
        background: #db832628;
    }
    img {
        border: 0;
        border-radius: 4px;
        object-fit: cover;
    }
    .item {
        justify-content: flex-start;
    }
    input[type="number"] {
        width: 5rem;
    }
    .empty {
        margin: auto;
        text-align: center;
        padding: 0.9rem;
    }
    .net {
        border-top: 1px solid var(--color-border-light-2, #777);
        padding-top: 0.65rem;
        font-size: 1.1em;
    }
    .submit {
        margin-top: auto;
    }
    footer {
        overflow-wrap: anywhere;
    }
    @container (max-width:34rem) {
        .columns {
            display: flex;
            flex-direction: column;
            overflow: auto;
        }
        section {
            min-height: 14rem;
        }
    }
</style>
