<script>


  import * as lib from "../../lib.js";
  import { MODULE_ID } from "../../../../constants.ts";
  import { serviceAllowed, changeHook } from "../../../common/service-access.js";
  import { onDestroy } from "svelte";
  import ServiceProfile from "../../../common/service-profile.svelte";
  import { serviceProfile } from "../../../common/service-profile.js";

  import { promptVaultName } from "../components/vault-name.js";
  import BankerSocket from "../../sockets.js";

  let bankerActor;
  export { bankerActor as actor };
  export let closeWindow;
  export let playerActor = game.user.character;
  const available = (notify = true) => serviceAllowed(bankerActor, "banker-qol", game.user, notify);
  const hoursHook = Hooks.on(changeHook, () => {
    if (!available(false)) closeWindow();
  });
  onDestroy(() => Hooks.off(changeHook, hoursHook));
  let profile = serviceProfile(bankerActor);
  const profileHook = Hooks.on("updateActor", actor => {
    if (actor === bankerActor) profile = serviceProfile(actor);
  });
  onDestroy(() => Hooks.off("updateActor", profileHook));

  const flags = bankerActor.getFlag("item-piles", 'data');
  const maxVaults = flags?.maxVaults ?? 1;
  const { vaultPrice, canBuy } = lib.getCostOfVault(bankerActor, playerActor);
  let currentVaults = getCurrentVaults();
  let selectedVault = currentVaults[0]?.id ?? "new";

  let hasButtonBeenPressed = false;

  function getCurrentVaults() {
    return lib.getVaults({ bankerActor, userId: game.user.id }).map(vault => ({
      id: vault.id,
      uuid: vault.uuid,
      name: vault.name
    }));
  }

  async function buttonPressed() {
    if (hasButtonBeenPressed) return;
    hasButtonBeenPressed = true;
    try {
      if (selectedVault === "new") {
        await createNewVault();
      } else {
        openVault(currentVaults.find(actor => actor.id === selectedVault));
      }
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      hasButtonBeenPressed = false;
    }
  }

  function openVault(vault) {
    if (!vault || !available()) return;
    game.itempiles.API.renderItemPileInterface(vault.uuid, { inspectingTarget: playerActor });
    closeWindow();
  }

  function gmAvailable() {
    if (game.users.activeGM) return true;
    ui.notifications.warn(game.i18n.localize(MODULE_ID + ".Payments.Offline"));
    return false;
  }

  async function createNewVault() {
    if (!gmAvailable()) return;
    const result = await promptVaultName("Purchase new vault");

    if (!result || !gmAvailable()) return;

    const vault = await lib.createNewVault(
      bankerActor,
      result,
        playerActor,
        vaultPrice
    );
    if (!vault) return ui.notifications.warn(game.i18n.localize(MODULE_ID + ".Payments.Changed"));
    return openVault(vault);
  }

  async function renameVault() {
    if (hasButtonBeenPressed || !gmAvailable()) return;
    hasButtonBeenPressed = true;
    try {
      const vault = currentVaults.find(actor => actor.id === selectedVault);
      const result = await promptVaultName("Rename vault", vault.name);
      if (!result || result === vault.name || !available() || !gmAvailable()) return;
      await BankerSocket.FUNCTIONS.RENAME_VAULT(vault, result);
      currentVaults = getCurrentVaults();
    } finally {
      hasButtonBeenPressed = false;
    }
  }

  const maxVaultWarning = currentVaults.length >= maxVaults ? `You have reached the maximum number of vaults (${maxVaults}) at this bank.` : "";

</script>

<svelte:options accessors={true}/>

<div class="pile-body">

  <div style="text-align: center;" class="item-piles-bottom-divider">
    {#if profile.description}
      <ServiceProfile {profile}/>
    {:else}
      <p>Welcome to <strong>{profile.name}</strong>, {playerActor.name}!</p>
    {/if}
    <p>
      {#if !currentVaults.length}
        <span>
        {#if canBuy}
          {#if vaultPrice}
            I see you don't have an account with us yet, would you like to purchase a vault at our establishment for a
            mere <strong>{vaultPrice}</strong>?
          {:else}
            I see you don't have an account with us yet, opening your first vault is free!
          {/if}
        {:else}
          I see you don't have an account with us yet, but I'm afraid you need at least <strong>{vaultPrice}</strong> to
          purchase a vault.
        {/if}
        </span>
      {:else}
        How can we help you today?
      {/if}
    </p>
  </div>

  {#if currentVaults.length}

    <div class="item-piles-flexrow">

      <select bind:value={selectedVault} style="flex: 1 0 auto;">
        {#each currentVaults as vault (vault.id)}
          <option value={vault.id}>{vault.name}</option>
        {/each}
        {#if currentVaults.length < maxVaults}
          <option value="new" disabled={!canBuy || currentVaults.length >= maxVaults}>
            <span>
              New Vault
              {#if vaultPrice}
                ({vaultPrice}{!canBuy ? " - can't afford" : ""})
              {/if}
            </span>
          </option>
        {/if}
      </select>

      <button type="button" style="flex: 0 1 30%; width: auto; line-height: inherit;"
              disabled={hasButtonBeenPressed}
              on:click={() => buttonPressed()}
      >
        {selectedVault === "new" ? "Purchase new vault" : "Open vault"}
      </button>

      {#if selectedVault !== "new"}
        <button type="button" style="flex: 0 1 10%; width: auto; line-height: inherit;"
                disabled={hasButtonBeenPressed}
                on:click={() => renameVault()}

        >
          Rename
        </button>
      {/if}

    </div>

  {:else}

    <button type="button" style="font-size:1.25rem; line-height: inherit; padding: 0.5rem 0;"
            disabled={!canBuy || hasButtonBeenPressed || currentVaults.length >= maxVaults}
            on:click={() => buttonPressed()}>
      {vaultPrice ? "Purchase" : "Open"} first vault
      {#if vaultPrice}
        ({vaultPrice}{!canBuy ? " - can't afford" : ""})
      {/if}
    </button>

  {/if}

  {#if maxVaultWarning}
    <div class="item-piles-top-divider">
      <div style="background-color: #2971d5;" class="notification">
        {maxVaultWarning}
      </div>
    </div>
  {/if}

</div>

<style lang="scss">

  p {
    margin-bottom: 0;
  }

</style>
