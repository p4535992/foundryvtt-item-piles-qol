<script>

	import RarityIcon from "./RarityIcon.svelte";

	export let entry;

	const data = entry.data;

	const quantity = data.quantity > 1 ? " x " + data.quantity : "";

</script>

<div>
	<span>{data.displayName}</span> <span
	class="auction-expired-log">cancelled</span> the ongoing auction for <RarityIcon item={data.item}/><span
>{data.item.name}</span> {quantity}
</div>
