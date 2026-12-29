# Quartermaster QoL for GMs

A **Quartermaster QoL** station (`quartermaster-qol`) gives a party, guild or faction one place to manage supplies. Each linked store keeps its own inventory. Two stations can lead to the same store. The [player guide](quartermaster-player.md) shows the transfer and load views.

## Set up the station

1. Prepare a shared Vault in Item Piles or set up party members in Beaver’s Party Stash. You can use both together. Keep the existing store actors and their pile types.
2. Under **Configure Settings → Item Piles QoL**, leave **Enable Quartermaster QoL** on. Reload after changing it. The GM can turn each active integration on or off separately.
3. Configure a separate actor as **Quartermaster QoL** in Item Piles. Give the actor a name and portrait. Use **Main Settings → Edit Description** for a public biography and **Quartermaster instructions** for a short note.
4. Open **Manage**, select one or more inventories and click **Save**. A new station has no links. The station only stores links and options. Items placed directly on the station stay outside the shared stores.
5. Place a token on the scene or [publish the station on all scenes](transfers.md). Visitors can find it under **Group Inventories**. Use [Closing Time](closing-time.md) to set opening hours.

![The GM links Expedition Vault and Silver Falcons. Material sharing starts on and Scene Loot collection starts off.](../images/screenshots/quartermaster-config.png)

## Module support

| Provider                                                                   | Reference version                          | Who can use the store                                                                                                                                                                                                |
| -------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Item Piles Vault](https://foundryvtt.com/packages/item-piles)             | 3.4.0                                      | Owners and visitors with applicable Vault access. The station checks the selected character, its token and the current user. Personal Banker vaults are excluded.                                                    |
| [Beaver’s Party Stash](https://github.com/AngryBeaver/beavers-party-stash) | 1.0.1 with Beaver’s System Interface 2.8.2 | A player must select an owned member of the party and have ownership of the stash. Beaver manages one party actor, currency conversion, weight and the log. The GM manages membership and shares in Beaver’s window. |

The GM can inspect linked stores with a selected character. The module checks active dependencies, game system compatibility and the required API before offering a provider. Disabling a provider preserves its links.

## Station options

**Allow deposits**, **Allow withdrawals**, **Allow currency transfers** and **Show native window shortcut** start on. Coins require the direction and currency permissions together. For a donation point, disable withdrawals and hide the shortcut. For a read-only display, turn off both directions. These settings affect the Quartermaster window. Other entry points, including native sheets, keep the permissions of their own modules.

Transfers require an active GM and permission to query users. The GM coordinates one transfer at a time for the shared store. The visitor runs the provider action. Direct changes from the original module can still occur during a transfer.

## Other features

Configure remote access on the Quartermaster world actor. Visitors can use the linked sources without visiting the station token.

- **Offer materials to Workbench and Enchanter** starts on for all compatible providers. For example, linking Beaver’s Party Stash makes it available to party members. The station must allow withdrawals. To retrieve materials at the destination, enable [Allow material withdrawals](workbench.md#storage-tabs) or [Withdraw one](enchanter.md#choose-the-services-at-each-station). An existing station keeps any saved choice.
- **Allow Scene Loot collection (GM)** starts off. Enable it to add linked stores as [collection destinations](scene-loot.md). Leave deposits enabled. To collect coins, enable currency transfers too. Use ordinary stacks and supported currencies. For mixed or interrupted transfers, check the source piles and storage before repeating the action.

Vaults and banks have a separate [Offer materials to Workbench and Enchanter](bankers.md#2-manage-customer-vaults) switch. It starts on and applies even when the Vault is linked here. The station’s ordinary deposit and withdrawal actions remain available.

When several quartermasters link the same inventory, one eligible link is sufficient for remote use. Each store appears once. Closing or disabling a station leaves the contents of every linked inventory intact.
