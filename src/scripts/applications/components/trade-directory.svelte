<script lang="ts">
    import { onMount } from "svelte";
    import type { Readable } from "svelte/store";
    import { translationKey } from "../../constants.ts";
    type Tile = { id: string; name: string; img?: string };
    type Kind = "actor" | "user" | "pile";
    let {
        view,
    }: {
        view: Readable<{
            actors: { uuid: string; name: string; img?: string }[];
            preferred?: string;
            scene: string;
            trading: boolean;
            users: Tile[];
            groups: { key: string; tiles: Tile[] }[];
            refresh: () => void;
            choose: (kind: Kind, id: string, source: string, event: MouseEvent) => Promise<unknown>;
        }>;
    } = $props();
    const text = (key: string) => game.i18n.localize(translationKey("Transfer." + key));
    let source = $state(""),
        filter = $state(""),
        busy = $state(false);
    const selected = $derived(
        $view.actors.find((a) => a.uuid === source)?.uuid ??
            $view.actors.find((a) => a.uuid === $view.preferred)?.uuid ??
            $view.actors[0]?.uuid ??
            "",
    );
    const owned = $derived(
        $view.actors.filter((a) => a.uuid !== selected).map((a) => ({ id: a.uuid, name: a.name, img: a.img })),
    );
    const query = $derived(filter.trim().toLocaleLowerCase());
    function matches(tiles: Tile[]) {
        return tiles.filter((t) => t.name.toLocaleLowerCase().includes(query));
    }
    async function choose(kind: Kind, id: string, event: MouseEvent) {
        if (busy) return;
        busy = true;
        try {
            await $view.choose(kind, id, selected, event);
        } finally {
            busy = false;
        }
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
            "canvasReady",
            "canvasTearDown",
            "visibilityRefresh",
            "createToken",
            "updateToken",
            "deleteToken",
            "createActor",
            "updateActor",
            "deleteActor",
            "userConnected",
            "updateUser",
            "updateSetting",
        ];
        const subscriptions = hooks.map((hook) => [hook, Hooks.on(hook, refresh)] as const);
        const visibility = Hooks.on("refreshToken", (_token, flags) => {
            if (flags.refreshVisibility) refresh();
        });
        return () => {
            cancelAnimationFrame(frame);
            for (const [hook, id] of subscriptions) Hooks.off(hook, id);
            Hooks.off("refreshToken", visibility);
        };
    });
</script>

{#snippet tiles(list: Tile[], kind: Kind, empty: string)}
    <div class="grid">
        {#each matches(list) as tile (tile.id)}
            <button
                type="button"
                class="tile"
                data-kind={kind}
                data-id={tile.id}
                disabled={busy}
                onclick={(e) => choose(kind, tile.id, e)}
            >
                {#if tile.img && /\.(webm|mp4|m4v|ogg)(\?|$)/i.test(tile.img)}
                    <video src={tile.img} muted playsinline preload="auto" aria-hidden="true"></video>
                {:else}
                    <img src={tile.img || "icons/svg/mystery-man.svg"} alt="" loading="lazy" />
                {/if}
                <span>{tile.name}</span>
            </button>
        {:else}<p>{text(query ? "NoResults" : empty)}</p>{/each}
    </div>
{/snippet}
<div class="directory">
    <input
        type="search"
        aria-label={text("DirectorySearch")}
        placeholder={text("DirectorySearch")}
        bind:value={filter}
    />
    <div class="sections">
        <section>
            <h3>{text("OwnedActors")}</h3>
            {#if $view.actors.length}
                <label
                    >{text("SourceActor")}
                    <select name="source" value={selected} onchange={(e) => (source = e.currentTarget.value)}>
                        {#each $view.actors as a (a.uuid)}<option value={a.uuid}>{a.name}</option>{/each}
                    </select>
                </label>
            {/if}
            {@render tiles(owned, "actor", "NoTargets")}
        </section>
        <section>
            <h3>{text("OnlineUsers")}</h3>
            {#if $view.trading}
                {@render tiles($view.users, "user", "NoUsers")}
                <button class="standard" type="button" disabled={busy} onclick={(e) => choose("user", "", e)}
                    ><i class="fa-solid fa-handshake"></i>{text("StandardTrade")}</button
                >
            {:else}<p>{text("TradingOff")}</p>{/if}
        </section>
    </div>
    {#if $view.scene}<h3>{text("ScenePlaces")} · {$view.scene}</h3>{/if}
    <div class="sections">
        {#each $view.groups as group (group.key)}
            {#if group.tiles.length}
                <section>
                    <h4>{text(group.key)}</h4>
                    {@render tiles(group.tiles, "pile", "NoResults")}
                </section>
            {/if}
        {/each}
    </div>
    {#if !$view.groups.some((g) => g.tiles.length)}<p>{text("NoPlaces")}</p>{/if}
</div>

<style>
    .directory {
        display: grid;
        align-content: start;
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
    .sections {
        display: grid;
        gap: 0.65rem;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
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
    label {
        display: flex;
        align-items: center;
        gap: 0.6rem;
    }
    label select {
        flex: 1;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.6rem), 1fr));
        gap: 0.35rem;
    }
    .grid p {
        grid-column: 1/-1;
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
    .standard {
        justify-self: start;
    }
</style>
