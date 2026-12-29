<script lang="ts">
    import type { Readable } from "svelte/store";
    import { reportError } from "../../../logger.ts";
    import ServiceProfile from "../../common/service-profile.svelte";
    import Inventory from "./inventory.svelte";
    import { label } from "../labels.js";
    import type { Direction, Stock, View } from "../integrations/types.ts";

    let { view }: { view: Readable<View> } = $props();
    let managing = $state(false);
    let sources = $state<string[]>([]);
    let options = $state<string[]>([]);
    let busy = $state(false);
    let selected = $state("");
    let tab = $state("stock");
    let feedback = $state("");
    const actor = $derived($view.actors.find((a) => a.uuid === $view.source));
    const current = $derived($view.stores.find((s) => s.uuid === selected) ?? $view.stores[0]);
    async function run(fn: () => unknown) {
        if (busy) return;
        busy = true;
        feedback = "";
        try {
            await fn();
        } catch (error) {
            reportError(label("title"), error);
        } finally {
            busy = false;
        }
    }
    function move(direction: Direction, row: Stock, n: number) {
        const store = current;
        void run(async () => {
            const result = await $view.move(store.uuid, direction, row, n);
            feedback = result;
            await $view.refresh();
        });
    }
    function configure() {
        const gm = $view.manage!;
        sources = gm.selected.slice();
        options = gm.options.filter((o) => o.checked).map((o) => o.key);
        feedback = "";
        managing = true;
    }
</script>

<div class="quartermaster">
    <header>
        <ServiceProfile profile={$view.station} />
        {#if !managing}
            <label
                >{label("character")}
                <select
                    value={actor?.uuid ?? ""}
                    disabled={busy}
                    onchange={(e) => {
                        const uuid = e.currentTarget.value;
                        selected = "";
                        tab = "stock";
                        void run(() => $view.choose(uuid));
                    }}
                >
                    <option value="">{label("selectActor")}</option>
                    {#each $view.actors as a (a.uuid)}<option value={a.uuid}>{a.name}</option>{/each}
                </select>
            </label>
            <button
                type="button"
                disabled={busy}
                title={label("refresh")}
                aria-label={label("refresh")}
                onclick={() => void run($view.refresh)}><i class="fa-solid fa-rotate"></i></button
            >
            {#if $view.manage}<button type="button" disabled={busy} onclick={configure}
                    ><i class="fa-solid fa-gear"></i>{label("manage")}</button
                >{/if}
        {/if}
    </header>
    {#if managing && $view.manage}
        {@const gm = $view.manage}
        <strong>{label("links")}</strong>
        <small>{label("linkHint")}</small>
        <div class="scroll">
            {#each gm.providers as p (p.name)}
                <section>
                    <div class="heading">
                        <i class={"fa-solid " + p.icon}></i><strong>{p.name} {p.version ?? ""}</strong>
                        {#if p.version && p.tested !== p.version}<small>{label("reference")} {p.tested}</small>{/if}
                        <span>{label("status." + p.status)}</span>
                    </div>
                    <div class="choices">
                        {#each p.sources as s (s.uuid)}
                            <label
                                ><input
                                    type="checkbox"
                                    value={s.uuid}
                                    bind:group={sources}
                                    disabled={busy}
                                />{s.name}</label
                            >
                        {:else}{#if p.status === "ready"}<small>{label("noSource")}</small>{/if}{/each}
                    </div>
                </section>
            {/each}
            <section>
                <strong>{label("permissions")}</strong>
                <div class="choices">
                    {#each gm.options as o (o.key)}
                        <label
                            ><input type="checkbox" value={o.key} bind:group={options} disabled={busy} />{label(
                                "options." + o.key,
                            )}</label
                        >
                    {/each}
                </div>
                <small>{label("accessHint")}</small>
            </section>
        </div>
        <footer>
            <button type="button" disabled={busy} onclick={() => void run(gm.configure)}
                ><i class="fa-solid fa-sliders"></i>{label("configure")}</button
            >
            <button type="button" disabled={busy} onclick={() => (managing = false)}>{label("cancel")}</button>
            <button
                type="button"
                disabled={busy}
                onclick={() =>
                    void run(async () => {
                        if (await gm.save(sources, options)) {
                            managing = false;
                            await $view.refresh();
                        }
                    })}><i class="fa-solid fa-check"></i>{label("save")}</button
            >
        </footer>
    {:else if !$view.usable || !actor || !current}
        <div class="empty">
            <i class="fa-solid fa-boxes-stacked"></i>
            <strong>{label(!actor ? "selectActor" : !$view.usable ? "unavailable" : "noStores")}</strong>
            {#if $view.manage}<small>{label("setup")}</small>{/if}
        </div>
    {:else}
        <div class="stores">
            {#each $view.stores as s (s.uuid)}
                <button
                    type="button"
                    aria-pressed={current === s}
                    disabled={busy}
                    onclick={() => {
                        selected = s.uuid;
                        tab = "stock";
                        feedback = "";
                    }}
                >
                    <i class={"fa-solid " + s.icon}></i><span><strong>{s.name}</strong><small>{s.provider}</small></span
                    >
                </button>
            {/each}
        </div>
        <nav>
            {#each current.details ? ["stock", "members", "history"] : ["stock"] as name (name)}
                <button
                    type="button"
                    aria-pressed={name === tab || !current.details}
                    disabled={busy}
                    onclick={() => (tab = name)}>{label(name)}</button
                >
            {/each}
            {#if current.native}<button
                    type="button"
                    class="native"
                    disabled={busy}
                    onclick={() => void run(() => $view.open(current.uuid))}
                    ><i class="fa-solid fa-up-right-from-square"></i>{label("open")} {current.provider}</button
                >{/if}
        </nav>
        {#if tab === "stock" || !current.details}
            {#key $view.source + current.uuid}
                <div class="panels">
                    <Inventory
                        title={actor.name}
                        rows={current.left}
                        direction="deposit"
                        access={current.access}
                        busy={busy || !$view.online}
                        {move}
                    />
                    <Inventory
                        title={current.name}
                        rows={current.right}
                        direction="withdraw"
                        access={current.access}
                        busy={busy || !$view.online}
                        {move}
                    />
                </div>
            {/key}
        {:else if tab === "members"}
            <small>{label("balanceHint")}</small>
            <div class="scroll">
                <table>
                    <thead
                        ><tr><th>{label("character")}</th><th>{label("load")}</th><th>{label("balance")}</th></tr
                        ></thead
                    >
                    <tbody
                        >{#each current.details.members as m (m)}
                            <tr
                                ><td>{m.name}</td><td><progress max="100" value={m.share}></progress> {m.share}%</td><td
                                    >{m.balance}</td
                                ></tr
                            >
                        {:else}<tr><td colspan="3">{label("empty")}</td></tr>{/each}</tbody
                    >
                </table>
            </div>
        {:else}
            <div class="scroll">
                {#each current.details.history as e (e)}
                    <div class="receipt">
                        <small>{e.time}</small><strong>{e.name}</strong><span>{label("op." + e.op)}</span><span
                            >{e.description}</span
                        >
                    </div>
                {:else}<p>{label("empty")}</p>{/each}
            </div>
        {/if}
        {#if !$view.online || feedback}
            <div role="status" class:warning={!$view.online || feedback !== "completed"}>
                {label(!$view.online ? "noCoordinator" : feedback)}
            </div>
        {/if}
    {/if}
</div>

<style>
    .quartermaster {
        --edge: color-mix(in srgb, currentColor 25%, transparent);
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        container-type: inline-size;
        gap: 0.65rem;
    }
    header,
    nav,
    footer,
    .heading,
    label,
    .stores,
    .choices {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        flex-wrap: wrap;
    }
    header {
        border-bottom: 1px solid var(--edge);
        padding-bottom: 0.65rem;
    }
    select {
        width: auto;
        max-width: 14rem;
    }
    .stores {
        flex-wrap: nowrap;
        overflow-x: auto;
        padding: 0.22rem;
    }
    button {
        width: auto;
        white-space: nowrap;
    }
    .stores button {
        flex: none;
        height: auto;
        justify-content: start;
        padding: 0.5rem 0.85rem;
        gap: 0.7rem;
        line-height: 1.25;
        text-align: left;
    }
    .stores i,
    .empty i {
        font-size: 1.4rem;
    }
    small {
        display: block;
        line-height: 1.4;
        opacity: 0.9;
    }
    button[aria-pressed="true"] {
        border-color: var(--color-warm-1);
        background: color-mix(in srgb, var(--color-warm-1) 15%, transparent);
    }
    .native,
    .heading span {
        margin-left: auto;
    }
    .panels,
    .scroll {
        min-height: 0;
        flex: 1;
    }
    .panels {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-rows: minmax(0, 1fr);
        gap: 0.65rem;
    }
    .scroll {
        overflow: auto;
    }
    .empty {
        flex: 1;
        display: grid;
        justify-items: center;
        gap: 0.8rem;
        align-content: center;
        text-align: center;
    }
    section {
        border: 1px solid var(--edge);
        border-radius: 6px;
        padding: 0.85rem;
        margin-bottom: 0.6rem;
    }
    .choices {
        margin-top: 0.65rem;
        gap: 0.45rem 1.15rem;
    }
    .choices label {
        cursor: pointer;
        gap: 0.3rem;
    }
    .choices + small {
        margin-top: 0.7rem;
    }
    footer {
        justify-content: end;
    }
    footer button:first-child {
        margin-right: auto;
    }
    .receipt {
        display: grid;
        grid-template-columns: 1.1fr 1fr 0.8fr 1.5fr;
        gap: 0.7rem;
        border-bottom: 1px solid var(--edge);
        padding: 0.6rem;
        overflow-wrap: anywhere;
    }
    td,
    th {
        text-align: left;
        padding: 0.6rem;
    }
    progress {
        width: 55%;
        accent-color: var(--color-warm-1);
    }
    [role="status"] {
        padding: 0.5rem;
        border-left: 3px solid #679d63;
    }
    .warning {
        border-color: var(--color-warm-1);
    }
    @container (max-width:550px) {
        .panels {
            display: flex;
            flex-direction: column;
            overflow: auto;
        }
        .panels :global(section) {
            min-height: 13rem;
            flex: 1;
        }
        .native {
            white-space: normal;
            height: auto;
        }
    }
</style>
