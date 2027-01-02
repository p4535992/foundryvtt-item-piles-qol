/** Features shipped in this build. Each owns its settings and entry points. @module */
import { transfers } from "./transfers/index.js";
import { sheetProtection } from "./sheet-protection/index.js";
import { externalActorViewer } from "./external-actor-viewer/index.js";
import { itemStacking } from "./item-stacking/index.js";
import { sceneLoot } from "./scene-loot/index.js";
import { closingTime } from "./closing-time/index.ts";
export { closingTime };
import { bankers } from "./bankers/module.js";
import { auctioneer } from "./auctioneer/module.js";
import { workbench } from "./workbench/index.js";
import { enchanter } from "./enchanter/index.js";
import { quartermaster } from "./quartermaster/index.js";
import { composter } from "./composter/index.js";
import { appraiser } from "./appraiser/index.js";
import { identification } from "./identification/index.js";
import { merchantQoL } from "./merchant-qol/index.js";
import { containerQoL } from "./container-qol/index.js";
import { nativeViews } from "./pile-windows/native-controls.js";
import { pileBuilder } from "./pile-builder/index.js";
import { auditLog } from "./audit-log/index.js";
import { universalMerchant } from "./universal-merchant/index.js";
import { itemValuation } from "./item-valuation/settings.js";

/** @type {ReadonlyArray<{registerSettings?(): void, activate?(host: import("../integrations/index.ts").ItemPilesHost): void | Promise<void>}>} */
export const features = [
  transfers,
  sheetProtection,
  externalActorViewer,
  itemStacking,
  sceneLoot,
  closingTime,
  bankers,
  auctioneer,
  workbench,
  enchanter,
  quartermaster,
  appraiser,
  composter,
  identification,
  merchantQoL,
  containerQoL,
  nativeViews,
  pileBuilder,
  universalMerchant,
  itemValuation,
  auditLog,
];
