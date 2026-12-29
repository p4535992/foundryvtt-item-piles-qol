<script lang="ts">
    import { onMount } from "svelte";
    import Outcome from "./craft-outcome.svelte";
    import type { CraftOutcome } from "../outcomes.ts";
    import { logger } from "../../../logger.ts";
    import { key, label } from "../settings.ts";
    import { materialGroups, review } from "../catalog.ts";
    import { broaderMatch, materialKey } from "../integrations/inventory.ts";
    import { indexNames } from "../../common/name-filter.ts";
    import type { CraftPart, CraftPreview } from "../integrations/types.ts";
    import type { CraftAction, Entry, StorageLookup, WorkbenchView } from "./types.ts";

    let {
        entry,
        outcome,
        dismiss,
        busy,
        storage,
        describe,
        withdrawals,
        character,
        materialSource = $bindable(""),
        query = $bindable(""),
        shortages = $bindable(false),
        from,
        back,
        act,
    }: {
        entry: Entry;
        outcome?: CraftOutcome;
        dismiss(): void;
        busy: boolean;
        storage: StorageLookup;
        describe: WorkbenchView["describe"];
        withdrawals: boolean;
        character: string;
        materialSource: string;
        query: string;
        shortages: boolean;
        from: string;
        back(): void;
        act(action: CraftAction, expected?: string, vaultId?: string): void;
    } = $props();

    let backButton: HTMLButtonElement;
    let prepared = $state.raw<CraftPreview>();
    let loading = $state(false);
    const preview: CraftPreview = $derived.by(() => {
        if (prepared) return prepared;
        try {
            return entry.preview?.() ?? {};
        } catch (error) {
            logger.debug("Reading recipe details", entry.method.id, error);
            return {};
        }
    });
    const direct = $derived(entry.method.direct || !!preview.start);
    const checks = $derived(
        preview.checks?.length ? preview.checks : [{ name: preview.check, dc: preview.dc, alternative: false }],
    );
    const tools = $derived(preview.tools ?? []);
    const materials = $derived(preview.ingredients ?? []);
    const outputs = $derived(preview.result ?? []);
    const showRecipe = $derived(
        outputs.length !== 1 || entry.name.trim().toLocaleLowerCase() !== outputs[0].name.trim().toLocaleLowerCase(),
    );
    const stock = $derived(preview.inProgress ? undefined : storage(materials));
    const selected = $derived(stock?.find((v) => v.id === materialSource));
    const tabs = $derived([{ id: "", name: character, coverage: undefined }, ...(stock ?? [])]);
    function tabLabel(tab: (typeof tabs)[number]) {
        return tab.coverage ? tab.name + " · " + label("coverage." + tab.coverage) : tab.name;
    }
    const uid = $props.id();
    const panelId = uid + "-preview";
    let popup: HTMLElement;
    let panel = $state.raw<{
        part: CraftPart;
        icon: string;
        details: ReturnType<WorkbenchView["describe"]>;
        x: number;
        y: number;
    }>();
    function inspect(part: CraftPart, icon: string) {
        const bounds = backButton.closest(".craft-sheet")!.getBoundingClientRect();
        const details = describe(part).catch((error) => {
            logger.debug("Reading item preview", error);
            return undefined;
        });
        panel = { part, icon, details, x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    }
    // Foundry also binds Escape to close open applications. Dismiss this preview first.
    $effect(() => {
        if (!panel) return;
        const dismiss = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || !popup.matches(":popover-open")) return;
            event.preventDefault();
            event.stopPropagation();
            popup.hidePopover();
        };
        window.addEventListener("keydown", dismiss, true);
        return () => window.removeEventListener("keydown", dismiss, true);
    });
    let tabList = $state<HTMLElement>();
    function pick(index: number) {
        materialSource = tabs[index].id;
        tabList?.querySelectorAll("button")[index]?.focus();
    }
    function navigate(event: KeyboardEvent, index: number) {
        const pos = {
            Home: 0,
            End: tabs.length - 1,
            ArrowLeft: (index + tabs.length - 1) % tabs.length,
            ArrowRight: (index + 1) % tabs.length,
        };
        const next = pos[event.key as keyof typeof pos];
        if (typeof next !== "number") return;
        event.preventDefault();
        pick(next);
    }
    $effect(() => {
        if (materialSource && !selected) materialSource = "";
        const index = tabs.findIndex((t) => t.id === materialSource);
        tabList?.querySelectorAll("button")[index]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    });
    const groups = $derived(materialGroups(materials));
    const missing = $derived(groups.filter((group) => group.missing).length);
    const long = $derived(groups.reduce((count, group) => count + group.parts.length, 0) > 3);
    const findMaterials = $derived(indexNames(groups, (group) => group.parts.map((p) => p.name)));
    const listed = $derived(
        findMaterials(long ? query : "")
            .filter((group) => !long || !shortages || !missing || group.missing)
            .flatMap((group) => group.parts),
    );
    const display = $derived(
        selected
            ? listed.flatMap((p) => {
                  const count = p.itemUuid !== false && selected?.counts.get(materialKey(p));
                  return count && p.available != null && p.quantity != null
                      ? [{ ...p, available: count, alternative: false }]
                      : [];
              })
            : listed,
    );

    onMount(() => {
        backButton.focus();
        if (!entry.prepare) return;
        loading = true;
        void entry
            .prepare()
            .then((data) => {
                prepared = data;
            })
            .catch((error) => logger.debug("Reading crafting step", entry.method.id, error))
            .finally(() => {
                loading = false;
            });
    });
</script>

{#snippet picture(part: CraftPart, icon: string)}
    {#if part.img}
        <img src={part.img} alt="" />
    {:else}
        <i class={"fa-solid " + icon}></i>
    {/if}
{/snippet}

{#snippet line(part: CraftPart, icon: string, stored: boolean)}
    {@const title = game.i18n.format(key("previewItem"), { name: part.name })}
    <button
        type="button"
        class="inspect"
        {title}
        aria-label={title}
        popovertarget={panelId}
        popovertargetaction="show"
        onclick={() => inspect(part, icon)}
    >
        {@render picture(part, icon)}
    </button>
    <div class="item-name">
        <span>{part.name}</span>
        {#if !stored && part.namedStock}
            <small>{game.i18n.format(key("sourceRequired"), { count: String(part.namedStock) })}</small>
        {/if}
    </div>
    {#if part.quantity != null}
        {#if part.available != null}
            {@const enough = part.available >= part.quantity}
            <strong
                class="quantity"
                class:missing={!enough}
                title={label(stored ? "storageNeeded" : "availableNeeded")}
            >
                <i class={enough ? "fa-solid fa-check" : "fa-solid fa-triangle-exclamation"}></i>
                {part.available} / {part.quantity}
            </strong>
        {:else}
            <strong class="quantity">× {part.quantity}</strong>
        {/if}
    {/if}
{/snippet}

{#snippet items(parts: CraftPart[], icon: string, stored = false)}
    {#each parts as part (part)}
        {#if part.alternative}<small class="or">{label("or")}</small>{/if}
        <div class="item-row">{@render line(part, icon, stored)}</div>
    {/each}
{/snippet}

<section class="craft-sheet" data-provider={entry.method.id} aria-label={entry.name}>
    <div class="top">
        <button type="button" class="back" bind:this={backButton} disabled={busy} onclick={back}>
            <i class="fa-solid fa-arrow-left"></i>{label("back")}
        </button>
        <span><i class={"fa-solid " + entry.method.icon}></i> {entry.method.name}</span>
        {#if showRecipe || entry.detail}
            <div class="recipe-name">
                {#if showRecipe}<strong>{entry.name}</strong>{/if}
                {#if entry.detail}<small>{entry.detail}</small>{/if}
            </div>
        {/if}
        <span>{label("origin." + from)}</span>
    </div>
    <div class="body">
        <div class="exchange">
            <section class="inputs">
                <h4>
                    <i class="fa-solid fa-boxes-stacked"></i>
                    {label("materials")}{#if materials.length > 1}<span>({groups.length})</span>{/if}
                    <small>{label(stock ? "sourceNeeded" : "availableNeeded")}</small>
                </h4>
                {#if stock}
                    <div class="sources">
                        <div
                            role="tablist"
                            class:overflow={tabs.length > 3}
                            bind:this={tabList}
                            aria-label={label("materialSources")}
                        >
                            {#each tabs as tab, index (tab.id)}
                                {@const active = (selected?.id ?? "") === tab.id}
                                <button
                                    type="button"
                                    role="tab"
                                    id={uid + "-tab-" + index}
                                    aria-selected={active}
                                    aria-controls={uid + "-stock"}
                                    tabindex={active ? 0 : -1}
                                    title={tabLabel(tab)}
                                    aria-label={tabLabel(tab)}
                                    onclick={() => pick(index)}
                                    onkeydown={(e) => navigate(e, index)}
                                >
                                    {#if tab.coverage}
                                        <i
                                            aria-hidden="true"
                                            data-coverage={tab.coverage}
                                            class={"fa-solid " +
                                                (tab.coverage === "full" ? "fa-circle-check" : "fa-circle-half-stroke")}
                                        ></i>
                                    {:else}
                                        <i aria-hidden="true" class={"fa-solid " + (tab.id ? "fa-vault" : "fa-user")}
                                        ></i>
                                    {/if}
                                    <span>{tab.name}</span>
                                </button>
                            {/each}
                        </div>
                        {#if tabs.length > 3}
                            <label class="picker">
                                <i class="fa-solid fa-chevron-down"></i>
                                <select
                                    aria-label={label("materialSources")}
                                    value={selected?.id ?? ""}
                                    onchange={(e) => pick(e.currentTarget.selectedIndex)}
                                >
                                    {#each tabs as tab (tab.id)}
                                        <option value={tab.id}>{tabLabel(tab)}</option>
                                    {/each}
                                </select>
                            </label>
                        {/if}
                    </div>
                {/if}
                {#if long}
                    <div class="filters">
                        <input
                            type="search"
                            aria-label={label("filterMaterials")}
                            placeholder={label("filterMaterials")}
                            bind:value={query}
                        />
                        <button
                            type="button"
                            class="shortages"
                            aria-pressed={!!missing && shortages}
                            disabled={!missing}
                            onclick={() => {
                                shortages = !shortages;
                            }}>{label("missingMaterials")} ({missing})</button
                        >
                    </div>
                {/if}
                <div id={uid + "-stock"} role={stock ? "tabpanel" : undefined} aria-label={selected?.name ?? character}>
                    {#key selected?.id}
                        <div class="material-list">
                            {@render items(display, "fa-cubes", !!selected)}
                            {#if materials.length && !display.length}
                                <small class="empty" role="status">{label("noMaterials")}</small>
                            {/if}
                        </div>
                    {/key}
                </div>
            </section>
            <i class="fa-solid fa-arrow-right"></i>
            <section class="outputs">
                <h4><i class="fa-solid fa-box-open"></i> {label("result")}<small>{label("perCraft")}</small></h4>
                {@render items(outputs, "fa-box-open")}
                {#if !outputs.length}<small class="empty">{label("notListed")}</small>{/if}
                {#if preview.maxCrafts != null}
                    <div class="max">{label("maxCrafts")} <b>{preview.maxCrafts}</b></div>
                {/if}
            </section>
            <section class="tools">
                <h4><i class="fa-solid fa-screwdriver-wrench"></i> {label("tools")}</h4>
                {@render items(tools, "fa-screwdriver-wrench")}
            </section>
            <div class="indicators">
                <div><i class="fa-solid fa-clock"></i> {label("duration")} <b>{preview.duration || "0 s"}</b></div>
                <div>
                    <i class="fa-solid fa-dice-d20"></i>
                    {label("check")}
                    <b
                        >{#each checks as test (test)}
                            <span
                                >{[test.alternative ? label("or") : "", test.name, label("dc"), String(test.dc ?? 0)]
                                    .filter(Boolean)
                                    .join(" ")}</span
                            >
                        {/each}</b
                    >
                </div>
            </div>
        </div>
        {#if preview.currencies?.length}
            <section class="costs">
                <h4><i class="fa-solid fa-coins"></i>{label("currencyCost")}</h4>
                {#each preview.currencies as cost (cost)}
                    <div class="fee">
                        <strong>{cost.label}</strong>
                        {#if cost.unavailable}
                            <span class="unpaid"
                                ><i class="fa-solid fa-triangle-exclamation"></i> {label("currencyUnavailable")}</span
                            >
                        {:else if cost.affordable != null}
                            <span class:unpaid={!cost.affordable}>
                                <i class={"fa-solid " + (cost.affordable ? "fa-check" : "fa-triangle-exclamation")}></i>
                                {label(cost.affordable ? "affordable" : "state.funds")}
                            </span>
                        {/if}
                    </div>
                {/each}
            </section>
        {/if}
        {#if selected}<p class="storage-hint">
                <i class="fa-solid fa-circle-info"></i>
                {label(!withdrawals ? "storageManual" : selected.amount ? "storageHint" : "withdrawNone")}
            </p>{/if}
        {#each entry.items ?? [] as copy (copy.uuid)}
            {#if copy.book}
                <p>
                    <i class="fa-solid fa-book"></i>
                    {copy.name}
                    {#if copy.remaining !== undefined}
                        · {label("remaining")} {copy.remaining}{/if}
                    {#if copy.destroyedWhenSpent}
                        · {label("spent")}{/if}
                    {#if copy.consumedOnLearn}
                        · {label("learn")}{/if}
                </p>
            {/if}
        {/each}
        {#if entry.costsOnFailure && !outcome}<p class="warning">{label("failureCosts")}</p>{/if}
        {#if outcome}
            <Outcome {outcome} {dismiss} />
        {:else if loading}
            <p role="status">{label("loading")}</p>
        {:else if preview.inProgress && preview.blocked}
            <p class="hint" role="status">{label("inProgress")}</p>
        {:else if preview.blocked}
            <p class="warning" role="status">
                {label(preview.hint ?? (broaderMatch(materials) ? "broaderMatch" : "blocked"))}
            </p>
        {:else if preview.session}
            <p class="hint">
                {game.i18n.format(key("workStep"), {
                    hours: String(preview.session.hours),
                    progress: preview.session.progress,
                })}
            </p>
        {:else if !selected || !direct || preview.hint}
            <p class="hint">{label(preview.hint ?? (direct ? "confirmHint" : "guide." + entry.method.id))}</p>
        {/if}
    </div>
    <aside
        class="item-info"
        bind:this={popup}
        id={panelId}
        popover="auto"
        aria-labelledby={panelId + "-name"}
        style:left={panel && panel.x + "px"}
        style:top={panel && panel.y + "px"}
        ontoggle={(event) => {
            if (event.newState === "closed") panel = undefined;
        }}
    >
        {#if panel}
            <div class="info-heading">
                {@render picture(panel.part, panel.icon)}
                <strong id={panelId + "-name"}>{panel.part.name}</strong>
                <button
                    type="button"
                    popovertarget={panelId}
                    popovertargetaction="hide"
                    aria-label={label("closePreview")}
                    title={label("closePreview")}
                >
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
            <div aria-live="polite">
                {#await panel.details}<i class="fa-solid fa-spinner fa-spin"></i>
                {:then info}
                    {#if info?.fields}
                        <dl>
                            {#each Object.entries(info.fields) as [field, value] (field)}
                                {#if value}<div>
                                        <dt>{label("itemField." + field)}</dt>
                                        <dd>{value}</dd>
                                    </div>{/if}
                            {/each}
                        </dl>
                    {/if}
                    <p>{info?.description || label("noDescription")}</p>
                {/await}
            </div>
        {/if}
    </aside>
    <div class="actions">
        {#if withdrawals && selected}
            <button
                type="button"
                class="withdraw"
                disabled={busy || loading || !selected.amount}
                onclick={() => act("withdraw", review(entry, preview), selected?.id)}
            >
                <i class="fa-solid fa-box-open"></i>{selected.amount
                    ? game.i18n.format(key(selected.amount === 1 ? "withdrawOne" : "withdrawMany"), {
                          count: String(selected.amount),
                      })
                    : label("withdraw")}
            </button>
        {/if}
        <button type="button" class="native" disabled={busy} onclick={() => act("open")}>
            <i class="fa-solid fa-arrow-up-right-from-square"></i>
            {game.i18n.format(key("openIn"), { module: entry.method.name })}
        </button>
        <button
            type="button"
            class="confirm"
            disabled={busy || loading || !direct || preview.blocked}
            onclick={() => act("confirm", review(entry, preview))}
        >
            <i class="fa-solid fa-hammer"></i>{label(
                preview.continuation ? "continue" : outcome?.status === "failure" ? "retry" : "confirm",
            )}
        </button>
    </div>
</section>

<style>
    .craft-sheet {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        min-height: 0;
        flex: 1;
        gap: 0.75rem;
        overflow-wrap: anywhere;
    }
    .top,
    .actions,
    .info-heading {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        flex-wrap: wrap;
    }
    .top span {
        padding: 0.24rem 0.5rem;
        border-radius: 4px;
        border: 1px solid var(--color-border-light-2);
        font-size: 0.9em;
    }
    .top span:last-child {
        margin-inline-start: auto;
    }
    .body {
        overflow: auto;
        padding: 0.75rem;
        border: 1px solid var(--color-border-light-2);
        border-radius: 6px;
        background: color-mix(in srgb, currentColor 3%, transparent);
    }
    .recipe-name {
        flex: 1;
        min-width: 7rem;
    }
    .recipe-name small {
        display: block;
        opacity: 0.8;
    }
    .max {
        display: flex;
        justify-content: space-between;
        padding: 0.45rem 0.65rem;
        border-top: 1px solid var(--color-border-light-2);
    }
    .exchange {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 2.4rem minmax(0, 1fr);
        grid-template-rows: repeat(2, minmax(5.65rem, auto));
        row-gap: 0.6rem;
        margin-bottom: 0.6rem;
    }
    .exchange > i {
        place-self: center;
        opacity: 0.65;
    }
    .costs,
    .exchange section,
    .indicators {
        border: 1px solid var(--color-border-light-2);
        border-radius: 5px;
        min-width: 0;
        overflow: hidden;
    }
    .tools {
        grid-column: 1;
    }
    .indicators {
        grid-column: 3;
    }
    h4 {
        display: flex;
        gap: 0.4rem;
        align-items: center;
        flex-wrap: wrap;
        font-size: 0.97rem;
        margin: 0;
        padding: 0.5rem 0.65rem;
        background: color-mix(in srgb, currentColor 8%, transparent);
        border-bottom: 1px solid var(--color-border-light-2);
    }
    h4 small {
        font: 0.8rem var(--font-primary);
        margin-left: auto;
        opacity: 0.85;
    }
    .item-row {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        padding: 0.55rem;
    }
    .item-row + .item-row {
        border-top: 1px solid var(--color-border-light-2);
    }
    .item-name {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .item-row small {
        display: block;
        color: var(--color-text-secondary);
    }
    button.inspect {
        flex: none;
        width: 2.25rem;
        height: 2.25rem;
        min-height: 0;
        padding: 0;
        border: none;
        border-radius: 4px;
        display: grid;
        place-items: center;
        background: color-mix(in srgb, currentColor 6%, transparent);
        cursor: zoom-in;
    }
    button.inspect:is(:hover, :focus-visible) {
        outline: 2px solid var(--color-warm-2);
        outline-offset: 1px;
    }
    .inspect img,
    .info-heading img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: 4px;
    }
    .item-info {
        position: fixed;
        inset: auto;
        margin: 0;
        transform: translate(-50%, -50%);
        width: min(23rem, 90vw);
        max-height: min(20rem, 70vh);
        overflow: auto;
        overscroll-behavior: contain;
        padding: 0.85rem;
        color: var(--color-text-primary);
        background: light-dark(#faf6ed, #1d1922);
        border: 1px solid var(--color-border-light-2);
        border-radius: 6px;
        box-shadow: 0 6px 26px #0009;
    }
    .info-heading {
        flex-wrap: nowrap;
    }
    .info-heading strong {
        flex: 1;
        font-size: 1.1rem;
    }
    .info-heading img {
        width: 2.75rem;
        height: 2.75rem;
    }
    .item-info p {
        white-space: pre-line;
        line-height: 1.45;
    }
    .item-info dl {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        margin: 0.65rem 0 0;
        padding: 0.55rem 0;
        gap: 0.5rem 1rem;
        border-block: 1px solid var(--color-border-light-2);
    }
    .item-info dl:empty {
        display: none;
    }
    .item-info dt {
        font-size: 0.82rem;
        opacity: 0.8;
    }
    .item-info dd {
        margin: 0;
        font-weight: bold;
    }
    .fee {
        display: flex;
        padding: 0.5rem 0.65rem;
        gap: 0.5rem;
        flex-wrap: wrap;
        justify-content: space-between;
    }
    [data-coverage="full"] {
        color: var(--color-level-success);
    }
    [data-coverage="partial"],
    .unpaid {
        color: var(--color-warm-1);
    }
    .quantity {
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
        padding: 0.28rem 0.48rem;
        border-radius: 4px;
        background: color-mix(in srgb, currentColor 9%, transparent);
    }
    .missing {
        border: 1px solid var(--color-warm-2);
    }
    .sources {
        display: flex;
        border-bottom: 1px solid var(--color-border-light-2);
    }
    [role="tablist"] {
        display: flex;
        flex: 1;
        overflow-x: auto;
        scrollbar-width: thin;
    }
    button[role="tab"] {
        display: flex;
        flex: 1 1 auto;
        gap: 0.25rem;
        align-items: center;
        justify-content: center;
        font: inherit;
        font-size: 0.83rem;
        min-width: 3.5rem;
        color: inherit;
        border: 0;
        border-radius: 0;
        padding: 0.35rem 0.3rem;
        background: transparent;
    }
    .overflow button[role="tab"] {
        flex: 0 0 auto;
        max-width: 13rem;
    }
    button[role="tab"] span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    button[role="tab"][aria-selected="true"] {
        background: color-mix(in srgb, var(--color-warm-2) 12%, transparent);
        box-shadow: inset 0 -2px var(--color-warm-2);
    }
    .picker {
        width: 2rem;
        position: relative;
        display: grid;
        place-items: center;
        border-left: 1px solid var(--color-border-light-2);
    }
    .picker select {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
        cursor: pointer;
    }
    .picker:focus-within {
        outline: 1px solid var(--color-warm-2);
        outline-offset: -2px;
    }
    .inputs {
        display: flex;
        flex-direction: column;
    }
    .filters {
        padding: 0.35rem 0.45rem;
        display: flex;
        gap: 0.4rem;
        align-items: center;
        border-bottom: 1px solid var(--color-border-light-2);
    }
    .filters input {
        min-width: 0;
        flex: 1;
        height: 1.75rem;
    }
    button.shortages {
        padding: 0.12rem 0.45rem;
        min-height: 1.75rem;
        font-size: 0.88rem;
    }
    .material-list {
        --row-height: 2.75rem;
        height: calc(3 * var(--row-height));
        scrollbar-width: thin;
        scrollbar-color: var(--color-warm-2) transparent;
        overflow: auto;
        overscroll-behavior: contain;
    }
    .material-list .item-row {
        box-sizing: border-box;
        min-height: var(--row-height);
        padding: 0.3rem 0.5rem;
        gap: 0.45rem;
    }
    .material-list button.inspect {
        height: 1.9rem;
        width: 1.9rem;
    }
    button.shortages[aria-pressed="true"] {
        background: color-mix(in srgb, var(--color-warm-2) 14%, transparent);
        box-shadow: inset 3px 0 var(--color-warm-2);
    }
    p.storage-hint {
        font-size: 0.88rem;
        opacity: 0.9;
    }
    .empty,
    .or {
        display: block;
        opacity: 0.85;
        padding: 0.55rem;
    }
    .or {
        padding: 0;
        text-align: center;
    }
    .indicators {
        display: grid;
        grid-template-rows: 1fr auto;
    }
    .indicators > div {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
        padding: 0.55rem 0.65rem;
        min-height: 2.7rem;
    }
    .indicators > div + div {
        border-top: 1px solid var(--color-border-light-2);
    }
    .indicators b {
        margin-left: auto;
        text-align: end;
        font-variant-numeric: tabular-nums;
    }
    .indicators span {
        display: block;
    }
    @container (max-width: 480px) {
        .item-row {
            flex-wrap: wrap;
        }
        .quantity {
            margin-inline-start: auto;
        }
        .exchange {
            grid-template-columns: minmax(0, 1fr) 1.3rem minmax(0, 1fr);
        }
    }
    p {
        margin: 0.7rem 0 0;
    }
    .warning {
        font-weight: bold;
    }
    .hint {
        font-size: 0.95em;
        line-height: 1.4;
    }
    .actions {
        justify-content: flex-end;
    }
    .withdraw {
        margin-inline-end: auto;
    }
    button {
        width: auto;
        height: auto;
        min-height: 2rem;
        white-space: normal;
        padding: 0.35rem 0.65rem;
    }
    .confirm {
        background: color-mix(in srgb, var(--color-warm-2) 16%, transparent);
        border-color: var(--color-warm-2);
    }
</style>
