<script lang="ts">
    import type { Readable } from "svelte/store";
    import { reportError } from "../../../logger.ts";
    import { indexNames, pageSize } from "../../common/name-filter.ts";
    import { label } from "../settings.js";
    import type { Outcome, Panel, Request, View } from "../integrations/types.ts";
    import ModulePanel from "./panel.svelte";
    let { view }: { view: Readable<View> } = $props();
    let managing = $state(false);
    let enabled = $state<string[]>([]);
    let busy = $state(false);
    let query = $state("");
    let limit = $state(pageSize);
    let selected = $state("");
    let feedback = $state<{ item: string; provider: string; result: Outcome }>();
    const source = $derived($view.actors.find((a) => a.uuid === $view.source));
    const index = $derived(
        indexNames($view.targets, (t) => [
            t.name,
            ...$view.methods.filter((m) => t.methods.includes(m.id)).map((m) => m.name),
        ]),
    );
    const rows = $derived(index(query));
    const target = $derived(rows.find((t) => t.uuid === selected) ?? rows[0]);
    const tools = $derived($view.methods.flatMap((p) => (p.tools ?? []).map((id) => ({ id, provider: p }))));
    let panels = $state.raw<Panel[]>();
    let loaded = "";
    $effect(() => {
        const uuid = target?.uuid;
        const model = $view;
        let current = true;
        if (uuid && !managing) {
            if (loaded !== uuid) {
                panels = undefined;
                loaded = uuid;
            }
            void model
                .inspect(uuid)
                .then((data) => {
                    if (current) panels = data;
                })
                .catch((error) => {
                    if (current) {
                        panels = [];
                        reportError(label("title"), error);
                    }
                });
        }
        return () => {
            current = false;
        };
    });
    async function run(task: () => unknown) {
        if (busy) return;
        busy = true;
        try {
            await task();
        } catch (error) {
            reportError(label("title"), error);
        } finally {
            busy = false;
        }
    }
    function perform(request: Request) {
        void run(async () => {
            feedback = undefined;
            try {
                const result = await $view.perform(request);
                if (result) feedback = { item: request.item, provider: request.provider, result };
            } finally {
                await $view.refresh();
            }
        });
    }
    function choose(uuid: string) {
        selected = uuid;
        feedback = undefined;
    }
</script>

<div class="enchanter">
    <header>
        {#if $view.img}<img src={$view.img} alt="" />{/if}
        <div class="identity">
            <strong>{$view.name}</strong>
            {#if $view.note}<small>{$view.note}</small>{/if}
        </div>
        {#if managing && $view.manage}
            <button type="button" disabled={busy} onclick={() => void run($view.manage!.configure)}
                ><i class="fa-solid fa-sliders"></i>{label("configure")}</button
            >
            <button type="button" disabled={busy} onclick={() => (managing = false)}
                ><i class="fa-solid fa-arrow-left"></i>{label("back")}</button
            >
        {:else}
            {#if source?.img}<img src={source.img} alt="" />{/if}
            <label
                >{label("character")}
                <select
                    value={source?.uuid ?? ""}
                    disabled={busy}
                    onchange={(e) => {
                        const uuid = e.currentTarget.value;
                        query = "";
                        limit = pageSize;
                        choose("");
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
            {#if $view.manage}
                <button
                    type="button"
                    disabled={busy}
                    onclick={() => {
                        enabled = $view.manage!.providers.filter((p) => p.selected).map((p) => p.id);
                        managing = true;
                    }}><i class="fa-solid fa-gear"></i>{label("manage")}</button
                >
            {/if}
        {/if}
    </header>

    {#if managing && $view.manage}
        {@const gm = $view.manage}
        <strong>{label("modules")}</strong>
        <small>{label("moduleHint")}</small>
        <section class="list">
            {#each gm.providers as p (p.id)}
                <label class="module">
                    <input type="checkbox" value={p.id} bind:group={enabled} disabled={busy} />
                    <i class={"fa-solid " + p.icon}></i>
                    <div class="identity">
                        <strong>{p.name} {p.version ?? ""}</strong>
                        {#if p.tested && p.version !== p.tested}<small>{label("reference")} {p.tested}</small>{/if}
                        {#if p.requires?.length}<small>{p.requires.join(" · ")}</small>{/if}
                    </div>
                    <span>{label("status." + p.status)} {p.dependency ?? ""}</span>
                </label>
            {:else}<p>{label("none")}</p>{/each}
        </section>
        <footer>
            <button
                type="button"
                disabled={busy || !gm.providers.length}
                onclick={() =>
                    void run(async () => {
                        await gm.save(enabled);
                        managing = false;
                        await $view.refresh();
                    })}
            >
                <i class="fa-solid fa-check"></i>{label("save")}</button
            >
        </footer>
    {:else if !$view.methods.length}
        <p>{label("none")}</p>
    {:else if !$view.usable}
        <p>{label(source ? "unreachable" : "selectActor")}</p>
    {:else}
        {#if tools.length}
            <div class="tools">
                <strong>{label("tools")}</strong>
                {#each tools as tool (tool.provider.id + "." + tool.id)}
                    <button
                        type="button"
                        disabled={busy}
                        title={tool.provider.name}
                        onclick={() => void run(() => $view.launch(tool.provider.id, tool.id))}
                    >
                        <i class={"fa-solid " + tool.provider.icon}></i>{label(tool.id)}<i
                            class="fa-solid fa-arrow-up-right-from-square"
                        ></i></button
                    >
                {/each}
            </div>
        {/if}
        {#if $view.methods.some((m) => !m.tools)}
            <div class="layout">
                <aside>
                    <strong>{label("equipment")} · {rows.length}</strong>
                    <input
                        type="search"
                        placeholder={label("search")}
                        aria-label={label("search")}
                        disabled={busy}
                        value={query}
                        oninput={(e) => {
                            query = e.currentTarget.value;
                            limit = pageSize;
                        }}
                    />
                    <div class="list">
                        {#each rows.slice(0, limit) as row (row.uuid)}
                            <button
                                type="button"
                                class="target"
                                aria-pressed={target?.uuid === row.uuid}
                                disabled={busy}
                                onclick={() => choose(row.uuid)}
                            >
                                {#if row.img}<img src={row.img} alt="" />{/if}
                                <span>{row.name}</span>
                                <small
                                    title={$view.methods
                                        .filter((m) => row.methods.includes(m.id))
                                        .map((m) => m.name)
                                        .join(", ")}>{row.methods.length}</small
                                >
                            </button>
                        {/each}
                        {#if rows.length > limit}<button type="button" onclick={() => (limit += pageSize)}
                                >{label("more")}</button
                            >{/if}
                    </div>
                </aside>
                <section class="list details">
                    {#if target}
                        <strong class="heading">{target.name}</strong>
                        {#if feedback?.item === target.uuid}
                            <div role="status" class:success={feedback.result === "success"}>
                                <strong>{$view.methods.find((m) => m.id === feedback?.provider)?.name}</strong> · {label(
                                    feedback.result,
                                )}
                            </div>
                        {/if}
                        {#if panels}
                            {#each panels as panel (panel.id)}
                                {#key target.uuid}
                                    <ModulePanel
                                        {panel}
                                        {busy}
                                        item={target.uuid}
                                        {perform}
                                        open={(tool) => void run(() => $view.launch(panel.id, tool, target.uuid))}
                                    />
                                {/key}
                            {/each}
                        {:else}<small>{label("loading")}</small>{/if}
                    {:else}<p>{label(query ? "noMatch" : "noItems")}</p>{/if}
                </section>
            </div>
        {:else}<small>{label("nativeHint")}</small>{/if}
    {/if}
</div>

<style>
    .enchanter {
        --edge: color-mix(in srgb, currentColor 26%, transparent);
        display: flex;
        flex-direction: column;
        container-type: inline-size;
        height: 100%;
        min-height: 0;
        gap: 0.7rem;
    }
    header,
    .module,
    .tools,
    footer {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        flex-wrap: wrap;
    }
    header {
        border-bottom: 1px solid var(--edge);
        padding-bottom: 0.65rem;
    }
    .identity {
        flex: 1;
        min-width: 7rem;
        overflow-wrap: anywhere;
    }
    header strong,
    .heading {
        font-size: 1.12rem;
    }
    small {
        display: block;
        line-height: 1.35;
    }
    .identity small {
        margin-top: 0.22rem;
        max-height: 4rem;
        overflow: auto;
    }
    label {
        font-size: 0.83rem;
        display: grid;
        gap: 0.12rem;
    }
    select {
        max-width: 14rem;
    }
    img {
        width: 42px;
        height: 42px;
        object-fit: cover;
        border-radius: 5px;
    }
    .module {
        border: 1px solid var(--edge);
        padding: 0.8rem;
        border-radius: 6px;
        cursor: pointer;
        font-size: 1rem;
    }
    .module span {
        font-size: 0.86rem;
    }
    footer {
        justify-content: flex-end;
    }
    button {
        width: auto;
    }
    .tools button i:last-child {
        font-size: 0.7rem;
    }
    .tools strong {
        margin-inline-end: auto;
    }
    .layout {
        display: grid;
        min-height: 0;
        flex: 1;
        grid-template-columns: minmax(0, 32%) minmax(0, 1fr);
        gap: 0.85rem;
    }
    aside,
    .list {
        display: flex;
        flex-direction: column;
        min-height: 0;
        gap: 0.55rem;
    }
    aside {
        border-right: 1px solid var(--edge);
        padding-inline-end: 0.75rem;
    }
    .list {
        overflow: auto;
        flex: 1;
        padding: 2px 4px 2px 2px;
    }
    .list > * {
        flex: none;
    }
    .target {
        height: auto;
        min-height: 52px;
        justify-content: start;
        padding: 0.36rem;
        gap: 0.52rem;
        text-align: start;
        white-space: normal;
    }
    .target span {
        overflow-wrap: anywhere;
        flex: 1;
    }
    .target small {
        border-radius: 12px;
        background: color-mix(in srgb, currentColor 12%, transparent);
        padding: 0.06rem 0.4rem;
    }
    .target[aria-pressed="true"] {
        background: color-mix(in srgb, #8a68b7 23%, transparent);
        border-color: currentColor;
    }
    [role="status"] {
        border-inline-start: 3px solid #d6a353;
        padding: 0.32rem 0.6rem;
        font-size: 0.9rem;
    }
    .success {
        border-color: #57ac9e;
    }
    @container (max-width:570px) {
        .layout {
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: minmax(7rem, 32%) 1fr;
        }
        aside {
            border: 0;
            padding: 0;
        }
        .enchanter {
            overflow: auto;
        }
        .target {
            min-height: 40px;
        }
        .target img {
            width: 30px;
            height: 30px;
        }
    }
</style>
