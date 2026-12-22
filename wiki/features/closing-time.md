# Closing Time for GMs

Closing Time is off by default. It controls access to merchants, containers, bank accounts and auctions using one calendar for the world. You can apply different schedules to each service.

## Open a merchant from 09:00 to 18:00

1. Enable Item Piles, its system integration and QoL in a Foundry 14 test world. Leave all external calendar modules disabled.
2. In **Configure Settings → Item Piles QoL → Closing Time · Active calendar**, select **Native Foundry calendar** and save.
3. Right-click a merchant in Actors and choose **Closing Time**, or use the clock in its sheet header. The editor works with Transfers disabled. Check the displayed UUID. Linked tokens share the world actor. A synthetic actor can inherit the base schedule or save a local override.
4. Select **Enforce schedule**, **Closed** as the default and **Follow rules**. Add **Weekly shifts**, leave all days checked and enter 09:00 and 18:00. Add a second shift for a lunch break. The opening minute is included. Closing at 18:00 excludes 18:00 itself.
5. Check the preview and use **Simulate date and time** to compare 08:59, 09:00 and 18:00. Select **Save**. Simulation and **Cancel** leave the clock and schedule untouched. A stale revision requires reopening the editor.

The preview shows the draft as enabled, with all matching rules and the next change within the displayed period. A weekday shift belongs to its start day. A Friday 22:00–04:00 shift covers Saturday 03:59. An explicit Saturday closure can interrupt it at midnight.

## Exceptions and other services

Players see the current status on scheduled service cards and in **Actions** in **Request Trade QoL**. The reason distinguishes normal hours, date exceptions, public events and GM overrides. Only a public event label is shown. The next opening or closing is omitted when it falls beyond the verified calendar data or a manual closure takes precedence. [Player guide](closing-time-player.md)

- A bank can default to open with a closed **Specific date**. Its linked vaults follow the same restriction. Independent vaults keep their existing behavior.
- For a temporary auction house choose closed by default and add an open **Date range**. The end instant is excluded. Lot expiration, archive, payments and winnings retain their original semantics.
- A container can use a night shift or a public event. When its schedule opens, it retains its physical lock and lid state.
- Valid data is required even for a forced state. The order is GM override, date or range, event or series, category, weekly shift and default. Closure wins ties. Normal access, distance, visibility and ownership checks still apply.
- Check **Hide visible tokens while closed** only if you want the active GM to apply visibility updates. Existing hidden tokens stay hidden. A manual visibility change releases the automation until the end of that closure. Ambiguous markers require manual review.

## Calendar modules and recovery

Enable a supported module first, configure its active calendar, then select its entry in the world setting. For Fireblight Studios select **Simple Calendar Reborn**. The original Simple Calendar 2.4.18 failed in the V14 lab. Avoid loading both implementations of the shared global. For Calendaria, install 3DS Atlas and choose a calendar in Calendaria. Simple Timekeeping supplies the world calendar. Enable only one of Calendaria and Simple Timekeeping, since the tested versions both replace that calendar. When a module is still initializing, wait for its ready signal or use **Reconnect and refresh**. Native and Simple Timekeeping schedules use explicit dates for holidays.

The editor shows dependencies and connection status. An unavailable source suspends managed services without selecting a replacement. Reconnect after resolving a dependency. Changing a calendar or service family preserves old data. Review weekday keys, dates and events, reselect invalid entries and confirm the mapping. Matching titles never replace an ID. Only public, representable events are offered. Use a date exception for a single replica when the provider supplies no stable replica ID. See [integration limits](closing-time-integrations.md).

For a merchant with automatic Item Piles hours, either keep those hours and suspend the saved QoL schedule, or turn off the host automation before enabling QoL. The handoff control preserves saved rules for later use. Enter supported hours manually in Item Piles. A manually closed merchant remains closed. Closing Time does not refresh stock or change prices, currency, notifications or logs.

To suspend a single service clear **Enforce schedule** and save. To suspend everything choose **Off** in the world selector. This hides the editor and status labels and keeps the saved rules. Select a compatible calendar to resume. A GM must be connected to save shared changes. Review token visibility with the active GM after restoring a disconnected world.

[Player guide](closing-time-player.md) · [Integration and verification matrix](closing-time-integrations.md)
