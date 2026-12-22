import type { Decision, Snapshot } from "./types.ts";

/** Describe a change between consecutive resolved states at the sampled instant. */
export function transition(
  targetUuid: string,
  from: Decision | undefined,
  to: Decision,
  now: Snapshot,
  cause: string,
  revision: number,
) {
  if (
    !from ||
    from.status === to.status ||
    !["closed", "open"].includes(from.status) ||
    !["closed", "open"].includes(to.status)
  )
    return;
  return { targetUuid, from: from.status, to: to.status, boundaryInstant: now.instant, cause, revision };
}
