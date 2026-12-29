<script lang="ts">
    import type { Readable } from "svelte/store";
    import ServiceProfile from "../service-profile.svelte";
    import { text } from "./data.js";
    type Entry = {
        id: string;
        title: string;
        mode: string;
        target: number;
        progress: number;
        provider: string;
        key?: string;
        audience?: string;
        hours?: number;
        goal?: string;
    };
    type Choice = {
        item: string;
        max: number;
        img?: string;
        type?: string;
        available?: number;
        revision?: number;
        price?: string;
        cost?: number;
    };
    type Offer = Entry & { reason?: string; options: Choice[] };
    type Receipt = { id: string; description: string };
    type View = {
        profile: { name: string; img: string; description?: string };
        kind: string;
        gm: boolean;
        manage: boolean;
        native: boolean;
        connected: boolean;
        reviewing: boolean;
        usable: boolean;
        modes: string[];
        providers: string[];
        source: string;
        actors: { uuid: string; name: string }[];
        rows: Offer[];
        entries: Entry[];
        log: Receipt[];
        pending: Receipt | null;
        choose: (uuid: string) => void;
        toggle: () => void;
        openNative: () => void;
        submit: (action: string, data: Record<string, unknown>) => Promise<string>;
    };
    let { view }: { view: Readable<View> } = $props();
    let query = $state(""),
        selected = $state(""),
        item = $state(""),
        status = $state("");
    let busy = $state(false),
        amount = $state(1);
    let mode = $state(""),
        provider = $state("item"),
        source = $state(""),
        title = $state("");
    const currentMode = $derived(mode || $view.modes[0]);
    const reward = $derived(currentMode === "reward");
    const rows = $derived(
        $view.rows.filter((r) => r.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
    );
    const row = $derived(rows.find((r) => r.id === selected) ?? rows[0]);
    const choice = $derived(row?.options.find((o) => o.item === item) ?? row?.options[0]);
    function select(id = "") {
        selected = id;
        item = status = "";
        amount = 1;
    }
    function dropped(e: DragEvent) {
        e.preventDefault();
        try {
            const data = JSON.parse(e.dataTransfer?.getData("text/plain") || "{}");
            if (["RollTable", "Item"].includes(data.type) && data.uuid) {
                source = data.uuid;
                if (reward && data.type === "RollTable" && provider === "item") provider = "rolltable";
                if (data.type === "Item") provider = "item";
            }
        } catch {
            status = "invalid";
        }
    }
    async function run(action: string, data: Record<string, unknown> = {}) {
        if (busy) return;
        busy = true;
        status = "";
        try {
            status = await $view.submit(action, data);
            if (status === "done") {
                amount = 1;
                item = "";
            }
            if (status === "saved" && action === "add") title = source = "";
        } finally {
            busy = false;
        }
    }
    function add(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        void run("add", {
            input: {
                mode: currentMode,
                provider,
                title,
                source: source.trim(),
                key: values.get("key"),
                audience: values.get("audience"),
                target: Number(values.get("target")),
                hours: Number(values.get("hours")),
                delay: Number(values.get("delay")),
                goal: values.get("goal"),
            },
        });
    }
    function perform() {
        if (!row || !choice) return;
        void run("perform", {
            entry: row.id,
            title: row.title,
            mode: row.mode,
            item: choice.item,
            itemRevision: choice.revision,
            cost: choice.cost,
            amount: row.mode === "reward" ? 1 : amount,
        });
    }
</script>

<section class="board">
    <header>
        <ServiceProfile profile={$view.profile} />
        {#if !$view.manage}
            <label
                >{text("character")}
                <select
                    value={$view.source}
                    disabled={busy}
                    onchange={(e) => {
                        select();
                        $view.choose(e.currentTarget.value);
                    }}
                >
                    <option value="" disabled>{text("choose")}</option>
                    {#each $view.actors as a (a.uuid)}<option value={a.uuid}>{a.name}</option>{/each}
                </select>
            </label>
        {/if}
        {#if $view.gm}<button
                type="button"
                class="fit"
                data-action="manage"
                disabled={busy}
                onclick={() => {
                    select();
                    query = "";
                    $view.toggle();
                }}><i class="fa-solid fa-sliders"></i>{text($view.manage ? "visit" : "manage")}</button
            >{/if}
    </header>
    {#if $view.manage}
        <div class="columns">
            <section class="panel scroll">
                <h3><i class="fa-solid fa-plus"></i> {text("new")}</h3>
                <form onsubmit={add}>
                    <div class:pair={reward}>
                        <label
                            >{text("mode")}
                            <select
                                name="mode"
                                value={currentMode}
                                onchange={(e) => {
                                    mode = e.currentTarget.value;
                                    provider = "item";
                                    title = source = status = "";
                                }}
                            >
                                {#each $view.modes as m (m)}<option value={m}>{text(m)}</option>{/each}
                            </select>
                        </label>
                        {#if reward}
                            <label
                                >{text("provider")}<select name="provider" bind:value={provider}
                                    >{#each $view.providers as p (p)}<option value={p}>{text(p)}</option>{/each}</select
                                ></label
                            >
                        {/if}
                    </div>
                    <label
                        >{text(reward ? "title" : "name")}<input
                            name="title"
                            maxlength="100"
                            required={reward || !source}
                            bind:value={title}
                        /></label
                    >
                    <label
                        >{text(reward ? "source" : "template")}
                        <input
                            name="source"
                            placeholder={text("drop")}
                            required={reward}
                            bind:value={source}
                            ondragover={(e) => e.preventDefault()}
                            ondrop={dropped}
                        />
                    </label>
                    <div class="pair">
                        <label
                            >{text(reward ? (provider === "item" ? "quantity" : "draws") : "target")}<input
                                type="number"
                                name="target"
                                min="1"
                                max={reward && provider !== "item" ? 100 : 10000}
                                value="1"
                                required
                            /></label
                        >
                        <label>{text("delay")}<input type="number" min="0" max="87600" name="delay" value="0" /></label>
                    </div>
                    {#if reward}
                        <div class="pair">
                            <label
                                >{text("repeat")}<input
                                    type="number"
                                    min="0"
                                    max="87600"
                                    name="hours"
                                    value="0"
                                /></label
                            >
                            <label
                                >{text("requires")}<select name="goal"
                                    ><option value="">{text("none")}</option
                                    >{#each $view.entries.filter((e) => e.mode === "collect") as e (e.id)}<option
                                            value={e.id}>{e.title}</option
                                        >{/each}</select
                                ></label
                            >
                        </div>
                    {/if}
                    <div class="pair">
                        <label
                            >{text("audience")}<select name="audience"
                                ><option value="">{text("everyone")}</option>{#each $view.actors as a (a.uuid)}<option
                                        value={a.uuid}>{a.name}</option
                                    >{/each}</select
                            ></label
                        >
                        <label>{text("key")}<input name="key" maxlength="100" /></label>
                    </div>
                    <small>{text(currentMode + "Hint")}</small>
                    <button
                        type="submit"
                        class="primary"
                        data-action="add"
                        disabled={busy || !$view.connected || !!$view.pending}
                        ><i class="fa-solid fa-plus"></i>{text("add")}</button
                    >
                </form>
            </section>
            <section class="panel scroll">
                <h3>{text($view.kind + "List")} · {$view.entries.length}</h3>
                {#if $view.pending}
                    {@const job = $view.pending}
                    <strong>{text("inspect")}</strong><small>{job.description}</small>
                    <div class="pair">
                        {#each ["record", "release"] as action (action)}<button
                                type="button"
                                disabled={busy}
                                onclick={() => run(action, { job: job.id, title: job.description })}
                                >{text(action)}</button
                            >{/each}
                    </div>
                {/if}
                {#each $view.entries as e (e.id)}
                    <div class="summary">
                        <div>
                            <strong>{e.title}</strong><small
                                >{text(e.mode)} · {e.mode === "reward"
                                    ? text(e.provider) + " × " + e.target
                                    : e.progress + " / " + e.target}</small
                            >
                            {#if e.audience}<small>{e.audience}</small>{/if}
                            {#if e.goal}<small
                                    >{text("goal", { goal: $view.entries.find((o) => o.id === e.goal)?.title })}</small
                                >{/if}
                            {#if e.key}<small>{text("needs", { name: e.key })}</small>{/if}
                            {#if e.hours}<small>{text("every", { hours: e.hours })}</small>{/if}
                        </div>
                        <button
                            type="button"
                            class="fit"
                            title={text("remove")}
                            aria-label={text("remove")}
                            disabled={busy || !!$view.pending}
                            onclick={() => run("remove", { entry: e.id, title: e.title })}
                            ><i class="fa-solid fa-trash"></i></button
                        >
                    </div>
                {:else}<p>{text("empty")}</p>{/each}
                <h3>{text("history")}</h3>
                {#each $view.log as log (log.id)}<small>{log.description}</small>{:else}<small>{text("noLog")}</small
                    >{/each}
            </section>
        </div>
    {:else if !$view.usable}<p class="empty">{text("choose")}</p>
    {:else}
        <div class="columns">
            <section class="panel">
                <h3><i class="fa-solid fa-list"></i> {text($view.kind + "List")} · {$view.rows.length}</h3>
                <input
                    type="search"
                    aria-label={text("search")}
                    placeholder={text("search")}
                    bind:value={query}
                    oninput={() => select()}
                />
                <div class="scroll">
                    {#each rows as r (r.id)}
                        <button
                            type="button"
                            class="entry"
                            aria-pressed={r.id === row?.id}
                            disabled={busy}
                            onclick={() => select(r.id)}
                        >
                            <i
                                class={"fa-solid " +
                                    ({ order: "fa-truck", offer: "fa-store", collect: "fa-box", reward: "fa-gift" }[
                                        r.mode
                                    ] ?? "fa-tag")}
                            ></i>
                            <span><strong>{r.title}</strong><small>{text(r.mode)}</small></span>
                            <small
                                >{r.mode === "reward"
                                    ? text(r.reason === "claimed" ? "claimed" : "personal")
                                    : r.progress + " / " + r.target}</small
                            >
                        </button>
                    {:else}<p class="empty">{text(query ? "noMatch" : "empty")}</p>{/each}
                </div>
            </section>
            <section class="panel">
                {#if row}
                    <h3>{row.title}</h3>
                    <div class="scroll detail">
                        {#if row.mode !== "reward"}
                            <div>{text("progress")} <strong>{row.progress} / {row.target}</strong></div>
                            <progress max={row.target} value={row.progress}></progress>
                        {:else}
                            <strong><i class="fa-solid fa-gift"></i> {text(row.provider)} × {row.target}</strong>
                        {/if}
                        <p>{text(row.mode + "Hint")}</p>
                        {#if row.key}<small>{text("needs", { name: row.key })}</small>{/if}
                        {#if row.reason}<strong class="reason"
                                >{text(row.reason, { goal: row.goal, hours: row.hours })}</strong
                            >
                        {:else if choice && row.mode !== "reward"}
                            {#if row.options.length > 1}
                                <label
                                    >{text("stack")}<select
                                        value={choice.item}
                                        onchange={(e) => {
                                            item = e.currentTarget.value;
                                            amount = 1;
                                        }}
                                    >
                                        {#each row.options as option, i (option.item)}<option value={option.item}
                                                >#{i + 1} · {option.type} × {option.available}
                                                {option.price ?? ""}</option
                                            >{/each}
                                    </select></label
                                >
                            {/if}
                            <div class="summary">
                                {#if choice.img}<img src={choice.img} alt="" width="42" height="42" />{/if}
                                <div>
                                    <strong>{text("available")} · {choice.available}</strong>
                                    {#if choice.price}<small>{text("unit")} · {choice.price}</small>{/if}
                                </div>
                            </div>
                            <label
                                >{text("quantity")} (1 – {choice.max})<input
                                    type="number"
                                    min="1"
                                    max={choice.max}
                                    step="1"
                                    bind:value={amount}
                                /></label
                            >
                        {/if}
                    </div>
                    <button
                        type="button"
                        class="primary"
                        data-action="perform"
                        disabled={busy ||
                            !$view.connected ||
                            !choice ||
                            (row.mode !== "reward" &&
                                (!Number.isSafeInteger(amount) || amount < 1 || amount > choice.max))}
                        onclick={perform}>{text(row.mode + "Action")}</button
                    >
                {:else}<p class="empty"><i class="fa-solid fa-clipboard-list"></i></p>{/if}
            </section>
        </div>
    {/if}
    <footer>
        <span role="status" class:reason={!$view.connected}
            >{text(
                !$view.connected
                    ? "offline"
                    : busy
                      ? $view.reviewing
                          ? "reviewing"
                          : "working"
                      : status || "nativeHint",
            )}</span
        >
        {#if $view.manage}
            <button
                type="button"
                class="fit"
                disabled={busy || !!$view.pending}
                data-action="disable"
                onclick={() => run("disable")}>{text("disable")}</button
            >
        {:else}
            <button
                type="button"
                class="fit"
                disabled={busy || !$view.native}
                data-action="native"
                onclick={$view.openNative}><i class="fa-solid fa-up-right-from-square"></i>{text("native")}</button
            >
        {/if}
    </footer>
</section>

<style>
    .board,
    .panel,
    form,
    label,
    .detail {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
        min-height: 0;
    }
    .board {
        height: 100%;
        gap: 0.85rem;
    }
    header,
    footer,
    .summary,
    .entry {
        display: flex;
        align-items: center;
        gap: 0.65rem;
    }
    header,
    footer {
        flex-wrap: wrap;
    }
    header label {
        flex: 0 1 13rem;
    }
    footer span,
    .summary > div,
    .entry span {
        flex: 1;
        overflow-wrap: anywhere;
    }
    .columns,
    .pair {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.8rem;
        min-height: 0;
    }
    .pair {
        align-items: end;
    }
    .columns {
        flex: 1;
    }
    .panel,
    .summary,
    .entry {
        border: 1px solid var(--color-border-light-2, #777);
        border-radius: 6px;
        padding: 0.7rem;
        overflow-wrap: anywhere;
    }
    .scroll {
        overflow: auto;
        min-height: 0;
        flex: 1;
    }
    .panel.scroll {
        display: block;
    }
    .panel.scroll > * {
        margin-bottom: 0.55rem;
    }
    label {
        gap: 0.15rem;
    }
    select,
    input {
        width: 100%;
        min-width: 0;
    }
    h3 {
        font-size: 1.04rem;
        line-height: 1.3;
        margin: 0;
    }
    button {
        height: auto;
        min-height: 32px;
        line-height: 1.3;
        white-space: normal;
    }
    button.fit {
        width: auto;
        flex: none;
    }
    button.entry {
        min-height: 55px;
        text-align: start;
        justify-content: start;
        margin-bottom: 0.35rem;
        width: 100%;
    }
    .entry[aria-pressed="true"],
    .primary {
        border-color: var(--color-warm-2, #df8146);
        background: rgba(222, 119, 53, 0.2);
    }
    .primary {
        min-height: 37px;
    }
    .entry i {
        width: 1.25rem;
        font-size: 1.05rem;
        text-align: center;
    }
    small {
        display: block;
        line-height: 1.35;
    }
    .detail > * {
        flex-shrink: 0;
    }
    .reason {
        border-left: 3px solid var(--color-warm-2, #df8146);
        padding: 0.5rem;
    }
    .empty {
        margin: auto;
        text-align: center;
    }
    p {
        margin: 0;
        line-height: 1.45;
    }
    progress {
        width: 100%;
        accent-color: var(--color-warm-2, #df8146);
    }
    @media (max-width: 620px) {
        .columns {
            display: flex;
            flex-direction: column;
            overflow: auto;
        }
        .panel {
            flex: none;
            min-height: 18rem;
        }
    }
</style>
