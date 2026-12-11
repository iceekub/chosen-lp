import * as THREE from 'three';
import {
  BG_MIST_Z_CEILING,
  WORLD,
  bgMistZToRenderOrder,
  getAlphaBboxNorm,
  getAssetLayerRole,
  getAssetTexelTier,
  getEffectiveEdgeConstraints,
  getSpriteBaseWorldSpanX,
  getTrunkContactU,
  hasSprite,
  isSnowdriftKey,
  spriteAspect,
  worldZToRenderOrder,
} from '../assetCatalog';
import {
  AUDIT_VIEWPORTS,
  buildTrajectoryCameras,
  smoothstep,
  solveCameraRig,
  type TrajectoryKeyframe,
} from '../framing';
import {
  areCutEdgesBorderFlush,
  hasDisconnectedCanopyTwigs,
  hasEdgeSliver,
  isCandidateCutEdgeFlushOrCovered,
  maxProjectedTexelRatioForSprite,
  projectSpriteBox,
  runAllPlanValidators,
  sampleTrailAtZ,
  validateCutEdgesWithOcclusion,
  yieldToMain,
  type ViewportTrajectorySet,
} from '../validators';
import { buildSharedMistVeils } from './manualProducer';
import type {
  CameraRigSpec,
  CardinalRigSpec,
  EdgeExposureViolation,
  ProduceScenePlanOptions,
  SceneLayoutRequest,
  ScenePlan,
  SpriteInstanceSpec,
  TrailSample,
} from './types';

interface SpeciesSpec {
  key: string;
  genus:
    | 'spruce'
    | 'pine'
    | 'birch'
    | 'bare'
    | 'shrub'
    | 'sedge'
    | 'bramble'
    | 'berries'
    | 'rock'
    | 'grove'
    | 'canopy';
  minH: number;
  maxH: number;
  weight: number;
  ySink: number;
  shadowWidthScale: number;
  shadowStrength: number;
  topFlush?: boolean;
  noWind?: boolean;
  anchorSide?: 'left' | 'right' | 'either';
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function groundedYSink(key: string, height: number, minSink = -0.06): number {
  const [, v0] = getAlphaBboxNorm(key);
  return Math.min(minSink, -(v0 * height + 0.04));
}

/**
 * Parametric winding S-bend snow trail spine x = evalTrailX(z, trailBend) calibrated to match
 * manual mode's intimate wooded curvature (peaking near x ≈ -2.2m in the woods, gliding cleanly
 * through x ≈ 0 at the clearing threshold, and sweeping past the left flank of the hero tree
 * at x ≈ -1.06m with zero intersection).
 */
export function evalTrailX(
  z: number,
  trailBend: number,
  opening: 'keyhole' | 'obscured' = 'keyhole',
): number {
  const bend = THREE.MathUtils.clamp(trailBend, 0.35, 1.65);
  const tClear = smoothstep(-2.4, -12.2, z);
  const baseX = THREE.MathUtils.lerp(-1.82 * bend, 0.04, tClear);
  // Obscured mode curves slightly deeper around the inner right wooded bend so dense spruces/pines
  // hide 100% of the hero tree + Star at 0% on BOTH desktop & mobile without ever touching the trail!
  const apexDepth = opening === 'obscured' ? -1.02 : -0.42;
  const woodsApex = Math.exp(-Math.pow((z + 3.6) / 3.9, 2)) * (apexDepth * bend);
  const besideTreeArc = smoothstep(-11.2, -24.5, z) * -1.26;
  const gentleClearingS =
    Math.sin(smoothstep(-10.5, -26.0, z) * Math.PI) * (0.26 * Math.min(1.15, bend));
  return baseX + woodsApex + besideTreeArc + gentleClearingS;
}

function buildProceduralCameraRigSpec(
  trailBend: number,
  heroZ: number,
  opening: 'keyhole' | 'obscured' = 'keyhole',
): CameraRigSpec {
  const zKnots = [4.65, 2.05, -0.55, -3.15, -5.75, -8.35, -10.85];

  // Camera closely follows the curving snow trail spline on BOTH desktop and mobile (<= 0.45m offset!).
  // Desktop & mobile share the EXACT same start XZ on the trail so world-anchored obscured curtains
  // block 100% of the hero tree + Star identically on 1440x900 AND 390x844!
  const desktopPosKnots: [number, number, number][] = zKnots.map((z, idx) => {
    const u = idx / (zKnots.length - 1);
    const tx = evalTrailX(z, trailBend, opening);
    const endBlend = smoothstep(0.75, 1.0, u);
    const x = THREE.MathUtils.lerp(tx, Math.min(0.18, tx + 0.28), endBlend);
    const y = THREE.MathUtils.lerp(1.50, 1.57, u);
    return [x, y, z];
  });

  const mobilePosKnots: [number, number, number][] = zKnots.map((z, idx) => {
    const u = idx / (zKnots.length - 1);
    const tx = evalTrailX(z, trailBend, opening);
    const endBlend = smoothstep(0.60, 1.0, u);
    const x = THREE.MathUtils.lerp(tx, Math.min(0.28, tx + 0.36), endBlend);
    const y = THREE.MathUtils.lerp(1.54, 1.68, u);
    return [x, y, z];
  });

  // Gentle tangent look-ahead with billboard-safe constrained yaw (<= 7.5° across all 4 viewports!)
  const startTx = evalTrailX(4.65, trailBend, opening);
  const desktopLookKnots: [number, number, number][] = [
    [startTx + 1.32, 1.92, -16.5],
    [evalTrailX(0.0, trailBend, opening) + 1.65, 2.00, -18.2],
    [evalTrailX(-4.5, trailBend, opening) + 1.85, 2.08, -20.2],
    [0.44, 2.18, -22.0],
    [0.64, 2.26, heroZ],
  ];

  // Mobile portrait aims cleanly along the trail keyhole toward the hero Christmas tree while
  // staying strictly within <= 7.5° billboard-safe yaw!
  const mobileLookKnots: [number, number, number][] = [
    [startTx + 2.55, 2.34, -16.5],
    [evalTrailX(-0.5, trailBend, opening) + 2.35, 2.54, -18.2],
    [0.48, 2.80, -20.2],
    [1.12, 3.06, -22.0],
    [1.46, 3.22, heroZ],
  ];

  return {
    desktopPosKnots,
    mobilePosKnots,
    desktopLookKnots,
    mobileLookKnots,
    narrowLookOffsetX: 0.0,
    walkCurveMode: 'procedural',
  };
}

function buildSpeciesPools() {
  const filterAvail = (specs: SpeciesSpec[]) => specs.filter((s) => hasSprite(s.key));

  const tierASpruces = filterAvail([
    { key: 'spruce-conical-snowbase', genus: 'spruce', minH: 4.1, maxH: 5.0, weight: 1.9, ySink: -0.06, shadowWidthScale: 0.94, shadowStrength: 0.62 },
    { key: 'spruce-dense-snowbase', genus: 'spruce', minH: 3.9, maxH: 4.8, weight: 1.85, ySink: -0.06, shadowWidthScale: 0.96, shadowStrength: 0.62 },
    { key: 'spruce-wild-snowbase', genus: 'spruce', minH: 3.9, maxH: 4.8, weight: 1.75, ySink: -0.06, shadowWidthScale: 0.94, shadowStrength: 0.64 },
    { key: 'pine-brown-tall-snowbase', genus: 'pine', minH: 4.8, maxH: 5.7, weight: 1.55, ySink: -0.06, shadowWidthScale: 0.86, shadowStrength: 0.62 },
    { key: 'pine-sapling-slender-snowbase', genus: 'pine', minH: 2.6, maxH: 3.5, weight: 0.95, ySink: -0.05, shadowWidthScale: 0.78, shadowStrength: 0.56 },
  ]).filter((s) => getAssetTexelTier(s.key) === 'A');

  const tierABirchesUncut = filterAvail([
    { key: 'birch-crooked-frosted-snowbase', genus: 'birch', minH: 4.4, maxH: 5.3, weight: 1.75, ySink: -0.06, shadowWidthScale: 0.84, shadowStrength: 0.60 },
    { key: 'deciduous-spreading-forks-snowbase', genus: 'bare', minH: 4.3, maxH: 5.2, weight: 1.55, ySink: -0.06, shadowWidthScale: 0.82, shadowStrength: 0.58 },
    { key: 'alder-winter-buds-snowbase', genus: 'bare', minH: 4.2, maxH: 5.0, weight: 1.45, ySink: -0.06, shadowWidthScale: 0.80, shadowStrength: 0.58 },
    { key: 'birch-triple-slender-snowbase', genus: 'birch', minH: 4.6, maxH: 5.4, weight: 1.25, ySink: -0.06, shadowWidthScale: 0.80, shadowStrength: 0.58 },
  ]).filter((s) => getAssetTexelTier(s.key) === 'A');

  const tierAPortalTrunks = filterAvail([
    { key: 'birch-portal-heavy-snowbase', genus: 'birch', minH: 4.4, maxH: 5.1, weight: 1.6, ySink: -0.08, shadowWidthScale: 0.84, shadowStrength: 0.64, topFlush: true },
    { key: 'birch-trio-snowbase', genus: 'birch', minH: 4.7, maxH: 5.4, weight: 1.6, ySink: -0.08, shadowWidthScale: 0.86, shadowStrength: 0.62, topFlush: true },
    { key: 'birch-lean-pair-snowbase', genus: 'birch', minH: 5.0, maxH: 5.8, weight: 1.5, ySink: -0.08, shadowWidthScale: 0.84, shadowStrength: 0.60, topFlush: true },
    { key: 'birch-weeping-tall-snowbase', genus: 'birch', minH: 4.8, maxH: 5.6, weight: 1.45, ySink: -0.08, shadowWidthScale: 0.86, shadowStrength: 0.60, topFlush: true },
  ]).filter((s) => getAssetTexelTier(s.key) === 'A');

  const tierBSpruces = filterAvail([
    { key: 'spruce-sage-tall-snowbase', genus: 'spruce', minH: 3.9, maxH: 4.9, weight: 1.25, ySink: -0.06, shadowWidthScale: 0.90, shadowStrength: 0.58 },
  ]).filter((s) => ['A', 'B'].includes(getAssetTexelTier(s.key)));

  const tierCOuterFlank = filterAvail([
    { key: 'spruce-full-skirt-a-barebase', genus: 'spruce', minH: 4.0, maxH: 5.0, weight: 1.25, ySink: -0.06, shadowWidthScale: 0.90, shadowStrength: 0.54 },
    { key: 'spruce-full-skirt-b-barebase', genus: 'spruce', minH: 3.9, maxH: 4.9, weight: 1.25, ySink: -0.06, shadowWidthScale: 0.90, shadowStrength: 0.54 },
    { key: 'spruce-full-skirt-c-barebase', genus: 'spruce', minH: 4.0, maxH: 5.1, weight: 1.25, ySink: -0.06, shadowWidthScale: 0.90, shadowStrength: 0.54 },
    { key: 'pine-frosted-slender-a-snowbase', genus: 'pine', minH: 4.2, maxH: 5.2, weight: 0.95, ySink: -0.06, shadowWidthScale: 0.78, shadowStrength: 0.48 },
    { key: 'pine-frosted-slender-b-snowbase', genus: 'pine', minH: 4.1, maxH: 5.1, weight: 0.90, ySink: -0.06, shadowWidthScale: 0.78, shadowStrength: 0.46 },
  ]).filter((s) => ['A', 'B', 'C'].includes(getAssetTexelTier(s.key)));

  const band0 = filterAvail([
    { key: 'shrub-juniper-mound-a', genus: 'shrub', minH: 0.48, maxH: 0.68, weight: 1.65, ySink: -0.04, shadowWidthScale: 1.08, shadowStrength: 0.60 },
    { key: 'shrub-juniper-mound-b', genus: 'shrub', minH: 0.46, maxH: 0.66, weight: 1.65, ySink: -0.04, shadowWidthScale: 1.08, shadowStrength: 0.60 },
    { key: 'shrub-dwarf-pine-a', genus: 'pine', minH: 0.70, maxH: 0.96, weight: 1.45, ySink: -0.05, shadowWidthScale: 1.08, shadowStrength: 0.60 },
    { key: 'shrub-dwarf-pine-b', genus: 'pine', minH: 0.68, maxH: 0.92, weight: 1.35, ySink: -0.05, shadowWidthScale: 1.08, shadowStrength: 0.58 },
    { key: 'shrub-holly-berries-a', genus: 'berries', minH: 0.58, maxH: 0.82, weight: 1.50, ySink: -0.04, shadowWidthScale: 1.08, shadowStrength: 0.60 },
    { key: 'shrub-holly-berries-b', genus: 'berries', minH: 0.56, maxH: 0.80, weight: 1.50, ySink: -0.04, shadowWidthScale: 1.08, shadowStrength: 0.60 },
    { key: 'sedge-golden-wide-a', genus: 'sedge', minH: 0.64, maxH: 0.92, weight: 1.25, ySink: -0.06, shadowWidthScale: 1.06, shadowStrength: 0.54 },
    { key: 'sedge-golden-wide-b', genus: 'sedge', minH: 0.66, maxH: 0.94, weight: 1.25, ySink: -0.06, shadowWidthScale: 1.06, shadowStrength: 0.54 },
    { key: 'rocks-mossy-snow-a', genus: 'rock', minH: 0.52, maxH: 0.72, weight: 0.90, ySink: -0.05, shadowWidthScale: 1.10, shadowStrength: 0.62, noWind: true },
    { key: 'rocks-mossy-snow-b', genus: 'rock', minH: 0.50, maxH: 0.70, weight: 0.90, ySink: -0.05, shadowWidthScale: 1.10, shadowStrength: 0.62, noWind: true },
    { key: 'bramble-thicket-wide-a', genus: 'bramble', minH: 0.64, maxH: 0.90, weight: 1.15, ySink: -0.06, shadowWidthScale: 1.08, shadowStrength: 0.56 },
    { key: 'bramble-thicket-wide-b', genus: 'bramble', minH: 0.62, maxH: 0.86, weight: 1.10, ySink: -0.06, shadowWidthScale: 1.08, shadowStrength: 0.54 },
    { key: 'shrub-evergreen-berries', genus: 'shrub', minH: 0.74, maxH: 1.04, weight: 1.00, ySink: -0.05, shadowWidthScale: 1.08, shadowStrength: 0.58 },
  ]);

  const band3GrovesNear = filterAvail([
    { key: 'grove-sage-spruces', genus: 'grove', minH: 5.0, maxH: 6.4, weight: 1.9, ySink: -0.08, shadowWidthScale: 0.88, shadowStrength: 0.34 },
    { key: 'grove-blue-spruces', genus: 'grove', minH: 5.0, maxH: 6.5, weight: 1.85, ySink: -0.08, shadowWidthScale: 0.88, shadowStrength: 0.34 },
  ]);

  const band3GrovesFar = filterAvail([
    { key: 'grove-misty-mixed-a', genus: 'grove', minH: 4.6, maxH: 6.0, weight: 1.6, ySink: -0.08, shadowWidthScale: 0.88, shadowStrength: 0.28 },
    { key: 'grove-misty-mixed-b', genus: 'grove', minH: 4.6, maxH: 6.0, weight: 1.6, ySink: -0.08, shadowWidthScale: 0.88, shadowStrength: 0.28 },
  ]);

  const rootTufts = filterAvail([
    { key: 'shrub-juniper-mound-a', genus: 'shrub', minH: 0.44, maxH: 0.62, weight: 1.50, ySink: -0.04, shadowWidthScale: 1.08, shadowStrength: 0.56 },
    { key: 'shrub-juniper-mound-b', genus: 'shrub', minH: 0.44, maxH: 0.62, weight: 1.50, ySink: -0.04, shadowWidthScale: 1.08, shadowStrength: 0.56 },
    { key: 'sedge-golden-wide-a', genus: 'sedge', minH: 0.54, maxH: 0.80, weight: 1.30, ySink: -0.06, shadowWidthScale: 1.04, shadowStrength: 0.52 },
    { key: 'shrub-holly-berries-a', genus: 'berries', minH: 0.50, maxH: 0.72, weight: 1.20, ySink: -0.04, shadowWidthScale: 1.06, shadowStrength: 0.56 },
    { key: 'sedge-meadow-tuft-a', genus: 'sedge', minH: 0.56, maxH: 0.82, weight: 1.00, ySink: -0.06, shadowWidthScale: 1.02, shadowStrength: 0.50 },
    { key: 'sedge-meadow-tuft-b', genus: 'sedge', minH: 0.58, maxH: 0.84, weight: 1.00, ySink: -0.06, shadowWidthScale: 1.02, shadowStrength: 0.50 },
  ]);

  return {
    tierASpruces,
    tierABirchesUncut,
    tierAPortalTrunks,
    tierBSpruces,
    tierCOuterFlank,
    band0,
    band3GrovesNear,
    band3GrovesFar,
    rootTufts,
  };
}

function samplePoissonDomain(
  rng: () => number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  radiusFn: (x: number, z: number) => number,
  acceptFn: (x: number, z: number) => boolean,
  maxPoints: number,
  seedAttempts = 96,
  kCandidates = 28,
): Array<{ x: number; z: number; r: number }> {
  const pts: Array<{ x: number; z: number; r: number }> = [];
  const active: number[] = [];

  const isFarEnough = (x: number, z: number, rNew: number): boolean => {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const minD = Math.min(rNew, p.r) * 0.92 + Math.max(rNew, p.r) * 0.08;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  };

  const trySeed = (): boolean => {
    for (let a = 0; a < seedAttempts; a++) {
      const x = bounds.minX + rng() * (bounds.maxX - bounds.minX);
      const z = bounds.minZ + rng() * (bounds.maxZ - bounds.minZ);
      if (!acceptFn(x, z)) continue;
      const r = radiusFn(x, z);
      if (isFarEnough(x, z, r)) {
        const idx = pts.length;
        pts.push({ x, z, r });
        active.push(idx);
        return true;
      }
    }
    return false;
  };

  for (let s = 0; s < 16 && pts.length < maxPoints; s++) trySeed();

  while (active.length > 0 && pts.length < maxPoints) {
    const aIdx = Math.floor(rng() * active.length);
    const parent = pts[active[aIdx]];
    let placed = false;

    for (let c = 0; c < kCandidates; c++) {
      const angle = rng() * Math.PI * 2;
      const dist = parent.r * (1.02 + rng() * 0.98);
      const nx = parent.x + Math.cos(angle) * dist;
      const nz = parent.z + Math.sin(angle) * dist;
      if (nx < bounds.minX || nx > bounds.maxX || nz < bounds.minZ || nz > bounds.maxZ) continue;
      if (!acceptFn(nx, nz)) continue;
      const nr = radiusFn(nx, nz);
      if (isFarEnough(nx, nz, nr)) {
        const idx = pts.length;
        pts.push({ x: nx, z: nz, r: nr });
        active.push(idx);
        placed = true;
        break;
      }
    }

    if (!placed) {
      active.splice(aIdx, 1);
      if (active.length === 0 && pts.length < maxPoints) trySeed();
    }
  }
  return pts;
}

function pickWeightedSpecies(
  rng: () => number,
  pool: SpeciesSpec[],
  neighbors: Array<{ x: number; z: number; key: string; genus: string }>,
  x: number,
  z: number,
  avoidDist = 4.0,
  rockMinDist = 3.2,
): SpeciesSpec | null {
  if (pool.length === 0) return null;
  const nearKeys = new Set<string>();
  const genusCounts = new Map<string, number>();
  let nearRock = false;

  for (const n of neighbors) {
    const d = Math.hypot(x - n.x, z - n.z);
    if (n.genus === 'rock' && d < rockMinDist) nearRock = true;
    if (d < avoidDist) {
      nearKeys.add(n.key);
      genusCounts.set(n.genus, (genusCounts.get(n.genus) ?? 0) + 1);
    }
  }

  const filtered = pool.filter((s) => {
    if (nearKeys.has(s.key)) return false;
    if (s.genus === 'rock' && nearRock) return false;
    return true;
  });
  const candidates = filtered.length > 0 ? filtered : pool.filter((s) => !(s.genus === 'rock' && nearRock));
  const finalPool = candidates.length > 0 ? candidates : pool;

  let totalW = 0;
  const weights = finalPool.map((s) => {
    const gc = genusCounts.get(s.genus) ?? 0;
    const penalty = gc >= 2 ? 0.30 : gc === 1 ? 0.68 : 1.0;
    const w = s.weight * penalty;
    totalW += w;
    return w;
  });

  let pick = rng() * totalW;
  for (let i = 0; i < finalPool.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return finalPool[i];
  }
  return finalPool[finalPool.length - 1];
}

/**
 * Node 2 — Procedural Layout Producer (?mode=procedural):
 *  - 100% WORLD-ANCHORED Forest: every tree, portal trunk, canopy bough, groundcover shrub, and
 *    distant grove stays at fixed 3D world coordinates across ALL window widths (zero sliding!).
 *    ONLY the foreground cardinal + immediate shrub-winterberry-perch hedgerow skirt gently tucks on narrow/mobile.
 *  - Cozy trail corridor width matching manual mode (`dTrail ≈ 1.75..2.25m`), with exact `baseUNorm`
 *    trail-spline clearance so ZERO trunks or shrubs ever intersect the snow ruts.
 *  - Camera closely follows the snow trail spline (`<= 0.45m`) with constrained billboard-safe yaw (`<= 7.5°`).
 *  - Two Opening Modes:
 *      - ?opening=keyhole (default): intimate bilateral birch & snowy-pine keyhole framing the distant tree
 *      - ?opening=obscured: world-anchored inner-bend spruce/pine curtain hiding 100% of hero tree + Star
 *        on BOTH desktop 1440x900 AND mobile 390x844 until rounding the curve!
 */
function buildProceduralScenePlanCore(request: SceneLayoutRequest) {
  const t0 = performance.now();
  const seed = Math.max(1, Math.round(request.seed));
  const density = THREE.MathUtils.clamp(request.density, 0.5, 1.6);
  const trailBend = THREE.MathUtils.clamp(request.trailBend, 0.35, 1.65);
  const corridorWidth = THREE.MathUtils.clamp(request.corridorWidth ?? 0.65, 0.55, 1.50);
  const opening = request.opening === 'obscured' ? 'obscured' : 'keyhole';
  const rng = mulberry32(seed + (opening === 'obscured' ? 7919 : 0));
  const pools = buildSpeciesPools();

  const heroZ = -23.4;
  const trailAtZ = (z: number) => evalTrailX(z, trailBend, opening);
  const cameraRigSpec = buildProceduralCameraRigSpec(trailBend, heroZ, opening);

  const keyBeats = [0.0, 0.35, 0.50, 0.65, 1.0];
  const denseBeats = Array.from({ length: 21 }, (_, idx) => Number((idx * 0.05).toFixed(2)));

  const desktopRig = solveCameraRig(cameraRigSpec, AUDIT_VIEWPORTS[0].aspect);
  const narrow1024Rig = solveCameraRig(cameraRigSpec, AUDIT_VIEWPORTS[1].aspect);
  const narrow900Rig = solveCameraRig(cameraRigSpec, AUDIT_VIEWPORTS[2].aspect);
  const mobileRig = solveCameraRig(cameraRigSpec, AUDIT_VIEWPORTS[3].aspect);

  const desktopKfs = buildTrajectoryCameras(desktopRig, keyBeats);
  const desktopDenseKfs = buildTrajectoryCameras(desktopRig, denseBeats);
  const narrow1024DenseKfs = buildTrajectoryCameras(narrow1024Rig, denseBeats);
  const narrowDenseKfs = buildTrajectoryCameras(narrow900Rig, denseBeats);
  const mobileDenseKfs = buildTrajectoryCameras(mobileRig, denseBeats);

  const allViewportTrajectories: ViewportTrajectorySet[] = [
    { viewport: AUDIT_VIEWPORTS[0], rig: desktopRig, keyframes: desktopDenseKfs },
    { viewport: AUDIT_VIEWPORTS[1], rig: narrow1024Rig, keyframes: narrow1024DenseKfs },
    { viewport: AUDIT_VIEWPORTS[2], rig: narrow900Rig, keyframes: narrowDenseKfs },
    { viewport: AUDIT_VIEWPORTS[3], rig: mobileRig, keyframes: mobileDenseKfs },
  ];

  const camSamplesDesktop: Array<{ x: number; z: number }> = [];
  const camSamplesMobile: Array<{ x: number; z: number }> = [];
  for (let i = 0; i <= 72; i++) {
    const u = i / 72;
    const dp = desktopRig.posCurve.getPoint(u);
    const mp = mobileRig.posCurve.getPoint(u);
    camSamplesDesktop.push({ x: dp.x, z: dp.z });
    camSamplesMobile.push({ x: mp.x, z: mp.z });
  }
  const camStartPt = desktopRig.posCurve.getPoint(0);

  // 1. Continuous Parametric Snow Trail Ribbon Samples (z = +7.4m -> -27.2m)
  const trailSamples: TrailSample[] = [];
  const zTrailStart = 7.4;
  const zTrailEnd = -27.2;
  const ribbonSteps = 140;
  let arcLen = 0;
  let prevX = trailAtZ(zTrailStart);
  let prevZ = zTrailStart;
  for (let i = 0; i <= ribbonSteps; i++) {
    const f = i / ribbonSteps;
    const z = THREE.MathUtils.lerp(zTrailStart, zTrailEnd, f);
    const x = trailAtZ(z);
    if (i > 0) arcLen += Math.hypot(x - prevX, z - prevZ);
    const clearingOpen = smoothstep(-7.5, -14.5, z);
    const valleyTaper = 1.0 - 0.52 * smoothstep(-21.0, -27.2, z);
    const halfWidth = THREE.MathUtils.lerp(1.18, 1.08, clearingOpen) * valleyTaper;
    trailSamples.push({ x, z, halfWidth, arcLen });
    prevX = x;
    prevZ = z;
  }

  /** Checks whether a sprite's exact ground-level painted base [baseX0, baseX1] clears the snow trail! */
  const clearsTrailFootprint = (
    x: number,
    z: number,
    width: number,
    key: string,
    flipX: boolean,
    isTreeLike: boolean,
    extraMargin = 0.06,
  ): boolean => {
    const ts = sampleTrailAtZ(trailSamples, z);
    if (!ts) return true;
    const [bx0, bx1] = getSpriteBaseWorldSpanX(x, width, key, flipX);
    const clearHalfW = ts.halfWidth * (isTreeLike ? 0.72 : 0.58) + extraMargin;
    return bx1 <= ts.x - clearHalfW || bx0 >= ts.x + clearHalfW;
  };

  /** Shifts a candidate X outward just enough so its exact ground-level base clears the snow trail. */
  const pushOutsideTrail = (
    x: number,
    z: number,
    width: number,
    key: string,
    flipX: boolean,
    isTreeLike: boolean,
    preferredSide: 'left' | 'right',
    extraMargin = 0.08,
  ): number => {
    const ts = sampleTrailAtZ(trailSamples, z);
    if (!ts) return x;
    const [bx0, bx1] = getSpriteBaseWorldSpanX(x, width, key, flipX);
    const clearHalfW = ts.halfWidth * (isTreeLike ? 0.72 : 0.58) + extraMargin;
    if (preferredSide === 'left') {
      const maxAllowedRight = ts.x - clearHalfW;
      return bx1 > maxAllowedRight ? x - (bx1 - maxAllowedRight) : x;
    }
    const minAllowedLeft = ts.x + clearHalfW;
    return bx0 < minAllowedLeft ? x + (minAllowedLeft - bx0) : x;
  };

  /** Builds a soft watercolor cool periwinkle (#ADBCD6 + #A2B3D0 trunk-collar) snow contact shadow. */
  const makeTrunkShadow = (w: number, widthScale: number, strength: number, depthCap = 2.4) => ({
    offsetZ: 0.10,
    width: Math.max(1.95, w * Math.max(0.84, widthScale)),
    depth: Math.max(1.38, Math.min(depthCap, w * 0.58)),
    strength: Math.min(0.60, Math.max(0.54, strength)),
    colorHex: 0xadbcd6,
    renderOrder: 3.5,
    collarWidth: Math.max(1.15, w * 0.36),
    collarDepth: 0.92,
    collarStrength: 0.50,
  });

  const makeGroundcoverShadow = (w: number, widthScale: number, strength: number) => ({
    offsetZ: 0.10,
    width: Math.max(1.30, w * Math.max(1.06, widthScale)),
    depth: Math.max(1.10, Math.min(1.80, w * 0.60)),
    strength: Math.min(0.58, Math.max(0.52, strength)),
    colorHex: 0xb0bed8,
    renderOrder: 3.5,
  });

  const minDistToSamples = (x: number, z: number, samples: Array<{ x: number; z: number }>): number => {
    let bestSq = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const dx = x - samples[i].x;
      const dz = z - samples[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestSq) bestSq = d2;
    }
    return Math.sqrt(bestSq);
  };

  const minCamDistXZ = (x: number, z: number): number =>
    Math.min(minDistToSamples(x, z, camSamplesDesktop), minDistToSamples(x, z, camSamplesMobile));

  /**
   * Fast O(1) placement-time border-flush check across ALL 4 target viewports
   * (`1440x900`, `1024x768`, `900x750`, `390x844`) using exact `getOpaqueLocalBounds` &
   * `getEffectiveEdgeConstraints` on fixed 3D world coordinates (zero window-width shifting!).
   */
  const isBorderFlushAcrossAllViewports = (
    key: string,
    x: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    flipX = false,
    rotY = 0,
  ): boolean =>
    areCutEdgesBorderFlush(key, x, yCenter, z, w, h, flipX, rotY, allViewportTrajectories);

  const resolveDesktopSlivers = (
    x0: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    key: string,
    flipX: boolean,
    isTreeLike: boolean,
    minClear: number,
    checkTop = true,
    checkBottom = true,
    checkDisconnectedTwigs = false,
  ): number | null => {
    const hasProblemAt = (cx: number): boolean => {
      if (!clearsTrailFootprint(cx, z, w, key, flipX, isTreeLike, 0.05)) return true;
      for (const kf of desktopKfs) {
        const b = projectSpriteBox(kf, cx, yCenter, z, w, h);
        if (hasEdgeSliver(b, checkTop, checkBottom, 0.26)) return true;
        if (checkDisconnectedTwigs && hasDisconnectedCanopyTwigs(kf, cx, yCenter, z, w, h)) return true;
      }
      return false;
    };
    if (!hasProblemAt(x0)) return x0;
    const tx = trailAtZ(z);
    const outDir = x0 >= tx ? 1 : -1;
    for (const delta of [0.55 * outDir, 1.1 * outDir, -0.40 * outDir, 1.65 * outDir, 2.35 * outDir]) {
      const cx = x0 + delta;
      if (minCamDistXZ(cx, z) < minClear) continue;
      if (!hasProblemAt(cx)) return cx;
    }
    return null;
  };

  const sprites: SpriteInstanceSpec[] = [];
  let seq = 0;
  let minTrackedCamClearance = Infinity;

  const pushSprite = (
    raw: Omit<SpriteInstanceSpec, 'id' | 'layerRole'>,
    checkClearance = true,
  ): SpriteInstanceSpec => {
    const inst: SpriteInstanceSpec = {
      ...raw,
      id: `${raw.band}#${seq++}_${raw.key}`,
      layerRole: getAssetLayerRole(raw.key),
    };
    sprites.push(inst);
    if (checkClearance && inst.band !== 'band2') {
      const dc = minCamDistXZ(inst.x, inst.z);
      if (dc < minTrackedCamClearance) minTrackedCamClearance = dc;
    }
    return inst;
  };

  const placedTreesMeta: Array<{
    x: number;
    z: number;
    key: string;
    genus: SpeciesSpec['genus'];
    height: number;
    width: number;
    side: 'left' | 'right';
  }> = [];

  /** Shared helper to anchor a groundcover shrub tightly at a placed tree base while strictly clearing the trail. */
  const tryAttachRootShrub = (
    parentX: number,
    parentZ: number,
    side: 'left' | 'right',
    pool: SpeciesSpec[],
    scaleBoost = 1.0,
  ) => {
    if (pool.length === 0) return;
    const foot = pool[Math.floor(rng() * pool.length)];
    if (!foot || !hasSprite(foot.key)) return;
    const flipX = rng() < 0.5;
    let th = (foot.minH + rng() * (foot.maxH - foot.minH)) * scaleBoost;
    let tw = th * spriteAspect(foot.key);
    const fz = parentZ + 0.14 + rng() * 0.12;
    const rawFx = parentX + (side === 'left' ? 0.24 : -0.24) + (rng() - 0.5) * 0.14;
    const fx = pushOutsideTrail(rawFx, fz, tw, foot.key, flipX, false, side, 0.06);
    if (Math.hypot(fx - parentX, fz - parentZ) > 0.98) return;
    if (minCamDistXZ(fx, fz) < 1.85) return;
    let fy = th * 0.5 + groundedYSink(foot.key, th, foot.ySink);
    const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, fx, fy, fz, tw, th, foot.key, 1440, 900);
    if (r > 1.23) {
      const sc = 1.18 / r;
      if (sc < 0.72) return;
      th *= sc;
      tw = th * spriteAspect(foot.key);
      fy = th * 0.5 + groundedYSink(foot.key, th, foot.ySink);
    }
    if (!clearsTrailFootprint(fx, fz, tw, foot.key, flipX, false, 0.04)) return;
    pushSprite({
      key: foot.key,
      band: 'band0',
      x: fx,
      y: fy,
      z: fz,
      width: tw,
      height: th,
      flipX,
      rotY: 0,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(fz),
      shadow: makeGroundcoverShadow(tw, foot.shadowWidthScale, foot.shadowStrength),
      wind: foot.noWind
        ? undefined
        : {
            rootUv: [0.5, 0.0],
            ampWorld: [0.020, 0.005],
            freq: 0.72 + rng() * 0.20,
            phase: rng() * Math.PI * 2,
            power: 1.7,
          },
      debugColor: 0x657d6c,
    });
  };

  // =========================================================================
  // SUB-BAND A: WORLD-ANCHORED CATHEDRAL ENTRY PORTAL (z ≈ +0.4m .. -2.7m, FULL 2K!)
  // Matches manual mode's intimate birch/pine archway at FIXED 3D world coords across all widths!
  // =========================================================================
  // Scale portal/shoulder/corridor lateral clearance cleanly by corridorWidth (0.60..1.50),
  // while keeping edge-cut framing assets (`portal-trunks-left-snowbase`, overhead boughs) softly damped so
  // cut edges never pull inside the 1440x900 viewport, and clamping ALL trunks outside snow ruts!
  const portalEdgeScale = THREE.MathUtils.lerp(1.0, corridorWidth, 0.42);
  const portalLeftZ0 = 0.26 + (rng() - 0.5) * 0.16;
  const txL0 = trailAtZ(portalLeftZ0);

  if (hasSprite('portal-trunks-left-snowbase')) {
    let key = 'portal-trunks-left-snowbase';
    let h = 4.95 + rng() * 0.20;
    let w = h * spriteAspect(key);
    let yC = h * 0.5 + groundedYSink(key, h, -0.08);
    let x = pushOutsideTrail(txL0 - 2.18 * Math.max(0.95, portalEdgeScale) - rng() * 0.12, portalLeftZ0, w, key, false, true, 'left', 0.14);
    const flushOk = isBorderFlushAcrossAllViewports(key, x, yC, portalLeftZ0, w, h, false, 0);
    if (!flushOk && pools.tierABirchesUncut.length > 0) {
      const uncut = pools.tierABirchesUncut[0];
      key = uncut.key;
      h = Math.min(h, THREE.MathUtils.clamp(uncut.minH + (uncut.maxH - uncut.minH) * 0.4, 4.2, 5.0));
      w = h * spriteAspect(key);
      yC = h * 0.5 + groundedYSink(key, h, uncut.ySink);
      x = pushOutsideTrail(x, portalLeftZ0, w, key, false, true, 'left', 0.14);
      const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, portalLeftZ0, w, h, key, 1440, 900);
      if (r > 1.23) {
        const sc = 1.18 / r;
        h *= sc;
        w = h * spriteAspect(key);
        yC = h * 0.5 + groundedYSink(key, h, uncut.ySink);
      }
    }
    if (
      (flushOk || pools.tierABirchesUncut.length > 0) &&
      maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, portalLeftZ0, w, h, key, 1440, 900) <= 1.24
    ) {
      pushSprite({
        key,
        band: 'portal',
        x,
        y: yC,
        z: portalLeftZ0,
        width: w,
        height: h,
        flipX: false,
        rotY: 0,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(portalLeftZ0),
        shadow: makeTrunkShadow(w, 0.90, 0.66),
        debugColor: 0xa9957b,
      });
      placedTreesMeta.push({ x, z: portalLeftZ0, key, genus: 'birch', height: h, width: w, side: 'left' });
    }
  }

  // Left Portal Pillar 2: Prominent white birch trunk hugging left snowbank
  {
    const z = -0.18 + (rng() - 0.5) * 0.22;
    const tx = trailAtZ(z);
    let key = rng() < 0.58 ? 'birch-portal-heavy-snowbase' : 'birch-trio-snowbase';
    let h = key === 'birch-portal-heavy-snowbase' ? 4.45 + rng() * 0.16 : 4.85 + rng() * 0.20;
    let w = h * spriteAspect(key);
    let yC = h * 0.5 + groundedYSink(key, h, -0.08);
    const flipX = rng() < 0.5;
    let x = pushOutsideTrail(tx - 1.72 * corridorWidth - rng() * 0.16, z, w, key, flipX, true, 'left', 0.12);
    const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, z, w, h, key, 1440, 900);
    if (r > 1.23) {
      const sc = 1.19 / r;
      h *= sc;
      w = h * spriteAspect(key);
      yC = h * 0.5 + groundedYSink(key, h, -0.08);
    }
    const flushOk = isBorderFlushAcrossAllViewports(key, x, yC, z, w, h, flipX, 0.04);
    if (!flushOk && pools.tierABirchesUncut.length > 0) {
      const uncut = pools.tierABirchesUncut[0];
      key = uncut.key;
      h = Math.min(h, THREE.MathUtils.clamp(uncut.minH + (uncut.maxH - uncut.minH) * 0.4, 4.2, 5.0));
      w = h * spriteAspect(key);
      yC = h * 0.5 + groundedYSink(key, h, uncut.ySink);
      x = pushOutsideTrail(x, z, w, key, flipX, true, 'left', 0.12);
      const r2 = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, z, w, h, key, 1440, 900);
      if (r2 > 1.23) {
        const sc = 1.18 / r2;
        h *= sc;
        w = h * spriteAspect(key);
        yC = h * 0.5 + groundedYSink(key, h, uncut.ySink);
      }
    }
    if (flushOk || pools.tierABirchesUncut.length > 0) {
      pushSprite({
        key,
        band: 'portal',
        x,
        y: yC,
        z,
        width: w,
        height: h,
        flipX,
        rotY: 0.04,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(z),
        shadow: makeTrunkShadow(w, 0.88, 0.66),
        debugColor: 0xa9957b,
      });
      placedTreesMeta.push({ x, z, key, genus: 'birch', height: h, width: w, side: 'left' });
    }
  }

  // Left Portal Pillar 3 & 4: Tall brown pine + cozy snow-draped spruce (z ≈ -1.1..-2.5m)
  {
    const zP = -1.25 + (rng() - 0.5) * 0.28;
    const txP = trailAtZ(zP);
    const pSpec = pickWeightedSpecies(rng, [...pools.tierAPortalTrunks, ...pools.tierASpruces], placedTreesMeta, txP - 2.35 * corridorWidth, zP, 2.8);
    if (pSpec) {
      let fh = THREE.MathUtils.clamp(4.65 + rng() * 0.35, 4.45, 5.05);
      let fw = fh * spriteAspect(pSpec.key);
      let fyC = fh * 0.5 + groundedYSink(pSpec.key, fh, pSpec.ySink);
      const flipX = rng() < 0.5;
      const x = pushOutsideTrail(txP - 2.25 * corridorWidth - rng() * 0.18, zP, fw, pSpec.key, flipX, true, 'left', 0.12);
      const topOk = !pSpec.topFlush || isBorderFlushAcrossAllViewports(pSpec.key, x, fyC, zP, fw, fh, flipX, 0.05);
      const finalSpec = topOk ? pSpec : (pools.tierASpruces[0] ?? pools.tierABirchesUncut[0]);
      if (finalSpec) {
        fh = topOk ? fh : 4.45;
        fw = fh * spriteAspect(finalSpec.key);
        fyC = fh * 0.5 + groundedYSink(finalSpec.key, fh, finalSpec.ySink);
        const fx = pushOutsideTrail(x, zP, fw, finalSpec.key, flipX, true, 'left', 0.12);
        const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, fx, fyC, zP, fw, fh, finalSpec.key, 1440, 900);
        if (r > 1.23) {
          const sc = 1.19 / r;
          fh *= sc;
          fw = fh * spriteAspect(finalSpec.key);
          fyC = fh * 0.5 + groundedYSink(finalSpec.key, fh, finalSpec.ySink);
        }
        pushSprite({
          key: finalSpec.key,
          band: 'portal',
          x: fx,
          y: fyC,
          z: zP,
          width: fw,
          height: fh,
          flipX,
          rotY: 0.05,
          opacity: 1.0,
          enableNearFade: true,
          renderOrder: worldZToRenderOrder(zP),
          shadow: makeTrunkShadow(fw, 0.92, 0.66),
          debugColor: 0x4f7147,
        });
        placedTreesMeta.push({ x: fx, z: zP, key: finalSpec.key, genus: finalSpec.genus, height: fh, width: fw, side: 'left' });
      }
    }

    const zSp = -2.45 + (rng() - 0.5) * 0.30;
    const txS = trailAtZ(zSp);
    const spSpec = pickWeightedSpecies(rng, pools.tierASpruces, placedTreesMeta, txS - 2.0 * corridorWidth, zSp, 2.6);
    if (spSpec) {
      let h = THREE.MathUtils.clamp(4.25 + rng() * 0.35, 4.05, 4.65);
      let w = h * spriteAspect(spSpec.key);
      let yC = h * 0.5 + groundedYSink(spSpec.key, h, spSpec.ySink);
      const flipX = rng() < 0.5;
      const x = pushOutsideTrail(txS - 1.98 * corridorWidth - rng() * 0.16, zSp, w, spSpec.key, flipX, true, 'left', 0.12);
      const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, zSp, w, h, spSpec.key, 1440, 900);
      if (r > 1.23) {
        const sc = 1.19 / r;
        h *= sc;
        w = h * spriteAspect(spSpec.key);
        yC = h * 0.5 + groundedYSink(spSpec.key, h, spSpec.ySink);
      }
      pushSprite({
        key: spSpec.key,
        band: 'portal',
        x,
        y: yC,
        z: zSp,
        width: w,
        height: h,
        flipX,
        rotY: 0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(zSp),
        shadow: makeTrunkShadow(w, 0.96, 0.66),
        debugColor: 0x4f7147,
      });
      placedTreesMeta.push({ x, z: zSp, key: spSpec.key, genus: 'spruce', height: h, width: w, side: 'left' });
    }
  }

  // Left Portal Overhanging Snowy Pine Bough (world-anchored, cut left/top edges checked across all 4 viewports + nearer cover!)
  if (hasSprite('bough-spruce-heavy-left')) {
    const bz = -0.32 + (rng() - 0.5) * 0.14;
    const txB = trailAtZ(bz);
    const bh = 1.98 + rng() * 0.08;
    const bw = bh * spriteAspect('bough-spruce-heavy-left');
    const bx = txB - 1.12 - rng() * 0.12;
    const by = 3.16 + rng() * 0.08;
    const bRenderOrder = worldZToRenderOrder(bz);
    const bEdgesOk =
      isBorderFlushAcrossAllViewports('bough-spruce-heavy-left', bx, by, bz, bw, bh, false, 0) ||
      isCandidateCutEdgeFlushOrCovered(
        { key: 'bough-spruce-heavy-left', x: bx, y: by, z: bz, width: bw, height: bh, flipX: false, rotY: 0, renderOrder: bRenderOrder },
        sprites,
        allViewportTrajectories,
      );
    if (bEdgesOk && maxProjectedTexelRatioForSprite(desktopDenseKfs, bx, by, bz, bw, bh, 'bough-spruce-heavy-left', 1440, 900) <= 1.24) {
      pushSprite(
        {
          key: 'bough-spruce-heavy-left',
          band: 'band2',
          x: bx,
          y: by,
          z: bz,
          width: bw,
          height: bh,
          flipX: false,
          rotY: 0,
          opacity: 1.0,
          enableNearFade: true,
          renderOrder: bRenderOrder,
          wind: {
            rootUv: [0.0, 0.85],
            ampWorld: [0.030, 0.013],
            freq: 0.58 + rng() * 0.12,
            phase: rng() * Math.PI * 2,
            power: 1.6,
          },
          debugColor: 0x3b8a6b,
        },
        false,
      );
    }
  }

  // Right Portal Pillar 1: Iconic sweeping cathedral birch & snowy pine arch (world-anchored!)
  const portalRightZ0 = -0.34 + (rng() - 0.5) * 0.12;
  const txR0 = trailAtZ(portalRightZ0);
  if (hasSprite('portal-birch-canopy-right')) {
    let key = 'portal-birch-canopy-right';
    let h = 4.34 + rng() * 0.08;
    let w = h * spriteAspect(key);
    let yC = h * 0.5 - 0.16;
    const minKeyholeX = opening === 'keyhole' ? camStartPt.x + 1.56 * Math.min(1.04, Math.max(0.86, corridorWidth)) : -Infinity;
    let x = pushOutsideTrail(
      Math.max(txR0 + 1.68 * portalEdgeScale + rng() * 0.14, minKeyholeX),
      portalRightZ0,
      w,
      key,
      false,
      true,
      'right',
      0.14,
    );
    const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, portalRightZ0, w, h, key, 1440, 900);
    if (r > 1.23) {
      const sc = 1.19 / r;
      h *= sc;
      w = h * spriteAspect(key);
      yC = h * 0.5 - 0.16;
    }
    let rightFlushOk = isBorderFlushAcrossAllViewports(key, x, yC, portalRightZ0, w, h, false, 0);
    if (!rightFlushOk && pools.tierABirchesUncut.length > 0) {
      const uncut = pools.tierABirchesUncut[0];
      key = uncut.key;
      h = Math.min(h, THREE.MathUtils.clamp(uncut.minH + (uncut.maxH - uncut.minH) * 0.4, 4.2, 5.0));
      w = h * spriteAspect(key);
      yC = h * 0.5 + groundedYSink(key, h, uncut.ySink);
      x = pushOutsideTrail(x, portalRightZ0, w, key, false, true, 'right', 0.14);
      const r2 = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, portalRightZ0, w, h, key, 1440, 900);
      if (r2 > 1.23) {
        const sc = 1.18 / r2;
        h *= sc;
        w = h * spriteAspect(key);
        yC = h * 0.5 + groundedYSink(key, h, uncut.ySink);
      }
      rightFlushOk = true;
    }
    if (rightFlushOk) {
      pushSprite({
        key,
        band: 'portal',
        x,
        y: yC,
        z: portalRightZ0,
        width: w,
        height: h,
        flipX: false,
        rotY: 0,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(portalRightZ0),
        shadow:
          key === 'portal-birch-canopy-right'
            ? {
                offsetX: w * 0.28,
                offsetZ: 0.10,
                width: w * 0.72,
                depth: 1.85,
                strength: 0.66,
                colorHex: 0x92a3c6,
                renderOrder: 3.5,
                collarWidth: 1.45,
                collarDepth: 1.05,
                collarStrength: 0.70,
              }
            : makeTrunkShadow(w, 0.88, 0.66),
        wind:
          key === 'portal-birch-canopy-right'
            ? {
                rootUv: [0.76, 0.82],
                ampWorld: [0.032, 0.012],
                freq: 0.54 + rng() * 0.10,
                phase: rng() * Math.PI * 2,
                power: 1.65,
                regionMask: [0.0, 0.72, 0.64, 1.0],
              }
            : undefined,
        debugColor: 0x8b7b66,
      });
      // Record trunk anchor at actual birch base center (u ≈ 0.88 -> x + 0.38*w) so root shrubs hug the real trunk!
      placedTreesMeta.push({
        x: key === 'portal-birch-canopy-right' ? x + w * 0.36 : x,
        z: portalRightZ0,
        key,
        genus: 'birch',
        height: h,
        width: w,
        side: 'right',
      });
    }
  }

  // Right Overhead Canopy Bough strictly BEHIND right foreground birch trunk (preserves isCoveredByNearer!)
  if (hasSprite('bough-spruce-heavy-right')) {
    const bz = portalRightZ0 - 0.62 - rng() * 0.16;
    const txB = trailAtZ(bz);
    const bh = 1.98 + rng() * 0.08;
    const bw = bh * spriteAspect('bough-spruce-heavy-right');
    const bx = txB + 2.98 + rng() * 0.14;
    const by = 3.20 + rng() * 0.08;
    const bRenderOrder = worldZToRenderOrder(bz);
    const bEdgesOk =
      isBorderFlushAcrossAllViewports('bough-spruce-heavy-right', bx, by, bz, bw, bh, false, 0) ||
      isCandidateCutEdgeFlushOrCovered(
        { key: 'bough-spruce-heavy-right', x: bx, y: by, z: bz, width: bw, height: bh, flipX: false, rotY: 0, renderOrder: bRenderOrder },
        sprites,
        allViewportTrajectories,
      );
    if (bEdgesOk && maxProjectedTexelRatioForSprite(desktopDenseKfs, bx, by, bz, bw, bh, 'bough-spruce-heavy-right', 1440, 900) <= 1.24) {
      pushSprite(
        {
          key: 'bough-spruce-heavy-right',
          band: 'band2',
          x: bx,
          y: by,
          z: bz,
          width: bw,
          height: bh,
          flipX: false,
          rotY: 0,
          opacity: 1.0,
          enableNearFade: true,
          renderOrder: bRenderOrder,
          wind: {
            rootUv: [1.0, 0.85],
            ampWorld: [0.030, 0.013],
            freq: 0.56 + rng() * 0.12,
            phase: rng() * Math.PI * 2,
            power: 1.6,
          },
          debugColor: 0x3b8a6b,
        },
        false,
      );
    }
  }

  // Right Portal Pillar 2 & 3: Flanking snowy spruce + leaning birch (world-anchored!)
  {
    let rightPillar2X = Number.NEGATIVE_INFINITY;
    const zSp = -1.48 + (rng() - 0.5) * 0.26;
    const txSp = trailAtZ(zSp);
    const spSpec = pickWeightedSpecies(rng, pools.tierASpruces, placedTreesMeta, txSp + 3.45 * corridorWidth, zSp, 2.8);
    if (spSpec) {
      let h = THREE.MathUtils.clamp(4.45 + rng() * 0.30, 4.25, 4.75);
      let w = h * spriteAspect(spSpec.key);
      let yC = h * 0.5 + groundedYSink(spSpec.key, h, spSpec.ySink);
      const flipX = rng() < 0.5;
      const x = pushOutsideTrail(txSp + 3.45 * corridorWidth + rng() * 0.18, zSp, w, spSpec.key, flipX, true, 'right', 0.14);
      const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, yC, zSp, w, h, spSpec.key, 1440, 900);
      if (r > 1.23) {
        const sc = 1.19 / r;
        h *= sc;
        w = h * spriteAspect(spSpec.key);
        yC = h * 0.5 + groundedYSink(spSpec.key, h, spSpec.ySink);
      }
      pushSprite({
        key: spSpec.key,
        band: 'portal',
        x,
        y: yC,
        z: zSp,
        width: w,
        height: h,
        flipX,
        rotY: -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(zSp),
        shadow: makeTrunkShadow(w, 0.94, 0.66),
        debugColor: 0x4f7147,
      });
      rightPillar2X = x;
      placedTreesMeta.push({ x, z: zSp, key: spSpec.key, genus: 'spruce', height: h, width: w, side: 'right' });
    }

    const zBi = -2.15 + (rng() - 0.5) * 0.30;
    const txBi = trailAtZ(zBi);
    const biPool = [...pools.tierAPortalTrunks, ...pools.tierABirchesUncut];
    const biSpec = pickWeightedSpecies(rng, biPool, placedTreesMeta, txBi + 4.15 * corridorWidth, zBi, 2.8);
    if (biSpec) {
      let fh = THREE.MathUtils.clamp(5.15 + rng() * 0.35, 4.95, 5.55);
      let fw = fh * spriteAspect(biSpec.key);
      let fyC = fh * 0.5 + groundedYSink(biSpec.key, fh, biSpec.ySink);
      const flipX = rng() < 0.5;
      // Keep clean lateral separation (>= 0.95m) from Right Portal Pillar 2 so multi-stem birches
      // never line up directly behind a closer sapling trunk into a false floating composite!
      const rawBiX = Math.max(txBi + 4.05 * corridorWidth + rng() * 0.20, rightPillar2X + 1.05);
      const x = pushOutsideTrail(rawBiX, zBi, fw, biSpec.key, flipX, true, 'right', 0.14);
      const topOk =
        !biSpec.topFlush ||
        isBorderFlushAcrossAllViewports(biSpec.key, x, fyC, zBi, fw, fh, flipX, -0.04);
      const finalSpec = topOk ? biSpec : pools.tierABirchesUncut[0];
      if (finalSpec) {
        let useH = topOk ? fh : 4.95;
        let useW = useH * spriteAspect(finalSpec.key);
        let useYC = useH * 0.5 + groundedYSink(finalSpec.key, useH, finalSpec.ySink);
        const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, x, useYC, zBi, useW, useH, finalSpec.key, 1440, 900);
        if (r > 1.23) {
          const sc = 1.19 / r;
          useH *= sc;
          useW = useH * spriteAspect(finalSpec.key);
          useYC = useH * 0.5 + groundedYSink(finalSpec.key, useH, finalSpec.ySink);
        }
        pushSprite({
          key: finalSpec.key,
          band: 'portal',
          x,
          y: useYC,
          z: zBi,
          width: useW,
          height: useH,
          flipX,
          rotY: -0.04,
          opacity: 1.0,
          enableNearFade: true,
          renderOrder: worldZToRenderOrder(zBi),
          shadow: makeTrunkShadow(useW, 0.88, 0.64),
          debugColor: 0xa9957b,
        });
        placedTreesMeta.push({ x, z: zBi, key: finalSpec.key, genus: finalSpec.genus, height: useH, width: useW, side: 'right' });
      }
    }
  }

  // Right Mid-Portal Frosted Bough accent anchored solidly behind right portal trees (preserves isCoveredByNearer!)
  if (hasSprite('bough-pine-frosted-right')) {
    const fz = -5.85 + (rng() - 0.5) * 0.25;
    const txF = trailAtZ(fz);
    const fh = 1.66 + rng() * 0.12;
    const fw = fh * spriteAspect('bough-pine-frosted-right');
    const fx = txF + 3.85 + rng() * 0.16;
    const fy = 3.36 + rng() * 0.10;
    const fRenderOrder = worldZToRenderOrder(fz);
    const fEdgesOk =
      isBorderFlushAcrossAllViewports('bough-pine-frosted-right', fx, fy, fz, fw, fh, false, 0) ||
      isCandidateCutEdgeFlushOrCovered(
        { key: 'bough-pine-frosted-right', x: fx, y: fy, z: fz, width: fw, height: fh, flipX: false, rotY: 0, renderOrder: fRenderOrder },
        sprites,
        allViewportTrajectories,
      );
    if (fEdgesOk && maxProjectedTexelRatioForSprite(desktopDenseKfs, fx, fy, fz, fw, fh, 'bough-pine-frosted-right', 1440, 900) <= 1.24) {
      pushSprite(
        {
          key: 'bough-pine-frosted-right',
          band: 'band2',
          x: fx,
          y: fy,
          z: fz,
          width: fw,
          height: fh,
          flipX: false,
          rotY: 0,
          opacity: 1.0,
          enableNearFade: true,
          renderOrder: fRenderOrder,
          wind: { rootUv: [1.0, 0.65], ampWorld: [0.026, 0.010], freq: 0.62, phase: rng() * 6.28, power: 1.65 },
          debugColor: 0x3b8a6b,
        },
        false,
      );
    }
  }

  // Portal Groundcover Anchors (strictly anchored <= 0.85m from placed portal trunk bases & strictly clear of trail!)
  const leftPortalTree = placedTreesMeta.find((m) => m.side === 'left');
  const rightPortalTree = placedTreesMeta.find((m) => m.side === 'right');
  const portalRootGround: Array<{
    parent: typeof leftPortalTree;
    side: 'left' | 'right';
    key: string;
    dx: number;
    dz: number;
    h: number;
    flipX: boolean;
    noWind?: boolean;
  }> = [
    { parent: leftPortalTree, side: 'left', key: 'shrub-holly-berries-a', dx: 0.25, dz: -0.14, h: 0.72, flipX: false },
    { parent: leftPortalTree, side: 'left', key: 'sedge-golden-wide-a', dx: 0.60, dz: 0.06, h: 0.82, flipX: false },
    { parent: rightPortalTree, side: 'right', key: 'shrub-holly-berries-b', dx: -0.22, dz: 0.04, h: 0.72, flipX: true },
    { parent: rightPortalTree, side: 'right', key: 'rocks-mossy-snow-a', dx: -0.52, dz: 0.14, h: 0.64, flipX: false, noWind: true },
    { parent: rightPortalTree, side: 'right', key: 'sedge-golden-wide-b', dx: -0.34, dz: 0.08, h: 0.80, flipX: false },
    { parent: rightPortalTree, side: 'right', key: 'shrub-dwarf-pine-b', dx: 0.26, dz: -0.22, h: 0.80, flipX: false },
  ];
  for (const pg of portalRootGround) {
    if (!pg.parent || !hasSprite(pg.key)) continue;
    const h = pg.h * (0.94 + rng() * 0.12);
    const w = h * spriteAspect(pg.key);
    const gz = pg.parent.z + pg.dz;
    const gx = pushOutsideTrail(pg.parent.x + pg.dx + (rng() - 0.5) * 0.08, gz, w, pg.key, pg.flipX, false, pg.side, 0.06);
    if (Math.hypot(gx - pg.parent.x, gz - pg.parent.z) > 1.05) continue;
    const yC = h * 0.5 + groundedYSink(pg.key, h, -0.05);
    if (minCamDistXZ(gx, gz) < 2.15) continue;
    if (maxProjectedTexelRatioForSprite(desktopDenseKfs, gx, yC, gz, w, h, pg.key, 1440, 900) > 1.23) continue;
    pushSprite({
      key: pg.key,
      band: 'band0',
      x: gx,
      y: yC,
      z: gz,
      width: w,
      height: h,
      flipX: pg.flipX,
      rotY: 0,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(gz),
      shadow: makeGroundcoverShadow(w, 1.12, 0.60),
      wind: pg.noWind
        ? undefined
        : {
            rootUv: [0.5, 0.0],
            ampWorld: [0.020, 0.005],
            freq: 0.72 + rng() * 0.18,
            phase: rng() * Math.PI * 2,
            power: 1.7,
          },
      debugColor: 0x657d6c,
    });
  }

  // =========================================================================
  // SUB-BAND B: WORLD-ANCHORED COZY CORRIDOR SHOULDERS + OPENING-MODE FRAMING
  // Matches manual mode's exact intimate ~3.9m corridor width across 0%..65%, with ZERO
  // trail-spline intersections! In ?opening=obscured, world-anchored inner-bend spruces
  // & pines block 100% of hero tree + Star on BOTH desktop 1440x900 AND mobile 390x844!
  // =========================================================================
  const heroX = WORLD.treePos.x;
  const heroRay = (z: number) => {
    const frac = (z - camStartPt.z) / (heroZ - camStartPt.z);
    return THREE.MathUtils.lerp(camStartPt.x, heroX, frac);
  };

  // Shared cozy left-shoulder framing trees (scaled by corridorWidth & clamped outside trail ruts!)
  const cozyLeftShoulders: Array<{ z: number; dTrail: number; h: number; pool: SpeciesSpec[] }> = [
    { z: -3.70 + (rng() - 0.5) * 0.25, dTrail: 1.95 * corridorWidth, h: 4.55, pool: pools.tierABirchesUncut },
    { z: -5.20 + (rng() - 0.5) * 0.25, dTrail: 2.02 * corridorWidth, h: 4.25, pool: pools.tierASpruces },
    { z: -6.50 + (rng() - 0.5) * 0.25, dTrail: 1.92 * corridorWidth, h: 4.40, pool: pools.tierABirchesUncut },
    { z: -7.80 + (rng() - 0.5) * 0.22, dTrail: 1.95 * corridorWidth, h: 3.95, pool: pools.tierASpruces },
  ];
  const shoulderMinCamClear = Math.max(1.42, 1.85 * Math.min(1.0, corridorWidth));
  for (const ls of cozyLeftShoulders) {
    const tx = trailAtZ(ls.z);
    const spec = pickWeightedSpecies(rng, ls.pool, placedTreesMeta, tx - ls.dTrail, ls.z, 2.8);
    if (!spec) continue;
    const flipX = rng() < 0.5;
    let fh = ls.h * (0.95 + rng() * 0.08);
    let fw = fh * spriteAspect(spec.key);
    let fyC = fh * 0.5 + groundedYSink(spec.key, fh, spec.ySink);
    const sx = pushOutsideTrail(tx - ls.dTrail - rng() * 0.12, ls.z, fw, spec.key, flipX, true, 'left', 0.10);
    if (minCamDistXZ(sx, ls.z) < shoulderMinCamClear) continue;
    if (placedTreesMeta.some((m) => Math.hypot(sx - m.x, ls.z - m.z) < 1.15)) continue;

    const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, sx, fyC, ls.z, fw, fh, spec.key, 1440, 900);
    if (r > 1.23) {
      const sc = 1.18 / r;
      fh *= sc;
      fw = fh * spriteAspect(spec.key);
      fyC = fh * 0.5 + groundedYSink(spec.key, fh, spec.ySink);
    }

    pushSprite({
      key: spec.key,
      band: 'band1',
      x: sx,
      y: fyC,
      z: ls.z,
      width: fw,
      height: fh,
      flipX,
      rotY: 0.05,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(ls.z),
      shadow: makeTrunkShadow(fw, spec.shadowWidthScale, spec.shadowStrength),
      debugColor: spec.genus === 'spruce' || spec.genus === 'pine' ? 0x4f7147 : 0xa9957b,
    });
    placedTreesMeta.push({ x: sx, z: ls.z, key: spec.key, genus: spec.genus, height: fh, width: fw, side: 'left' });
    tryAttachRootShrub(sx, ls.z, 'left', ls.z < -7.0 ? pools.band0 : pools.rootTufts, 1.04);
  }

  if (opening === 'obscured') {
    // World-anchored inner-bend conifer curtain (strictly RIGHT of snow trail, blocking 100% of hero tree + Star
    // on BOTH desktop 1440x900 AND mobile 390x844 because both share the identical camStartPt!)
    const curtainStops: Array<{ z: number; dxOffset: number; h: number; key: string; flipX: boolean }> = [
      { z: -2.85 + (rng() - 0.5) * 0.20, dxOffset: -0.45, h: 5.55, key: 'pine-brown-tall-snowbase', flipX: rng() < 0.5 },
      { z: -3.75 + (rng() - 0.5) * 0.20, dxOffset: 0.05, h: 5.20, key: 'spruce-dense-snowbase', flipX: rng() < 0.5 },
      { z: -4.55 + (rng() - 0.5) * 0.20, dxOffset: -0.35, h: 5.70, key: 'pine-brown-tall-snowbase', flipX: rng() < 0.5 },
      { z: -5.30 + (rng() - 0.5) * 0.20, dxOffset: 0.35, h: 5.25, key: 'spruce-conical-snowbase', flipX: rng() < 0.5 },
      { z: -6.15 + (rng() - 0.5) * 0.18, dxOffset: 0.85, h: 5.15, key: 'spruce-wild-snowbase', flipX: rng() < 0.5 },
    ];

    for (const cs of curtainStops) {
      if (!hasSprite(cs.key)) continue;
      let fh = cs.h * (0.96 + rng() * 0.06);
      let fw = fh * spriteAspect(cs.key);
      let fyC = fh * 0.5 + groundedYSink(cs.key, fh, -0.07);
      let cx = pushOutsideTrail(heroRay(cs.z) + cs.dxOffset, cs.z, fw, cs.key, cs.flipX, true, 'right', 0.08);
      while (minCamDistXZ(cx, cs.z) < 1.95) {
        cx += 0.14;
      }
      const ratio = maxProjectedTexelRatioForSprite(desktopDenseKfs, cx, fyC, cs.z, fw, fh, cs.key, 1440, 900);
      if (ratio > 1.23) {
        const sc = 1.19 / ratio;
        fh *= sc;
        fw = fh * spriteAspect(cs.key);
        fyC = fh * 0.5 + groundedYSink(cs.key, fh, -0.07);
        cx = pushOutsideTrail(cx, cs.z, fw, cs.key, cs.flipX, true, 'right', 0.08);
      }

      pushSprite({
        key: cs.key,
        band: 'band1',
        x: cx,
        y: fyC,
        z: cs.z,
        width: fw,
        height: fh,
        flipX: cs.flipX,
        rotY: -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(cs.z),
        shadow: makeTrunkShadow(fw, 0.96, 0.68),
        debugColor: 0x3b8a6b,
      });
      placedTreesMeta.push({ x: cx, z: cs.z, key: cs.key, genus: 'spruce', height: fh, width: fw, side: 'right' });
      tryAttachRootShrub(cx, cs.z, 'right', pools.rootTufts, 1.0);
    }

    // World-anchored left-corridor framing evergreens for Obscured mode: balances portrait mobile 0%
    // left flank (x=0..35%) cleanly without intruding on the p=65% clearing reveal or p=100% vista!
    const obscuredLeftFramers: Array<{ z: number; xTarget: number; h: number; key: string }> = [
      { z: -12.65 + (rng() - 0.5) * 0.20, xTarget: -2.98, h: 4.25, key: 'spruce-dense-snowbase' },
      { z: -15.30 + (rng() - 0.5) * 0.24, xTarget: -3.85, h: 4.55, key: 'spruce-conical-snowbase' },
    ];
    for (const lf of obscuredLeftFramers) {
      if (!hasSprite(lf.key)) continue;
      const flipX = rng() < 0.5;
      let fh = lf.h * (0.96 + rng() * 0.06);
      let fw = fh * spriteAspect(lf.key);
      let fyC = fh * 0.5 + groundedYSink(lf.key, fh, -0.06);
      let lx = pushOutsideTrail(lf.xTarget, lf.z, fw, lf.key, flipX, true, 'left', 0.16);
      for (let step = 0; step < 8 && minCamDistXZ(lx, lf.z) < 2.20; step++) {
        lx -= 0.15;
      }
      if (minCamDistXZ(lx, lf.z) < 1.90) continue;
      if (placedTreesMeta.some((m) => Math.hypot(lx - m.x, lf.z - m.z) < 1.15)) continue;
      const ratio = maxProjectedTexelRatioForSprite(desktopDenseKfs, lx, fyC, lf.z, fw, fh, lf.key, 1440, 900);
      if (ratio > 1.23) {
        const sc = 1.19 / ratio;
        fh *= sc;
        fw = fh * spriteAspect(lf.key);
        fyC = fh * 0.5 + groundedYSink(lf.key, fh, -0.06);
      }
      pushSprite({
        key: lf.key,
        band: 'band1',
        x: lx,
        y: fyC,
        z: lf.z,
        width: fw,
        height: fh,
        flipX,
        rotY: 0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(lf.z),
        shadow: makeTrunkShadow(fw, 0.96, 0.64),
        debugColor: 0x4f7147,
      });
      placedTreesMeta.push({ x: lx, z: lf.z, key: lf.key, genus: 'spruce', height: fh, width: fw, side: 'left' });
      tryAttachRootShrub(lx, lf.z, 'left', pools.rootTufts, 0.96);
    }
  } else {
    // Keyhole Mode: Cozy world-anchored right-shoulder inner-bend framing (scaled by corridorWidth!)
    const keyholeRayMargin = Math.max(0.88, 1.32 * Math.min(1.08, corridorWidth));
    const keyholeRightShoulders: Array<{ z: number; dTrail: number; h: number; pool: SpeciesSpec[] }> = [
      { z: -4.05 + (rng() - 0.5) * 0.25, dTrail: 2.05 * corridorWidth, h: 4.75, pool: pools.tierABirchesUncut },
      { z: -5.00 + (rng() - 0.5) * 0.25, dTrail: 2.40 * corridorWidth, h: 4.55, pool: pools.tierASpruces },
      { z: -6.75 + (rng() - 0.5) * 0.25, dTrail: 2.15 * corridorWidth, h: 4.55, pool: pools.tierABirchesUncut },
      { z: -7.20 + (rng() - 0.5) * 0.22, dTrail: 2.85 * corridorWidth, h: 4.75, pool: pools.tierASpruces },
    ];
    for (const ks of keyholeRightShoulders) {
      const tx = trailAtZ(ks.z);
      const spec = pickWeightedSpecies(rng, ks.pool, placedTreesMeta, tx + ks.dTrail, ks.z, 2.8);
      if (!spec) continue;
      const flipX = rng() < 0.5;
      let fh = ks.h * (0.95 + rng() * 0.08);
      let fw = fh * spriteAspect(spec.key);
      let fyC = fh * 0.5 + groundedYSink(spec.key, fh, spec.ySink);
      const rx = heroRay(ks.z);
      const crownMargin = keyholeRayMargin + Math.max(0, fw * 0.34 - 0.65);
      let sx = Math.max(tx + ks.dTrail + rng() * 0.12, rx + crownMargin);
      sx = pushOutsideTrail(sx, ks.z, fw, spec.key, flipX, true, 'right', 0.10);
      if (minCamDistXZ(sx, ks.z) < shoulderMinCamClear) continue;
      if (placedTreesMeta.some((m) => Math.hypot(sx - m.x, ks.z - m.z) < 1.15)) continue;

      const r = maxProjectedTexelRatioForSprite(desktopDenseKfs, sx, fyC, ks.z, fw, fh, spec.key, 1440, 900);
      if (r > 1.23) {
        const sc = 1.18 / r;
        fh *= sc;
        fw = fh * spriteAspect(spec.key);
        fyC = fh * 0.5 + groundedYSink(spec.key, fh, spec.ySink);
      }

      pushSprite({
        key: spec.key,
        band: 'band1',
        x: sx,
        y: fyC,
        z: ks.z,
        width: fw,
        height: fh,
        flipX,
        rotY: -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(ks.z),
        shadow: makeTrunkShadow(fw, spec.shadowWidthScale, spec.shadowStrength),
        debugColor: spec.genus === 'spruce' || spec.genus === 'pine' ? 0x4f7147 : 0xa9957b,
      });
      placedTreesMeta.push({ x: sx, z: ks.z, key: spec.key, genus: spec.genus, height: fh, width: fw, side: 'right' });
      tryAttachRootShrub(sx, ks.z, 'right', pools.rootTufts, 1.04);
    }
  }

  // =========================================================================
  // BAND 1 — Seeded World-Anchored Corridor & Mid-Flank Forest (Tier A < 6.5m, Tier B >= 6.5m!)
  // =========================================================================
  const band1Radius = (x: number, z: number): number => {
    const tx = trailAtZ(z);
    const sideRight = x > tx;
    const inInnerBend = sideRight && z <= -0.2 && z >= -8.6 && Math.abs(x - tx) < 5.8;
    const base = 1.66 / Math.sqrt(density);
    return inInnerBend ? base * 0.82 : base;
  };

  const band1MinTrail = Math.max(1.22, 1.85 * corridorWidth);
  const band1ClearingFloor = Math.max(4.75, 6.4 * corridorWidth);
  const band1KeyholeGap = Math.max(0.90, 1.32 * Math.min(1.08, corridorWidth));

  const band1Accept = (x: number, z: number): boolean => {
    if (z > 1.6 || z < -9.25) return false;
    const tx = trailAtZ(z);
    if (x > tx && z < -8.25) return false;
    const dTrail = Math.abs(x - tx);
    const dClear = Math.hypot(x - WORLD.clearingCenterX, z - WORLD.clearingCenterZ);
    if (dClear < band1ClearingFloor) return false;
    if (dTrail < band1MinTrail || dTrail > 8.8) return false;

    // In Keyhole mode, keep the narrow central-right keyhole ray to the hero Christmas tree open!
    if (opening === 'keyhole' && z < 2.2 && z > -8.6) {
      const rx = heroRay(z);
      if (Math.abs(x - rx) < band1KeyholeGap) return false;
    }

    const minClear = z > 0.2 ? Math.max(2.15, 2.75 * Math.min(1.0, corridorWidth)) : Math.max(1.50, 2.05 * Math.min(1.0, corridorWidth));
    if (minCamDistXZ(x, z) < minClear) return false;
    if (z < -8.4 && dTrail < Math.max(1.65, 2.25 * corridorWidth)) return false;
    return true;
  };

  const band1Pts = samplePoissonDomain(
    rng,
    { minX: -12.8, maxX: 10.6, minZ: -9.45, maxZ: 1.6 },
    band1Radius,
    band1Accept,
    Math.round(48 * density),
  );
  band1Pts.sort((a, b) => a.z - b.z);

  for (const pt of band1Pts) {
    if (placedTreesMeta.some((m) => Math.hypot(pt.x - m.x, pt.z - m.z) < 1.35)) continue;

    const tx = trailAtZ(pt.z);
    const side: 'left' | 'right' = pt.x < tx ? 'left' : 'right';
    const dTrail = Math.abs(pt.x - tx);
    const distFromCam = minCamDistXZ(pt.x, pt.z);
    const inInnerBend = side === 'right' && pt.z <= -0.2 && pt.z >= -8.6 && dTrail < 5.2;
    const roll = rng();

    const sprucePool = distFromCam >= 6.5 ? [...pools.tierASpruces, ...pools.tierBSpruces] : pools.tierASpruces;
    const birchPool = pools.tierABirchesUncut;

    let candidatePool: SpeciesSpec[];
    if (inInnerBend) {
      candidatePool = roll < 0.74 ? sprucePool : birchPool;
    } else if (roll < 0.56) {
      candidatePool = sprucePool;
    } else {
      candidatePool = birchPool;
    }

    const outerBoost = 1.0 + THREE.MathUtils.clamp((dTrail - 2.4) / 6.0, 0, 1) * 0.14;
    const sharpPool = candidatePool.filter((s) => {
      const estH = (s.minH + s.maxH) * 0.52 * outerBoost;
      const estW = estH * spriteAspect(s.key);
      const estY = estH * 0.5 + s.ySink;
      return maxProjectedTexelRatioForSprite(desktopDenseKfs, pt.x, estY, pt.z, estW, estH, s.key, 1440, 900) <= 1.22;
    });

    const spec = pickWeightedSpecies(
      rng,
      sharpPool.length > 0 ? sharpPool : pools.tierASpruces,
      placedTreesMeta,
      pt.x,
      pt.z,
      4.1,
    );
    if (!spec) continue;

    const flipX = rng() < 0.5;
    const scaleJitter = 0.88 + rng() * 0.24;
    let height = Math.max(2.5, (spec.minH + rng() * (spec.maxH - spec.minH)) * scaleJitter * outerBoost);
    let width = height * spriteAspect(spec.key);
    let yCenter = height * 0.5 + groundedYSink(spec.key, height, spec.ySink);
    const minClear = pt.z > 0.2 ? Math.max(2.15, 2.85 * Math.min(1.0, corridorWidth)) : Math.max(1.55, 2.15 * Math.min(1.0, corridorWidth));

    const candidateX = pushOutsideTrail(pt.x, pt.z, width, spec.key, flipX, true, side, 0.10);
    const cleanX = resolveDesktopSlivers(candidateX, yCenter, pt.z, width, height, spec.key, flipX, true, minClear, true, true, true);
    if (cleanX === null) continue;
    if (opening === 'keyhole' && pt.z < 2.2 && pt.z > -8.6 && Math.abs(cleanX - heroRay(pt.z)) < band1KeyholeGap + Math.max(0, width * 0.34 - 0.65)) continue;

    let texRatio = maxProjectedTexelRatioForSprite(desktopDenseKfs, cleanX, yCenter, pt.z, width, height, spec.key, 1440, 900);
    if (texRatio > 1.24) {
      const shrink = 1.19 / texRatio;
      if (shrink >= 0.72) {
        height *= shrink;
        width = height * spriteAspect(spec.key);
        yCenter = height * 0.5 + groundedYSink(spec.key, height, spec.ySink);
        texRatio = maxProjectedTexelRatioForSprite(desktopDenseKfs, cleanX, yCenter, pt.z, width, height, spec.key, 1440, 900);
      }
      if (texRatio > 1.24) continue;
    }
    if (!clearsTrailFootprint(cleanX, pt.z, width, spec.key, flipX, true, 0.06)) continue;

    const rotY = (rng() - 0.5) * 0.14;
    const isBareOrBirch = spec.genus === 'bare' || spec.genus === 'birch';

    pushSprite({
      key: spec.key,
      band: 'band1',
      x: cleanX,
      y: yCenter,
      z: pt.z,
      width,
      height,
      flipX,
      rotY,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(pt.z),
      shadow: makeTrunkShadow(width, isBareOrBirch ? 1.0 : spec.shadowWidthScale, isBareOrBirch ? 0.70 : spec.shadowStrength),
      debugColor: spec.genus === 'spruce' || spec.genus === 'pine' ? 0x4f7147 : 0xa9957b,
    });

    placedTreesMeta.push({ x: cleanX, z: pt.z, key: spec.key, genus: spec.genus, height, width, side });

    // Anchored root groundcover tuft strictly at this trunk's base (<= 0.98m — ZERO mid-floor shrub islands!)
    if (dTrail < 5.4 && rng() < 0.62) {
      tryAttachRootShrub(cleanX, pt.z, side, rng() < 0.55 ? pools.rootTufts : pools.band0, 1.0);
    }
  }

  // =========================================================================
  // LEFT CLEARING-EDGE WOODLAND WING (z in [-10.8m .. -18.2m], scaled gently by corridorWidth!)
  // =========================================================================
  const wingScale = THREE.MathUtils.lerp(1.0, corridorWidth, 0.65);
  const leftWingTrees: Array<{
    key: string;
    x: number;
    z: number;
    h: number;
    footKey?: string;
    footH?: number;
    footNoWind?: boolean;
  }> = [
    { key: 'spruce-dense-snowbase', x: -4.45 * wingScale, z: -11.4, h: 4.45, footKey: 'shrub-dwarf-pine-a', footH: 0.84 },
    { key: 'birch-crooked-frosted-snowbase', x: -5.65 * wingScale, z: -13.4, h: 5.05, footKey: 'shrub-juniper-mound-b', footH: 0.58 },
    { key: 'spruce-conical-snowbase', x: -5.15 * wingScale, z: -15.2, h: 4.35, footKey: 'rocks-mossy-snow-a', footH: 0.66, footNoWind: true },
    { key: 'pine-sapling-slender-snowbase', x: -5.05 * wingScale, z: -16.8, h: 3.15, footKey: 'shrub-holly-berries-a', footH: 0.72 },
    { key: 'spruce-wild-snowbase', x: -6.55 * wingScale, z: -18.2, h: 4.75 },
  ];

  for (const lw of leftWingTrees) {
    if (!hasSprite(lw.key)) continue;
    const wz = lw.z + (rng() - 0.5) * 0.20;
    let h = lw.h * (0.94 + rng() * 0.10);
    let w = h * spriteAspect(lw.key);
    const flipX = rng() < 0.5;
    const wx = pushOutsideTrail(lw.x + (rng() - 0.5) * 0.22, wz, w, lw.key, flipX, true, 'left', 0.14);
    if (minCamDistXZ(wx, wz) < 2.2) continue;
    let yC = h * 0.5 + groundedYSink(lw.key, h, -0.06);
    const rWing = maxProjectedTexelRatioForSprite(desktopDenseKfs, wx, yC, wz, w, h, lw.key, 1440, 900);
    if (rWing > 1.23) {
      const sc = 1.18 / rWing;
      h *= sc;
      w = h * spriteAspect(lw.key);
      yC = h * 0.5 + groundedYSink(lw.key, h, -0.06);
    }
    if (desktopKfs.some((kf) => kf.progress >= 0.50 && hasEdgeSliver(projectSpriteBox(kf, wx, yC, wz, w, h), true, true))) {
      continue;
    }

    pushSprite({
      key: lw.key,
      band: 'band1',
      x: wx,
      y: yC,
      z: wz,
      width: w,
      height: h,
      flipX,
      rotY: 0.06,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(wz),
      shadow: makeTrunkShadow(w, 0.96, 0.64),
      debugColor: 0x4f7147,
    });
    placedTreesMeta.push({ x: wx, z: wz, key: lw.key, genus: 'spruce', height: h, width: w, side: 'left' });

    if (lw.footKey && hasSprite(lw.footKey) && lw.footH) {
      const fh = lw.footH * (0.94 + rng() * 0.12);
      const fw = fh * spriteAspect(lw.footKey);
      const fFlip = rng() < 0.5;
      const fz = wz + 0.24;
      const fx = pushOutsideTrail(wx + 0.28, fz, fw, lw.footKey, fFlip, false, 'left', 0.08);
      const fy = fh * 0.5 + groundedYSink(lw.footKey, fh, -0.05);
      if (
        Math.hypot(fx - wx, fz - wz) <= 1.0 &&
        !desktopKfs.some((kf) => kf.progress >= 0.50 && hasEdgeSliver(projectSpriteBox(kf, fx, fy, fz, fw, fh), true, true))
      ) {
        pushSprite({
          key: lw.footKey,
          band: 'band0',
          x: fx,
          y: fy,
          z: fz,
          width: fw,
          height: fh,
          flipX: fFlip,
          rotY: 0.04,
          opacity: 1.0,
          enableNearFade: true,
          renderOrder: worldZToRenderOrder(fz),
          shadow: makeGroundcoverShadow(fw, 1.12, 0.60),
          wind: lw.footNoWind
            ? undefined
            : { rootUv: [0.5, 0.0], ampWorld: [0.020, 0.005], freq: 0.68 + rng() * 0.18, phase: rng() * Math.PI * 2, power: 1.7 },
          debugColor: 0x657d6c,
        });
      }
    }
  }

  // =========================================================================
  // OUTER FLANK DEPTH TREES (d >= 6.5m; Tier C strictly >= 9.5m — revealed smoothly on wide screens!)
  // =========================================================================
  const outerFlankRadius = () => 3.15 / Math.sqrt(Math.min(1.25, density));
  const outerFlankAccept = (x: number, z: number): boolean => {
    if (z > 0.2 || z < -16.8) return false;
    const dClear = Math.hypot(x - WORLD.clearingCenterX, z - WORLD.clearingCenterZ);
    const tx = trailAtZ(z);
    const dTrail = Math.abs(x - tx);
    const minOuterTrail = Math.max(4.1, 5.6 * Math.min(1.15, corridorWidth));
    if (dTrail < minOuterTrail || dTrail > 14.5 || dClear < Math.max(6.4, 8.0 * Math.min(1.1, corridorWidth))) return false;
    if (z < -9.5 && z > -16.8 && x > -5.8 && x < 6.4) return false;
    if (minCamDistXZ(x, z) < 5.8) return false;
    return true;
  };

  const outerFlankPts = samplePoissonDomain(
    rng,
    { minX: -16.5, maxX: 16.5, minZ: -16.8, maxZ: 0.2 },
    outerFlankRadius,
    outerFlankAccept,
    Math.round(18 * density),
  );
  outerFlankPts.sort((a, b) => a.z - b.z);

  const placedOuterFlankMeta: Array<{ x: number; z: number; key: string; genus: string }> = [];
  for (const pt of outerFlankPts) {
    const camDist = minCamDistXZ(pt.x, pt.z);
    const tierCAllowed =
      camDist >= 9.5
        ? pools.tierCOuterFlank.filter((s) => !(s.key.startsWith('pine-frosted-slender-') && pt.z > -7.5))
        : [];
    const outerPool = [...pools.tierASpruces, ...pools.tierBSpruces, ...tierCAllowed];
    const outerSharpPool = outerPool.filter((s) => {
      const estH = (s.minH + s.maxH) * 0.52;
      const estW = estH * spriteAspect(s.key);
      return maxProjectedTexelRatioForSprite(desktopDenseKfs, pt.x, estH * 0.5 + s.ySink, pt.z, estW, estH, s.key, 1440, 900) <= 1.22;
    });
    const spec = pickWeightedSpecies(
      rng,
      outerSharpPool.length > 0 ? outerSharpPool : pools.tierASpruces,
      placedOuterFlankMeta,
      pt.x,
      pt.z,
      5.0,
    );
    if (!spec) continue;
    const h = (spec.minH + rng() * (spec.maxH - spec.minH)) * (0.94 + rng() * 0.14);
    const w = h * spriteAspect(spec.key);
    const yC = h * 0.5 + groundedYSink(spec.key, h, spec.ySink);
    const flipX = rng() < 0.5;
    if (maxProjectedTexelRatioForSprite(desktopDenseKfs, pt.x, yC, pt.z, w, h, spec.key, 1440, 900) > 1.24) continue;
    if (!clearsTrailFootprint(pt.x, pt.z, w, spec.key, flipX, true, 0.08)) continue;

    pushSprite({
      key: spec.key,
      band: 'band1',
      x: pt.x,
      y: yC,
      z: pt.z,
      width: w,
      height: h,
      flipX,
      rotY: pt.x < 0 ? 0.06 : -0.06,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(pt.z),
      shadow: makeTrunkShadow(w, spec.shadowWidthScale, spec.shadowStrength * 0.92),
      debugColor: 0x4f7147,
    });
    placedOuterFlankMeta.push({ x: pt.x, z: pt.z, key: spec.key, genus: spec.genus });
  }

  // =========================================================================
  // BAND 3 — Distant Clearing Rim (bg-mist ONLY, z <= -24.5m, world-anchored!)
  // =========================================================================
  const band3Radius = (_x: number, z: number) => (z < -28.0 ? 3.05 : 2.95) / Math.sqrt(Math.min(1.25, density));
  const band3Accept = (x: number, z: number): boolean => {
    if (z > BG_MIST_Z_CEILING || z < -33.2) return false;
    const dClear = Math.hypot(x - WORLD.clearingCenterX, z - WORLD.clearingCenterZ);
    if (dClear < 6.4 || dClear > 18.8) return false;
    if (z > -27.6 && Math.abs(x - WORLD.treePos.x) < 2.85) return false;
    if (z <= -27.6 && Math.abs(x - WORLD.treePos.x) < 1.95) return false;
    if (minCamDistXZ(x, z) < 3.4) return false;
    return true;
  };

  const band3Pts = samplePoissonDomain(
    rng,
    { minX: -18.0, maxX: 18.0, minZ: -33.2, maxZ: BG_MIST_Z_CEILING },
    band3Radius,
    band3Accept,
    Math.round(28 * density),
  );
  band3Pts.sort((a, b) => a.z - b.z);

  const placedBand3Meta: Array<{ x: number; z: number; key: string; genus: string }> = [];
  for (const pt of band3Pts) {
    const isFarRear = pt.z <= -28.45;
    const pool = isFarRear
      ? pools.band3GrovesFar.length > 0
        ? pools.band3GrovesFar
        : pools.band3GrovesNear
      : pools.band3GrovesNear.length > 0
        ? pools.band3GrovesNear
        : pools.band3GrovesFar;
    const spec = pickWeightedSpecies(rng, pool, placedBand3Meta, pt.x, pt.z, 5.6);
    if (!spec) continue;

    let h = (spec.minH + rng() * (spec.maxH - spec.minH)) * (0.92 + rng() * 0.18);
    if (pt.x < -1.2 && pt.z <= BG_MIST_Z_CEILING) {
      h = Math.min(h, 3.85 + rng() * 0.45);
    }

    const w = h * spriteAspect(spec.key);
    const depthFrac = smoothstep(BG_MIST_Z_CEILING, -33.2, pt.z);
    const aerialMist = Number((0.12 + depthFrac * 0.24).toFixed(3));

    pushSprite({
      key: spec.key,
      band: 'band3',
      x: pt.x,
      y: h * 0.5 + groundedYSink(spec.key, h, spec.ySink),
      z: pt.z,
      width: w,
      height: h,
      flipX: rng() < 0.5,
      rotY: pt.x < 0 ? 0.07 : -0.07,
      opacity: 1.0,
      aerialMist,
      enableNearFade: false,
      renderOrder: bgMistZToRenderOrder(pt.z),
      shadow: {
        offsetZ: 0.12,
        width: w * spec.shadowWidthScale,
        depth: Math.min(2.8, w * 0.48),
        strength: spec.shadowStrength,
        colorHex: 0xc2cde0,
        renderOrder: 2.0,
      },
      debugColor: 0x7b8f94,
    });
    placedBand3Meta.push({ x: pt.x, z: pt.z, key: spec.key, genus: spec.genus });
  }

  // =========================================================================
  // FOREGROUND CARDINAL + IMMEDIATE HEDGEROW SKIRT (ONLY responsive group!)
  // =========================================================================
  const clusterAnchorX = 2.08;
  const clusterAnchorZ = -14.75;
  const narrowAnchorX = 1.54;
  const narrowAnchorZ = -15.10;
  const mobileAnchorX = 1.24;
  const mobileAnchorY = 0.0;
  const mobileAnchorZ = -15.55;

  const cardinal: CardinalRigSpec = {
    berryHeight: 1.62,
    desktopPos: [clusterAnchorX, 0.0, clusterAnchorZ],
    desktopScale: 0.98,
    narrowPos: [narrowAnchorX, 0.0, narrowAnchorZ],
    narrowScale: 0.90,
    mobilePos: [mobileAnchorX, mobileAnchorY, mobileAnchorZ],
    mobileScale: 0.78,
    renderOrder: worldZToRenderOrder(clusterAnchorZ),
    shadows: [
      { offsetX: 0.32, offsetZ: 0.14, width: 4.10, depth: 2.50, strength: 0.60, rotY: 0.12, colorHex: 0xaab9d4 },
      { offsetX: 1.55, offsetZ: -0.18, width: 4.45, depth: 2.75, strength: 0.54, rotY: -0.14, colorHex: 0xb4c2dc },
      { offsetX: 2.75, offsetZ: -0.95, width: 4.80, depth: 3.00, strength: 0.48, rotY: -0.08, colorHex: 0xbac7df },
    ],
  };

  interface HedgerowItem {
    key: string;
    dx: number;
    dz: number;
    h: number;
    flipX: boolean;
    order: number;
    ySink?: number;
    shadowWScale?: number;
    shadowD?: number;
    shadowStr?: number;
    mobileDx?: number;
    mobileDz?: number;
    mobileScale?: number;
    noWind?: boolean;
  }

  const hedgerowCore: HedgerowItem[] = [
    { key: 'twigs-winterberry-b', dx: 1.02, dz: -0.26, h: 0.84, flipX: true, order: 14.2, ySink: -0.06, mobileDx: 0.78, mobileDz: -0.35, mobileScale: 0.58 },
    { key: 'bramble-thicket-wide-a', dx: 1.48, dz: -0.34, h: 0.94, flipX: false, order: 14.1, ySink: -0.06, shadowWScale: 1.15, shadowD: 1.85, shadowStr: 0.62, mobileDx: 0.98, mobileDz: -0.40, mobileScale: 0.64 },
    { key: 'shrub-dwarf-pine-a', dx: 1.28, dz: 0.03, h: 1.54, flipX: false, order: 17.65, ySink: -0.05, shadowWScale: 1.15, shadowD: 1.95, shadowStr: 0.64, mobileDx: 0.98, mobileDz: -0.15, mobileScale: 0.70 },
    { key: 'shrub-evergreen-berries', dx: 1.96, dz: -0.24, h: 1.24, flipX: false, order: 14.4, ySink: -0.05, shadowWScale: 1.15, shadowD: 1.95, shadowStr: 0.62, mobileDx: 1.32, mobileDz: -0.35, mobileScale: 0.62 },
    // Mobile: pull front-most snowbank shrubs cleanly cohesive at bottom-right & clear of REPLAY on 390x844!
    { key: 'shrub-juniper-mound-a', dx: -0.18, dz: -0.12, h: 0.48, flipX: false, order: 17.5, ySink: -0.05, shadowWScale: 1.22, shadowD: 1.75, shadowStr: 0.62, mobileDx: 0.38, mobileDz: -0.58, mobileScale: 0.66 },
    { key: 'rocks-mossy-snow-a', dx: 0.08, dz: 0.12, h: 0.54, flipX: false, order: 17.8, ySink: -0.06, shadowWScale: 1.24, shadowD: 1.80, shadowStr: 0.66, mobileDx: 0.50, mobileDz: -0.48, mobileScale: 0.64, noWind: true },
    { key: 'shrub-holly-berries-a', dx: 0.46, dz: 0.06, h: 0.56, flipX: true, order: 17.7, ySink: -0.05, shadowWScale: 1.22, shadowD: 1.80, shadowStr: 0.64, mobileDx: 0.62, mobileDz: -0.50, mobileScale: 0.66 },
    { key: 'shrub-juniper-mound-b', dx: 0.98, dz: 0.16, h: 0.52, flipX: true, order: 18.0, ySink: -0.05, shadowWScale: 1.24, shadowD: 1.85, shadowStr: 0.64, mobileDx: 0.66, mobileDz: -0.44, mobileScale: 0.74 },
    { key: 'shrub-holly-berries-b', dx: 1.48, dz: 0.22, h: 0.68, flipX: false, order: 18.2, ySink: -0.05, shadowWScale: 1.24, shadowD: 1.90, shadowStr: 0.64, mobileDx: 0.94, mobileDz: -0.32, mobileScale: 0.74 },
    { key: 'rocks-mossy-snow-b', dx: 1.92, dz: 0.12, h: 0.64, flipX: true, order: 17.9, ySink: -0.05, shadowWScale: 1.24, shadowD: 1.85, shadowStr: 0.66, mobileDx: 1.22, mobileDz: -0.36, mobileScale: 0.72, noWind: true },
    { key: 'bramble-thicket-wide-b', dx: 2.34, dz: 0.20, h: 0.82, flipX: true, order: 18.1, ySink: -0.06, shadowWScale: 1.20, shadowD: 1.85, shadowStr: 0.60, mobileDx: 1.48, mobileDz: -0.30, mobileScale: 0.72 },
    { key: 'shrub-dwarf-pine-b', dx: 2.72, dz: 0.10, h: 0.92, flipX: false, order: 17.95, ySink: -0.05, shadowWScale: 1.22, shadowD: 1.95, shadowStr: 0.62, mobileDx: 1.76, mobileDz: -0.32, mobileScale: 0.72 },
  ];

  for (const item of hedgerowCore) {
    if (!hasSprite(item.key)) continue;
    const jitterX = (rng() - 0.5) * 0.05;
    const jitterZ = (rng() - 0.5) * 0.03;
    const h = item.h * (0.96 + rng() * 0.08);
    const w = h * spriteAspect(item.key);
    const ySink = item.ySink ?? -0.05;
    const worldX = clusterAnchorX + item.dx + jitterX;
    const worldZ = clusterAnchorZ + item.dz + jitterZ;
    const hedgerowOrder = Number((worldZToRenderOrder(clusterAnchorZ) + (item.order - 16.0) * 0.35).toFixed(3));

    pushSprite({
      key: item.key,
      band: 'cardinalCluster',
      x: worldX,
      y: h * 0.5 + groundedYSink(item.key, h, ySink),
      z: worldZ,
      width: w,
      height: h,
      flipX: item.flipX,
      rotY: 0,
      opacity: 1.0,
      enableNearFade: false,
      renderOrder: hedgerowOrder,
      shadow: makeGroundcoverShadow(w, item.shadowWScale ?? 1.15, item.shadowStr ?? 0.60),
      wind: item.noWind
        ? undefined
        : {
            rootUv: [0.5, 0.0],
            ampWorld: [0.020, 0.005],
            freq: 0.66 + rng() * 0.18,
            phase: rng() * Math.PI * 2,
            power: 1.72,
          },
      debugColor: 0xc98a7a,
      narrowOffsetX: narrowAnchorX - clusterAnchorX,
      narrowScale: 0.90,
      mobileX: mobileAnchorX + (item.mobileDx ?? item.dx * 0.66) + jitterX * 0.4,
      mobileYOffset: 0.0,
      mobileZ: mobileAnchorZ + (item.mobileDz ?? item.dz) + jitterZ * 0.4,
      mobileScale: item.mobileScale ?? 0.64,
    });
  }

  // =========================================================================
  // WORLD-ANCHORED RIGHT CLEARING WOODLAND BANK (band1/band0, ZERO sliding, CLEAR of cardinal!)
  // =========================================================================
  const bridgeBirchPool = ['birch-crooked-frosted-snowbase', 'deciduous-spreading-forks-snowbase', 'alder-winter-buds-snowbase'].filter(hasSprite);
  const bridgeSprucePool = ['spruce-dense-snowbase', 'spruce-conical-snowbase', 'spruce-wild-snowbase'].filter(hasSprite);
  const pickedBridgeBirch = bridgeBirchPool[Math.floor(rng() * bridgeBirchPool.length)] ?? 'birch-crooked-frosted-snowbase';
  const pickedBridgeSpruce = bridgeSprucePool[Math.floor(rng() * bridgeSprucePool.length)] ?? 'spruce-dense-snowbase';
  const pickedOuterSpruce =
    bridgeSprucePool[(bridgeSprucePool.indexOf(pickedBridgeSpruce) + 1) % bridgeSprucePool.length] ?? pickedBridgeSpruce;

  const rightWoodlandBank: Array<{
    key: string;
    x: number;
    z: number;
    h: number;
    flipX: boolean;
    shadowWScale: number;
    shadowD: number;
    shadowStr: number;
    windAmp?: number;
  }> = [
    { key: 'spruce-conical-snowbase', x: 6.75, z: -13.8, h: 4.95, flipX: false, shadowWScale: 0.96, shadowD: 2.6, shadowStr: 0.62 },
    { key: 'pine-sapling-slender-snowbase', x: 6.15, z: -15.0, h: 3.15, flipX: true, shadowWScale: 0.88, shadowD: 1.8, shadowStr: 0.58 },
    { key: 'pine-sapling-slender-snowbase', x: 6.85, z: -17.55, h: 3.20, flipX: rng() < 0.5, shadowWScale: 0.90, shadowD: 1.8, shadowStr: 0.58 },
    { key: pickedBridgeBirch, x: 8.25, z: -19.05, h: 5.35, flipX: rng() < 0.5, shadowWScale: 0.88, shadowD: 2.3, shadowStr: 0.62 },
    { key: pickedBridgeSpruce, x: 9.15, z: -20.55, h: 5.30, flipX: rng() < 0.5, shadowWScale: 0.96, shadowD: 2.6, shadowStr: 0.60 },
    { key: pickedOuterSpruce, x: 9.75, z: -18.45, h: 5.55, flipX: rng() < 0.5, shadowWScale: 0.96, shadowD: 2.6, shadowStr: 0.60 },
    // Continuous low snowbank shrubs strictly paired beside the right bank trunks (<= 1.05m!)
    { key: 'shrub-dwarf-pine-a', x: 6.05, z: -13.95, h: 0.96, flipX: true, shadowWScale: 1.15, shadowD: 1.85, shadowStr: 0.58, windAmp: 0.018 },
    { key: 'shrub-holly-berries-a', x: 5.45, z: -14.85, h: 0.88, flipX: true, shadowWScale: 1.15, shadowD: 1.85, shadowStr: 0.58, windAmp: 0.020 },
    { key: 'rocks-mossy-snow-a', x: 6.15, z: -17.30, h: 0.74, flipX: true, shadowWScale: 1.18, shadowD: 1.75, shadowStr: 0.62 },
    { key: 'shrub-dwarf-pine-a', x: 7.45, z: -18.75, h: 1.04, flipX: false, shadowWScale: 1.15, shadowD: 1.9, shadowStr: 0.58, windAmp: 0.018 },
    { key: 'shrub-juniper-mound-a', x: 8.35, z: -20.15, h: 0.70, flipX: true, shadowWScale: 1.15, shadowD: 1.75, shadowStr: 0.56, windAmp: 0.018 },
  ];

  for (const b of rightWoodlandBank) {
    if (!hasSprite(b.key)) continue;
    const h = b.h * (0.95 + rng() * 0.10);
    const w = h * spriteAspect(b.key);
    const worldX = b.x + (rng() - 0.5) * 0.10;
    const worldZ = b.z + (rng() - 0.5) * 0.08;
    if (minCamDistXZ(worldX, worldZ) < 2.85) continue;

    const isTree = getAssetLayerRole(b.key) !== 'groundcover';
    pushSprite({
      key: b.key,
      band: isTree ? 'band1' : 'band0',
      x: worldX,
      y: h * 0.5 + groundedYSink(b.key, h, -0.06),
      z: worldZ,
      width: w,
      height: h,
      flipX: b.flipX,
      rotY: -0.05,
      opacity: 1.0,
      enableNearFade: false,
      renderOrder: worldZToRenderOrder(worldZ),
      shadow: isTree
        ? makeTrunkShadow(w, b.shadowWScale, b.shadowStr, b.shadowD)
        : makeGroundcoverShadow(w, b.shadowWScale, b.shadowStr),
      wind: b.windAmp
        ? { rootUv: [0.5, 0.0], ampWorld: [b.windAmp, 0.005], freq: 0.65 + rng() * 0.18, phase: rng() * Math.PI * 2, power: 1.72 }
        : undefined,
      debugColor: 0x4f7147,
    });
  }

  // =========================================================================
  // GROUND CLUTTER TIERS (0..2.0x baselined to Manual mode's ~20 groundcover sprites)
  // + SHEET 3 NATIVE RGBA SNOWDRIFTS & TRUNK-BASE COLLARS (?snowdrifts=0..2.0)!
  // =========================================================================
  {
    const baseClutter = sprites.filter(
      (s) => (s.band === 'band0' || s.band === 'tuft') && !s.isSnowdrift && !isSnowdriftKey(s.key),
    );
    // Distribute baseline groundcover clutter evenly across densityTier ∈ (0.06..1.00]
    for (let i = 0; i < baseClutter.length; i++) {
      const frac = (i + 0.65) / Math.max(1, baseClutter.length);
      baseClutter[i].densityTier = Number(THREE.MathUtils.clamp(frac * 0.96, 0.05, 0.99).toFixed(3));
    }

    // Extra lush groundcover clutter wave (densityTier ∈ [1.04..1.98]) tucked safely at corridor trunks
    const extraClutterCandidates = placedTreesMeta.filter(
      (m) => m.z <= 1.2 && m.z >= -17.5 && Math.hypot(m.x - 4.0, m.z - -13.65) >= 2.2,
    );
    let extraCount = 0;
    const maxExtraClutter = 20;
    for (let i = 0; i < extraClutterCandidates.length && extraCount < maxExtraClutter; i++) {
      const m = extraClutterCandidates[i];
      const spec = pickWeightedSpecies(rng, i % 2 === 0 ? pools.band0 : pools.rootTufts, placedTreesMeta, m.x, m.z, 2.5);
      if (!spec) continue;
      let h = (spec.minH + rng() * (spec.maxH - spec.minH)) * 0.92;
      let w = h * spriteAspect(spec.key);
      const flipX = rng() < 0.5;
      const sideSign = m.side === 'left' ? 1 : -1;
      const gx = m.x + sideSign * (0.28 + rng() * 0.34);
      const gz = m.z + (rng() < 0.5 ? 0.14 : -0.14);
      if (minCamDistXZ(gx, gz) < 1.75) continue;
      if (!clearsTrailFootprint(gx, gz, w, spec.key, flipX, false, 0.10)) continue;
      if (Math.hypot(gx - WORLD.treePos.x, gz - WORLD.treePos.z) < 3.4) continue;
      if (Math.hypot(gx - 4.0, gz - -13.65) < 2.25) continue;
      let yC = h * 0.5 + groundedYSink(spec.key, h, spec.ySink);
      const tr = maxProjectedTexelRatioForSprite(desktopDenseKfs, gx, yC, gz, w, h, spec.key, 1440, 900);
      if (tr > 1.22) {
        const sc = 1.16 / tr;
        if (sc < 0.65) continue;
        h *= sc;
        w = h * spriteAspect(spec.key);
        yC = h * 0.5 + groundedYSink(spec.key, h, spec.ySink);
      }
      const tier = Number((1.04 + (extraCount / Math.max(1, maxExtraClutter - 1)) * 0.94).toFixed(3));
      pushSprite({
        key: spec.key,
        band: 'band0',
        x: gx,
        y: yC,
        z: gz,
        width: w,
        height: h,
        flipX,
        rotY: m.side === 'left' ? 0.05 : -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(gz, 0.06),
        shadow: makeGroundcoverShadow(w, spec.shadowWidthScale, spec.shadowStrength * 0.88),
        wind: spec.noWind
          ? undefined
          : {
              rootUv: [0.5, 0.0],
              ampWorld: [0.018, 0.005],
              freq: 0.70 + rng() * 0.18,
              phase: rng() * Math.PI * 2,
              power: 1.7,
            },
        densityTier: tier,
        debugColor: 0x657d6c,
      });
      extraCount++;
    }

    // Sheet 3A: Trunk-Base Snow Saddles & Mossy Root Mounds (snowdrift-trunk-saddle, snowdrift-mossy-roots)
    // Tucked snugly at z + 0.04m (renderOrder = trunk + 0.05) in front of exposed bare corridor trunks!
    const bareCollarKeys = new Set([
      'birch-trio-snowbase',
      'pine-brown-tall-snowbase',
      'pine-sapling-slender-snowbase',
      'portal-trunks-left-snowbase',
      'birch-triple-slender-snowbase',
      'birch-portal-heavy-snowbase',
      'birch-crooked-frosted-snowbase',
      'deciduous-spreading-forks-snowbase',
      'alder-winter-buds-snowbase',
      'birch-lean-pair-snowbase',
    ]);
    const collarTrunks = sprites
      .filter(
        (s) =>
          (s.band === 'portal' || s.band === 'band1') &&
          bareCollarKeys.has(s.key) &&
          s.z <= 1.2 &&
          s.z >= -16.5,
      )
      .sort((a, b) => b.z - a.z);

    let collarIdx = 0;
    const hasRootsMound = hasSprite('snowdrift-mossy-roots');
    const hasSnowSaddle = hasSprite('snowdrift-trunk-saddle');
    for (const trunk of collarTrunks) {
      if ((!hasRootsMound && !hasSnowSaddle) || collarIdx >= 14) break;
      const [u0, u1] = getTrunkContactU(trunk.key, trunk.flipX);
      const trunkCenterX = trunk.x + ((u0 + u1) * 0.5 - 0.5) * trunk.width;
      const trunkSpanW = Math.max(0.32, (u1 - u0) * trunk.width);
      // Prominent bare conifer pines & saplings always receive organic mossy root mounds
      // (so dead-center foreground pine ankles look naturally rooted, never puffy snow pillows);
      // secondary flanking birches alternate with low-slung flattened snow skirts!
      const preferRoots = trunk.key === 'pine-brown-tall-snowbase' || trunk.key === 'pine-sapling-slender-snowbase';
      const key = preferRoots
        ? (hasRootsMound ? 'snowdrift-mossy-roots' : 'snowdrift-trunk-saddle')
        : (collarIdx % 2 === 0 && hasSnowSaddle ? 'snowdrift-trunk-saddle' : (hasRootsMound ? 'snowdrift-mossy-roots' : 'snowdrift-trunk-saddle'));
      const flipX = rng() < 0.5;
      // Flatten snowdrift-trunk-saddle ~35% vertically into a sleek low drifted snow skirt preserving trunk GI shadow!
      const isSaddle = key === 'snowdrift-trunk-saddle';
      let h = isSaddle
        ? THREE.MathUtils.clamp(0.18 + trunkSpanW * 0.08, 0.18, 0.24)
        : THREE.MathUtils.clamp(0.34 + trunkSpanW * 0.18, 0.32, 0.46);
      const collarDrop = (h: number) => Math.max(0.09, h * 0.23);
      const [, trunkV0] = getAlphaBboxNorm(trunk.key);
      const trunkBaseY = trunk.y - trunk.height * 0.5 + trunkV0 * trunk.height;
      let w = h * spriteAspect(key) * (isSaddle ? 1.18 : 1.0);
      const sz = trunk.z + 0.04;
      const sx = trunkCenterX;
      if (minCamDistXZ(sx, sz) < 1.60) continue;
      if (!clearsTrailFootprint(sx, sz, w * 0.88, key, flipX, false, 0.06)) continue;
      if (Math.hypot(sx - WORLD.treePos.x, sz - WORLD.treePos.z) < 3.4) continue;
      if (Math.hypot(sx - 4.0, sz - -13.65) < 2.15) continue;
      // Anchor collar opaque core (vUv.y >= 0.24) right at/below trunkBaseY so ZERO dark trunk stump peeks underneath!
      let yC = trunkBaseY + h * 0.5 - collarDrop(h);
      const tr = maxProjectedTexelRatioForSprite(desktopDenseKfs, sx, yC, sz, w, h, key, 1440, 900);
      if (tr > 1.22) {
        const sc = 1.15 / tr;
        if (sc < 0.62) continue;
        h *= sc;
        w = h * spriteAspect(key) * (isSaddle ? 1.18 : 1.0);
        yC = trunkBaseY + h * 0.5 - collarDrop(h);
      }
      // First 10 close bare corridor trunks land in baseline [0.08..0.98], rest in lush [1.08..1.90]
      const tier =
        collarIdx < 10
          ? Number((0.08 + (collarIdx / 9) * 0.90).toFixed(3))
          : Number((1.08 + ((collarIdx - 10) / 4) * 0.82).toFixed(3));
      pushSprite({
        key,
        band: 'band0',
        x: sx,
        y: yC,
        z: sz,
        width: w,
        height: h,
        flipX,
        rotY: trunk.rotY * 0.6,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: Number((trunk.renderOrder + 0.05).toFixed(3)),
        densityTier: tier,
        isSnowdrift: true,
        debugColor: 0x8ea9c4,
      });
      collarIdx++;
    }

    // Sheet 3B: Corridor Snowbanks & Clearing Shoulder Drifts
    // (snowdrift-pine-needles, snowdrift-windswept-sedge, log-fallen-birch-snow, snowdrift-stones-twigs)
    // Tucked tightly into wooded flank hedgerows & tree skirts — NEVER protruding into open clearing snow!
    const bankDriftSpecs: Array<{
      z: number;
      side: 'left' | 'right';
      dTrail: number;
      h: number;
      key: string;
      tier: number;
    }> = [
      // Baseline Snowdrifts (tier <= 1.00) nestled tightly against wooded flank tree skirts & hedgerows
      // (zero overlap with foreground-left birch/pine trunks at z ≈ -0.1..-1.1m!)
      { z: -2.15, side: 'right', dTrail: 2.35, h: 0.46, key: 'snowdrift-windswept-sedge', tier: 0.16 },
      { z: -5.65, side: 'right', dTrail: 2.75, h: 0.46, key: 'snowdrift-stones-twigs', tier: 0.28 },
      { z: -7.15, side: 'left', dTrail: 3.15, h: 0.36, key: 'snowdrift-pine-needles', tier: 0.42 },
      { z: -8.65, side: 'left', dTrail: 3.35, h: 0.50, key: 'log-fallen-birch-snow', tier: 0.54 },
      { z: -10.35, side: 'left', dTrail: 3.85, h: 0.48, key: 'snowdrift-windswept-sedge', tier: 0.66 },
      { z: -12.10, side: 'left', dTrail: 4.45, h: 0.40, key: 'snowdrift-pine-needles', tier: 0.78 },
      { z: -14.20, side: 'left', dTrail: 4.85, h: 0.52, key: 'snowdrift-stones-twigs', tier: 0.88 },
      { z: -16.80, side: 'right', dTrail: 6.40, h: 0.54, key: 'log-fallen-birch-snow', tier: 0.96 },
      // Extra Lush Snowdrifts (tier 1.06..1.96) revealed when user raises Snowdrifts > 1.00
      { z: -2.45, side: 'left', dTrail: 2.55, h: 0.46, key: 'snowdrift-stones-twigs', tier: 1.08 },
      { z: -4.40, side: 'right', dTrail: 2.65, h: 0.38, key: 'snowdrift-pine-needles', tier: 1.22 },
      { z: -6.40, side: 'left', dTrail: 3.25, h: 0.48, key: 'snowdrift-windswept-sedge', tier: 1.36 },
      { z: -9.10, side: 'right', dTrail: 3.35, h: 0.52, key: 'log-fallen-birch-snow', tier: 1.50 },
      { z: -12.80, side: 'left', dTrail: 4.65, h: 0.44, key: 'snowdrift-stones-twigs', tier: 1.64 },
      { z: -15.60, side: 'left', dTrail: 5.20, h: 0.50, key: 'log-fallen-birch-snow', tier: 1.78 },
      { z: -18.20, side: 'right', dTrail: 7.10, h: 0.46, key: 'snowdrift-pine-needles', tier: 1.92 },
    ];

    for (const bd of bankDriftSpecs) {
      if (!hasSprite(bd.key)) continue;
      const sz = bd.z + (rng() - 0.5) * 0.22;
      const tx = trailAtZ(sz);
      let h = bd.h * (0.94 + rng() * 0.12);
      let w = h * spriteAspect(bd.key);
      const flipX = rng() < 0.5;
      const rawX =
        bd.side === 'left'
          ? tx - bd.dTrail * Math.max(0.82, corridorWidth)
          : tx + bd.dTrail * Math.max(0.82, corridorWidth);
      const sx = pushOutsideTrail(rawX, sz, w, bd.key, flipX, false, bd.side, 0.14);
      if (minCamDistXZ(sx, sz) < 1.85) continue;
      if (!clearsTrailFootprint(sx, sz, w, bd.key, flipX, false, 0.10)) continue;
      if (Math.hypot(sx - WORLD.treePos.x, sz - WORLD.treePos.z) < 3.6) continue;
      if (Math.hypot(sx - 4.0, sz - -13.65) < 2.45) continue;
      let yC = h * 0.5 + groundedYSink(bd.key, h, -0.05);
      const tr = maxProjectedTexelRatioForSprite(desktopDenseKfs, sx, yC, sz, w, h, bd.key, 1440, 900);
      if (tr > 1.22) {
        const sc = 1.15 / tr;
        if (sc < 0.65) continue;
        h *= sc;
        w = h * spriteAspect(bd.key);
        yC = h * 0.5 + groundedYSink(bd.key, h, -0.05);
      }
      pushSprite({
        key: bd.key,
        band: 'band0',
        x: sx,
        y: yC,
        z: sz,
        width: w,
        height: h,
        flipX,
        rotY: bd.side === 'left' ? 0.05 : -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(sz, 0.04),
        densityTier: bd.tier,
        isSnowdrift: true,
        debugColor: 0x8ea9c4,
      });
    }
  }

  const plan: ScenePlan = {
    mode: 'procedural',
    request: { mode: 'procedural', seed, density, trailBend, corridorWidth, opening },
    trailSamples,
    cameraRigSpec,
    sprites,
    hero: {
      pos: [WORLD.treePos.x, 0, heroZ],
      height: WORLD.treeHeight,
      ySink: -0.05,
      renderOrder: worldZToRenderOrder(heroZ),
    },
    cardinal,
    mistVeils: buildSharedMistVeils(),
    stats: {
      mode: 'procedural',
      opening,
      seed,
      density: Number(density.toFixed(2)),
      trailBend: Number(trailBend.toFixed(2)),
      corridorWidth: Number(corridorWidth.toFixed(2)),
      portalCount: 0,
      band0Count: 0,
      band1Count: 0,
      band2Count: 0,
      band3Count: 0,
      tuftCount: 0,
      cardinalClusterCount: 0,
      shadowCount: 0,
      totalSprites: 0,
      uniqueSpecies: 0,
      minCamClearanceM: 0,
      maxTexelRatio: 0,
      worstTexelSprite: '',
      maxAbsCameraYawDeg: 0,
      maxCamTrailOffsetM: 0,
      heroObscuredAtStart: false,
      heroObscuredAtStartMobile: false,
      generationMs: 0,
      layerRoleViolations: 0,
      layerRoleViolationDetails: [],
      exposureViolations: [],
      cardinalViolations: [],
      worldAnchorViolations: [],
      trailIntersectionViolations: [],
      ghostFadeViolations: [],
    },
  };

  return {
    t0,
    plan,
    pools,
    desktopDenseKfs,
    allViewportTrajectories,
    minTrackedCamClearance,
    cardinal,
  };
}

function applyProceduralSelfHealingPass(
  plan: ScenePlan,
  violations: EdgeExposureViolation[],
  pools: ReturnType<typeof buildSpeciesPools>,
  desktopDenseKfs: TrajectoryKeyframe[],
): boolean {
  const offendingIds = new Set(violations.map((v) => v.id));
  let changed = false;
  for (let i = plan.sprites.length - 1; i >= 0; i--) {
    const sp = plan.sprites[i];
    if (!offendingIds.has(sp.id)) continue;
    const ec = getEffectiveEdgeConstraints(sp.key, sp.flipX);

    if (
      ec.top === 'cover-or-screen' &&
      (sp.band === 'portal' || sp.band === 'band1') &&
      pools.tierABirchesUncut.length > 0
    ) {
      const uncut = pools.tierABirchesUncut[i % pools.tierABirchesUncut.length];
      let newH = Math.min(
        sp.height,
        THREE.MathUtils.clamp(uncut.minH + (uncut.maxH - uncut.minH) * 0.4, 4.2, 5.0),
      );
      let newW = newH * spriteAspect(uncut.key);
      let newYC = newH * 0.5 + groundedYSink(uncut.key, newH, uncut.ySink);
      const r = maxProjectedTexelRatioForSprite(
        desktopDenseKfs,
        sp.x,
        newYC,
        sp.z,
        newW,
        newH,
        uncut.key,
        1440,
        900,
      );
      if (r > 1.23) {
        const sc = 1.18 / r;
        newH *= sc;
        newW = newH * spriteAspect(uncut.key);
        newYC = newH * 0.5 + groundedYSink(uncut.key, newH, uncut.ySink);
      }
      sp.key = uncut.key;
      sp.layerRole = getAssetLayerRole(uncut.key);
      sp.height = newH;
      sp.width = newW;
      sp.y = newYC;
      changed = true;
    } else if (sp.band !== 'cardinalCluster') {
      plan.sprites.splice(i, 1);
      changed = true;
    }
  }
  return changed;
}

function finalizeProceduralScenePlanStats(
  plan: ScenePlan,
  cardinal: CardinalRigSpec,
  minTrackedCamClearance: number,
  finalExposureViolations: EdgeExposureViolation[] | undefined,
  t0: number,
  skipValidation?: boolean,
): ScenePlan {
  // Defensive No-Orphan-Shrub Invariant: prune any non-snowdrift band0/tuft shrub stranded > 1.10m from a surviving trunk!
  const survivingTrunks = plan.sprites.filter((s) => s.band === 'portal' || s.band === 'band1');
  for (let i = plan.sprites.length - 1; i >= 0; i--) {
    const sp = plan.sprites[i];
    if ((sp.band !== 'band0' && sp.band !== 'tuft') || sp.isSnowdrift) continue;
    const anchored = survivingTrunks.some((t) => {
      // Account for portal-birch-canopy-right whose real trunk stands at x + 0.36*w
      const tx = t.key === 'portal-birch-canopy-right' ? t.x + t.width * 0.36 : t.x;
      return Math.hypot(sp.x - tx, sp.z - t.z) <= 1.10;
    });
    if (!anchored) {
      plan.sprites.splice(i, 1);
      finalExposureViolations = undefined;
    }
  }

  // Finalize stats + run (or defer) shared Node 4 validators across ALL 4 viewports!
  plan.stats.portalCount = plan.sprites.filter((s) => s.band === 'portal').length;
  plan.stats.band0Count = plan.sprites.filter((s) => s.band === 'band0').length;
  plan.stats.band1Count = plan.sprites.filter((s) => s.band === 'band1').length;
  plan.stats.band2Count = plan.sprites.filter((s) => s.band === 'band2').length;
  plan.stats.band3Count = plan.sprites.filter((s) => s.band === 'band3').length;
  plan.stats.tuftCount = plan.sprites.filter((s) => s.band === 'tuft').length;
  plan.stats.cardinalClusterCount = plan.sprites.filter((s) => s.band === 'cardinalCluster').length;
  plan.stats.shadowCount =
    plan.sprites.filter((s) => Boolean(s.shadow)).length + cardinal.shadows.length + 3;
  plan.stats.totalSprites = plan.sprites.length;
  plan.stats.uniqueSpecies = new Set(plan.sprites.map((s) => s.key)).size;
  plan.stats.minCamClearanceM = Number(
    (Number.isFinite(minTrackedCamClearance) ? minTrackedCamClearance : 0).toFixed(2),
  );

  if (!skipValidation) {
    runAllPlanValidators(plan, finalExposureViolations);
    plan.validated = true;
    delete plan._cachedExposureViolations;
  } else {
    plan.validated = false;
    plan._cachedExposureViolations = finalExposureViolations;
  }
  plan.stats.generationMs = Number((performance.now() - t0).toFixed(2));
  return plan;
}

export function produceProceduralScenePlan(
  request: SceneLayoutRequest,
  opts?: ProduceScenePlanOptions,
): ScenePlan {
  const { t0, plan, pools, desktopDenseKfs, allViewportTrajectories, minTrackedCamClearance, cardinal } =
    buildProceduralScenePlanCore(request);

  // =========================================================================
  // TARGETED OCCLUSION-AWARE CUT-EDGE SAFETY NET (ONLY ~3-5 cut sprites!)
  // Reuses prebuilt 4-viewport trajectories; lazily projects nearer occluders ONLY when a cut edge enters the frame.
  // =========================================================================
  for (let pass = 0; pass < 2; pass++) {
    const violations = validateCutEdgesWithOcclusion(plan, allViewportTrajectories);
    if (violations.length === 0) break;
    if (!applyProceduralSelfHealingPass(plan, violations, pools, desktopDenseKfs)) break;
  }

  return finalizeProceduralScenePlanStats(
    plan,
    cardinal,
    minTrackedCamClearance,
    undefined,
    t0,
    opts?.skipValidation,
  );
}

/**
 * Time-sliced async version of `produceProceduralScenePlan` for non-blocking boot initialization.
 * Runs O(1) 4-viewport placement border-flush checks + targeted `isCoveredByNearer` cut-edge verification,
 * deferring full `runAllPlanValidators` diagnostics strictly to `?debug=1` / Studio / Playwright / CI.
 */
export async function produceProceduralScenePlanAsync(
  request: SceneLayoutRequest,
  opts?: ProduceScenePlanOptions,
): Promise<ScenePlan> {
  const { t0, plan, pools, desktopDenseKfs, allViewportTrajectories, minTrackedCamClearance, cardinal } =
    buildProceduralScenePlanCore(request);
  await yieldToMain();

  for (let pass = 0; pass < 2; pass++) {
    const violations = validateCutEdgesWithOcclusion(plan, allViewportTrajectories);
    if (violations.length === 0) break;
    if (!applyProceduralSelfHealingPass(plan, violations, pools, desktopDenseKfs)) break;
    await yieldToMain();
  }

  return finalizeProceduralScenePlanStats(
    plan,
    cardinal,
    minTrackedCamClearance,
    undefined,
    t0,
    opts?.skipValidation,
  );
}
