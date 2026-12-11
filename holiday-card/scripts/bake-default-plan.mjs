import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isCheck = process.argv.includes('--check');

const RUNTIME_METRIC_KEYS = [
  'starUv',
  'treeTrunkU',
  'treeTrimmedWidthPx',
  'treeTrimmedHeightPx',
  'fairyLights',
  'fairyLightsFull',
  'treeOrnaments',
  'treeHullKinds',
  'aspect',
  'alphaBboxNorm',
  'baseUNorm',
  'trunkContactU',
  'berryWidthPx',
  'berryHeightPx',
  'cardinalFrameWidthPx',
  'cardinalFrameHeightPx',
  'cardinalOffsetXInBerryPx',
  'cardinalOffsetYInBerryPx',
  'cardinalAlphaBboxNorm',
  'berryRootU',
  'berryRootVThree',
  'berryPerchU',
  'berryPerchVThree',
  'sizes',
];

function buildRuntimeMetrics(fullMetrics) {
  const out = {};
  for (const key of RUNTIME_METRIC_KEYS) {
    if (key in fullMetrics) {
      out[key] = fullMetrics[key];
    }
  }
  return out;
}

const server = await createServer({
  root: rootDir,
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const { DEFAULT_LAYOUT_REQUEST } = await server.ssrLoadModule('/src/scene/layout/types.ts');
  const { produceProceduralScenePlan } = await server.ssrLoadModule('/src/scene/layout/proceduralProducer.ts');
  const { ASSET_METRICS } = await server.ssrLoadModule('/src/scene/assetCatalog.ts');

  const plan = produceProceduralScenePlan(DEFAULT_LAYOUT_REQUEST, { skipValidation: true });
  plan.stats.generationMs = 0;
  delete plan._cachedExposureViolations;

  const planPath = path.join(rootDir, 'src/scene/layout/defaultPlan.json');
  const runtimeMetricsPath = path.join(rootDir, 'src/scene/runtimeMetrics.json');

  const planJson = `${JSON.stringify(plan)}\n`;
  const runtimeMetricsJson = `${JSON.stringify(buildRuntimeMetrics(ASSET_METRICS))}\n`;

  if (isCheck) {
    const existingPlan = fs.readFileSync(planPath, 'utf8');
    const existingMetrics = fs.readFileSync(runtimeMetricsPath, 'utf8');
    if (existingPlan !== planJson) {
      console.error('Mismatch: src/scene/layout/defaultPlan.json is out of date. Run npm run bake:default-plan.');
      process.exitCode = 1;
    }
    if (existingMetrics !== runtimeMetricsJson) {
      console.error('Mismatch: src/scene/runtimeMetrics.json is out of date. Run npm run bake:default-plan.');
      process.exitCode = 1;
    }
    if (!process.exitCode) {
      console.log(
        `Verified defaultPlan.json (${plan.sprites.length} sprites, ${planJson.length} B) and runtimeMetrics.json (${runtimeMetricsJson.length} B).`,
      );
    }
  } else {
    fs.writeFileSync(planPath, planJson, 'utf8');
    fs.writeFileSync(runtimeMetricsPath, runtimeMetricsJson, 'utf8');
    console.log(
      `Baked defaultPlan.json (${plan.sprites.length} sprites, ${planJson.length} B) and runtimeMetrics.json (${runtimeMetricsJson.length} B).`,
    );
  }
} finally {
  await server.close();
}
