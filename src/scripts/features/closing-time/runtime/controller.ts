import type { CalendarProvider, ProviderDefinition, DependencyCheck, ProviderStatus, Change } from "../core/types.ts";
import { diagnose } from "../integrations/requirements.ts";
import { providerRegistry } from "../integrations/registry.ts";

/** Own the client’s single provider, its activation queue and the current generation. */
export class Controller {
  selected = "off";
  generation = 0;
  current: CalendarProvider | null = null;
  starting = false;
  #abort = new AbortController();
  #queue = Promise.resolve();
  #cleanup?: () => void;
  #failure?: DependencyCheck;
  #definitions: Record<string, ProviderDefinition>;
  #notify: (change: Change) => void;
  constructor(notify: (change: Change) => void, definitions: Record<string, ProviderDefinition> = providerRegistry) {
    this.#definitions = definitions;
    this.#notify = notify;
  }
  /** Cancel reads started under a previous selection. */
  get signal() {
    return this.#abort.signal;
  }
  /** Expose status predicates for every registered source without instantiating any. */
  catalog(): (ProviderStatus & { id: string; definition: ProviderDefinition })[] {
    return Object.entries(this.#definitions).map(([id, definition]) => ({ id, definition, ...this.status(id) }));
  }
  /** Build live status predicates for one provider ID. */
  status(id: string): ProviderStatus {
    const check = (): DependencyCheck => {
      if (!Object.hasOwn(this.#definitions, id)) return { ok: false, reason: "missing" };
      const result = diagnose(this.#definitions[id]);
      return result.ok && this.selected === id && this.#failure ? this.#failure : result;
    };
    return {
      diagnose: check,
      isActivable: () => check().ok,
      isEnabled: () => this.selected === id,
      isActive: () => this.current?.id === id && check().ok,
    };
  }
  /** Invalidate old work synchronously and serialize teardown, probing and subscription. */
  select(id: string) {
    const generation = ++this.generation;
    this.#abort.abort();
    this.#abort = new AbortController();
    const signal = this.signal;
    const old = this.current;
    this.current = null;
    this.selected = id;
    this.#failure = undefined;
    this.starting = id !== "off";
    const cleanup = this.#cleanup;
    this.#cleanup = undefined;
    try {
      cleanup?.();
    } catch {
      /* still dispose the instance */
    }
    this.#queue = this.#queue
      .then(async () => {
        let instance: CalendarProvider | undefined;
        let unsubscribe: (() => void) | undefined;
        try {
          await old?.dispose();
          const status = this.status(id);
          if (signal.aborted || id === "off") return;
          const diagnosis = status.diagnose();
          if (!diagnosis.ok) {
            if (diagnosis.reason === "not-ready" || diagnosis.reason === "api-unavailable") {
              const retry = () => {
                if (!signal.aborted) void this.select(id);
              };
              const hooks = this.#definitions[id].readyHooks ?? [];
              const listeners = hooks.map((name) => [name, Hooks.on(name, retry)] as const);
              this.#cleanup = () => {
                for (const [name, key] of listeners) Hooks.off(name, key);
              };
            }
            return;
          }
          instance = await this.#definitions[id].create(signal, status);
          if (signal.aborted) return;
          if (instance.id !== id) throw Error("Invalid provider");
          const probe = await instance.probe();
          if (signal.aborted) return;
          if (!probe.ok) {
            this.#failure = probe;
            return;
          }
          const snapshot = instance.snapshot();
          if (!snapshot.calendarKey || snapshot.provider !== id || !Number.isFinite(snapshot.instant))
            throw Error("Invalid calendar");
          unsubscribe = instance.subscribe((change) => {
            if (signal.aborted || generation !== this.generation) return;
            if (!status.isActivable() || change === "availability") void this.select(id);
            else this.#notify(change);
          });
          if (signal.aborted || !status.isActivable()) return;
          instance.snapshot();
          this.#cleanup = unsubscribe;
          this.current = instance;
          instance = undefined;
        } catch {
          if (!signal.aborted) this.#failure = { ok: false, reason: "probe-failed" };
        } finally {
          if (instance) {
            try {
              unsubscribe?.();
            } finally {
              await instance.dispose();
            }
          }
        }
      })
      .catch(() => {
        if (!signal.aborted) this.#failure = { ok: false, reason: "probe-failed" };
      })
      .then(() => {
        if (!signal.aborted) {
          this.starting = false;
          this.#notify("availability");
        }
      });
    return this.#queue;
  }
}
