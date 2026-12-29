# Container QoL

Add shared collection goals and personal rewards to a native [Container](container.md). A character can claim a reward while the ordinary chest remains available for shared loot.

## Set up a container

1. Enable **Container QoL** in module settings. Right-click a native container in **Actors**, choose **Container QoL** and confirm **Enable service**. Alternatively choose **Container QoL** (`container-qol`) in Item Piles and save.
2. Keep the actor under GM control. Set the portrait, description and lock in Item Piles. Place the chest on a scene or [allow visits from all scenes](transfers.md#7-make-a-service-available-from-any-scene). Locked containers and [Closing Time](closing-time.md) schedules restrict visits.
3. For a **Collection goal**, enter the exact name or drop an identified item to match name and type. Choose the shared target. Contributions become ordinary items in the chest. Progress records deliveries, so taking an item out later leaves the recorded count unchanged.
4. For a **Personal reward**, give it a public name. Drop a world or compendium item or RollTable into the UUID field, then check the source. Set a quantity for an item or a number of draws for a table. Optionally require completion of an existing collection. **Repeat after** uses game hours from the last claim. Zero grants one claim per character.
5. For either activity, set the initial delay in game hours, select one character or all, and optionally require an identified item by exact name. The required item stays with the character. Click **Publish**.

![The GM links rewards to a collection and chooses a source.](../images/screenshots/container-qol-gm.png)

## Claim or contribute

Choose a character in **Request Trade QoL → Loot and containers**. Select a goal and contribute an eligible stack, or select an unlocked reward and confirm **Claim reward**. Another character has an independent claim. A connected GM validates the station, permissions and current progress.

![The completed collection unlocks Mira’s personal reward.](../images/screenshots/container-qol-player.png)

**Open Item Piles** opens the physical chest. Personal rewards come from their source directly into the character inventory. Keep reward templates outside the chest. Collection contents remain accessible under normal Item Piles rules. Entry conditions apply to the selected activity only. Use native access controls to secure physical stock.

When the character already owns an item with the same name, the GM may need to review [matching stacks](item-stacking.md) before the new reward appears.

## Reward sources

- **Item** creates the selected quantity from a world or compendium item.
- **Foundry RollTable** draws on the GM client without posting results to chat. Use document results that reference Items. Configure replacement on the table if every character should draw from the same pool.
- **[Better Rolltables](https://foundryvtt.com/packages/better-rolltables)** appears when the active module provides `retrieveItemsDataFromRollTableResult` and **Container · Better Rolltables** is enabled. Its own result conversion supplies the items. If unavailable, existing entries wait for that provider.

A draw can change the table’s drawn state. QoL does not reset tables. Check results before retrying an interrupted operation. The [GM recovery controls](merchant-qol.md#recovery-and-removal) work the same way for both services.

## Return to native access

Choose **Manage → Return to Item Piles** for this chest. Progress and claims remain available if the GM enables the service again. The saved Item Piles type remains `container` and `flags.item-piles-qol.service` selects the optional window. Disabling the feature or removing QoL leaves the physical inventory, lock and native controls in place.
