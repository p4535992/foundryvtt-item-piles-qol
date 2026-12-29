import { now } from "../../common/service-board/data.js";

export function rewardProvider(id, isActivable, draw) {
  return {
    id,
    isActivable,
    describe({ actor, entry, board }) {
      const last = entry.claims.find((record) => record.actor === actor.uuid);
      const goal = board.entries.find((other) => other.id === entry.goal);
      if (entry.goal && (!goal || goal.progress < goal.target)) return { reason: "goal", goal: goal?.title };
      if (last) {
        if (!entry.hours) return { reason: "claimed" };
        const wait = last.time + entry.hours * 3600 - now();
        if (wait > 0) return { reason: "cooldown", hours: Math.ceil(wait / 3600) };
      }
      return { options: [{ item: "reward", max: 1 }] };
    },
    async execute({ actor, entry, id, valid }) {
      const source = await foundry.utils.fromUuid(entry.source);
      if (!source || !valid()) return false;
      const entries = await draw(source, entry.target);
      if (!entries.length || !valid()) return false;
      const added = await game.itempiles.API.addItems(actor, entries, {
        interactionId: id,
        removeExistingActorItems: false,
      });
      if (!added?.length) return false;
      if (added.reduce((n, d) => n + d.quantity, 0) !== entries.reduce((n, d) => n + d.quantity, 0))
        throw new Error("Unconfirmed reward");
      return true;
    },
  };
}
