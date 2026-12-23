<script>

	export let disabled;
	export let completelyDisable = false;
	export let callback = () => {
	}

	let disabledCallback = false;

	async function runCallback() {
		if (disabledCallback) return;
		disabledCallback = true;
		try {
			const done = await callback();
			disabledCallback = completelyDisable && !!done;
		} catch (error) {
			disabledCallback = false;
			ui.notifications.error(error.message);
		}
	}

</script>

<button disabled={disabled || disabledCallback} on:click={() => runCallback()} type="button">
	<slot/>
</button>

<style>
    button {
        min-width: 75px;
        height: 20px;
        line-height: 10px;
        margin-left: 0.25rem;
    }
</style>
