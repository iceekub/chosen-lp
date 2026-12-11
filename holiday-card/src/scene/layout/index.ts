import { produceManualScenePlan } from './manualProducer';
import { produceProceduralScenePlan, produceProceduralScenePlanAsync } from './proceduralProducer';
import type { ProduceScenePlanOptions, SceneLayoutRequest, ScenePlan } from './types';

export * from './types';
export { produceManualScenePlan } from './manualProducer';
export {
  produceProceduralScenePlan,
  produceProceduralScenePlanAsync,
  evalTrailX,
  mulberry32,
} from './proceduralProducer';

export function produceScenePlan(
  request: SceneLayoutRequest,
  opts?: ProduceScenePlanOptions,
): ScenePlan {
  if (request.mode === 'procedural') {
    return produceProceduralScenePlan(request, opts);
  }
  return produceManualScenePlan(request, opts);
}

export async function produceScenePlanAsync(
  request: SceneLayoutRequest,
  opts?: ProduceScenePlanOptions,
): Promise<ScenePlan> {
  if (request.mode === 'procedural') {
    return produceProceduralScenePlanAsync(request, opts);
  }
  return produceManualScenePlan(request, opts);
}
