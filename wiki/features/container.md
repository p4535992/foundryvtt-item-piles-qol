# Container QoL for the GM

Start with a world actor configured as an Item Piles **Container**. The [player guide](container-player.md) shows how a character takes part of a stack.

### 1. Enable the container interface

Copy the container actor’s UUID. Open **Compendium Packs → Item Piles QoL — Service Transitions** and run **Container to Container QoL**. Paste the world UUID (`Actor.ID`) and check the container name before clicking **Convert**. Matching scene tokens use the same choice.

![Harbor Supply Chest matches the UUID in the container conversion macro.](screenshots/container-gm-transition.png)

### 2. Set the lid and lock

Open the container as GM and choose **Change access**. **Open** lifts the lid and unlocks it. **Closed, unlocked** leaves the lid closed so a character can open it. **Closed and locked** closes the lid and engages the lock. Click **Apply** to run the corresponding Item Piles action.

![The GM selects Closed and locked for Harbor Supply Chest.](screenshots/container-gm-access.png)

**Switch back.** Run **Container QoL to Container** with the same UUID. The current contents, sharing configuration and lock state stay with the native container. Disabling QoL also returns it to the ordinary Item Piles window immediately.
