/**
 * Expose the client API and track its initialization.
 * @module
 */

import type { ModuleSettingsApplication } from "./applications/module-settings.ts";
import { getModuleVersion, MODULE_ID, MODULE_TITLE } from "./constants.ts";
import { initiateTransfer } from "./features/transfers/service.js";
import { sheetNavigation } from "./features/external-actor-viewer/navigation.js";
import { externalScene } from "./features/external-scene/index.js";
import { encounterBuilder } from "./features/encounter-builder/index.js";
import { openMobileSheet } from "./features/external-actor-viewer/index.js";
import { transitionService } from "./features/pile-windows/transition.js";
import { moduleSocket } from "./socket/module-socket.ts";

export type { ItemValuation, ValuationField } from "./features/item-valuation/index.js";

/** Expose module readiness, configuration and the query service. */
export class ModuleApi {
  #status: "initializing" | "ready" | "failed" = "initializing";
  #error: Error | null = null;
  #whenReady: Promise<this>;
  #resolveReady!: (api: this) => void;
  #rejectReady!: (error: Error) => void;
  #opening: Promise<ModuleSettingsApplication> | null = null;
  #openApplication;
  #socket;

  /** Create the lifecycle controller and its readiness promise. */
  constructor({ openApplication = openModuleSettings, socket = moduleSocket } = {}) {
    this.#openApplication = openApplication;
    this.#socket = socket;
    this.#whenReady = new Promise<this>((resolve, reject) => {
      this.#resolveReady = resolve;
      this.#rejectReady = reject;
    });
    // Startup reports failures even when no external consumer is waiting yet.
    void this.#whenReady.catch(() => {});
  }

  /** Preview separate price and weight proposals for a physical item. Only a GM can approve changes. */
  async estimateItem(item: Item, options?: { denomination?: string; weightUnit?: string }) {
    if (!this.ready || !game.user?.isGM) throw Error("Unavailable");
    const { estimateItem } = await import("./features/item-valuation/index.js");
    return estimateItem(item, options);
  }

  /**
   * Load the catalog for an editable world actor. The caller must be a GM with Universal Merchant enabled.
   *
   * Use `browse(query)` to search by name or alias, or `browse("")` to list all indexed items.
   * The `skipped` array lists packs that could not be indexed. Pass a result's UUID to `inspect(uuid)`
   * and await the item details before calling `quote(quantity)`. To grant or purchase the item,
   * call `give()` or, when available, `buy()` on the quote.
   */
  async getUniversalMerchant(actor: Actor) {
    if (!this.ready || game.user?.role !== 4 || game.actors?.get(actor.id) !== actor) throw Error("Unavailable");
    const { catalog } = await import("./features/universal-merchant/catalog.js");
    return catalog(actor);
  }

  /** Local client calls only. The actual Foundry user authorizes document operations. */
  async runExternalScene(action: "scene" | "move" | "dice" | "combat" | "npcSheet", selection: Record<string, unknown> = {}) {
    if (!this.ready || !game.user || !game.world) return { error: "session" };
    return externalScene({
      moduleId: MODULE_ID,
      world: game.world.id,
      user: game.user.id,
      role: game.user.role === 4 ? "gm" : "player",
      action,
      selection,
    });
  }

  /** Only a fully authenticated GM can list and place actors. */
  async runEncounterBuilder(action: "npcs" | "deploy", selection: Record<string, unknown> = {}) {
    if (!this.ready || game.user?.role !== 4 || !game.world) return { error: "session" };
    return encounterBuilder({
      moduleId: MODULE_ID,
      world: game.world.id,
      user: game.user.id,
      role: "gm",
      action,
      selection,
    });
  }

  /** Foundry package identifier. */
  get id() {
    return MODULE_ID;
  }

  /** Display title of the installed module. */
  get title() {
    return MODULE_TITLE;
  }

  /** Installed manifest version. */
  get version() {
    return getModuleVersion();
  }

  /** Whether initialization completed successfully. */
  get ready() {
    return this.#status === "ready";
  }

  /** Current lifecycle state. */
  get status() {
    return this.#status;
  }

  /** Startup error recorded when initialization failed. */
  get error() {
    return this.#error;
  }

  /** Wait for this API instance, or reject with its startup error. */
  get whenReady() {
    return this.#whenReady;
  }

  /** The shared native Foundry query service. */
  get socket() {
    return this.#socket;
  }

  /** Read serializable diagnostics for this client. */
  getStatus() {
    return {
      id: this.id,
      title: this.title,
      version: this.version,
      ready: this.ready,
      status: this.status,
      socketActive: this.#socket?.active ?? false,
      socketProvider: this.#socket?.active ? this.#socket.provider : null,
    };
  }

  /** Render the client settings window, sharing any pending render. */
  async open() {
    await this.#whenReady;
    this.#opening ??= Promise.resolve().then(this.#openApplication);
    const operation = this.#opening;
    try {
      return await operation;
    } finally {
      if (this.#opening === operation) this.#opening = null;
    }
  }

  /** Render the client settings window, sharing any pending render. */
  openSettings() {
    return this.open();
  }

  /** Open the registered character sheet with the viewer's touch layout. */
  async openMobileSheet(actor: Actor, options?: { preview?: boolean }): Promise<boolean> {
    await this.whenReady;
    return openMobileSheet(actor, options);
  }

  /** List the current native sheet's safe navigation controls for an authenticated preview. */
  getSheetNavigation(actor: Actor, item?: Item) {
    return this.ready ? sheetNavigation(actor, item) : [];
  }

  /** Offer an embedded item to a live actor using the same quantity and consent checks as a sheet drop. */
  async transferItem(item: Item, target: Actor): Promise<boolean> {
    await this.whenReady;
    return initiateTransfer(item, target);
  }

  /** Convert a bank or auction house. Legacy merchant and container calls point the GM to the window's View selector. */
  async convertService(kind: "banker" | "auctioneer" | "merchant" | "container", toQoL: boolean): Promise<boolean> {
    await this.whenReady;
    return transitionService(kind, toQoL);
  }

  /**
   * Resolve the readiness promise after initialization completes.
   * @internal
   */
  _markReady() {
    if (this.#status !== "initializing") return;
    this.#status = "ready";
    this.#resolveReady(this);
  }

  /**
   * Reject readiness and retain the startup failure.
   * @internal
   */
  _failInitialization(error: unknown) {
    if (this.#status !== "initializing") return;
    this.#error = error instanceof Error ? error : new Error(String(error));
    this.#status = "failed";
    this.#rejectReady(this.#error);
  }
}

let settingsApplication: ModuleSettingsApplication | undefined;

/** Create or reuse the module settings application. */
async function openModuleSettings() {
  if (!settingsApplication) {
    const { ModuleSettingsApplication } = await import("./applications/module-settings.ts");
    settingsApplication = new ModuleSettingsApplication();
  }
  await settingsApplication.render({ force: true });
  return settingsApplication;
}

/** Shared macro interface registered on the installed Foundry module. */
export const moduleApi = new ModuleApi();
/** Complete the shared API's startup. */
export const markModuleReady = () => moduleApi._markReady();
/** Record a failure in the shared API. */
export const failModuleInitialization = (error: unknown) => moduleApi._failInitialization(error);
