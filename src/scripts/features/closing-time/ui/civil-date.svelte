<script lang="ts">
    import type { CalendarProvider, CivilDate, Clock } from "../core/types.ts";
    import { label } from "../runtime/access.js";
    export let p: CalendarProvider;
    export let date: CivilDate;
    export let clock: Clock | undefined = undefined;
</script>

<div class="row">
    <label>{label("year")}<input type="number" bind:value={date.year} /></label>
    <label
        >{label("month")}<select bind:value={date.monthKey}>
            {#each p.listMonths(date.year) as m (m.key)}<option value={m.key}>{m.label}</option>{/each}
        </select></label
    >
    <label>{label("day")}<input type="number" min="1" bind:value={date.day} /></label>
    {#if clock}
        <label>{label("hour")}<input type="number" min="0" bind:value={clock.hour} /></label>
        <label>{label("minute")}<input type="number" min="0" bind:value={clock.minute} /></label>
        <label>{label("second")}<input type="number" min="0" bind:value={clock.second} /></label>
    {/if}
</div>
