<script>

	import RarityIcon from "./RarityIcon.svelte";
	import { turnCurrenciesIntoString } from "~/lib.js";

	export let entry;

	const data = entry.data;

	const quantity = data.quantity > 1 ? " x " + data.quantity : "";

	const price = turnCurrenciesIntoString(data.won.priceData.currencies, true);

</script>

<div>
	<span>{data.displayName}</span> <span
	class="auction-claimed-log">claimed</span> the money for the <span>successful</span> auction for <RarityIcon item={data.item}/><span
>{data.item.name}</span> {quantity} that sold for <span>{price}</span>
</div>
