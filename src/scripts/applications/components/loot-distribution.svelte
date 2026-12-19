<script lang="ts">
    import type { Readable } from "svelte/store";
    import { translationKey } from "../../constants.ts";
    type Item = { id: string; name: string; img?: string; quantity: number };
    type Target = { inventory: string; name: string; img?: string; owners: string[] };
    type Award = { item: string; target: string; quantity: number };
    type Answer = { user: string; name: string; target: string; items: string[] };
    type View = {
        board: {
            pile: { name: string };
            items: Item[];
            targets: Target[];
            awards: Award[];
            closed: boolean;
            pending: Award | null;
        };
        answers: Answer[];
        manager: boolean;
        user: string;
        preferred?: string;
        save: (target: string, ids: string[]) => Promise<unknown>;
        award: (item: string, target: string, qty: number) => Promise<unknown>;
        finish: () => Promise<unknown>;
        error: (error: unknown) => void;
    };
    let { view }: { view: Readable<View> } = $props();
    const text = (key: string) => game.i18n.localize(translationKey("SceneLoot." + key));
    const board = $derived($view.board);
    const mine = $derived(board.targets.filter((t) => t.owners.includes($view.user)));
    let recipient = $state("");
    const eligible = $derived($view.manager ? board.targets : mine);
    const active = $derived(
        eligible.find((t) => t.inventory === recipient) ??
            eligible.find((t) => t.inventory === $view.preferred) ??
            eligible[0],
    );
    let itemId = $state("");
    let amount = $state<number | undefined>(1);
    let busy = $state(false);
    let drafts = $state<Record<string, string[]>>({});
    const current = $derived(board.items.find((i) => i.id === itemId && i.quantity > 0));
    const selection = $derived(
        active
            ? (drafts[active.inventory] ??
                  $view.answers.find((a) => a.user === $view.user && a.target === active.inventory)?.items ??
                  [])
            : [],
    );
    const writable = $derived(!board.closed && !board.pending && !busy);
    const itemName = (id: string) => board.items.find((i) => i.id === id)?.name ?? id;
    const targetName = (id: string) => board.targets.find((t) => t.inventory === id)?.name ?? id;
    async function perform(fn: () => Promise<unknown>) {
        if (busy) return;
        busy = true;
        try {
            await fn();
        } catch (error) {
            $view.error(error);
        } finally {
            busy = false;
        }
    }
    function selectItem(item: Item) {
        if ($view.manager) {
            itemId = item.id;
            amount = Math.min(1, item.quantity);
        } else if (active)
            drafts[active.inventory] = selection.includes(item.id)
                ? selection.filter((id) => id !== item.id)
                : [...selection, item.id];
    }
    async function save() {
        if (!active) return;
        const id = active.inventory;
        await $view.save(id, selection);
        delete drafts[id];
    }
</script>

{#snippet portrait(img?: string)}
    {#if img && /\.(webm|mp4)(\?|$)/i.test(img)}<video src={img} muted aria-hidden="true"></video>
    {:else}<img src={img || "icons/svg/item-bag.svg"} alt="" />{/if}
{/snippet}
<div class="distribution" data-loot-distribution>
    <div class="columns">
        <section>
            <h3>{board.pile.name}</h3>
            <div class="list">
                {#each board.items as item (item.id)}
                    <button
                        class="card item"
                        type="button"
                        data-item={item.id}
                        aria-pressed={$view.manager ? current?.id === item.id : selection.includes(item.id)}
                        disabled={!writable || !active || item.quantity <= 0}
                        onclick={() => selectItem(item)}
                    >
                        {@render portrait(item.img)}<span>{item.name}</span><b>×{item.quantity}</b>
                    </button>
                {/each}
            </div>
        </section>
        <section>
            <h3>{text("Recipients")}</h3>
            <div class="list">
                {#each board.targets as target (target.inventory)}
                    <div class="person">
                        <button
                            class="card"
                            type="button"
                            data-target={target.inventory}
                            aria-pressed={active?.inventory === target.inventory}
                            disabled={busy || (!$view.manager && !target.owners.includes($view.user))}
                            onclick={() => (recipient = target.inventory)}
                        >
                            {@render portrait(target.img)}<span>{target.name}</span>
                        </button>
                        {#each $view.answers.filter((a) => a.target === target.inventory) as answer (answer.user)}
                            <small
                                >{answer.name} · {answer.items.length
                                    ? answer.items.map(itemName).join(", ")
                                    : text("NoPreference")}</small
                            >
                        {:else}<small>{text("NoResponse")}</small>{/each}
                    </div>
                {/each}
            </div>
        </section>
    </div>
    {#if board.closed}
        <p role="status">{text("Closed")}</p>
    {:else if $view.manager}
        <div class="actions">
            {#if board.pending}<p role="status">{text("InspectDelivery")}</p>
            {:else}
                <label
                    >{text("Quantity")}<input
                        type="number"
                        bind:value={amount}
                        min={current?.id.startsWith("attribute:") ? 0 : 1}
                        step={current?.id.startsWith("attribute:") ? "any" : 1}
                        max={current?.quantity}
                    /></label
                >
                <button
                    type="button"
                    data-action="award"
                    disabled={!writable ||
                        !active ||
                        !current ||
                        !amount ||
                        amount <= 0 ||
                        amount > current.quantity ||
                        (!current.id.startsWith("attribute:") && !Number.isInteger(amount))}
                    onclick={() =>
                        current &&
                        active &&
                        amount &&
                        perform(() => $view.award(current!.id, active!.inventory, amount!))}>{text("Award")}</button
                >
            {/if}
            <button type="button" data-action="finish" disabled={busy} onclick={() => perform($view.finish)}
                >{text("Finish")}</button
            >
        </div>
    {:else if active}
        <p>{text("PreferenceHint")}</p>
        <button type="button" data-action="preference" disabled={!writable} onclick={() => perform(save)}
            >{text(selection.length ? "SavePreference" : "NoPreference")}</button
        >
    {/if}
    {#if board.awards.length}
        <h4>{text("Delivered")}</h4>
        <ul>
            {#each board.awards as award, index (index)}<li>
                    {itemName(award.item)} ×{award.quantity} → {targetName(award.target)}
                </li>{/each}
        </ul>
    {/if}
</div>

<style>
    .distribution {
        overflow: auto;
        max-height: 70vh;
        display: grid;
        gap: 0.7rem;
    }
    .columns {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
        gap: 0.75rem;
    }
    section {
        min-width: 0;
        padding: 0.7rem;
        border: 1px solid var(--color-border-light-2, #8886);
        border-radius: 4px;
    }
    h3,
    h4,
    p,
    ul {
        margin: 0;
    }
    .list {
        display: grid;
        gap: 0.45rem;
        align-content: start;
        margin-top: 0.5rem;
        max-height: 36vh;
        overflow: auto;
        padding: 2px;
    }
    .card {
        display: flex;
        align-items: center;
        justify-content: start;
        gap: 0.55rem;
        width: 100%;
        height: auto;
        padding: 0.35rem;
        text-align: start;
        white-space: normal;
    }
    .card span {
        overflow-wrap: anywhere;
    }
    .card b {
        margin-inline-start: auto;
    }
    .card img,
    .card video {
        width: 2.4rem;
        height: 2.4rem;
        object-fit: cover;
        border: 0;
        flex: none;
    }
    .card[aria-pressed="true"] {
        border-color: #c98033;
        box-shadow: inset 0 0 0 1px #c98033;
    }
    .item[aria-pressed="true"] {
        border-color: #41825b;
        box-shadow: inset 0 0 0 1px #41825b;
    }
    small {
        display: block;
        margin: 0.2rem 0.35rem;
        overflow-wrap: anywhere;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: end;
    }
    .actions label {
        display: grid;
        gap: 0.2rem;
        width: 6rem;
    }
    .actions button {
        width: auto;
    }
    ul {
        max-height: 16vh;
        overflow: auto;
    }
</style>
