<script lang="ts">
    import { untrack } from "svelte";
    import { translationKey } from "../../constants.ts";
    import type { ReviewProps, Selection, TransferView } from "../reviews.ts";
    import InventoryPanel from "./transfer-inventory.svelte";

    let { view, update }: ReviewProps<TransferView, Selection> = $props();
    const text = (key: string) => game.i18n.localize(translationKey(`Transfer.${key}`));
    let target = $state(
        untrack(() => view.targets.find((actor) => actor.uuid === view.preferredTarget)?.uuid ?? view.targets[0].uuid),
    );
    let left = $state<Selection["entries"] | null>([]);
    let right = $state<Selection["entries"] | null>([]);
    const destination = $derived(view.targets.find((actor) => actor.uuid === target));
    const received = $derived(view.targetItems(target));
    $effect(() => {
        const reverse = !!right?.length;
        const entries = reverse ? right : left;
        update(destination && entries?.length ? { target, reverse, entries: $state.snapshot(entries) } : null);
    });
</script>

<section data-transfer-selection>
    <label
        >{text("OtherInventory")}
        <select name="target" bind:value={target} required>
            {#each view.targets as actor (actor.uuid)}
                <option value={actor.uuid}>{actor.name}</option>
            {/each}
        </select>
    </label>
    <p>{text("TwoWayHint")}</p>
    <div class="panels">
        <InventoryPanel
            name={view.source}
            direction={text("SendRight")}
            items={view.items}
            blocked={right === null || !!right?.length}
            changed={(entries) => (left = entries)}
        />
        {#key target}
            <InventoryPanel
                name={destination?.name ?? ""}
                direction={text("TakeLeft")}
                items={received}
                blocked={left === null || !!left?.length}
                changed={(entries) => (right = entries)}
            />
        {/key}
    </div>
</section>

<style>
    section,
    label {
        display: grid;
        gap: 0.45rem;
    }
    p {
        margin: 0.3rem 0;
    }
    .panels {
        display: grid;
        gap: 1rem;
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    @media (max-width: 650px) {
        .panels {
            grid-template-columns: 1fr;
        }
    }
</style>
