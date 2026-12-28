<script lang="ts">
    import { untrack } from "svelte";
    import { label } from "../settings.ts";
    import { reportError } from "../../../logger.ts";
    import type { Management } from "./types.ts";
    let { model, done }: { model: Management; done: () => void } = $props();
    const original = untrack(() => model);
    let enabled = $state(original.providers.filter((p) => p.enabled).map((p) => p.id));
    let deposits = $state(original.deposits);
    let withdrawals = $state(original.withdrawals);
    let experiments = $state([...original.experiments]);
    let allowExperiments = $state(original.experiments.length > 0);
    const ready = $derived(model.providers.filter((p) => p.status === "ready"));
    const unavailable = $derived(model.providers.filter((p) => p.status !== "ready"));
    const offered = $derived(ready.filter((p) => enabled.includes(p.id)).length);
    let busy = $state(false);
    let failed = $state(false);
    async function save() {
        if (busy) return;
        busy = true;
        try {
            if (
                await original.save(
                    $state.snapshot(enabled),
                    deposits,
                    withdrawals,
                    allowExperiments ? $state.snapshot(experiments) : [],
                )
            )
                done();
            else failed = true;
        } catch (error) {
            reportError(label("save"), error);
        } finally {
            busy = false;
        }
    }
</script>

<section>
    <div class="bar">
        <h3>{label("methods")}</h3>
        <button type="button" onclick={model.sheet}><i class="fa-solid fa-box-open"></i>{label("stock")}</button>
        <button type="button" onclick={model.config}><i class="fa-solid fa-gear"></i>{label("config")}</button>
    </div>
    <p>{label("instructions")}</p>
    <label class="deposits">
        <input type="checkbox" bind:checked={deposits} />
        <span>{label("allowDeposits")}<small>{label("allowHint")}</small></span>
    </label>
    <label class="deposits">
        <input type="checkbox" bind:checked={withdrawals} />
        <span>{label("allowWithdrawals")}<small>{label("allowWithdrawalsHint")}</small></span>
    </label>
    {#if experiments.length || ready.some((p) => p.capabilities.includes("experimentation"))}
        <label class="deposits">
            <input
                type="checkbox"
                checked={allowExperiments}
                onchange={(e) => {
                    allowExperiments = e.currentTarget.checked;
                    if (allowExperiments && !experiments.length)
                        experiments = ready
                            .filter((p) => p.capabilities.includes("experimentation") && enabled.includes(p.id))
                            .map((p) => p.id);
                }}
            />
            <span>{label("allowExperiments")}<small>{label("experimentHint")}</small></span>
        </label>
    {/if}
    {@render choices(ready)}
    {#if unavailable.length}
        <details>
            <summary>{label("unavailable")} ({unavailable.length})</summary>
            {@render choices(unavailable)}
        </details>
    {/if}
    {#if failed}<p role="alert">{label("changed")}</p>{/if}
</section>

{#snippet choices(list: Management["providers"])}
    <div class="methods">
        {#each list as p (p.id)}
            <div>
                <label>
                    <input
                        type="checkbox"
                        value={p.id}
                        checked={enabled.includes(p.id)}
                        onchange={(e) =>
                            (enabled = e.currentTarget.checked
                                ? [...enabled, p.id]
                                : enabled.filter((id) => id !== p.id))}
                    />
                    <span
                        ><strong>{p.name}</strong>
                        {p.installed ?? ""}
                        <small>{label(p.status)} {p.dependency}</small></span
                    >
                </label>
                {#if p.installed}
                    <small class="version" class:changed={!p.verified}>
                        <i class={"fa-solid " + (p.verified ? "fa-circle-check" : "fa-triangle-exclamation")}></i>
                        {#if p.verified}{label("verified")}
                        {:else if p.tested}{label("differentVersion")} {p.tested}
                        {:else}{label("untested")}{/if}
                    </small>
                {/if}
                <div class="capabilities">
                    {#each p.capabilities as capability (capability)}
                        <span>{label("capability." + capability)}</span>
                    {/each}
                </div>
                {#if allowExperiments && (p.capabilities.includes("experimentation") || experiments.includes(p.id))}
                    <label>
                        <input
                            type="checkbox"
                            disabled={!enabled.includes(p.id)}
                            value={p.id}
                            bind:group={experiments}
                        />
                        {label("experiment")}
                    </label>
                {/if}
                {#if p.pack}
                    <button type="button" class="pack" onclick={p.pack.open}
                        ><i class="fa-solid fa-book"></i>{p.pack.label}</button
                    >
                {/if}
            </div>
        {/each}
    </div>
{/snippet}
<footer class="bar">
    <span role="status">{label("offered")} <b>{offered} / {ready.length}</b></span>
    <button type="button" disabled={busy} onclick={done}>{label("cancel")}</button>
    <button type="button" disabled={busy} onclick={save}><i class="fa-solid fa-check"></i>{label("save")}</button>
</footer>

<style>
    section {
        flex: 1;
        overflow: auto;
        padding: 0 0.6rem;
    }
    .methods {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
        gap: 0.55rem;
        margin-bottom: 1rem;
    }
    .deposits {
        margin-bottom: 1rem;
    }
    .methods > div {
        border: 1px solid var(--color-border-light-2);
        border-radius: 5px;
        padding: 0.65rem;
    }
    .methods > div:has(:checked) {
        background: color-mix(in srgb, var(--color-warm-2) 8%, transparent);
    }
    .version {
        margin-top: 0.4rem;
    }
    .version.changed {
        opacity: 1;
        font-weight: bold;
    }
    .changed i {
        color: var(--color-warm-1);
    }
    .capabilities {
        display: flex;
        flex-wrap: wrap;
        margin-top: 0.45rem;
        gap: 0.25rem;
    }
    .capabilities span {
        font-size: 0.8rem;
        background: color-mix(in srgb, currentColor 9%, transparent);
        border-radius: 4px;
        padding: 0.12rem 0.35rem;
    }
    label,
    summary {
        cursor: pointer;
    }
    summary {
        padding: 0.6rem 0;
    }
    footer span {
        margin-inline-end: auto;
    }
    label,
    .bar {
        display: flex;
        align-items: center;
        gap: 0.45rem;
    }
    h3 {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-size: 1.15rem;
    }
    small {
        display: block;
        opacity: 0.8;
    }
    .bar {
        margin-bottom: 0.45rem;
        flex-wrap: wrap;
    }
    footer {
        justify-content: flex-end;
        padding-top: 0.5rem;
        border-top: 1px solid var(--color-border-light-2);
    }
    button {
        width: auto;
    }
    .pack {
        margin-top: 0.4rem;
        height: auto;
        padding: 0.35rem;
        white-space: normal;
    }
</style>
