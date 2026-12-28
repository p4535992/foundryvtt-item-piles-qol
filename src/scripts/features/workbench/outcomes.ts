/** Only facts disclosed to this player by the provider for this attempt. */
export type CraftOutcome = {
  status:
    | "success"
    | "failure"
    | "partial"
    | "started"
    | "check"
    | "gm"
    | "cancelled"
    | "refused"
    | "unknown"
    | "noMatch";
  checks?: { success: number; fail: number; margin?: number }[];
  consumed?: { name: string; quantity: number }[];
  produced?: { name: string; quantity: number }[];
  discovered?: string;
  count?: number;
  materialsLost?: boolean;
};

/** Providers may return just a state when the module exposes no further details. */
export type CraftResponse = CraftOutcome | CraftOutcome["status"] | undefined;

/** A missing response cannot distinguish a failed check from a cancelled native prompt. */
export function outcomeOf(response: CraftResponse): CraftOutcome {
  return typeof response === "object" && response ? response : { status: response ?? "unknown" };
}
