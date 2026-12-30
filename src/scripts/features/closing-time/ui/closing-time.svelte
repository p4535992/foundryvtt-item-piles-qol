<script lang="ts">
    import type { Readable } from "svelte/store";
    import type { EditorView } from "./editor.ts";
    import type { Rule, Schedule, Snapshot, Events, Moment, CalendarProvider } from "../core/types.ts";
    import { evaluate, preview } from "../core/evaluate.ts";
    import { sameSelector } from "../core/rules.ts";
    import { coverage, readEvents } from "../runtime/events.ts";
    import { label, reconnect } from "../runtime/access.js";
    import CivilDate from "./civil-date.svelte";
    import { onDestroy } from "svelte";
    export let view: Readable<EditorView>;
    let draft: Schedule = structuredClone($view.data);
    // Existing forced openings appear as the new switch without rewriting actors on load.
    if (draft.override === "forceOpen") {
        draft.alwaysOpen = true;
        draft.override = "auto";
    }
    let simulation: Moment | undefined;
    let confirmed = false,
        permanent = false,
        handoff = false,
        saving = false;
    let reviewKey = "";
    let error = "";
    let events: Events | undefined;
    let request: AbortController | undefined;
    const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
    const time = (s: Snapshot) => [s.clock.hour, s.clock.minute, s.clock.second].map(pad).join(":");
    const showDate = (p: CalendarProvider, s: Snapshot) =>
        [
            p.listWeekdays().find((w) => w.key === s.weekdayKey)?.label,
            s.date.day,
            p.listMonths(s.date.year).find((m) => m.key === s.date.monthKey)?.label,
            s.date.year,
        ].join(" ");
    const binding = (s: Snapshot) => ({ provider: s.provider, calendarKey: s.calendarKey });
    function simulate(s: Snapshot) {
        simulation = { date: { ...s.date }, clock: { ...s.clock, second: Math.floor(s.clock.second) } };
    }
    function add(kind: Rule["kind"], now: Snapshot, p: CalendarProvider) {
        const id = foundry.utils.randomID();
        const common = { id, effect: "open" as const };
        const date = { ...now.date };
        let rule: Rule;
        if (kind === "weekly")
            rule = { ...common, kind, weekdayKeys: p.listWeekdays().map((w) => w.key), windows: [shift(now)] };
        else if (kind === "date") rule = { ...common, kind, date, allDay: true };
        else if (kind === "range")
            rule = {
                ...common,
                kind,
                start: { date, clock: { hour: 0, minute: 0, second: 0 } },
                end: { date: p.shiftCivilDays(date, 1), clock: { hour: 0, minute: 0, second: 0 } },
            };
        else if (events?.catalog.length) rule = { ...common, kind, selector: events.catalog[0].selector };
        else return;
        draft.rules = [...draft.rules, rule];
    }
    function shift(now: Snapshot) {
        return {
            start: [Math.min(9, now.hoursPerDay - 2), 0] as [number, number],
            end: [Math.min(18, now.hoursPerDay - 1), 0] as [number, number],
        };
    }
    function project(
        data: Schedule,
        p: CalendarProvider | null,
        now: Snapshot | undefined,
        when: Moment | undefined,
        events?: Events,
    ) {
        if (!p || !now) return;
        try {
            const first = when ? p.fromInstant(p.toInstant(when)) : now;
            const rules = { ...data, enabled: true, binding: binding(now) };
            const decision = evaluate(rules, p, first, events);
            const days = preview(rules, p, first, events);
            const next = days.flatMap((day) => day.entries).find((e) => e.changed && e.moment.instant > first.instant);
            return { days, decision, first, next };
        } catch (e) {
            return { error: e instanceof Error ? e.message : "invalid" };
        }
    }
    async function load(p: CalendarProvider | null, now?: Snapshot, when?: Moment) {
        request?.abort();
        events = undefined;
        if (!p || !now || p.capabilities().visibility !== "public") return;
        request = new AbortController();
        const signal = request.signal;
        try {
            const first = when ? p.fromInstant(p.toInstant(when)) : now;
            const result = await readEvents(p, coverage(p, first, Math.max(7, p.listWeekdays().length)), signal);
            if (!signal.aborted) events = result;
        } catch {
            if (!signal.aborted) error = "broken";
        }
    }
    onDestroy(() => request?.abort());
    $: ({ p, now } = $view);
    $: review(JSON.stringify([$view.type, p?.id, now?.calendarKey]));
    function review(key: string) {
        if (key === reviewKey) return;
        reviewKey = key;
        confirmed = false;
    }
    $: remap =
        !!now &&
        (draft.binding?.provider !== now.provider ||
            draft.binding?.calendarKey !== now.calendarKey ||
            draft.family !== $view.family);
    $: alwaysClosed =
        !draft.alwaysOpen &&
        (draft.override === "forceClosed" ||
            (draft.override === "auto" &&
                draft.defaultState === "closed" &&
                !draft.rules?.some((r) => r.effect === "open")));
    $: result = project(draft, p, now, simulation, events);
    $: void load(p, now, simulation);
    function message(key: string) {
        return [
            "schema",
            "revision",
            "remap",
            "denied",
            "broken",
            "hours",
            "date",
            "weekday",
            "conflict",
            "unavailable",
        ].includes(key)
            ? label(key)
            : label("invalid");
    }
    async function save() {
        if (saving) return;
        saving = true;
        try {
            const data = { ...draft, family: $view.family, binding: now ? binding(now) : draft.binding };
            const saved = await $view.save(data, confirmed);
            if (saved === true) $view.cancel();
            else error = String(saved);
        } catch {
            error = "denied";
        } finally {
            saving = false;
        }
    }
</script>

<section class="hours">
    <header>
        <strong>{$view.name} · {$view.type}</strong>
        <small>{$view.uuid}</small>
        <div class="row">
            <span>{label("selected")} <b>{$view.selected}</b> · {label("active")} <b>{p?.id ?? "–"}</b></span>
            <button type="button" onclick={() => reconnect()}>{label("retry")}</button>
        </div>
        {#if now && p}<span>{$view.calendar} · {showDate(p, now)} · {time(now)}</span>{/if}
        <details open={!p}>
            <summary>{label("providers")}</summary>
            <p>{label("hint")}</p>
            {#each $view.catalog as entry (entry.id)}
                <p>
                    <b>{label(entry.name)}</b> · {label(entry.reason)}
                    {entry.moduleId ?? ""}<br />
                    {label("required")}
                    {entry.required || "–"} · {label("optional")}
                    {entry.optional || "–"}
                </p>
            {/each}
        </details>
    </header>
    {#if $view.type === "banker" || $view.type === "auctioneer"}<p class="warning">{label("official")}</p>{/if}
    {#if draft.schemaVersion !== 1}
        <p>{label("schema")}</p>
    {:else}
        <div class="row">
            <label><input type="checkbox" bind:checked={draft.enabled} />{label("enabled")}</label>
            <label
                ><input
                    type="checkbox"
                    name="alwaysOpen"
                    disabled={!draft.enabled}
                    bind:checked={draft.alwaysOpen}
                />{label("alwaysOpen")}</label
            >
            <label><input type="checkbox" bind:checked={draft.hideTokenWhenClosed} />{label("hide")}</label>
        </div>
        {#if draft.alwaysOpen && draft.enabled}<small>{label("alwaysOpenHint")}</small>{/if}
        {#if $view.policy.automatic}<p class="warning">{label("conflict")}</p>{/if}
        {#if $view.policy.manual}<p>{label("manual")}</p>{/if}
        {#if $view.policy.host}
            <details>
                <summary>{label("host")}</summary>
                <p>{label("handoff")}</p>
                <p>
                    {label("weekly")}
                    {draft.rules
                        .filter((r) => r.kind === "weekly")
                        .map((r) => r.id)
                        .join(", ") || "–"}
                </p>
                <p>
                    {label("lost")}
                    {draft.rules
                        .filter((r) => r.kind !== "weekly")
                        .map((r) => r.id)
                        .join(", ") || "–"}
                </p>
                <label
                    ><input
                        type="checkbox"
                        bind:checked={handoff}
                        onchange={(e) => {
                            if (e.currentTarget.checked) draft.enabled = false;
                        }}
                    />{label("delegate")}</label
                >
            </details>
        {/if}
        {#if p && now}
            {#if remap}
                <fieldset>
                    <legend>{label("remap")}</legend>
                    <small>{draft.family} · {draft.binding?.provider} → {$view.family} · {p.id}</small>
                    <details>
                        <summary>{label("mapping")}</summary><small
                            >{draft.binding?.calendarKey} → {now.calendarKey}</small
                        >
                    </details>
                    <label><input type="checkbox" bind:checked={confirmed} />{label("confirm")}</label>
                </fieldset>
            {/if}
            <fieldset class="rules" disabled={draft.enabled && draft.alwaysOpen}>
                <div class="row">
                    <label
                        >{label("defaultState")}<select bind:value={draft.defaultState}
                            >{#each ["closed", "open"] as k (k)}<option value={k}>{label(k)}</option>{/each}</select
                        ></label
                    >
                    <label
                        >{label("override")}<select bind:value={draft.override}
                            >{#each ["auto", "forceClosed"] as k (k)}<option value={k}>{label(k)}</option
                                >{/each}</select
                        ></label
                    >
                </div>
                {#each draft.rules as rule (rule.id)}
                    <fieldset>
                        <legend>{label(rule.kind)} · {rule.id}</legend>
                        <div class="row">
                            <select aria-label={label("effect")} bind:value={rule.effect}
                                ><option value="open">{label("open")}</option><option value="closed"
                                    >{label("closed")}</option
                                ></select
                            >
                            <button type="button" onclick={() => (draft.rules = draft.rules.filter((r) => r !== rule))}
                                >{label("remove")}</button
                            >
                        </div>
                        {#if rule.kind === "weekly"}
                            {#if remap}<small>{rule.weekdayKeys.join(", ")}</small>
                                <button
                                    type="button"
                                    onclick={() => {
                                        if (rule.kind === "weekly") {
                                            rule.weekdayKeys = [];
                                            draft = draft;
                                        }
                                    }}>{label("reselect")}</button
                                >{/if}
                            <div class="row">
                                {#each p.listWeekdays() as weekday (weekday.key)}
                                    <label
                                        ><input
                                            type="checkbox"
                                            value={weekday.key}
                                            bind:group={rule.weekdayKeys}
                                        />{weekday.label}</label
                                    >
                                {/each}
                            </div>
                        {:else if rule.kind === "date"}
                            <CivilDate {p} bind:date={rule.date} />
                        {:else if rule.kind === "range"}
                            {label("start")}<CivilDate {p} bind:date={rule.start.date} bind:clock={rule.start.clock} />
                            {label("end")}<CivilDate {p} bind:date={rule.end.date} bind:clock={rule.end.clock} />
                        {:else if rule.kind === "event"}
                            <select
                                aria-label={label("event")}
                                disabled={!events}
                                value={events?.catalog.findIndex((c) => sameSelector(c.selector, rule.selector)) ?? -1}
                                onchange={(e) => {
                                    const entry = events?.catalog[Number(e.currentTarget.value)];
                                    if (rule.kind === "event" && entry) {
                                        rule.selector = entry.selector;
                                        draft = draft;
                                    }
                                }}
                            >
                                <option disabled value={-1}>{label("broken")}</option>
                                {#each events?.catalog ?? [] as c, j (j)}<option value={j}
                                        >{label(c.selector.kind)} · {c.label}</option
                                    >{/each}
                            </select>
                        {/if}
                        {#if rule.kind === "weekly" || rule.kind === "date"}
                            <label
                                ><input
                                    type="checkbox"
                                    checked={rule.allDay}
                                    onchange={(e) => {
                                        if ((rule.kind !== "weekly" && rule.kind !== "date") || !now) return;
                                        rule.allDay = e.currentTarget.checked;
                                        rule.windows = rule.allDay ? [] : [shift(now)];
                                        draft = draft;
                                    }}
                                />{label("allDay")}</label
                            >
                            {#if !rule.allDay}
                                {#each rule.windows ?? [] as window, j (j)}
                                    <div class="row">
                                        <label
                                            >{label("start")}<input
                                                type="number"
                                                min="0"
                                                aria-label={label("hour")}
                                                bind:value={window.start[0]}
                                            /></label
                                        >
                                        <label
                                            >{label("minute")}<input
                                                type="number"
                                                min="0"
                                                bind:value={window.start[1]}
                                            /></label
                                        >
                                        <label
                                            >{label("end")}<input
                                                type="number"
                                                min="0"
                                                aria-label={label("hour")}
                                                bind:value={window.end[0]}
                                            /></label
                                        >
                                        <label
                                            >{label("minute")}<input
                                                type="number"
                                                min="0"
                                                bind:value={window.end[1]}
                                            /></label
                                        >
                                        <button
                                            type="button"
                                            onclick={() => {
                                                if (rule.kind === "weekly" || rule.kind === "date") {
                                                    rule.windows?.splice(j, 1);
                                                    draft = draft;
                                                }
                                            }}>{label("remove")}</button
                                        >
                                    </div>
                                {/each}
                                <button
                                    type="button"
                                    onclick={() => {
                                        if (now && (rule.kind === "weekly" || rule.kind === "date")) {
                                            rule.windows?.push(shift(now));
                                            draft = draft;
                                        }
                                    }}>{label("shift")}</button
                                >
                            {/if}
                        {/if}
                    </fieldset>
                {/each}
                <div class="row">
                    {#each ["weekly", "date", "range", "event"] as kind (kind)}
                        <button
                            type="button"
                            disabled={kind === "event"
                                ? !events?.catalog.length
                                : kind === "weekly"
                                  ? !p.capabilities().weekdays
                                  : !p.capabilities().dates}
                            onclick={() => p && now && add(kind as Rule["kind"], now, p)}>+ {label(kind)}</button
                        >
                    {/each}
                </div>
                {#if !p.capabilities().eventKinds.length}<small>{label("noEvents")}</small>
                {:else}<small>{label("publicOnly")} {p.capabilities().eventKinds.map(label).join(" · ")}</small>{/if}
            </fieldset>
            {#if alwaysClosed && draft.enabled}<label
                    ><input type="checkbox" bind:checked={permanent} />{label("permanent")}</label
                >{/if}
            <fieldset>
                <legend>{label("preview")}</legend>
                <button
                    type="button"
                    onclick={() => {
                        if (simulation) simulation = undefined;
                        else if (now) simulate(now);
                    }}>{label(simulation ? "current" : "simulate")}</button
                >
                {#if simulation}<CivilDate {p} bind:date={simulation.date} bind:clock={simulation.clock} />{/if}
                {#if result?.decision}
                    <p aria-live="polite">
                        <b>{label(result.decision.status)}</b> · {result.decision.winningRuleId ??
                            label(result.decision.reasonKey)}
                        {#if result.next}<br />{label("next")}
                            {showDate(p, result.next.moment)} · {time(result.next.moment)} · {label(
                                result.next.decision.status,
                            )}{/if}
                    </p>
                    {#each result.days as day (day.entries[0].moment.instant)}
                        <div class="day">
                            <strong>{showDate(p, day.entries[0].moment)}</strong>
                            <div>
                                {#each day.entries as e (e.moment.instant)}
                                    <div>
                                        {time(e.moment)}
                                        {label(e.decision.status)} · {e.decision.winningRuleId ??
                                            label(e.decision.reasonKey)}
                                        {#if e.decision.conflicts?.length}<small class="warning">
                                                {label("overlap")} {e.decision.conflicts.join(", ")}</small
                                            >{/if}
                                    </div>
                                {/each}
                            </div>
                        </div>
                    {/each}
                {:else if result?.error}<p>{message(result.error)}</p>{/if}
            </fieldset>
        {/if}
    {/if}
</section>
<footer>
    {#if error}<span role="alert">{message(error)}</span>{/if}
    <button type="button" onclick={$view.cancel}>{label("cancel")}</button>
    <button
        type="button"
        disabled={saving ||
            draft.schemaVersion !== 1 ||
            (draft.enabled &&
                (!p ||
                    !!result?.error ||
                    $view.policy.automatic ||
                    (remap && !confirmed) ||
                    (alwaysClosed && !permanent) ||
                    handoff)) ||
            (!draft.enabled && !$view.data.enabled)}
        onclick={save}>{label("save")}</button
    >
</footer>

<style>
    .hours {
        display: flex;
        flex: 1 1 auto;
        min-height: 0;
        flex-direction: column;
        gap: 0.65rem;
        overflow: auto;
        padding: 0.45rem;
    }
    header,
    fieldset {
        display: grid;
        gap: 0.5rem;
        min-width: 0;
    }
    .rules {
        border: none;
        margin: 0;
        padding: 0;
    }
    .rules:disabled {
        opacity: 0.7;
    }
    .hours :global(.row),
    footer {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        flex-wrap: wrap;
    }
    .hours :global(label) {
        display: flex;
        align-items: center;
        gap: 0.3rem;
    }
    .hours :global(input[type="number"]) {
        width: 5rem;
    }
    button,
    select {
        width: auto;
    }
    small {
        overflow-wrap: anywhere;
    }
    .day {
        display: grid;
        grid-template-columns: 35% 1fr;
        border-top: 1px solid var(--color-border-light-2);
        padding: 0.35rem 0;
    }
    .warning {
        font-weight: bold;
        text-decoration: underline;
    }
    footer {
        justify-content: end;
        flex: 0 0 auto;
        border-top: 1px solid var(--color-border-light-2);
        padding: 0.55rem;
    }
</style>
