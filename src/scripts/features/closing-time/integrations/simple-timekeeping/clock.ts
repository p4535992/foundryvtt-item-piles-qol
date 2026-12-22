import { nativeClock } from "../foundry-native/clock.ts";
/** Use the Simple Timekeeping world calendar through the Foundry clock interface. */
export function clock() {
  return nativeClock(game.time, game.world.id, "simple-timekeeping");
}
