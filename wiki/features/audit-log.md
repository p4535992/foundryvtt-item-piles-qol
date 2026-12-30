# Character audit and station logs

To find out **what a character did**, open **Configure Settings → Item Piles QoL → QoL audit log → View and export** as a GM. To review **one service**, open its **QoL station log**. You can use either history independently.

## Station log

1. Open a QoL station as GM. Choose **QoL station log** in the window header menu or in that actor’s Item Piles configuration.
2. **Record activity at this station** is on by default for new and existing stations. Turn it off to stop recording at this station. Previously saved receipts and explicit off settings are preserved.
3. Choose **Refresh** to see new activity. Filter by user, character, date range, action, result or source. Type an item or action into the search field.
4. Save the filtered entries as **LOG**, **CSV** or **JSON**. **Clear station log** asks for confirmation and removes all local receipts, including ones hidden by filters.

Each station keeps its latest **200 receipts** on its actor. Once the log is full, each new receipt replaces the earliest one recorded. Export the log before it fills up if you need a longer history.

Receipts include the character, user, time, item or recipe, action, result and any reported quantity or value. Treat them as game data on the station. The GM controls the viewer, but the actor may be shared. Keep sensitive information out of public item and station names.

| Service       | Activity                                                |
| ------------- | ------------------------------------------------------- |
| Workbench     | Crafts, experiments, recipe deposits, links and unlinks |
| Enchanter     | Upgrade attempts handled through QoL                    |
| Quartermaster | Deposits and withdrawals, with the storage name         |
| Appraiser     | Appraisal requests and outcomes                         |
| Composter     | Recycling or discarding, quantity and quoted payout     |
| Merchant QoL  | Orders and offers                                       |
| Container QoL | Contributions and rewards                               |

### Existing Item Piles logs

As GM, click **Explore log** to search and export existing records in a read-only window. This viewer works even with character audit disabled. Players keep their usual Item Piles access.

| Where to open it                           | What you can review                                                                                                                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Merchant or Vault in **QoL** view          | Enable the actor’s native logging option first. View purchases, sales, stock adjustments, deposits, withdrawals and confiscations. The Vault’s identity setting also applies to downloads.                         |
| Banker QoL management window → header menu | Search all linked Vaults with logging enabled. Use **Vault** to select a single account. Vaults with identical names show their document UUIDs.                                                                    |
| Auctioneer QoL window → header menu        | Review the events behind the **Logs** tab, including listings, bids, buyouts, expiry and claims. When Simple Calendar controls the auction clock, the viewer uses its dates and hides the real-world date filters. |

Search checks every page. For example, `Mira [A]` matches rows containing both terms, including the brackets. Combine it with a date range and an action. **LOG**, **CSV** and **JSON** download all matching records. **Reset filters** restores the full list. Changes to the original records update an open viewer.

The original log remains on its source. Use Item Piles to manage its retention or clear it. The merchant and container management boards retain their recent job history.

The station switch and **Clear station log** only affect the extra QoL receipts. They do not change these existing histories or the character archive. An action performed entirely in a provider’s own window may produce only inventory changes in the character audit.

## Character audit

**Enable character audit** is on by default. The active GM maintains a private archive in Foundry Journals. No external service, server filesystem access or additional player permission to create world Journals is needed. The viewer reads the archive’s structured page flags. Use **View and export** to read the records.

The archive also records purchases and grants from Universal Merchant, vault openings paid by a character, bids and buyouts. An auction entry shows the full offer, including any previous bid credited toward it. When audit is off, station receipts can still be recorded while a GM is connected. Offline collection requires character audit.

The settings separately control Item Piles transactions, inventory changes, recognized currency balances, actions blocked by Lock Sheet, reported failures and GM activity. An inventory update and a transaction describe different aspects of the same operation. For example, recycling two ropes can generate a `COMPOST` receipt, an item quantity update and a wallet balance update. Use the receipt for the outcome and avoid adding those rows together. The user on a document update may be the GM who executed the request.

| Source            | Meaning                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| `GM_VERIFIED`     | A QoL service on the active GM processed the operation. Check **Result** for success or failure. |
| `GM_OBSERVED`     | The active GM saw a Foundry document event or a completed Item Piles operation.                  |
| `PLAYER_REPORTED` | A client reported the event. A later sync keeps this label.                                      |

Use **Refresh** to reload the viewer. Dates in the viewer use the browser’s local time. Downloads include all matching rows across pages with ISO timestamps in UTC. **Copy audit to the GM console** is off by default. When enabled the active GM’s browser prints one JSON record per line with the prefix `item-piles-qol|`. This does not write a server log file.

**Audit retention in days** defaults to 30 UTC calendar days, including today. The active GM removes expired archive pages during synchronization. Set it to 0 for unlimited history and export before reducing retention. Station receipts follow their own limit.

## When the GM is away

The active GM prepares one pending Journal per owned world character, including characters whose owners are offline. Each non-GM owner receives **Owner** on that Journal. A shared character uses one Journal and retains the acting user on each entry. A player with two characters has separate Journals. Changes to ownership are reconciled on the active GM.

A player can continue actions already permitted by Foundry and the module. Each pending event gets its own page. When a GM connects, QoL checks the event IDs, archives the reports and removes successfully archived pending pages. A retry reuses the event IDs. Owners can edit or remove pending pages before collection, so these reports are suitable for game history and troubleshooting rather than tamper-proof evidence.

If there is no writable Journal yet, the browser keeps a temporary copy scoped to the world and user. Reopen the same world with the same account and browser to send it once a GM or writable Journal is available. Clearing site data can lose those entries. Logging never authorizes a transaction requiring a GM.
