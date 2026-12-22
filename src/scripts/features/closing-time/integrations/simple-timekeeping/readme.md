# Simple Timekeeping

| Contract     | Evidence                                                                                                                                                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity     | `simple-timekeeping` 3.1.0 by TheRipper93. Authorized local install, modules/simple-timekeeping/index.js, scripts/main.js and scripts/CalendarClass.js.                                                                            |
| Read         | Require the active manifest and matching CONFIG.time.worldCalendarClass at readiness. Use only game.time.worldTime, game.time.calendar and the public Foundry conversion methods.                                                  |
| Convert      | World seconds from relative year zero. Foundry zero-based month, day and weekday. Decompose year start to determine the effective leap year. Distinguish duplicate month ordinals by position. Use calendar-defined clock lengths. |
| Changes      | updateWorldTime. Remove the subscription with Hooks.off by ID. No calendar module code is imported.                                                                                                                                |
| Access       | Date and weekly rules. No verified public reader for notes or recurring events. Explicit exceptions remain available.                                                                                                              |
| Verification | Live Harptos GM preview, ten weekdays and eighteen month entries including intercalary entries. Live paired checks with a player on all four families and rewind. Simulated contract and listener counts.                          |
