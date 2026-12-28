<script lang="ts">
    import type { Panel, Request } from "../integrations/types.ts";
    import { label } from "../settings.js";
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
    let action = $state("");
    let material = $state("");
    const option = $derived(panel.actions.find((a) => a.id === action) ?? panel.actions[0]);
    const part = $derived(option?.materials?.find((m) => m.uuid === material) ?? option?.materials?.[0]);
    const title = (a: Panel["actions"][number]) =>
        label(a.label) + (a.index == null ? "" : " · " + label("socket") + " " + (a.index + 1));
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
        <button type="button" class="native" disabled={busy} onclick={() => open("sheet")} title={label("sheet")}
            ><i class="fa-solid fa-arrow-up-right-from-square"></i>{label("sheet")}</button
        >
    </header>
    {#if panel.slots?.length || panel.facts?.length}
        <div class="slots">
            {#each panel.slots ?? [] as slot (slot.index)}
                <span class:filled={slot.filled} class:chosen={option?.index === slot.index}>
                    <i class={slot.filled ? "fa-solid fa-gem" : "fa-regular fa-circle"}></i>
                    {slot.index + 1}
                    {slot.label ?? ""} · {label(slot.filled ? "occupied" : "empty")}
                </span>
            {/each}
            {#each panel.facts ?? [] as fact, index (index)}<span>{fact}</span>{/each}
        </div>
    {/if}
    <small>{label(panel.hint)}</small>
    {#if option}
        <div class="actions">
            {#if panel.actions.length > 1}
                <select
                    value={option.id}
                    aria-label={label("action")}
                    disabled={busy}
                    onchange={(e) => {
                        action = e.currentTarget.value;
                        material = "";
                    }}
                >
                    {#each panel.actions as a (a.id)}<option value={a.id}>{title(a)}</option>{/each}
                </select>
            {/if}
            {#if option.materials}
                {#if part?.img}<img src={part.img} alt="" />{/if}
                {#if part}
                    <select
                        value={part.uuid}
                        title={part.name}
                        aria-label={label("material")}
                        disabled={busy}
                        onchange={(e) => (material = e.currentTarget.value)}
                    >
                        {#each option.materials as m (m.uuid)}<option value={m.uuid}>{m.name} × {m.quantity}</option
                            >{/each}
                    </select>
                {:else}<small>{label("missing")}</small>{/if}
            {/if}
            <button
                type="button"
                class="apply"
                disabled={busy || (!!option.materials && !part)}
                onclick={() =>
                    perform({
                        provider: panel.id,
                        item,
                        action: option.id,
                        material: part?.uuid,
                        snapshot: JSON.stringify(panel),
                    })}
            >
                <i class="fa-solid fa-wand-magic-sparkles"></i>{panel.actions.length > 1
                    ? label("review")
                    : label(option.label)}
            </button>
        </div>
    {/if}
</article>

<style>
    article {
        border: 1px solid var(--edge);
        border-radius: 7px;
        padding: 0.72rem;
        display: grid;
        gap: 0.55rem;
        background: color-mix(in srgb, currentColor 3%, transparent);
    }
    header,
    .actions,
    .slots {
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
    strong {
        flex: 1;
        min-width: 9rem;
    }
    button {
        width: auto;
    }
    .native {
        font-size: 0.82rem;
    }
    .slots span {
        font-size: 0.85rem;
        padding: 0.25rem 0.46rem;
        border: 1px solid var(--edge);
        border-radius: 4px;
    }
    .filled,
    .apply {
        background-color: color-mix(in srgb, #57ac9e 18%, transparent);
    }
    .chosen {
        border-color: currentColor;
    }
    small {
        line-height: 1.35;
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
    .apply {
        margin-inline-start: auto;
    }
</style>
