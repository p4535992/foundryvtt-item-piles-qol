<script lang="ts">
    import { untrack } from "svelte";
    import type { Panel, Request, Option, Material } from "../integrations/types.ts";
    import { label } from "../labels.js";
    let {
        panel,
        item,
        busy,
        perform,
        open,
    }: {
        panel: Panel;
        item: string;
        busy: boolean;
        perform: (request: Request) => void;
        open: (tool: string) => void;
    } = $props();
    const first = untrack(() => panel.actions.find((a) => a.materials?.length) ?? panel.actions[0]);
    let action = $state<string | undefined>(first?.id);
    let slot = $state(first?.index ?? untrack(() => panel.slots?.[0]?.index));
    let source = $state("");
    let chosen = $state(first?.materials?.find((m) => !m.source)?.uuid);
    const option = $derived(
        panel.actions.find((a) => a.id === action) ??
            (slot == null ? undefined : panel.actions.find((a) => a.index === slot)),
    );
    const socket = $derived(panel.slots?.find((s) => s.index === slot));
    const sources = $derived(
        new Map((option?.materials ?? []).filter((m) => m.source).map((m) => [m.source!, m.sourceName!])),
    );
    const items = $derived((option?.materials ?? []).filter((m) => (m.source ?? "") === source));
    const part = $derived(items.find((m) => m.uuid === chosen));
    const check = $derived(part?.check ?? option?.check);
    const available = $derived(!option?.materials || !!part);
    const after = $derived(
        option?.index == null ? undefined : (part?.name ?? (socket?.filled ? label("empty") : undefined)),
    );
    function changeSource(id: string, a: Option | undefined) {
        source = id;
        chosen = a?.materials?.find((m) => (m.source ?? "") === id)?.uuid;
    }
    function select(index: number | undefined, a: Option | undefined) {
        slot = index;
        action = a?.id;
        changeSource("", a);
    }
    function chooseSlot(index: number) {
        select(
            index,
            panel.actions.find((a) => a.index === index),
        );
    }
    function apply(a: Option, m?: Material) {
        perform({
            provider: panel.id,
            item,
            action: a.id,
            material: m?.uuid,
            withdraw: !!m?.source,
            snapshot: JSON.stringify(panel),
        });
    }
</script>

<article data-provider={panel.id}>
    <header>
        <i class={"fa-solid " + panel.icon}></i>
        <strong>{panel.name}</strong>
        {#if panel.tool}
            <button type="button" class="native tool" disabled={busy} onclick={() => open(panel.tool!)}
                ><i class="fa-solid fa-hammer"></i>{label(panel.tool)}</button
            >
        {/if}
        {#if panel.sheet}
            <button type="button" class="native" disabled={busy} onclick={() => open("sheet")}
                ><i class="fa-solid fa-arrow-up-right-from-square"></i>{label("sheet")}</button
            >
        {/if}
    </header>
    {#if panel.slots?.length || panel.facts?.length}
        <div class="slots">
            {#each panel.slots ?? [] as s (s.index)}
                <button
                    type="button"
                    class:filled={s.filled}
                    class="slot"
                    aria-pressed={slot === s.index}
                    disabled={busy}
                    onclick={() => chooseSlot(s.index)}
                    title={s.detail ?? s.name ?? label(s.filled ? "occupied" : "empty")}
                >
                    {#if s.img}<img src={s.img} alt="" />{:else}<i
                            class={s.filled ? "fa-solid fa-gem" : "fa-regular fa-circle"}
                        ></i>{/if}
                    {s.index + 1}
                    {s.label ?? ""} · {s.name ?? label(s.filled ? "occupied" : "empty")}
                    {#if s.locked}<i class="fa-solid fa-lock" title={label("restricted")}></i>{/if}
                </button>
            {/each}
            {#each panel.facts ?? [] as fact, i (i)}<span>{fact}</span>{/each}
        </div>
    {/if}
    {#each panel.details ?? [] as d, i (i)}
        <div class="detail">
            {#if d.img}<img src={d.img} alt="" />{/if}
            <div>
                <b>{d.name}</b>{#if d.detail}<small>{d.detail}</small>{/if}
            </div>
        </div>
    {/each}
    {#if socket?.detail}<small>{socket.detail}</small>{/if}
    {#if !option && action && !socket?.locked}<small>{label("chooseAgain")}</small>{/if}
    {#if option?.materials}
        {#if sources.size || source}
            <div class="sources">
                <button type="button" disabled={busy} aria-pressed={!source} onclick={() => changeSource("", option)}
                    >{label("inventory")}</button
                >
                {#each sources as [id, name] (id)}
                    <button
                        type="button"
                        disabled={busy}
                        aria-pressed={source === id}
                        onclick={() => changeSource(id, option)}>{name}</button
                    >
                {/each}
            </div>
        {/if}
        <div class="actions">
            {#if part?.img}<img src={part.img} alt="" />{/if}
            {#if items.length}
                <select
                    value={part?.uuid ?? ""}
                    title={part?.name}
                    aria-label={label("material")}
                    disabled={busy}
                    onchange={(e) => (chosen = e.currentTarget.value)}
                >
                    <option value="" disabled>{label("chooseMaterial")}</option>
                    {#each items as m (m.uuid)}<option value={m.uuid}>{m.name} × {m.quantity}</option>{/each}
                </select>
            {:else}
                <small>{label(chosen ? "chooseAgain" : "missing")}</small>
            {/if}
            {#if part}
                <button type="button" class="apply" disabled={busy} onclick={() => apply(option!, part)}>
                    <i class={source ? "fa-solid fa-box-open" : "fa-solid fa-wand-magic-sparkles"}></i>{label(
                        source ? "withdraw" : option.label,
                    )}
                </button>
            {/if}
        </div>
    {/if}
    {#if (option && available && socket && after) || part?.detail || check}
        <div class="preview">
            {#if option && available && socket && after}
                <small
                    >{label("before")} · {socket.name ?? label(socket.filled ? "occupied" : "empty")} →
                    <b>{label("after")} · {after}</b></small
                >
            {/if}
            {#if part?.detail}<small>{part.detail}</small>{/if}
            {#if check}<small
                    ><i class="fa-solid fa-dice-d20"></i>
                    {check.name} · {label("dc")}
                    {check.dc}
                    {#if check.chance != null}
                        · {label("chance")} {check.chance}%{/if}
                    {#if check.failure}
                        · {label("risk." + check.failure)}{/if}
                </small>{/if}
        </div>
    {/if}
    {#if source && option?.materials}<small>{label("withdrawHint")}</small>
    {:else if !option || !available || !part?.detail}<small>{label(panel.hint)}</small>{/if}
    {#if panel.actions.some((a) => a.index == null) || (option && !option.materials)}
        <div class="actions">
            {#each panel.actions.filter((a) => a.index == null || (a === option && !a.materials)) as a (a.id)}
                <button type="button" class="apply" disabled={busy} onclick={() => apply(a)}>
                    <i class="fa-solid fa-wand-magic-sparkles"></i>{label(a.label)}
                </button>
            {/each}
        </div>
    {/if}
</article>

<style>
    article {
        border: 1px solid var(--edge);
        border-radius: 7px;
        padding: 0.72rem;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 0.48rem;
        background: color-mix(in srgb, currentColor 3%, transparent);
    }
    header,
    .actions,
    .slots,
    .sources,
    .detail {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
    }
    header > i {
        font-size: 1.15rem;
        width: 1.35rem;
        text-align: center;
    }
    strong,
    .detail > div {
        flex: 1;
        min-width: 9rem;
    }
    button {
        width: auto;
    }
    .native,
    .slot,
    .sources button {
        font-size: 0.82rem;
    }
    .slots button,
    .sources button {
        white-space: normal;
        height: auto;
        min-height: 1.95rem;
        overflow-wrap: anywhere;
        border: 1px solid var(--edge);
        padding: 0.24rem 0.46rem;
    }
    .filled,
    .apply {
        background-color: color-mix(in srgb, #57ac9e 18%, transparent);
    }
    .sources {
        max-height: 5rem;
        overflow: auto;
        padding: 2px;
    }
    .sources button[aria-pressed="true"],
    .slots button[aria-pressed="true"] {
        border-color: currentColor;
        background-color: color-mix(in srgb, #8a68b7 23%, transparent);
    }
    .preview {
        border-inline-start: 3px solid #57ac9e;
        padding: 0.24rem 0.6rem;
        display: grid;
        gap: 0.2rem;
    }
    small {
        display: block;
        line-height: 1.35;
        overflow-wrap: anywhere;
        max-height: 5rem;
        overflow: auto;
    }
    select {
        min-width: 8rem;
        flex: 1;
        width: 0;
    }
    .actions small {
        flex: 1;
        min-width: 8rem;
    }
    img {
        width: 32px;
        height: 32px;
        object-fit: cover;
        border-radius: 4px;
    }
    .slot img {
        width: 23px;
        height: 23px;
    }
    .apply {
        margin-inline-start: auto;
    }
</style>
