<script lang="ts">
    import type { Readable } from "svelte/store";
    import ServiceProfile from "../../common/service-profile.svelte";
    import { label } from "../service.js";
    type Row = {
        id: string;
        revision: number;
        name: string;
        img: string;
        description?: string;
        quantity: number;
        provider?: string;
        native: boolean;
        automatic: boolean;
    };
    type View = {
        station: { name: string; img: string; description?: string; note?: string };
        actors: { uuid: string; name: string }[];
        source: string;
        usable: boolean;
        connected: boolean;
        gm: boolean;
        rows: Row[];
        modules: string[];
        choose: (id: string) => void;
        request: (row: Row) => Promise<string>;
    };
    let { view }: { view: Readable<View> } = $props();
    let query = $state("");
    let pending = $state("");
    let status = $state("");
    let lastAutomatic = $state(false);
    let selected = $state("");
    const filtered = $derived(
        $view.rows.filter((r) => r.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
    );
    const current = $derived(filtered.find((r) => r.id === selected) ?? filtered[0]);
    async function identify(row: Row) {
        if (pending) return;
        pending = row.id;
        lastAutomatic = row.automatic;
        status = row.automatic ? "identifying" : "waiting";
        try {
            status = await $view.request(row);
        } finally {
            pending = "";
        }
    }
</script>

<section class="appraisal">
    <header>
        <ServiceProfile profile={$view.station} />
        <label
            >{label("character")}
            <select
                value={$view.source}
                disabled={!!pending}
                onchange={(e) => {
                    selected = query = status = "";
                    $view.choose(e.currentTarget.value);
                }}
            >
                <option value="" disabled>{label("choose")}</option>
                {#each $view.actors as actor (actor.uuid)}<option value={actor.uuid}>{actor.name}</option>{/each}
            </select>
        </label>
    </header>
    {#if !$view.usable}<p class="empty">{label("choose")}</p>
    {:else}
        <div class="columns">
            <section class="list">
                <h3><i class="fa-solid fa-eye-slash"></i> {label("items")} · {$view.rows.length}</h3>
                <input type="search" aria-label={label("search")} placeholder={label("search")} bind:value={query} />
                <div class="scroll">
                    {#each filtered as row, index (row.id)}
                        <button
                            type="button"
                            class="entry"
                            disabled={!!pending}
                            aria-pressed={current === row}
                            onclick={() => {
                                selected = row.id;
                                status = "";
                            }}
                        >
                            <img src={row.img} alt="" width="34" height="34" /><span>{row.name}</span><small
                                >#{index + 1}</small
                            >
                        </button>
                    {:else}
                        <p class="empty">{label($view.rows.length ? "noMatches" : "empty")}</p>
                    {/each}
                </div>
            </section>
            <section class="detail">
                <h3><i class="fa-solid fa-magnifying-glass"></i> {label("review")}</h3>
                {#if current}
                    <div class="scroll">
                        <div class="item">
                            <img src={current.img} alt="" width="46" height="46" /><strong
                                >{current.name} × {current.quantity}</strong
                            >
                        </div>
                        {#if current.description}<p class="description">{current.description}</p>{/if}
                        {#if current.provider}
                            <p class="provider"><i class="fa-solid fa-link"></i> {current.provider}</p>
                            <p>{label(current.native ? "nativeHint" : "whole")}</p>
                        {:else}<p>{label("unsupported")}</p>{/if}
                    </div>
                    <button
                        class="submit"
                        data-action="appraise"
                        type="button"
                        disabled={!$view.connected || !current.provider || !!pending}
                        onclick={() => identify(current)}
                    >
                        <i class="fa-solid fa-magnifying-glass"></i>
                        {label($view.gm || current.automatic ? (current.native ? "open" : "identify") : "request")}
                    </button>
                {:else}<div class="empty"><i class="fa-solid fa-magnifying-glass"></i></div>{/if}
            </section>
        </div>
    {/if}
    <footer>
        <span role="status">
            {#if !$view.connected}{label("offline")}
            {:else if status && (pending || !current || current.automatic === lastAutomatic)}{label(status)}
            {:else if current?.provider}{label(current.automatic ? "automatic" : "approval")}{/if}
        </span>
        {#if $view.modules.length}<small>{$view.modules.join(" · ")}</small>{/if}
    </footer>
</section>

<style>
    .appraisal {
        display: flex;
        flex-direction: column;
        gap: 0.8rem;
        min-height: 0;
        height: 100%;
    }
    header,
    .item,
    .entry {
        display: flex;
        align-items: center;
        gap: 0.65rem;
    }
    header {
        flex-wrap: wrap;
    }
    label {
        display: grid;
        gap: 0.25rem;
        flex: 0 1 13rem;
    }
    .columns {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
        min-height: 0;
        flex: 1;
    }
    .list,
    .detail {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
        border: 1px solid var(--color-border-light-2, #777);
        border-radius: 6px;
        padding: 0.7rem;
        min-height: 0;
    }
    .scroll {
        overflow: auto;
        min-height: 0;
        flex: 1;
        overflow-wrap: anywhere;
    }
    h3 {
        margin: 0;
        font-size: 1.04rem;
    }
    .entry {
        height: auto;
        min-height: 46px;
        width: 100%;
        margin-bottom: 0.28rem;
        text-align: left;
        white-space: normal;
        line-height: 1.3;
    }
    .entry span {
        flex: 1;
        overflow-wrap: anywhere;
    }
    .entry[aria-pressed="true"] {
        border-color: var(--color-warm-2, #df8146);
        background: rgba(222, 119, 53, 0.2);
    }
    img {
        border: 0;
        border-radius: 4px;
        object-fit: cover;
    }
    .item {
        margin-block: 0.35rem;
    }
    .description {
        white-space: pre-line;
    }
    .provider {
        font-weight: bold;
    }
    .empty {
        margin: auto;
        padding: 0.9rem;
        text-align: center;
        opacity: 0.8;
    }
    .empty i {
        font-size: 2rem;
        opacity: 0.45;
    }
    footer {
        display: grid;
        gap: 0.3rem;
    }
    footer small {
        opacity: 0.75;
    }
    .submit {
        height: auto;
        min-height: 34px;
        white-space: normal;
    }
    @media (max-width: 600px) {
        .columns {
            display: flex;
            flex-direction: column;
            overflow: auto;
        }
        .list,
        .detail {
            min-height: 13rem;
        }
    }
</style>
