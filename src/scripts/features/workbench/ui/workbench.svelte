<script lang="ts">
    import { tick } from "svelte";
    import type { Readable } from "svelte/store";
    import { label } from "../settings.ts";
    import { logger, reportError } from "../../../logger.ts";
    import { describeRecipe, recipeStatuses, review } from "../catalog.ts";
    import { indexNames, pageSize } from "../../common/name-filter.ts";
    import Manage from "./manage.svelte";
    import CraftSheet from "./craft-sheet.svelte";
    import ExperimentSheet from "./experiment-sheet.svelte";
    import Outcome from "./craft-outcome.svelte";
    import type { CraftOutcome } from "../outcomes.ts";
    import type { CraftAction, Deposit, Entry, Method, Row, WorkbenchView } from "./types.ts";

    const emptyFilters = () => ({ query: "", localOnly: false, status: "", limit: pageSize });
    type Book = ReturnType<typeof emptyFilters> & { id: string; source: string };
    let { view }: { view: Readable<WorkbenchView> } = $props();
    let managing = $state(false);
    let experimenting = $state(false);
    let last = $state.raw<{ key: string; source: string; outcome: CraftOutcome }>();
    let layout = $state<HTMLElement>();
    let catalog = $state(emptyFilters());
    let book = $state<Book>();
    let busy = $state(false);
    let materialQuery = $state("");
    let missingOnly = $state(false);
    let materialSource = $state("");
    let pending = $state.raw<{ view: WorkbenchView; key: string; expected: string }>();
    let selection = $state.raw<{ key: string; source: string; provider: string }>();
    let lists = $state.raw<Record<string, Entry[] | null>>({});
    const confirm = $derived(pending?.view === $view ? pending.key : undefined);
    const methods = $derived($view.providers);
    const source = $derived($view.actors.find((a) => a.uuid === $view.source));
    const active = $derived(methods.find((m) => m.id === book?.id && m.eligible && book.source === $view.source));
    const filters = $derived(active && book ? book : catalog);
    const scope = $derived(active ? [active] : methods);
    const loading = $derived(scope.some((m) => m.read && lists[m.id] === undefined));
    const entries = $derived(
        scope
            .flatMap((m) => lists[m.id] ?? [])
            .sort(
                (a, b) =>
                    Number(!!b.station) - Number(!!a.station) ||
                    a.name.localeCompare(b.name) ||
                    a.method.name.localeCompare(b.method.name),
            ),
    );
    const localCount = $derived(entries.filter((e) => e.station).length);
    const selected = $derived(
        selection && $view.craftSheet && selection.source === $view.source
            ? entries.find((entry) => entry.key === selection?.key)
            : undefined,
    );
    const search = $derived(filters.query.trim());
    const findEntries = $derived(indexNames(entries, (e) => [e.method.name, ...e.terms]));
    const filtered = $derived(
        findEntries(search).filter(
            (e) => (!filters.localOnly || e.station) && (!filters.status || filters.status === e.status),
        ),
    );

    function filterChanged() {
        filters.limit = pageSize;
        pending = undefined;
        layout?.querySelector(".results")?.scrollTo?.(0, 0);
    }

    function emptyLabel() {
        if (!methods.some((m) => m.eligible)) return label("ineligible");
        if (search || filters.status) return label("noMatches");
        if (filters.localOnly) return label("noLocal");
        return label(active ? "emptyBook" : "noRecipes");
    }

    function origin(entry: Row) {
        if (entry.station) return entry.personal ? "both" : "station";
        return entry.personal ? "character" : "journal";
    }

    async function bookEntries(method: Method, recipes: Row[], current: () => boolean) {
        const rows: Record<string, Entry> = {};
        let count = 0;
        for (const recipe of recipes) {
            if (!recipe.id || !recipe.name) continue;
            const key = method.id + ":" + recipe.id;
            if (rows[key]) continue;
            if (++count % 30 === 0) {
                await new Promise((resolve) => setTimeout(resolve, 0));
                if (!current()) return [];
            }
            let summary;
            try {
                summary = describeRecipe(recipe, recipe.preview?.() ?? {}, method.direct);
            } catch (error) {
                logger.debug("Reading recipe summary", method.id, error);
                summary = describeRecipe(recipe, {}, method.direct);
            }
            rows[key] = { ...recipe, method, key, ...summary };
        }
        return Object.values(rows);
    }

    $effect.pre(() => {
        if (book && !active) book = undefined;
        if (!$view.usable || !$view.experiments.length) experimenting = false;
        if (last && (!$view.usable || last.source !== $view.source || managing || !$view.craftSheet)) last = undefined;
    });

    // Each adapter can finish or fail independently. Ignore replies from the previous visit.
    $effect.pre(() => {
        const visit = $view;
        lists = {};
        if (managing || !visit.usable) return;
        let current = true;
        for (const method of visit.providers) {
            if (!method.read) continue;
            void method
                .read()
                .then((rows) => (current ? bookEntries(method, rows, () => current) : []))
                .then(
                    (rows) => {
                        if (current) lists = { ...lists, [method.id]: rows };
                    },
                    (error) => {
                        if (!current) return;
                        logger.debug("Reading recipes", method.id, error);
                        lists = { ...lists, [method.id]: null };
                    },
                );
        }
        return () => {
            current = false;
        };
    });

    $effect(() => {
        if (
            selection &&
            (!$view.craftSheet ||
                !$view.usable ||
                managing ||
                selection.source !== $view.source ||
                !scope.some((method) => method.id === selection?.provider && method.eligible) ||
                (!selected && lists[selection.provider] !== undefined))
        )
            selection = undefined;
    });

    async function backToList(entry: Entry) {
        last = undefined;
        selection = undefined;
        await tick();
        const row = Array.from(layout?.querySelectorAll<HTMLElement>("article") ?? []).find(
            (element) => element.dataset.key === entry.key,
        );
        row?.querySelector<HTMLButtonElement>(".action button:last-child")?.focus();
    }

    function reset() {
        experimenting = false;
        last = undefined;
        selection = undefined;
        pending = undefined;
        book = undefined;
        catalog = emptyFilters();
    }
    async function browse(method?: Method) {
        last = undefined;
        selection = undefined;
        const previous = active?.id;
        pending = undefined;
        book = method ? { id: method.id, source: $view.source, ...emptyFilters() } : undefined;
        await tick();
        const target = method
            ? layout?.querySelector<HTMLElement>("input[type=search]")
            : layout?.querySelector<HTMLElement>(`.books button[data-provider="${previous}"]`);
        (target ?? layout?.querySelector<HTMLElement>(".back"))?.focus();
    }
    async function perform(
        method: Method,
        entry?: Entry,
        deposit?: Deposit,
        action?: CraftAction,
        expected?: string,
        vaultId?: string,
    ) {
        if (busy || !method.eligible || !$view.usable) return;
        if (!action && !deposit && entry && $view.craftSheet) {
            last = undefined;
            materialQuery = "";
            missingOnly = false;
            materialSource = "";
            selection = { key: entry.key, source: $view.source, provider: method.id };
            pending = undefined;
            return;
        }
        try {
            if (!action && !deposit && entry && method.direct) {
                if (confirm !== entry.key) {
                    pending = { view: $view, key: entry.key, expected: review(entry, entry.preview?.() ?? {}) };
                    return;
                }
                expected = pending?.expected;
            }
            busy = true;
            pending = undefined;
            if (entry && deposit) await $view.deposit(method.id, entry.id, deposit);
            else {
                const source = $view.source;
                if (action === "confirm" || action === "open") last = undefined;
                const opened = await $view.perform(
                    method.id,
                    entry?.id,
                    filters.query.trim(),
                    action ?? (entry && method.direct ? "confirm" : "open"),
                    expected,
                    vaultId,
                );
                if (action === "open" && opened === true) selection = undefined;
                if (action === "confirm" && entry && opened && typeof opened === "object" && $view.source === source)
                    last = { key: entry.key, source, outcome: opened };
                if (action === "withdraw" && opened === true) materialSource = "";
            }
            await $view.refresh();
        } catch (error) {
            reportError(method.name, error);
        } finally {
            busy = false;
        }
    }
</script>

<div class="forge">
    {#if managing && $view.manage}
        <Manage
            model={$view.manage}
            done={() => {
                managing = false;
                reset();
            }}
        />
    {:else}
        <header>
            {#if $view.station.img}<img src={$view.station.img} alt="" />{/if}
            <div class="identity">
                <strong>{$view.station.name}</strong>
                {#if $view.station.note}<small>{$view.station.note}</small>{/if}
            </div>
            {#if source?.img}<img src={source.img} alt="" />{/if}
            <label
                >{label("crafter")}
                <select
                    value={source?.uuid ?? ""}
                    disabled={busy}
                    onchange={(e) => {
                        reset();
                        void $view.select(e.currentTarget.value);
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
                onclick={() => {
                    pending = undefined;
                    void $view.refresh();
                }}><i class="fa-solid fa-rotate"></i></button
            >
            {#if $view.manage}
                <button type="button" disabled={busy} onclick={() => (managing = true)}
                    ><i class="fa-solid fa-gear"></i>{label("manage")}</button
                >
            {/if}
        </header>
        {#if !methods.length}
            <p class="message">{label("empty")}</p>
        {:else if !$view.usable}
            <p class="message">{label(source ? "unreachable" : "selectActor")}</p>
        {:else if experimenting && $view.experiments.length}
            {#key $view.source}
                <ExperimentSheet model={$view} bind:busy back={() => (experimenting = false)} />
            {/key}
        {:else if selected}
            {@const entry = selected}
            {#key entry}
                <CraftSheet
                    {entry}
                    outcome={last?.key === entry.key ? last.outcome : undefined}
                    dismiss={() => (last = undefined)}
                    {busy}
                    storage={$view.storage}
                    describe={$view.describe}
                    withdrawals={$view.withdrawals}
                    character={source?.name ?? ""}
                    bind:materialSource
                    bind:query={materialQuery}
                    bind:shortages={missingOnly}
                    from={origin(entry)}
                    back={() => backToList(entry)}
                    act={(action, expected, vaultId) =>
                        perform(entry.method, entry, undefined, action, expected, vaultId)}
                />
            {/key}
        {:else if selection}
            <p class="message" role="status">{label("loading")}</p>
        {:else}
            {#if last}<Outcome outcome={last.outcome} dismiss={() => (last = undefined)} />{/if}
            <div class="layout" class:reading={!!active} bind:this={layout}>
                <section class="recipes" aria-label={active?.name ?? label("recipes")}>
                    {#if active}
                        {@const method = active}
                        <div class="book-heading">
                            <button type="button" class="back" disabled={busy} onclick={() => browse()}>
                                <i class="fa-solid fa-arrow-left"></i>{label("back")}
                            </button>
                            <strong class="identity"><i class={"fa-solid " + method.icon}></i> {method.name}</strong>
                            <button
                                type="button"
                                class="native"
                                disabled={busy}
                                title={label("guide." + method.id)}
                                onclick={() => perform(method)}
                            >
                                {label("launch." + method.id)}<i class="fa-solid fa-arrow-up-right-from-square"></i>
                            </button>
                        </div>
                    {/if}
                    {#if active && (!active.read || lists[active.id] === null)}
                        <div class="message" role="status">
                            <i class={"fa-solid " + active.icon}></i>
                            <p>{label(active.read ? "listFailed" : "nativeOnly")}</p>
                            <p>{label("guide." + active.id)}</p>
                        </div>
                    {:else}
                        <div class="tools">
                            <div class="filters">
                                <button
                                    type="button"
                                    aria-pressed={!filters.localOnly}
                                    onclick={() => {
                                        filters.localOnly = false;
                                        filterChanged();
                                    }}
                                >
                                    {label("recipes")} <span>{entries.length}</span>
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={filters.localOnly}
                                    onclick={() => {
                                        filters.localOnly = true;
                                        filterChanged();
                                    }}
                                >
                                    <i class="fa-solid fa-hammer"></i>{label("local")} <span>{localCount}</span>
                                </button>
                            </div>
                            <div class="search">
                                <input
                                    type="search"
                                    placeholder={label("filter")}
                                    aria-label={label("filter")}
                                    bind:value={filters.query}
                                    oninput={filterChanged}
                                />
                                <select
                                    aria-label={label("statusFilter")}
                                    bind:value={filters.status}
                                    onchange={filterChanged}
                                >
                                    <option value="">{label("allStatuses")}</option>
                                    {#each recipeStatuses as status (status)}
                                        <option value={status}>{label("state." + status)}</option>
                                    {/each}
                                </select>
                            </div>
                        </div>
                        <div class="results" aria-busy={loading}>
                            {#each filtered.slice(0, filters.limit) as entry (entry.key)}
                                {@const from = origin(entry)}
                                <article data-key={entry.key} data-provider={entry.method.id} data-origin={from}>
                                    {#if entry.img}
                                        <img src={entry.img} loading="lazy" alt="" />
                                    {:else}
                                        <i class={"placeholder fa-solid " + entry.method.icon}></i>
                                    {/if}
                                    <div class="identity">
                                        <strong>{entry.name}</strong>
                                        <small class="origin">
                                            <span class="badge">
                                                {#if entry.personal}<i class="fa-solid fa-user"></i>{/if}
                                                {#if entry.station}<i class="fa-solid fa-hammer"></i>{/if}
                                                {#if from === "journal"}<i class="fa-solid fa-book-open"></i>{/if}
                                                {label("origin." + from)}
                                            </span>
                                            <span class="provider">{entry.method.name}</span>
                                            <span class="state" data-status={entry.status}>
                                                <i
                                                    class={"fa-solid " +
                                                        {
                                                            craftable: "fa-check",
                                                            materials: "fa-boxes-stacked",
                                                            tools: "fa-screwdriver-wrench",
                                                            funds: "fa-coins",
                                                            progress: "fa-clock",
                                                            blocked: "fa-ban",
                                                            module: "fa-arrow-up-right-from-square",
                                                            check: "fa-list-check",
                                                        }[entry.status]}
                                                ></i>
                                                {label("state." + entry.status)}
                                            </span>
                                        </small>
                                        {#if entry.detail}<small>{entry.detail}</small>{/if}
                                        {#if entry.requires}<small><b>{label("requires")}</b> {entry.requires}</small
                                            >{/if}
                                        {#if entry.costs}<small><b>{label("costs")}</b> {entry.costs}</small>{/if}
                                        {#if entry.costsOnFailure}<small class="warning">{label("failureCosts")}</small
                                            >{/if}
                                        {#each entry.items ?? [] as copy (copy.uuid)}
                                            {#if copy.book}
                                                <small
                                                    ><i class="fa-solid fa-book"></i>
                                                    {copy.name}
                                                    {#if copy.remaining !== undefined}
                                                        · {label("remaining")} {copy.remaining}{/if}
                                                    {#if copy.destroyedWhenSpent}
                                                        · {label("spent")}{/if}
                                                    {#if copy.consumedOnLearn}
                                                        · {label("learn")}{/if}
                                                </small>
                                            {/if}
                                        {/each}
                                    </div>
                                    <div class="action">
                                        {#each entry.deposits ?? [] as copy (copy.uuid)}
                                            <button
                                                type="button"
                                                class="deposit"
                                                disabled={busy}
                                                onclick={() => perform(entry.method, entry, copy)}
                                            >
                                                <i class={"fa-solid " + (copy.link ? "fa-link" : "fa-box-archive")}></i>
                                                {label(copy.link === "remove" ? "unlink" : "deposit")}{#if copy.book}
                                                    {copy.name}{#if copy.remaining !== undefined}
                                                        ({copy.remaining}){/if}{/if}
                                            </button>
                                        {/each}
                                        {#if confirm === entry.key}
                                            <button
                                                type="button"
                                                aria-label={label("cancel")}
                                                onclick={() => (pending = undefined)}
                                            >
                                                <i class="fa-solid fa-xmark"></i>
                                            </button>
                                        {/if}
                                        <button
                                            type="button"
                                            disabled={busy}
                                            class:confirm={confirm === entry.key}
                                            title={label("guide." + entry.method.id)}
                                            onclick={() => perform(entry.method, entry)}
                                        >
                                            {label(confirm === entry.key ? "confirm" : "craft")}
                                        </button>
                                    </div>
                                </article>
                            {/each}
                            {#if filtered.length > filters.limit}
                                <button type="button" class="more" onclick={() => (filters.limit += pageSize)}>
                                    {label("moreResults")} ({filters.limit} / {filtered.length})
                                </button>
                            {/if}
                            {#if loading}
                                <p role="status">{label("loading")}</p>
                            {:else if !filtered.length}
                                <div class="message" role="status">
                                    <i class="fa-solid fa-scroll"></i>
                                    <p>{emptyLabel()}</p>
                                    {#if filters.localOnly || search || filters.status}
                                        <button
                                            type="button"
                                            onclick={() => {
                                                Object.assign(filters, emptyFilters());
                                                pending = undefined;
                                            }}>{label("clear")}</button
                                        >
                                    {/if}
                                </div>
                            {/if}
                        </div>
                    {/if}
                </section>
                {#if !active}
                    <nav aria-label={label("books")}>
                        {#if $view.experiments.length}
                            <button
                                type="button"
                                class="book experiment"
                                disabled={busy}
                                onclick={() => {
                                    pending = undefined;
                                    last = undefined;
                                    experimenting = true;
                                }}
                            >
                                <i class="fa-solid fa-flask-vial"></i><span>{label("experiment")}</span>
                                <span class="count">{$view.experiments.length}</span><i
                                    class="fa-solid fa-chevron-right"
                                ></i>
                            </button>
                        {/if}
                        <h3>{label("books")}</h3>
                        <div class="books">
                            {#each methods as method (method.id)}
                                <button
                                    class="book"
                                    data-provider={method.id}
                                    type="button"
                                    disabled={busy || !method.eligible}
                                    onclick={() => browse(method)}
                                >
                                    <i class={"fa-solid " + method.icon}></i>
                                    <span
                                        >{method.name}
                                        {#if !method.eligible}
                                            <small>{label("ineligible")}</small>
                                        {:else if lists[method.id] === null}
                                            <small class="error">{label("listFailed")}</small>
                                        {:else if !method.read}
                                            <small>{label("nativeList")}</small>
                                        {/if}
                                    </span>
                                    {#if method.read && lists[method.id] !== null}
                                        <span class="count">{lists[method.id]?.length ?? "…"}</span>
                                    {/if}
                                    <i class="fa-solid fa-chevron-right"></i>
                                </button>
                            {/each}
                        </div>
                    </nav>
                {/if}
            </div>
        {/if}
    {/if}
</div>

<style>
    .forge,
    .recipes {
        display: flex;
        flex-direction: column;
        min-height: 0;
        gap: 0.7rem;
    }
    .forge {
        height: 100%;
        container-type: inline-size;
    }
    header,
    .book-heading,
    article,
    .filters,
    .action,
    .origin {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        flex-wrap: wrap;
    }
    header {
        padding-bottom: 0.7rem;
        border-bottom: 1px solid var(--color-border-light-2);
    }
    img,
    .placeholder {
        width: 42px;
        height: 42px;
        border-radius: 5px;
        object-fit: cover;
    }
    .placeholder {
        display: grid;
        place-items: center;
        background: color-mix(in srgb, currentColor 7%, transparent);
        font-size: 1.2rem;
    }
    .identity {
        flex: 1;
        min-width: 7rem;
        overflow-wrap: anywhere;
    }
    header strong {
        font-size: 1.1rem;
    }
    header small {
        max-height: 4rem;
        overflow: auto;
    }
    small {
        display: block;
        margin-top: 0.17rem;
        line-height: 1.3;
    }
    label {
        display: grid;
        gap: 0.12rem;
        font-size: 0.8rem;
    }
    select {
        max-width: 13rem;
    }
    button {
        width: auto;
    }
    .layout {
        flex: 1;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(185px, 31%);
        min-height: 0;
        gap: 1rem;
    }
    .layout.reading {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr);
    }
    .book-heading strong {
        font-size: 1.1rem;
    }
    .book-heading button {
        height: auto;
        padding: 0.35rem 0.6rem;
        white-space: normal;
    }
    .tools,
    .books {
        display: grid;
        gap: 0.45rem;
    }
    .filters {
        gap: 0.35rem;
    }
    .filters button {
        font-size: 0.92em;
        height: auto;
        padding: 0.3rem 0.6rem;
    }
    .filters span {
        font-variant-numeric: tabular-nums;
        opacity: 0.8;
    }
    .filters button[aria-pressed="true"],
    button.confirm {
        border-color: var(--color-warm-2);
        background: color-mix(in srgb, var(--color-warm-2) 16%, transparent);
    }
    .search {
        display: flex;
        gap: 0.4rem;
        flex-wrap: wrap;
    }
    .search input {
        flex: 1 1 13rem;
        min-width: 0;
        width: 100%;
    }
    .more {
        width: 100%;
    }
    .search select {
        flex: 0 1 auto;
        width: auto;
        max-width: 100%;
    }
    .results,
    nav {
        overflow: auto;
        min-width: 0;
        min-height: 0;
        padding: 0.15rem 0.3rem;
    }
    nav {
        border-inline-start: 1px solid var(--color-border-light-2);
        padding-inline-start: 0.85rem;
    }
    h3 {
        font-size: 1.1rem;
        margin: 0 0 0.65rem;
    }
    .book.experiment {
        border-color: var(--color-warm-2);
        margin-bottom: 0.9rem;
    }
    .book {
        display: grid;
        grid-template-columns: 1rem minmax(0, 1fr) auto auto;
        align-items: center;
        width: 100%;
        text-align: start;
        white-space: normal;
        height: auto;
        line-height: 1.3;
        padding: 0.6rem 0.45rem;
        gap: 0.5rem;
    }
    .book i:last-child {
        grid-column: 4;
        font-size: 0.75rem;
        opacity: 0.7;
    }
    .count {
        min-width: 1.65rem;
        padding: 0.1rem 0.35rem;
        text-align: center;
        font-variant-numeric: tabular-nums;
        font-weight: bold;
        border-radius: 0.35rem;
        background: color-mix(in srgb, currentColor 12%, transparent);
    }
    .error {
        color: var(--color-warm-1);
    }
    article {
        padding: 0.7rem;
        margin-bottom: 0.45rem;
        border: 1px solid var(--color-border-light-2);
        border-radius: 6px;
        background: color-mix(in srgb, currentColor 3%, transparent);
    }
    .badge,
    .provider {
        display: inline-flex;
        gap: 0.3rem;
        align-items: center;
        border-radius: 4px;
        background: color-mix(in srgb, currentColor 10%, transparent);
        padding: 0.15rem 0.4rem;
    }
    [data-origin="station"] .badge,
    [data-origin="both"] .badge {
        background: color-mix(in srgb, var(--color-warm-2) 23%, transparent);
    }
    .provider {
        border: 1px solid var(--color-border-light-2);
        background: transparent;
    }
    .action {
        flex-direction: column;
        align-items: stretch;
        width: clamp(6.6rem, 24%, 8.5rem);
        margin-inline-start: auto;
        gap: 0.4rem;
    }
    .action button {
        width: 100%;
        line-height: 1.25;
        padding: 0.35rem;
        white-space: normal;
        overflow-wrap: anywhere;
        height: auto;
        min-height: 2rem;
    }
    .warning {
        font-weight: bold;
    }
    .origin {
        gap: 0.2rem 0.65rem;
        opacity: 0.85;
    }
    .origin i {
        color: var(--color-warm-1);
    }
    .state {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
    }
    [data-status="craftable"] i {
        color: var(--color-level-success);
    }
    [data-status="progress"] i {
        color: var(--color-level-info);
    }
    .message {
        margin: auto;
        max-width: 25rem;
        text-align: center;
        padding: 1.2rem 0.5rem;
    }
    .message i {
        font-size: 1.65rem;
        opacity: 0.6;
    }
    .message button {
        margin: 0.6rem auto 0;
    }
    @container (max-width:560px) {
        .layout {
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: minmax(0, 1fr) auto;
            gap: 0.5rem;
        }
        nav {
            border: none;
            border-top: 1px solid var(--color-border-light-2);
            padding: 0.5rem 0 0;
        }
        nav h3 {
            display: none;
        }
        .books {
            display: flex;
            overflow-x: auto;
            padding: 0.15rem;
        }
        .book {
            flex: none;
            width: auto;
            max-width: 12rem;
        }
        select {
            max-width: 10rem;
        }
    }
</style>
