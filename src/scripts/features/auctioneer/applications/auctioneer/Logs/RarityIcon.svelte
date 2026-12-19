<script>
  export let item;
  $: color = game.modules.get("rarity-colors")?.api?.getColorFromItem(item);
  $: rarity = CONFIG.DND5E?.itemRarity?.[item.system?.rarity] ?? "";
</script>

{#if color}
  <i class="fas fa-circle rarity" data-tooltip={rarity} style:color></i>
{/if}
