<script>

	import RarityIcon from "./RarityIcon.svelte";
	import { formatAuctionPrice } from "~/lib.js";

	export let entry;

	const data = entry.data;

	const quantity = data.quantity > 1 ? " x " + data.quantity : "";
	const price = formatAuctionPrice(data.won.priceData.currencies);

</script>

<div>
	<span>{data.won.displayName}</span> <span class="auction-successful-bid-log">won</span> the auction
	for <RarityIcon item={data.item}/><span>{data.item.name}</span>{quantity} for <span>{price}</span> via
	<span>buyout</span> from <span>{data.displayName}</span>
</div>
