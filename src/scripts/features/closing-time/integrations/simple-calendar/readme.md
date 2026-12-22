# Simple Calendar original

| Contract | Evidence                                                                                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity | `simple-calendar`, `modules/foundryvtt-simple-calendar/index.js` 2.4.18, verified through Foundry 12.                                                                                                                                                  |
| Read     | Original exposes SimpleCalendar.api. A shared global alone cannot identify the implementation. A concurrent Reborn manifest is a conflict.                                                                                                             |
| Limits   | In the isolated Foundry 14.371.0 GM session the original raised two initialization errors reading find. The adapter reports incompatible, or unverified for other versions. No production clock, event catalog or subscriptions.                       |
| Retest   | Verify clean startup for both roles, epoch, date indices, conversions, categories, recurrence, permissions and hook disposal on a compatible build before allowing activation. A synthetic contract exercises availability and teardown independently. |
