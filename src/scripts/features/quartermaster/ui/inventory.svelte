<script lang="ts">
    import { indexNames, pageSize } from "../../common/name-filter.ts";
    import { label } from "../labels.js";
    import { allowed } from "../inventory.js";
    import type { Stock, Access, Direction } from "../integrations/types.ts";

    let {
        rows,
        title,
        direction,
        access,
        busy,
        move,
    }: {
        rows: Stock[];
        title: string;
        direction: Direction;
        access: Access;
        busy: boolean;
        move: (direction: Direction, row: Stock, n: number) => void;
    } = $props();
    let query = $state("");
    let limit = $state(pageSize);
    let amounts = $state<Record<string, number>>({});
    const index = $derived(indexNames(rows, (r) => [r.name, ...(r.aliases ?? [])], { expandLabels: false }));
    const matches = $derived(index(query));
    const deposit = $derived(direction === "deposit");
</script>

<section>
    <div class="heading">
        <i class={"fa-solid " + (deposit ? "fa-user" : "fa-boxes-stacked")}></i><strong>{title}</strong><span
            >{matches.length}</span
        >
    </div>
    <input
        type="search"
        placeholder={label("search")}
        aria-label={label("search") + " · " + title}
        bind:value={query}
        oninput={() => (limit = pageSize)}
    />
    <div class="list">
        {#each matches.slice(0, limit) as row (row.id)}
            {@const amount = row.quantity > 1 && Object.hasOwn(amounts, row.id) ? amounts[row.id] : 1}
            <div class="entry" class:coin={row.coin}>
                {#if row.img}<img src={row.img} alt="" loading="lazy" />{:else}<i
                        class={"fa-solid " + (row.coin ? "fa-coins" : "fa-box")}
                    ></i>{/if}
                <span>{row.name}</span>
                <strong>×{row.quantity}</strong>
                {#if allowed(access, direction, row)}
                    <input
                        type="number"
                        min="1"
                        max={row.quantity}
                        step="1"
                        aria-label={label("amount") + " · " + row.name}
                        value={amount}
                        disabled={busy || row.quantity === 1}
                        oninput={(e) => (amounts[row.id] = e.currentTarget.valueAsNumber)}
                    />
                    <button
                        type="button"
                        disabled={busy || !Number.isSafeInteger(amount) || amount < 1 || amount > row.quantity}
                        onclick={() => {
                            move(direction, row, amount);
                            delete amounts[row.id];
                        }}
                    >
                        {#if !deposit}<i class="fa-solid fa-arrow-left"></i>{/if}{label(direction)}{#if deposit}<i
                                class="fa-solid fa-arrow-right"
                            ></i>{/if}
                    </button>
                {:else}
                    <small><i class="fa-solid fa-lock"></i> {label("readOnly")}</small>
                {/if}
            </div>
        {:else}<p>{label(query ? "noMatch" : "empty")}</p>{/each}
        {#if matches.length > limit}<button type="button" onclick={() => (limit += pageSize)}>{label("more")}</button
            >{/if}
    </div>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        min-height: 0;
        border: 1px solid var(--edge);
        border-radius: 6px;
        padding: 0.6rem;
        min-width: 0;
    }
    .heading,
    .entry {
        display: flex;
        gap: 0.42rem;
        align-items: center;
    }
    .heading {
        padding: 0.2rem 0.15rem;
        font-size: 1.04rem;
    }
    .heading strong,
    .entry span {
        flex: 1;
        overflow-wrap: anywhere;
    }
    .heading span {
        font-size: 0.85rem;
        opacity: 0.8;
    }
    .list {
        overflow: auto;
        min-height: 0;
        scrollbar-gutter: stable;
        flex: 1;
    }
    .entry {
        padding: 0.36rem 0.12rem;
        min-height: 2.9rem;
        border-bottom: 1px solid var(--edge);
    }
    .entry.coin {
        background: color-mix(in srgb, #d59a33 9%, transparent);
    }
    .entry img,
    .entry > i {
        width: 2rem;
        height: 2rem;
        border: 0;
        border-radius: 4px;
        object-fit: cover;
        text-align: center;
        line-height: 2rem;
    }
    .entry > i {
        color: #d39f49;
    }
    .entry strong {
        font-variant-numeric: tabular-nums;
        font-size: 0.88rem;
    }
    input[type="number"] {
        width: 3.3rem;
        text-align: center;
        padding: 0;
    }
    button {
        width: auto;
        font-size: 0.87rem;
        white-space: nowrap;
        gap: 0.35rem;
    }
    p {
        text-align: center;
        opacity: 0.8;
    }
    @container (max-width:760px) {
        .entry {
            flex-wrap: wrap;
        }
        .entry span {
            min-width: 50%;
        }
        .entry input {
            margin-left: auto;
        }
    }
</style>
