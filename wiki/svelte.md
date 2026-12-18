# Svelte in Item Piles QoL

Vite bundles Svelte 5 into the module. Users enable Item Piles and the integration for their game system as usual. The two modules communicate through the public Item Piles API and hooks. They do not share component instances or require a separate Svelte installation.

## Settings

1. `ModuleApi.openSettings()` waits for readiness, imports the application on demand and shares concurrent opens. The application instance is reused after closing.
2. `ModuleSettingsApplication` supplies Foundry window options and returns a typed snapshot from `_renderHTML`. Foundry creates and positions the frame.
3. `SvelteApplication` mounts the component inside the provided content element. Each window has its own `view` store. Rendering again replaces the snapshot, keeping the component and focus intact. A replacement content element gets a fresh mount.
4. The component reads `$view` for metadata and `$debugEnabled` for the live client preference. It disables its button during a write. Foundry owns the saved value, so a failed write leaves the displayed state unchanged.
5. The first store subscriber reads the preference and listens for `item-piles-qol.debugChanged`. The setting's `onChange` callback updates logging and emits that event. Closing the window unmounts the component. Svelte removes the listener when the final subscriber leaves.

## Review dialogs

[reviews.ts](../src/scripts/applications/reviews.ts) loads each component on demand and mounts it in the content element of a native Foundry `DialogV2`. Foundry supplies the frame, keyboard handling, and modal confirmation. The component reports a valid selection or disables the submit button. The host unmounts it on confirmation, cancellation, and errors.

| Component                                                                              | State in the window                                              | Confirmed result                                       |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------ |
| [Transfer selection](../src/scripts/applications/components/transfer-selection.svelte) | Destination, name filter, checked stacks, quantities             | Actor UUID and item IDs with positive whole quantities |
| [Scene loot](../src/scripts/applications/components/scene-loot.svelte)                 | Current pile, distinct inventories, currency and cleanup notices | Inventory UUID of the selected pile                    |

Filtering hides rows without clearing their selections. Each new dialog starts with fresh state. Neither review receives a live document or writes to the world. The feature code resolves the returned IDs again and checks permissions, availability, and pile options before performing an operation.

## Verification

Run `node --test tests/svelte.test.js` for the production bundle test. It opens the settings window, checks the debug subscription, exercises quantity validation and filtering, and changes the destination in both loot modes. See [verification](verification.md) for the corresponding checks in a Foundry world.
