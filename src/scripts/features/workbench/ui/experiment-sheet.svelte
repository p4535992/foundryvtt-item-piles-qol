<script lang="ts">
    import type { ExperimentOption, WorkbenchView } from "./types.ts";
    import type { CraftOutcome } from "../outcomes.ts";
    import { key, label } from "../settings.ts";
    import { indexNames, pageSize } from "../../common/name-filter.ts";
    import { reportError } from "../../../logger.ts";
    import Outcome from "./craft-outcome.svelte";
    let { model, busy = $bindable(), back }: { model: WorkbenchView; busy: boolean; back(): void } = $props();
    const identity = (option: ExperimentOption) => JSON.stringify([option.provider.id, option.id]);
    const title = (option: ExperimentOption) => option.provider.name + " · " + option.name;
    let choice = $state("");
    const current = $derived(model.experiments.find((s) => identity(s) === choice) ?? model.experiments[0]);
    let query = $state("");
    let limit = $state(pageSize);
    let ingredients = $state<string[]>([]);
    let outcome = $state.raw<CraftOutcome>();
    let review = $state.raw<ExperimentOption>();
    const available = $derived(current?.components ?? []);
    const selected = $derived(available.filter((c) => ingredients.includes(c.id)));
    const amount = (id: string) => ingredients.filter((i) => i === id).length;
    const findComponents = $derived(indexNames(available, (c) => [c.name]));
    const visible = $derived(findComponents(query));
    const dragType = "application/x-workbench-component";
    let dragging = $state<string>();
    function clear() {
        ingredients = [];
        review = undefined;
        outcome = undefined;
    }
    $effect.pre(() => {
        if (!current || busy) return;
        if (choice !== identity(current)) {
            choice = identity(current);
            limit = pageSize;
            clear();
            query = "";
        } else if (ingredients.some((id) => !available.some((c) => c.id === id && amount(id) <= c.held))) {
            clear();
        }
    });
    function add(id: string) {
        if (busy || review || !available.some((c) => c.id === id && c.held > amount(id))) return;
        outcome = undefined;
        ingredients.push(id);
    }
    function remove(id: string) {
        if (busy || review) return;
        const index = ingredients.indexOf(id);
        if (index !== -1) ingredients.splice(index, 1);
    }
    async function run(native = false) {
        if (!current || busy || (!native && !ingredients.length)) return;
        if (!native && !review) {
            review = current;
            return;
        }
        busy = true;
        const visit = model;
        const mode = identity(current);
        outcome = undefined;
        try {
            const result = await visit.experiment(native ? current : review!, native ? undefined : [...ingredients]);
            if (visit.source !== model.source || !current || identity(current) !== mode) return;
            if (result === true) {
                back();
                return;
            }
            clear();
            if (result) outcome = result;
            await visit.refresh();
        } catch (error) {
            clear();
            outcome = { status: "unknown" };
            reportError(current?.provider.name ?? label("experiment"), error);
        } finally {
            busy = false;
        }
    }
</script>

{#if current}
    <section class="experiment-sheet" aria-label={label("experiment")}>
        <div class="top">
            <button type="button" class="back" disabled={busy} onclick={back}
                ><i class="fa-solid fa-arrow-left"></i>{label("back")}</button
            >
            <strong><i class="fa-solid fa-flask-vial"></i> {label("experiment")}</strong>
            {#if model.experiments.length > 1}
                <select
                    aria-label={label("system")}
                    disabled={busy}
                    value={identity(current)}
                    onchange={(e) => {
                        clear();
                        query = "";
                        choice = e.currentTarget.value;
                    }}
                >
                    {#each model.experiments as option (identity(option))}
                        <option value={identity(option)}>{title(option)}</option>
                    {/each}
                </select>
            {:else if current.components}
                <span>{title(current)}</span>
            {/if}
        </div>
        <div class="body">
            {#if current.components}
                <div class="exchange">
                    <section class="panel">
                        <h4><i class="fa-solid fa-box-open"></i>{label("availableComponents")}</h4>
                        <input
                            type="search"
                            placeholder={label("searchComponents")}
                            aria-label={label("searchComponents")}
                            oninput={() => (limit = pageSize)}
                            bind:value={query}
                        />
                        <div class="list">
                            {#each visible.slice(0, limit) as c (c.id)}
                                <button
                                    type="button"
                                    class="ingredient"
                                    disabled={busy || !!review || amount(c.id) >= c.held}
                                    draggable={!busy && !review && amount(c.id) < c.held}
                                    ondragstart={(e) => {
                                        dragging = c.id;
                                        e.dataTransfer?.setData(dragType, c.id);
                                    }}
                                    ondragend={() => (dragging = undefined)}
                                    onclick={() => add(c.id)}
                                >
                                    {@render picture(c.img)} <span>{c.name}</span><b>× {c.held - amount(c.id)}</b>
                                    <i class="fa-solid fa-plus"></i>
                                </button>
                            {:else}
                                <p>{label(query ? "noMatches" : "emptyComponents")}</p>
                            {/each}
                            {#if visible.length > limit}
                                <button type="button" class="more" onclick={() => (limit += pageSize)}>
                                    {label("moreResults")} ({limit} / {visible.length})
                                </button>
                            {/if}
                        </div>
                    </section>
                    <i class="fa-solid fa-arrow-right arrow"></i>
                    <section
                        class="panel mixture"
                        role="group"
                        aria-label={label("mixture")}
                        class:dragging={!!dragging}
                        ondragover={(e) => {
                            if (dragging) e.preventDefault();
                        }}
                        ondrop={(e) => {
                            if (!dragging) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (e.dataTransfer?.getData(dragType) === dragging) add(dragging);
                            dragging = undefined;
                        }}
                    >
                        <h4><i class="fa-solid fa-flask"></i>{label("mixture")} <span>{ingredients.length}</span></h4>
                        <div class="list">
                            {#each selected as c (c.id)}
                                <div class="component">
                                    {@render picture(c.img)}<span>{c.name}</span>
                                    <button
                                        type="button"
                                        aria-label={label("removeUnit") + " " + c.name}
                                        disabled={busy || !!review}
                                        onclick={() => remove(c.id)}><i class="fa-solid fa-minus"></i></button
                                    >
                                    <strong>{amount(c.id)}</strong>
                                    <button
                                        type="button"
                                        aria-label={label("addUnit") + " " + c.name}
                                        disabled={busy || !!review || amount(c.id) >= c.held}
                                        onclick={() => add(c.id)}><i class="fa-solid fa-plus"></i></button
                                    >
                                </div>
                            {:else}
                                <p>{label("chooseComponents")}</p>
                            {/each}
                        </div>
                        {#if ingredients.length}
                            <div class="result">
                                <i class="fa-solid fa-circle-question"></i>{label("unknownResult")}
                            </div>
                        {/if}
                    </section>
                </div>
                {#if outcome}
                    <Outcome {outcome} dismiss={() => (outcome = undefined)} />
                {:else}
                    <p class:review={!!review}>
                        <i class="fa-solid fa-triangle-exclamation"></i>
                        {label(review ? "mixReview" : "mixRisk")}
                    </p>
                {/if}
            {:else}
                <div class="native-only">
                    <i class="fa-solid fa-flask-vial"></i><strong>{title(current)}</strong>
                    <p>{label("nativeExperiment")}</p>
                </div>
            {/if}
        </div>
        <div class="actions">
            {#if current.components}
                <button
                    type="button"
                    disabled={busy || !ingredients.length}
                    onclick={() => {
                        if (review) review = undefined;
                        else clear();
                    }}>{label(review ? "cancel" : "clearMix")}</button
                >
            {/if}
            <button type="button" class="native" disabled={busy} onclick={() => run(true)}>
                <i class="fa-solid fa-arrow-up-right-from-square"></i>{game.i18n.format(key("openIn"), {
                    module: current.provider.name,
                })}
            </button>
            {#if current.components}
                <button type="button" class="mix" disabled={busy || !ingredients.length} onclick={() => run()}>
                    <i class="fa-solid fa-flask"></i>{label(review ? "confirmMix" : "experiment")}
                </button>
            {/if}
        </div>
    </section>
{/if}
{#snippet picture(img?: string)}
    {#if img}<img src={img} alt="" onerror={(e) => e.currentTarget.setAttribute("hidden", "")} />{:else}<i
            class="fa-solid fa-cube"
        ></i>{/if}
{/snippet}

<style>
    .experiment-sheet {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        flex: 1;
        min-height: 0;
        gap: 0.75rem;
    }
    .top,
    .actions,
    h4,
    .ingredient,
    .component,
    .result {
        display: flex;
        align-items: center;
        gap: 0.55rem;
    }
    .actions,
    .top {
        flex-wrap: wrap;
    }
    button,
    select {
        width: auto;
    }
    select,
    .top > span {
        margin-inline-start: auto;
        max-width: 100%;
    }
    .body,
    .panel,
    .top > span {
        border: 1px solid var(--color-border-light-2);
        border-radius: 5px;
    }
    .top > span {
        padding: 0.3rem 0.6rem;
    }
    .body {
        padding: 0.75rem;
        overflow: auto;
        background: color-mix(in srgb, currentColor 3%, transparent);
    }
    .exchange {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 1rem minmax(0, 1fr);
        gap: 0.5rem;
    }
    .panel {
        height: clamp(15rem, 36vh, 21rem);
        min-width: 0;
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }
    .arrow {
        place-self: center;
        opacity: 0.65;
    }
    h4,
    .result {
        padding: 0.6rem;
        background: color-mix(in srgb, currentColor 7%, transparent);
        margin: 0;
    }
    h4 {
        font-size: 0.97rem;
        border-bottom: 1px solid var(--color-border-light-2);
    }
    h4 span {
        margin-inline-start: auto;
    }
    input {
        margin: 0.5rem;
        width: calc(100% - 1rem);
    }
    .list {
        min-height: 0;
        overflow: auto;
        flex: 1;
    }
    .more {
        width: 100%;
    }
    .list p {
        padding: 0.75rem;
        opacity: 0.85;
    }
    .ingredient,
    .component {
        padding: 0.42rem 0.5rem;
        width: 100%;
        height: auto;
        text-align: start;
        white-space: normal;
    }
    .ingredient {
        border: 1px solid transparent;
        background: transparent;
        line-height: 1.3;
    }
    .ingredient:not(:disabled):hover,
    .dragging,
    .mix {
        border-color: var(--color-warm-2);
        background: color-mix(in srgb, var(--color-warm-2) 14%, transparent);
    }
    .component span,
    .ingredient span {
        flex: 1;
        overflow-wrap: anywhere;
    }
    .component button {
        width: 1.75rem;
        height: 1.75rem;
    }
    img {
        width: 2.2rem;
        height: 2.2rem;
        border-radius: 4px;
        object-fit: cover;
    }
    .review {
        font-weight: bold;
    }
    .review i {
        color: var(--color-warm-1);
    }
    .native {
        margin-inline-start: auto;
    }
    .native-only {
        display: grid;
        text-align: center;
        place-content: center;
        height: 100%;
        gap: 0.75rem;
        max-width: 28rem;
        margin: auto;
    }
    .native-only i {
        font-size: 2rem;
        color: var(--color-warm-1);
    }
    @container (max-width: 550px) {
        .exchange {
            grid-template-columns: 1fr;
        }
        .arrow {
            display: none;
        }
        .panel {
            height: 13rem;
        }
    }
</style>
