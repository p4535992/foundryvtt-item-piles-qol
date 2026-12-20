import { getSetting } from "../../settings.ts";

/** Match Item Piles' edge-to-edge measurement in grid spaces, including large tokens. */
function withinPileRange(a, b, limit) {
  if (!limit) return true;
  const dx = Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w);
  const dy = Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h);
  return Math.floor(Math.hypot(dx, dy) / canvas.grid.size) + 1 <= limit;
}

/** Evaluate sight using the selected actor's own vision sources, even when the user owns several actors. */
function sees(source, config) {
  const vision = source.vision;
  if (!vision?.active || vision.isBlinded) return false;
  return Object.entries(source.document.detectionModes).some(([id, mode]) => {
    const detection = CONFIG.Canvas.detectionModes[id];
    return detection && !detection.constructor.getDetectionFilter() && detection.testVisibility(vision, mode, config);
  });
}

/** Take one snapshot of the chosen actor's scene tokens for a directory render or a click. */
export function sceneAccess(actorUuid) {
  const gm = game.user.isGM;
  const places = globalThis.canvas?.ready ? canvas.tokens.placeables : [];
  const sources = gm ? [] : places.filter((t) => t.actor?.isOwner && t.actor.uuid === actorUuid && !t.document.hidden);
  const mode = getSetting("sceneInteractionRange");
  const arms = mode === "arms-reach" && game.modules.get("arms-reach");
  const api = arms?.active && arms.api;
  return (token, onClick = false, opening = false) => {
    if (
      !globalThis.canvas?.ready ||
      !token?.actor ||
      token.document.parent !== globalThis.canvas?.scene ||
      !game.itempiles.API.isValidItemPile(token.document)
    )
      return null;
    if (gm) return { reachable: true };
    if (!token.visible || token.document.hidden || token.document.isSecret || token.detectionFilter) return null;
    let candidates = sources;
    if (canvas.visibility.tokenVision) {
      const points = token.document.getVisibilityTestPoints();
      const config = canvas.visibility._createVisibilityTestConfig(points, { tolerance: 0, object: token });
      candidates = sources.filter((s) => sees(s, config));
      if (!candidates.length) return null;
    }
    if (mode === "off" && !opening) return { reachable: true };
    const limit = game.itempiles.API.getActorFlagData(token.document).distance;
    if (mode === "off" && !limit) return { reachable: true };
    const reachable = candidates.some((s) => {
      if (!withinPileRange(s, token, limit)) return false;
      if (typeof api?.canReachToken === "function") return api.canReachToken(s, token);
      if (onClick && typeof api?.isReachable === "function") return api.isReachable(s, token);
      return true;
    });
    return { reachable };
  };
}
