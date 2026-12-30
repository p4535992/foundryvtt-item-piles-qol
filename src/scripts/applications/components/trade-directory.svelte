<script lang="ts">
    import { onMount } from "svelte";
    import type { Readable } from "svelte/store";
    import { MODULE_ID, translationKey } from "../../constants.ts";
    type Tile = {
        id: string;
        actorId?: string;
        name: string;
        img?: string;
        detail?: string;
        allScenes?: boolean;
        selectedScene?: boolean;
        localToken?: boolean;
        blocked?: boolean;
        distant?: boolean;
        state?: "open" | "closed" | "pending" | "unavailable";
        hours?: string;
        reason?: string;
        next?: string;
    };
    type Destination = { kind: "user" | "pile"; id: string; locate?: boolean };
    type FocusActor = { id: string; uuid: string; userId?: string };
    let {
        view,
    }: {
        view: Readable<{
            isGM: boolean;
            universalMerchant?: (source: string) => void;
            actors: { uuid: string; name: string; img?: string }[];
            preferred?: string;
            focusActor?: FocusActor | null;
            trading: boolean;
            users: Tile[];
            outgoing?: string;
            invitations: { id: number; name: string }[];
            review: (id: number, source: string) => void;
            groups: (source: string) => { key: string; tiles: Tile[] }[];
            canSelect: () => boolean;
            refresh: () => void;
            choose: (source: string, event: MouseEvent, destination?: Destination) => Promise<unknown>;
        }>;
    } = $props();
    const text = (key: string) => game.i18n.localize(translationKey("Transfer." + key));
    const icons = {
        open: "fa-lock-open",
        closed: "fa-lock",
        pending: "fa-hourglass-half",
        unavailable: "fa-circle-exclamation",
    };
    function tileTitle(tile: Tile) {
        return [
            tile.allScenes && text("AllScenes"),
            tile.selectedScene && text("ThisScene"),
            tile.hours,
            [tile.next, tile.reason && `(${tile.reason})`].filter(Boolean).join(" "),
            tile.distant && text("OutOfReach"),
            !tile.blocked && text(tile.localToken ? "RightClickZoom" : "RightClickOpen"),
        ]
            .filter(Boolean)
            .join(" · ");
    }
    let source = $state("");
    let target = $state<{ panel: string; id: string }>();
    const filters = $state<Record<string, string>>({});
    const actors = $derived($view.actors.map((a) => ({ id: a.uuid, name: a.name, img: a.img })));
    const sourcePanel = $derived($view.isGM ? "ActAs" : "OwnedActors");
    const active = $derived(
        actors.find((a) => a.id === source) ?? actors.find((a) => a.id === $view.preferred) ?? actors[0],
    );
    function matches(tiles: Tile[], panel: string) {
        const query = filters[panel]?.trim().toLocaleLowerCase();
        return query ? tiles.filter((t) => t.name.toLocaleLowerCase().includes(query)) : tiles;
    }
    const groups = $derived($view.groups(active?.id ?? "").filter((g) => g.tiles.length));
    let lastFocus: FocusActor | null | undefined;
    $effect(() => {
        const focus = $view.focusActor;
        if (focus === lastFocus) return;
        lastFocus = focus;
        if (!focus) return;
        const user = $view.users.find((candidate) => candidate.id === focus.userId);
        const group = groups.find((g) => g.tiles.some((tile) => tile.actorId === focus.id && !tile.blocked));
        const place = group?.tiles.find((tile) => tile.actorId === focus.id && !tile.blocked);
        if (user) target = { panel: "OnlineUsers", id: user.id };
        else if (group && place) target = { panel: group.key, id: place.id };
        else {
            target = undefined;
            if (actors.some((a) => a.id === focus.uuid)) {
                source = focus.uuid;
                filters[sourcePanel] = "";
            }
        }
        if (target) filters[target.panel] = "";
    });
    const format = (key: string, values: Record<string, string>) =>
        game.i18n.format(translationKey("Transfer." + key), values);
    const actions: Record<string, string> = {
        OnlineUsers: "RequestTrade",
        Merchants: "VisitMerchant",
        Banks: "OpenBank",
        Auctions: "OpenAuction",
        Workbenches: "OpenWorkbench",
        Enchanters: "OpenEnchanter",
        GroupInventories: "OpenQuartermaster",
        Composters: "OpenComposter",
        Appraisers: "OpenAppraiser",
        Loot: "OpenInventory",
        Vaults: "OpenVault",
    };
    const destination = $derived.by(() => {
        if (!target) return;
        const list = target.panel === "OnlineUsers" ? $view.users : groups.find((g) => g.key === target?.panel)?.tiles;
        return list?.find((tile) => tile.id === target?.id);
    });
    $effect(() => {
        if (target && !destination) target = undefined;
    });
    function setSource(id: string) {
        if ($view.canSelect()) source = id;
    }
    function select(panel: string, tile: Tile) {
        if (!tile.blocked && $view.canSelect()) target = { panel, id: tile.id };
    }
    function perform(panel: string, tile: Tile, event: MouseEvent, locate = false) {
        if (tile.blocked) return;
        return $view.choose(active?.id ?? "", event, {
            kind: panel === "OnlineUsers" ? "user" : "pile",
            id: tile.id,
            locate,
        });
    }
    onMount(() => {
        let frame = 0;
        function refresh() {
            if (!frame)
                frame = requestAnimationFrame(() => {
                    frame = 0;
                    $view.refresh();
                });
        }
        const hooks = [
            MODULE_ID + ".closingTimeChanged",
            "canvasReady",
            "canvasTearDown",
            "visibilityRefresh",
            "createToken",
            "updateToken",
            "controlToken",
            "deleteToken",
            "createActor",
            "updateActor",
            "deleteActor",
            "userConnected",
            "updateUser",
            "updateSetting",
        ];
        const subscriptions = hooks.map((hook) => [hook, Hooks.on(hook, refresh)] as const);
        const tradeHooks = ["renderApplication", "closeApplication"].map(
            (hook) =>
                [
                    hook,
                    Hooks.on(hook, (app) => {
                        if (app.tradeId) refresh();
                    }),
                ] as const,
        );
        const visibility = Hooks.on("refreshToken", (_token, flags) => {
            if (flags.refreshVisibility || flags.refreshPosition) refresh();
        });
        return () => {
            cancelAnimationFrame(frame);
            for (const [hook, id] of [...subscriptions, ...tradeHooks]) Hooks.off(hook, id);
            Hooks.off("refreshToken", visibility);
        };
    });
</script>

{#snippet portrait(tile: Tile)}
    {#if tile.img && /\.(webm|mp4|m4v|ogg)(\?|$)/i.test(tile.img)}
        <video src={tile.img} muted playsinline preload="auto" aria-hidden="true"></video>
    {:else}
        <img src={tile.img || "icons/svg/mystery-man.svg"} alt="" loading="lazy" />
    {/if}
{/snippet}

{#snippet sourceTile(tile: Tile)}
    <button
        type="button"
        class="tile"
        data-kind="source"
        data-id={tile.id}
        aria-pressed={active?.id === tile.id}
        onclick={() => setSource(tile.id)}
        ondblclick={(event) => {
            if (!target && actors.length > 1) return $view.choose(tile.id, event);
        }}
    >
        {@render portrait(tile)}
        <span
            >{tile.name}{#if active?.id === tile.id}<small>{text("ActiveCharacter")}</small>{/if}</span
        >
    </button>
{/snippet}

{#snippet availability(tile: Tile)}
    {#if tile.allScenes || tile.selectedScene || (tile.state && tile.hours)}
        <span class="availability" data-availability={tile.state}>
            {#if tile.allScenes}
                <span class="scope"><i class="fa-solid fa-globe" aria-hidden="true"></i>{text("AllScenes")}</span>
            {:else if tile.selectedScene}
                <span class="scope"><i class="fa-solid fa-map" aria-hidden="true"></i>{text("ThisScene")}</span>
            {/if}
            {#if tile.state && tile.hours}
                <span class="indicator"
                    ><i class={"fa-solid " + icons[tile.state]} aria-hidden="true"></i>{tile.hours}</span
                >
                {#if tile.next || tile.reason}
                    <span class="schedule-line">
                        {#if tile.next}<span class="next">{tile.next}</span>{/if}
                        {#if tile.reason}<span class="reason">({tile.reason})</span>{/if}
                    </span>
                {/if}
            {/if}
        </span>
    {/if}
{/snippet}

{#snippet targetTile(panel: string, tile: Tile)}
    <button
        type="button"
        class="tile"
        class:unreachable={tile.distant}
        class:scheduled={!!tile.state}
        data-kind={panel === "OnlineUsers" ? "user" : "pile"}
        data-id={tile.id}
        aria-pressed={target?.panel === panel && target?.id === tile.id}
        disabled={tile.blocked}
        title={panel === "OnlineUsers" ? undefined : tileTitle(tile)}
        onclick={(e) => {
            if (e.detail < 2) select(panel, tile);
        }}
        ondblclick={(e) => perform(panel, tile, e)}
        oncontextmenu={(e) => {
            if (panel === "OnlineUsers") return;
            e.preventDefault();
            perform(panel, tile, e, tile.localToken);
        }}
    >
        {@render portrait(tile)}
        <span class="tile-content">
            <span>{tile.name}</span>
            {@render availability(tile)}
            {#if tile.distant}<small>{text("DistanceLabel")}</small>{/if}
            {#if tile.detail}<small>{tile.detail}</small>{/if}
        </span>
    </button>
{/snippet}

{#snippet tiles(panel: string, list: Tile[], empty: string)}
    {@const results = matches(list, panel)}
    {#if list.length}
        <div class="filter-row">
            <input
                type="search"
                aria-label={format("FilterPanel", { panel: text(panel) })}
                placeholder={text("DirectorySearch")}
                value={filters[panel] ?? ""}
                oninput={(e) => (filters[panel] = e.currentTarget.value)}
                onkeydown={(e) => {
                    if (e.key !== "Escape" || !filters[panel]) return;
                    e.preventDefault();
                    e.stopPropagation();
                    filters[panel] = "";
                }}
            />
            <span role="status"
                >{#if filters[panel]?.trim()}{format("FilterCount", {
                        shown: String(results.length),
                        total: String(list.length),
                    })}{/if}</span
            >
        </div>
    {/if}
    <div class="grid">
        {#each results as tile (tile.id)}
            {#if panel === sourcePanel}
                {@render sourceTile(tile)}
            {:else}
                {@render targetTile(panel, tile)}
            {/if}
        {:else}<p>{text(list.length ? "NoResults" : empty)}</p>{/each}
    </div>
{/snippet}
<div class="directory">
    <section data-panel="Actions" class="actions">
        <h3>{text("Actions")}</h3>
        <div class="action-row" aria-live="polite">
            {#if target && destination}
                <div class="summary">
                    <strong>{active ? `${active.name} → ${destination.name}` : destination.name}</strong>
                    {@render availability(destination)}
                    {#if destination.distant}<small>{text("DistanceLabel")}</small>{/if}
                </div>
                <div class="action-buttons">
                    <button
                        type="button"
                        data-action="perform"
                        disabled={destination.blocked}
                        onclick={(event) => target && destination && perform(target.panel, destination, event)}
                    >
                        {text(actions[target.panel])}
                    </button>
                    {#if destination.localToken}
                        <button
                            type="button"
                            data-action="locate"
                            disabled={destination.blocked}
                            onclick={(event) =>
                                target && destination && perform(target.panel, destination, event, true)}
                            ><i class="fa-solid fa-crosshairs" aria-hidden="true"></i>{text("LocateToken")}</button
                        >
                    {/if}
                    <button
                        type="button"
                        data-action="clear"
                        title={text("ClearDestination")}
                        aria-label={text("ClearDestination")}
                        onclick={() => {
                            if ($view.canSelect()) target = undefined;
                        }}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button
                    >
                </div>
            {:else if active && actors.length > 1}
                <strong>{active.name}</strong>
                <button
                    type="button"
                    data-action="perform"
                    onclick={(event) => active && $view.choose(active.id, event)}>{text("MoveItems")}</button
                >
            {:else if active}
                <strong>{active.name}</strong>
                <span>{text("ChooseDestination")}</span>
            {:else}
                <span>{text($view.isGM ? "ChooseDestination" : "NoSourceActor")}</span>
            {/if}
        </div>
        {#if $view.outgoing}<p role="status">{format("RequestOpen", { user: $view.outgoing })}</p>{/if}
        {#each $view.invitations as invite (invite.id)}
            <button class="invitation" type="button" onclick={() => $view.review(invite.id, active?.id ?? "")}
                >{format("ReviewInvite", { user: invite.name })}</button
            >
        {/each}
    </section>
    <div class="destinations">
        <div class="sections">
            <section data-panel={sourcePanel}>
                <h3>{text(sourcePanel)}</h3>
                {@render tiles(sourcePanel, actors, "NoCharacters")}
                {#if $view.isGM && $view.universalMerchant}
                    <button
                        type="button"
                        data-action="universal-merchant"
                        disabled={!active}
                        onclick={() => active && $view.universalMerchant?.(active.id)}
                    >
                        <i class="fa-solid fa-store"></i>{game.i18n.localize(translationKey("UniversalMerchant.Title"))}
                    </button>
                {/if}
            </section>
            <section data-panel="OnlineUsers">
                <h3>{text("OnlineUsers")}</h3>
                {#if $view.trading}
                    {@render tiles("OnlineUsers", $view.users, "NoUsers")}
                {:else}<p>{text("TradingOff")}</p>{/if}
            </section>
        </div>
        {#if groups.length}
            <div class="sections">
                {#each groups as group (group.key)}
                    <section data-panel={group.key}>
                        <h4>{text(group.key)}</h4>
                        {@render tiles(group.key, group.tiles, "NoResults")}
                    </section>
                {/each}
            </div>
        {/if}
    </div>
</div>

<style>
    .directory {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
        overflow: auto;
        max-height: min(70vh, 48rem);
        padding: 0.25rem;
    }
    section {
        display: grid;
        gap: 0.5rem;
        padding: 0.65rem;
        border: 1px solid var(--color-border-light-2, #8886);
        border-radius: 4px;
        align-content: start;
        min-width: 0;
    }
    .destinations {
        display: grid;
        gap: 0.65rem;
        overflow: auto;
        min-height: 5rem;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        column-gap: 1rem;
    }
    .action-row {
        display: flex;
        flex-wrap: wrap;
        flex: 1 1 14rem;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        overflow-wrap: anywhere;
    }
    .action-row button {
        width: auto;
        height: auto;
        min-height: var(--button-size, 2rem);
        white-space: normal;
    }
    .sections {
        display: grid;
        gap: 0.65rem;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    }
    .sections > section {
        container-type: inline-size;
    }
    h3,
    h4,
    p {
        margin: 0;
    }
    h3,
    h4 {
        font-size: 1.1rem;
    }
    .filter-row {
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }
    .filter-row [role="status"] {
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        font-size: 0.9em;
    }
    .filter-row [role="status"]:empty {
        position: absolute;
    }
    input[type="search"] {
        height: 1.65rem;
        width: 100%;
        min-width: 0;
        font-size: 0.9em;
    }
    .grid {
        display: grid;
        grid-auto-rows: max-content;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.35rem;
        align-content: start;
        max-height: clamp(6rem, 19vh, 12rem);
        overflow-y: auto;
        padding: 2px;
    }
    .grid p {
        grid-column: 1/-1;
    }
    .grid:has(.scheduled) {
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 13.5rem), 1fr));
        max-height: clamp(8rem, 22vh, 14rem);
    }
    @container (max-width: 14rem) {
        .grid {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .tile {
        height: auto;
        min-height: 3rem;
        padding: 0.3rem;
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 0.45rem;
        white-space: normal;
        text-align: start;
        width: 100%;
    }
    .tile[aria-pressed="true"] {
        --selection-border: #db8326;
        border-color: var(--selection-border);
        box-shadow: inset 0 0 0 1px var(--selection-border);
    }
    .tile[data-kind="source"][aria-pressed="true"] {
        --selection-border: #398451;
    }
    .action-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
    }
    .tile img,
    .tile video {
        width: 2.5rem;
        height: 2.5rem;
        object-fit: cover;
        border: 0;
        border-radius: 3px;
        flex-shrink: 0;
    }
    .tile span {
        min-width: 0;
        overflow-wrap: anywhere;
        line-height: 1.15;
    }
    .tile.unreachable {
        color: var(--color-text-secondary);
    }
    .tile.unreachable img,
    .tile.unreachable video {
        filter: grayscale(1);
    }
    .tile.scheduled {
        display: grid;
        grid-template-columns: 2rem minmax(0, 1fr);
        gap: 0.35rem;
        padding: 0.4rem;
    }
    .tile.scheduled:disabled {
        opacity: 1;
        filter: none;
        color: var(--color-text-primary, inherit);
        cursor: not-allowed;
    }
    .tile.scheduled img,
    .tile.scheduled video {
        width: 2rem;
        height: 2rem;
    }
    .tile.scheduled .tile-content {
        display: contents;
    }
    .availability {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.3rem 0.45rem;
        font-size: 0.86em;
        overflow-wrap: anywhere;
    }
    .tile.scheduled .availability,
    .tile.scheduled small {
        grid-column: 1/-1;
        margin: 0;
    }
    .summary .availability,
    .tile:not(.scheduled) .availability {
        margin-top: 0.25rem;
    }
    .availability .indicator,
    .availability .scope {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        border-radius: 0.25rem;
        padding: 0.2rem 0.36rem;
        font-weight: 600;
        background: #584921;
        color: #fff;
        line-height: 1.2;
    }
    .indicator i,
    .scope i {
        margin: 0;
    }
    .availability .scope {
        background: #355779;
    }
    .schedule-line {
        flex-basis: 100%;
        min-width: 0;
        line-height: 1.25;
    }
    .availability[data-availability="open"] .indicator {
        background: #256046;
    }
    .availability[data-availability="closed"] .indicator {
        background: #8c3533;
    }
    .availability .next {
        font-variant-numeric: tabular-nums;
        font-weight: 600;
    }
    .tile.scheduled small {
        opacity: 0.8;
    }
    .tile:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: -4px;
    }
    .tile small {
        display: block;
        margin-top: 0.2rem;
        font-size: 0.85em;
    }
    .invitation {
        white-space: normal;
        height: auto;
    }
</style>
