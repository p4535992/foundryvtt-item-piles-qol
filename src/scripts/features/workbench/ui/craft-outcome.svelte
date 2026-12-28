<script lang="ts">
    import type { CraftOutcome } from "../outcomes.ts";
    import { label } from "../settings.ts";
    let { outcome, dismiss }: { outcome: CraftOutcome; dismiss(): void } = $props();
    const icons = {
        success: "circle-check",
        failure: "circle-xmark",
        partial: "circle-half-stroke",
        started: "hourglass-half",
        gm: "user-clock",
        check: "dice-d20",
        cancelled: "ban",
        refused: "hand",
        unknown: "circle-info",
        noMatch: "flask-vial",
    };
</script>

<div class="outcome" data-status={outcome.status} role="status" aria-live="polite">
    <div class="heading">
        <i class={"fa-solid fa-" + icons[outcome.status]}></i><strong>{label("outcome." + outcome.status)}</strong>
        {#if outcome.count && outcome.count > 1}<b>× {outcome.count}</b>{/if}
        <button type="button" aria-label={label("dismissOutcome")} onclick={dismiss}
            ><i class="fa-solid fa-xmark"></i></button
        >
    </div>
    {#each outcome.checks ?? [] as check, i (check)}
        <div class="line">
            <span>{label("check")} {i + 1}</span>
            {#if check.success > 0}<span class="passed"
                    ><i class="fa-solid fa-check"></i> {label("passed")} × {check.success}</span
                >{/if}
            {#if check.fail > 0}<span class="failed"
                    ><i class="fa-solid fa-xmark"></i> {label("missed")} × {check.fail}</span
                >{/if}
            {#if check.margin != null && Number.isFinite(check.margin)}<span
                    >{label("margin")} {check.margin > 0 ? "+" : ""}{check.margin}</span
                >{/if}
        </div>
    {/each}
    {#if outcome.materialsLost != null}
        <div class="line">{label(outcome.materialsLost ? "materialsLost" : "materialsKept")}</div>
    {/if}
    {#each ["consumed", "produced"] as field (field)}
        {@const items = field === "consumed" ? outcome.consumed : outcome.produced}
        {#if items?.length}<div class="line">
                <b>{label(field)}</b>{items.map((i) => i.quantity + " × " + i.name).join(" · ")}
            </div>{/if}
    {/each}
    {#if outcome.discovered}<div class="line"><b>{label("discovered")}</b>{outcome.discovered}</div>{/if}
</div>

<style>
    .outcome {
        --accent: var(--color-warm-1);
        border: 1px solid var(--color-border-light-2);
        border-inline-start: 3px solid var(--accent);
        background: color-mix(in srgb, var(--accent) 6%, transparent);
        border-radius: 5px;
        padding: 0.45rem 0.65rem;
        margin-top: 0.5rem;
        overflow-wrap: anywhere;
    }
    .outcome[data-status="success"] {
        --accent: var(--color-level-success);
    }
    .outcome[data-status="failure"],
    .outcome[data-status="noMatch"] {
        --accent: var(--color-level-error);
    }
    .heading,
    .line {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .heading > i {
        color: var(--accent);
    }
    .heading button {
        margin-inline-start: auto;
        width: 1.55rem;
        height: 1.55rem;
        flex-shrink: 0;
        border: 0;
        background: transparent;
    }
    .line {
        flex-wrap: wrap;
        font-size: 0.92em;
        margin-top: 0.24rem;
    }
    .passed i {
        color: var(--color-level-success);
    }
    .failed i {
        color: var(--color-level-error);
    }
</style>
