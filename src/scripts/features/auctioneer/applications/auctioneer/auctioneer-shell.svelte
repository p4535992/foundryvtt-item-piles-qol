<script>

	import { onDestroy, setContext } from 'svelte';
	import { createStore } from "./auctioneer-store.js";
	import Tabs from "./Tabs.svelte";
	import BottomBar from "~/applications/auctioneer/Components/BottomBar.svelte";
	import NoAccess from "~/applications/auctioneer/Components/NoAccess.svelte";
	import ServiceProfile from "../../../common/service-profile.svelte";
	import { serviceProfile } from "../../../common/service-profile.js";

	let auctioneer;
  export { auctioneer as actor };

	export let playerActor = null;
	export const store = createStore(auctioneer, playerActor);
	setContext("store", store);
	const doc = store.auctioneerDoc;
	$: profile = $doc && serviceProfile($doc);
	$: showProfile = $store.access && !$store.closed && !!profile?.description;

	onDestroy(() => {
		store.unsubscribe();
	});

	function dropData(event){
		const data = JSON.parse(event.dataTransfer.getData("text"));
		if(data?.type !== "Item") return;
		return store.onDropData(data);
	}

	$: component = $store.access && !$store.closed ? $store.tabs[$store.activeTab].component : NoAccess;

</script>

<svelte:options accessors={true}/>

<div class="pile-body">

	{#if showProfile}
		<div class="house-profile"><ServiceProfile {profile}/></div>
	{/if}

	<div class="main" on:drop={dropData}>

		<svelte:component this={component}/>

		<BottomBar/>

	</div>

	<Tabs/>

</div>
