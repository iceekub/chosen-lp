import defaultPlanRaw from './defaultPlan.json';
import {
  DEFAULT_LAYOUT_REQUEST,
  type ProduceScenePlanOptions,
  type SceneLayoutRequest,
  type ScenePlan,
} from './types';

export * from './types';

export function isDefaultLayoutRequest(req: SceneLayoutRequest): boolean {
  return (
    req.mode === DEFAULT_LAYOUT_REQUEST.mode &&
    req.seed === DEFAULT_LAYOUT_REQUEST.seed &&
    Math.abs(req.density - DEFAULT_LAYOUT_REQUEST.density) < 1e-6 &&
    Math.abs(req.trailBend - DEFAULT_LAYOUT_REQUEST.trailBend) < 1e-6 &&
    Math.abs(req.corridorWidth - DEFAULT_LAYOUT_REQUEST.corridorWidth) < 1e-6 &&
    req.opening === DEFAULT_LAYOUT_REQUEST.opening
  );
}

export function getDefaultBakedScenePlan(): ScenePlan {
  return structuredClone(defaultPlanRaw as unknown as ScenePlan);
}

export async function produceScenePlanAsync(
  request: SceneLayoutRequest,
  opts?: ProduceScenePlanOptions,
): Promise<ScenePlan> {
  if (import.meta.env.VITE_CARD_DIST && isDefaultLayoutRequest(request) && opts?.skipValidation !== false) {
    return getDefaultBakedScenePlan();
  }
  const mod = await import('./producers');
  return mod.produceScenePlanAsync(request, opts);
}
