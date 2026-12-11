import * as THREE from 'three';
import {
  WORLD,
  bgMistZToRenderOrder,
  getAlphaBboxNorm,
  getAssetLayerRole,
  getSpriteBaseWorldSpanX,
  getTrunkContactU,
  hasSprite,
  isSnowdriftKey,
  spriteAspect,
  worldZToRenderOrder,
} from '../assetCatalog';
import { buildTrajectoryCameras, solveCameraRig } from '../framing';
import { maxProjectedTexelRatioForSprite, runAllPlanValidators, sampleTrailAtZ } from '../validators';
import type {
  CameraRigSpec,
  CardinalRigSpec,
  MistVeilSpec,
  ProduceScenePlanOptions,
  SceneLayoutRequest,
  ScenePlan,
  SpriteInstanceSpec,
  TrailSample,
} from './types';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Hand-curated S-curve snow trail waypoints (z from +6.2m entry sweeping gracefully beside
 * the left flank of the hero Christmas tree at (+1.65, -22.8) down to -26.4m).
 * Keeps strict zero-intersection clearance left of the hero Christmas tree base AND right of
 * all left-bank trunks while allowing the camera to follow the trail spline closely with low yaw!
 */
const MANUAL_TRAIL_WAYPOINTS_XZ: readonly [number, number][] = [
  [-1.88, 6.2],
  [-1.82, 1.4],
  [-1.85, -3.2],
  [-0.68, -8.0],
  [0.06, -12.4],
  [-0.28, -17.6],
  [-1.02, -22.8],
  [-1.42, -26.4],
];

function buildManualTrailSamples(): TrailSample[] {
  const ctrl = MANUAL_TRAIL_WAYPOINTS_XZ.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.5);
  const steps = 140;
  const samples: TrailSample[] = [];
  let arcLen = 0;
  let prevX = 0;
  let prevZ = 0;

  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const pt = curve.getPoint(f);
    if (i > 0) {
      arcLen += Math.hypot(pt.x - prevX, pt.z - prevZ);
    }
    const clearingOpen = smoothstep(-7.5, -14.5, pt.z);
    const valleyTaper = 1.0 - 0.52 * smoothstep(-20.5, -26.4, pt.z);
    const halfWidth = THREE.MathUtils.lerp(1.18, 1.08, clearingOpen) * valleyTaper;
    samples.push({ x: pt.x, z: pt.z, halfWidth, arcLen });
    prevX = pt.x;
    prevZ = pt.z;
  }
  return samples;
}

export function buildSharedMistVeils(): MistVeilSpec[] {
  return [
    {
      name: 'WhiteMistVeil_DeepInterGrove',
      x: 0.0,
      y: 2.35,
      z: -28.4,
      width: 58.0,
      height: 5.1,
      opacity: 0.52,
      crestHeight: 0.56,
      driftSpeed: 0.068,
      counterSpeed: 0.032,
      phase: 0.6,
      renderOrder: 14.6,
    },
    {
      name: 'WhiteMistVeil_LowSnowline',
      x: 0.0,
      y: 1.15,
      z: -24.28,
      width: 54.0,
      height: 2.95,
      opacity: 0.44,
      crestHeight: 0.58,
      driftSpeed: -0.052,
      counterSpeed: -0.026,
      phase: 2.4,
      renderOrder: 23.4,
    },
    {
      name: 'WhiteMistVeil_ClearingRim',
      x: 0.0,
      y: 2.02,
      z: -24.15,
      width: 56.0,
      height: 4.65,
      opacity: 0.64,
      crestHeight: 0.53,
      driftSpeed: 0.088,
      counterSpeed: -0.042,
      phase: 4.1,
      renderOrder: 23.8,
    },
  ];
}

function groundedYSink(key: string, height: number, minSink = -0.06): number {
  const [, v0] = getAlphaBboxNorm(key);
  // Ensure actual alpha>=96 bottom pixel sits firmly at world y <= -0.02m (zero floating bases!)
  return Math.min(minSink, -(v0 * height + 0.04));
}

/**
 * Node 2 — Manual Layout Producer (?mode=manual, default '/'):
 *  - 100% World-Anchored Forest: every tree, portal trunk, canopy bough, groundcover bush, and
 *    distant grove remains at fixed 3D world coordinates across ALL window widths (zero sliding!).
 *    ONLY the foreground cardinal + immediate shrub-winterberry-perch hedgerow gently adapts for narrow/portrait widths.
 *  - Camera follows the snow trail spline closely with billboard-safe constrained yaw (<= 7.5°).
 *  - Full native 2K textures (<= 1.25x sharpness), zero edge exposures, zero trail intersections,
 *    and clear luminous snow/mist contrast behind the cardinal across all 4 viewports.
 */
export function produceManualScenePlan(
  request: SceneLayoutRequest,
  opts?: ProduceScenePlanOptions,
): ScenePlan {
  const t0 = performance.now();
  const heroZ = -22.8;

  // Camera walks closely along the winding snow trail centerline (<= 0.45m offset, |yaw| <= 7.2°!)
  const cameraRigSpec: CameraRigSpec = {
    desktopPosKnots: [
      [-1.85, 1.50, 4.45],
      [-1.83, 1.52, 0.95],
      [-1.78, 1.54, -2.85],
      [-0.78, 1.56, -6.95],
      [0.10, 1.57, -10.25],
    ],
    mobilePosKnots: [
      [-1.85, 1.54, 4.45],
      [-1.83, 1.56, 0.95],
      [-1.68, 1.60, -2.85],
      [-0.64, 1.65, -6.95],
      [0.22, 1.68, -10.25],
    ],
    desktopLookKnots: [
      [-0.58, 1.94, -16.5],
      [-0.32, 2.00, -18.0],
      [0.08, 2.08, -20.0],
      [0.44, 2.18, -22.0],
      [0.68, 2.24, heroZ],
    ],
    mobileLookKnots: [
      [0.62, 2.34, -16.5],
      [0.46, 2.54, -18.0],
      [0.42, 2.80, -20.0],
      [1.06, 3.06, -22.0],
      [1.46, 3.22, heroZ],
    ],
    narrowLookOffsetX: 0.0,
    walkCurveMode: 'manual',
  };

  const sprites: SpriteInstanceSpec[] = [];
  let seq = 0;

  /** Adds a 100% WORLD-ANCHORED grounded forest sprite (ZERO window-width sliding overrides!). */
  const addGrounded = (opts: {
    key: string;
    band: Exclude<SpriteInstanceSpec['band'], 'cardinalCluster'>;
    height: number;
    x: number;
    z: number;
    flipX?: boolean;
    ySink?: number;
    rotY?: number;
    opacity?: number;
    aerialMist?: number;
    enableNearFade?: boolean;
    orderTie?: number;
    shadowWidthScale?: number;
    shadowDepth?: number;
    shadowStrength?: number;
    shadowOffsetX?: number;
    shadowColorHex?: number;
    wind?: SpriteInstanceSpec['wind'];
    debugColor?: number;
  }) => {
    const role = getAssetLayerRole(opts.key);
    const h = opts.height;
    const w = h * spriteAspect(opts.key);
    const ySink = groundedYSink(opts.key, h, opts.ySink ?? -0.06);
    const isBgMist = role === 'bg-mist';
    const renderOrder = isBgMist
      ? bgMistZToRenderOrder(opts.z, opts.orderTie ?? 0)
      : worldZToRenderOrder(opts.z, opts.orderTie ?? 0);

    const shStr = opts.shadowStrength ?? (isBgMist ? 0.24 : 0.56);
    const isTrunkBand = !isBgMist && (opts.band === 'portal' || opts.band === 'band1');
    sprites.push({
      id: `${opts.band}#${seq++}_${opts.key}`,
      key: opts.key,
      band: opts.band,
      layerRole: role,
      x: opts.x,
      y: h * 0.5 + ySink,
      z: opts.z,
      width: w,
      height: h,
      flipX: Boolean(opts.flipX),
      rotY: opts.rotY ?? 0,
      opacity: opts.opacity ?? 1.0,
      aerialMist: opts.aerialMist ?? 0.0,
      enableNearFade: opts.enableNearFade ?? !isBgMist,
      renderOrder,
      shadow:
        shStr > 0.01
          ? {
              offsetX: opts.shadowOffsetX ?? 0,
              offsetZ: 0.10,
              width: Math.max(isTrunkBand ? 1.95 : 1.25, w * (opts.shadowWidthScale ?? 0.84)),
              depth: opts.shadowDepth ?? Math.min(2.3, Math.max(1.10, w * 0.56)),
              strength: isBgMist ? shStr : Math.min(0.60, Math.max(shStr, 0.54)),
              colorHex: opts.shadowColorHex ?? (isBgMist ? 0xbbc7dd : 0xadbcd6),
              renderOrder: isBgMist ? 2.0 : 3.5,
              collarWidth: isTrunkBand ? Math.max(1.15, w * 0.36) : undefined,
              collarDepth: isTrunkBand ? 0.92 : undefined,
              collarStrength: isTrunkBand ? 0.50 : undefined,
            }
          : undefined,
      wind: opts.wind,
      debugColor: opts.debugColor,
    });
  };

  /** Adds a 100% WORLD-ANCHORED overhead snow-laden pine bough (ZERO window-width sliding!). */
  const addAerialBough = (opts: {
    key: string;
    height: number;
    x: number;
    yCenter: number;
    z: number;
    flipX?: boolean;
    wind: SpriteInstanceSpec['wind'];
    debugColor?: number;
  }) => {
    const h = opts.height;
    const w = h * spriteAspect(opts.key);
    sprites.push({
      id: `band2#${seq++}_${opts.key}`,
      key: opts.key,
      band: 'band2',
      layerRole: getAssetLayerRole(opts.key),
      x: opts.x,
      y: opts.yCenter,
      z: opts.z,
      width: w,
      height: h,
      flipX: Boolean(opts.flipX),
      rotY: 0,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(opts.z),
      wind: opts.wind,
      debugColor: opts.debugColor ?? 0x3b8a6b,
    });
  };

  // =========================================================================
  // 1. DISTANT CLEARING RIM GROVES (layerRole === 'bg-mist', z <= -27.4m, fixed 3D world coords!)
  // =========================================================================
  addGrounded({
    key: 'grove-misty-mixed-a',
    band: 'band3',
    height: 6.2,
    x: 6.2,
    z: -27.4,
    ySink: -0.27,
    rotY: -0.05,
    aerialMist: 0.08,
    shadowStrength: 0.28,
    shadowDepth: 2.0,
    debugColor: 0x7b8f94,
  });
  addGrounded({
    key: 'grove-blue-spruces',
    band: 'band3',
    height: 7.0,
    x: 10.2,
    z: -28.8,
    ySink: -0.18,
    rotY: -0.08,
    aerialMist: 0.16,
    shadowStrength: 0.26,
    debugColor: 0x7b8f94,
  });
  addGrounded({
    key: 'grove-blue-pines',
    band: 'band3',
    height: 5.5,
    x: 4.0,
    z: -30.0,
    ySink: -0.16,
    aerialMist: 0.22,
    shadowStrength: 0.20,
    debugColor: 0x7b8f94,
  });
  addGrounded({
    key: 'grove-sage-spruces',
    band: 'band3',
    height: 5.8,
    x: -6.8,
    z: -27.8,
    ySink: -0.22,
    rotY: 0.08,
    aerialMist: 0.08,
    shadowStrength: 0.28,
    debugColor: 0x657d6c,
  });
  addGrounded({
    key: 'grove-blue-spruces',
    band: 'band3',
    height: 5.2,
    x: -3.2,
    z: -29.6,
    flipX: true,
    ySink: -0.18,
    aerialMist: 0.22,
    shadowStrength: 0.20,
    debugColor: 0x7b8f94,
  });
  addGrounded({
    key: 'grove-misty-spruces',
    band: 'band3',
    height: 6.2,
    x: -10.8,
    z: -28.8,
    flipX: true,
    ySink: -0.20,
    aerialMist: 0.22,
    shadowStrength: 0.20,
    debugColor: 0x7b8f94,
  });
  addGrounded({
    key: 'grove-misty-mixed-b',
    band: 'band3',
    height: 5.6,
    x: 1.0,
    z: -32.2,
    ySink: -0.22,
    aerialMist: 0.30,
    shadowStrength: 0.16,
  });

  // =========================================================================
  // 2. FOREGROUND CARDINAL + BERRY BUSH HEDGEROW (ONLY responsive group!)
  // =========================================================================
  const cardDeskX = 1.94;
  const cardDeskZ = -13.65;
  const cardDeskScale = 0.84;

  // Narrow desktop (1024x768, 900x750 at constant 38° vFov): gentle inward tuck keeping cardinal unclipped!
  const cardNarrowX = 1.44;
  const cardNarrowZ = -14.15;
  const cardNarrowScale = 0.78;

  // Mobile portrait (390x844 at 48° vFov): grounded at y = 0.0, slightly lower/clearer crest
  // below hero tree's lowest-right needle tip (matching proc-mobile-100!) & >= 20px above replay pill!
  const cardMobX = 1.46;
  const cardMobY = 0.0;
  const cardMobZ = -14.70;
  const cardMobScale = 0.57;

  const cardinal: CardinalRigSpec = {
    berryHeight: 2.24,
    desktopPos: [cardDeskX, 0, cardDeskZ],
    desktopScale: cardDeskScale,
    narrowPos: [cardNarrowX, 0, cardNarrowZ],
    narrowScale: cardNarrowScale,
    mobilePos: [cardMobX, cardMobY, cardMobZ],
    mobileScale: cardMobScale,
    renderOrder: worldZToRenderOrder(cardDeskZ, 0.02),
    shadows: [
      { offsetX: 0.45, offsetZ: 0.06, width: 4.4, depth: 2.4, strength: 0.56, rotY: -0.18, colorHex: 0xaab9d4 },
      { offsetX: -0.18, offsetZ: 0.38, width: 2.35, depth: 1.45, strength: 0.46, rotY: -0.24, colorHex: 0xb8c6de },
      { offsetX: 0.62, offsetZ: 0.48, width: 2.55, depth: 1.25, strength: 0.44, rotY: -0.12, colorHex: 0xb8c6de },
      { offsetX: 1.65, offsetZ: -0.35, width: 3.2, depth: 2.2, strength: 0.54, rotY: -0.10, colorHex: 0xaab9d4 },
    ],
  };

  const addHedgerow = (
    key: string,
    localH: number,
    localX: number,
    localZ: number,
    phase: number,
    opts?: { flipX?: boolean; yOffset?: number; ampX?: number; isStatic?: boolean; orderBoost?: number },
  ) => {
    const h = localH * cardDeskScale;
    const w = h * spriteAspect(key);
    const ySink = groundedYSink(key, h, (opts?.yOffset ?? -0.05) * cardDeskScale);
    const worldX = cardDeskX + localX * cardDeskScale;
    const worldZ = cardDeskZ + localZ * cardDeskScale;
    const narrowX = cardNarrowX + localX * cardNarrowScale;
    const mobX = cardMobX + localX * cardMobScale;
    const mobZ = cardMobZ + localZ * cardMobScale;
    const relMobScale = cardMobScale / cardDeskScale;

    sprites.push({
      id: `cardinalCluster#${seq++}_${key}`,
      key,
      band: 'cardinalCluster',
      layerRole: getAssetLayerRole(key),
      x: worldX,
      y: h * 0.5 + ySink,
      z: worldZ,
      width: w,
      height: h,
      flipX: Boolean(opts?.flipX),
      rotY: 0,
      opacity: 1.0,
      enableNearFade: false,
      renderOrder: worldZToRenderOrder(worldZ, (opts?.orderBoost ?? 0) + localX * 0.001),
      wind: opts?.isStatic
        ? undefined
        : {
            rootUv: [0.5, 0.0],
            ampWorld: [opts?.ampX ?? 0.020, 0.005],
            freq: 0.74,
            phase,
            power: 1.7,
          },
      debugColor: 0xc98a7a,
      narrowOffsetX: narrowX - worldX,
      narrowScale: cardNarrowScale / cardDeskScale,
      mobileX: mobX,
      mobileYOffset: 0,
      mobileZ: mobZ,
      mobileScale: relMobScale,
    });
  };

  addHedgerow('shrub-juniper-mound-a', 0.66, -0.22, 0.14, 0.5, { yOffset: -0.05, ampX: 0.012 });
  addHedgerow('sedge-golden-wide-a', 0.96, -0.34, -0.14, 1.2, { yOffset: -0.06, ampX: 0.024 });
  addHedgerow('rocks-mossy-snow-a', 0.74, 0.14, 0.34, 0.0, { yOffset: -0.05, isStatic: true, orderBoost: 0.06 });
  addHedgerow('shrub-holly-berries-a', 0.84, -0.12, 0.04, 0.9, { yOffset: -0.04, ampX: 0.018, orderBoost: 0.05 });

  addHedgerow('bramble-thicket-wide-a', 1.08, 0.46, -0.30, 0.8, { yOffset: -0.05, ampX: 0.018 });
  addHedgerow('shrub-dwarf-pine-a', 1.04, 0.62, -0.06, 1.6, { yOffset: -0.05, ampX: 0.014 });
  addHedgerow('shrub-holly-berries-b', 0.86, 0.50, 0.24, 2.2, { yOffset: -0.05, ampX: 0.018, orderBoost: 0.08 });
  addHedgerow('shrub-juniper-mound-b', 0.68, 0.76, 0.46, 1.9, { yOffset: -0.04, ampX: 0.012, orderBoost: 0.10 });
  addHedgerow('sedge-golden-wide-b', 1.06, 0.18, -0.16, 2.5, { yOffset: -0.05, ampX: 0.024 });

  addHedgerow('shrub-dwarf-pine-b', 1.12, 1.36, 0.04, 2.7, { flipX: true, yOffset: -0.05, ampX: 0.014, orderBoost: 0.06 });
  addHedgerow('sedge-golden-wide-a', 1.08, 1.20, 0.44, 0.4, { flipX: true, yOffset: -0.04, ampX: 0.024, orderBoost: 0.10 });
  addHedgerow('rocks-mossy-snow-b', 0.82, 1.60, 0.34, 0.0, { yOffset: -0.05, isStatic: true, orderBoost: 0.09 });
  addHedgerow('bramble-thicket-wide-b', 1.18, 1.92, -0.14, 1.1, { yOffset: -0.05, ampX: 0.018 });
  addHedgerow('shrub-holly-berries-a', 0.94, 2.02, 0.18, 2.9, { flipX: true, yOffset: -0.05, ampX: 0.018, orderBoost: 0.07 });
  addHedgerow('shrub-juniper-mound-a', 0.76, 2.42, 0.06, 0.3, { flipX: true, yOffset: -0.05, ampX: 0.012 });
  addHedgerow('bramble-thicket-wide-a', 1.24, 2.72, -0.34, 1.7, { flipX: true, yOffset: -0.05, ampX: 0.018 });
  // Continuous right-flank snowbank extension past x=1440 at desktop-35 (eliminates bare-snow gap!)
  addHedgerow('shrub-dwarf-pine-a', 1.16, 3.18, 0.12, 1.4, { flipX: false, yOffset: -0.05, ampX: 0.014, orderBoost: 0.06 });
  addHedgerow('shrub-holly-berries-b', 0.98, 3.68, 0.28, 2.1, { flipX: true, yOffset: -0.05, ampX: 0.018, orderBoost: 0.08 });
  addHedgerow('shrub-juniper-mound-b', 0.84, 4.20, 0.18, 0.7, { flipX: false, yOffset: -0.05, ampX: 0.012, orderBoost: 0.07 });
  addHedgerow('bramble-thicket-wide-b', 1.28, 4.58, -0.18, 1.9, { flipX: true, yOffset: -0.05, ampX: 0.018 });
  addHedgerow('rocks-mossy-snow-a', 0.88, 3.48, 0.42, 0.0, { yOffset: -0.05, isStatic: true, orderBoost: 0.10 });
  addHedgerow('sedge-golden-wide-b', 1.12, 4.05, 0.46, 2.6, { flipX: true, yOffset: -0.05, ampX: 0.022, orderBoost: 0.11 });

  // =========================================================================
  // 2B. WORLD-ANCHORED RIGHT CLEARING WOODLAND BANK (band1/band0, ZERO sliding, CLEAR of cardinal!)
  // =========================================================================
  addGrounded({
    key: 'shrub-dwarf-pine-a',
    band: 'band0',
    height: 1.08,
    x: 4.35,
    z: -14.10,
    ySink: -0.05,
    enableNearFade: false,
    shadowStrength: 0.58,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.015, 0.004], freq: 0.72, phase: 1.1, power: 1.7 },
  });
  addGrounded({
    key: 'bramble-thicket-wide-a',
    band: 'band0',
    height: 1.22,
    x: 5.15,
    z: -14.85,
    flipX: true,
    ySink: -0.05,
    enableNearFade: false,
    shadowStrength: 0.56,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.018, 0.004], freq: 0.70, phase: 2.3, power: 1.7 },
  });
  addGrounded({
    key: 'shrub-holly-berries-a',
    band: 'band0',
    height: 0.98,
    x: 5.75,
    z: -13.55,
    ySink: -0.05,
    enableNearFade: false,
    shadowStrength: 0.56,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.016, 0.004], freq: 0.74, phase: 1.5, power: 1.7 },
  });
  addGrounded({
    key: 'shrub-juniper-mound-b',
    band: 'band0',
    height: 0.88,
    x: 5.95,
    z: -16.15,
    ySink: -0.05,
    enableNearFade: false,
    shadowStrength: 0.52,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.012, 0.003], freq: 0.74, phase: 1.8, power: 1.7 },
  });
  addGrounded({
    key: 'bramble-thicket-wide-b',
    band: 'band0',
    height: 1.18,
    x: 6.75,
    z: -17.95,
    ySink: -0.05,
    enableNearFade: false,
    shadowStrength: 0.50,
  });
  addGrounded({
    key: 'spruce-dense-snowbase',
    band: 'band1',
    height: 4.85,
    x: 6.85,
    z: -14.35,
    ySink: -0.07,
    enableNearFade: false,
    shadowWidthScale: 0.94,
    shadowDepth: 2.3,
    shadowStrength: 0.64,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'pine-sapling-slender-snowbase',
    band: 'band1',
    height: 4.0,
    x: 7.75,
    z: -15.85,
    flipX: true,
    ySink: -0.07,
    enableNearFade: false,
    shadowStrength: 0.58,
    debugColor: 0x657d6c,
  });
  addGrounded({
    key: 'spruce-conical-snowbase',
    band: 'band1',
    height: 5.4,
    x: 8.85,
    z: -17.30,
    flipX: true,
    ySink: -0.07,
    enableNearFade: false,
    shadowWidthScale: 0.92,
    shadowDepth: 2.2,
    shadowStrength: 0.60,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'birch-crooked-frosted-snowbase',
    band: 'band1',
    height: 5.4,
    x: 10.65,
    z: -19.20,
    flipX: true,
    ySink: -0.07,
    enableNearFade: false,
    shadowStrength: 0.54,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'alder-winter-buds-snowbase',
    band: 'band1',
    height: 5.2,
    x: 11.45,
    z: -21.80,
    ySink: -0.07,
    enableNearFade: false,
    shadowStrength: 0.50,
    debugColor: 0x8b7b66,
  });
  addGrounded({
    key: 'spruce-wild-snowbase',
    band: 'band1',
    height: 5.7,
    x: 12.25,
    z: -23.40,
    ySink: -0.08,
    enableNearFade: false,
    shadowStrength: 0.52,
    debugColor: 0x4f7147,
  });

  // =========================================================================
  // 3. BANK 1: WORLD-ANCHORED CATHEDRAL ENTRY PORTAL (Fixed 3D coords, FULL 2K!)
  // =========================================================================
  addGrounded({
    key: 'portal-trunks-left-snowbase',
    band: 'portal',
    height: 3.95,
    x: -4.28,
    z: 0.12,
    ySink: -0.08,
    shadowWidthScale: 0.88,
    shadowDepth: 1.75,
    shadowStrength: 0.64,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'birch-portal-heavy-snowbase',
    band: 'portal',
    height: 4.45,
    x: -3.78,
    z: -0.15,
    ySink: -0.08,
    shadowWidthScale: 0.85,
    shadowDepth: 1.65,
    shadowStrength: 0.64,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'pine-brown-tall-snowbase',
    band: 'portal',
    height: 4.75,
    x: -4.72,
    z: -0.58,
    ySink: -0.08,
    shadowWidthScale: 0.86,
    shadowDepth: 1.85,
    shadowStrength: 0.62,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'shrub-holly-berries-a',
    band: 'band0',
    height: 0.72,
    x: -3.78,
    z: 0.14,
    ySink: -0.05,
    shadowStrength: 0.56,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.018, 0.004], freq: 0.78, phase: 1.5, power: 1.7 },
    debugColor: 0x657d6c,
  });
  addGrounded({
    key: 'sedge-golden-wide-a',
    band: 'band0',
    height: 0.86,
    x: -3.28,
    z: 0.22,
    ySink: -0.05,
    shadowStrength: 0.48,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.026, 0.005], freq: 0.88, phase: 0.6, power: 1.75 },
  });
  addGrounded({
    key: 'shrub-juniper-mound-a',
    band: 'band0',
    height: 0.64,
    x: -3.38,
    z: -0.78,
    ySink: -0.04,
    shadowStrength: 0.52,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.012, 0.003], freq: 0.72, phase: 0.9, power: 1.7 },
  });

  // Overhanging left snowy pine bough (world-anchored, cut left edge covered by left portal trunks!)
  addAerialBough({
    key: 'bough-spruce-heavy-left',
    height: 1.88,
    x: -3.14,
    yCenter: 3.14,
    z: -0.35,
    wind: { rootUv: [0.0, 0.85], ampWorld: [0.032, 0.014], freq: 0.60, phase: 0.9, power: 1.6 },
  });

  // Left near-mid birch trio & bramble hugging the left bend (clear left of trail!)
  addGrounded({
    key: 'birch-trio-snowbase',
    band: 'portal',
    height: 4.65,
    x: -4.54,
    z: -1.75,
    ySink: -0.08,
    shadowStrength: 0.60,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'bramble-thicket-wide-a',
    band: 'band0',
    height: 0.84,
    x: -3.72,
    z: -1.55,
    ySink: -0.05,
    shadowStrength: 0.52,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.018, 0.004], freq: 0.74, phase: 2.1, power: 1.7 },
  });

  // Iconic sweeping right foreground cathedral birch arch (world-anchored, trunk at x=[+0.78,+1.43] clear of trail!)
  {
    const h = 4.30;
    const w = h * spriteAspect('portal-birch-canopy-right');
    sprites.push({
      id: `portal#${seq++}_portal-birch-canopy-right`,
      key: 'portal-birch-canopy-right',
      band: 'portal',
      layerRole: getAssetLayerRole('portal-birch-canopy-right'),
      x: -0.25,
      y: h * 0.5 - 0.24,
      z: -0.52,
      width: w,
      height: h,
      flipX: false,
      rotY: 0,
      opacity: 1.0,
      enableNearFade: true,
      renderOrder: worldZToRenderOrder(-0.52),
      shadow: {
        offsetX: w * 0.28,
        offsetZ: 0.10,
        width: w * 0.72,
        depth: 1.85,
        strength: 0.64,
        colorHex: 0x94a5c7,
        renderOrder: 3.5,
        collarWidth: 1.42,
        collarDepth: 1.05,
        collarStrength: 0.68,
      },
      wind: {
        rootUv: [0.76, 0.82],
        ampWorld: [0.034, 0.013],
        freq: 0.54,
        phase: 0.4,
        power: 1.65,
        regionMask: [0.0, 0.72, 0.64, 1.0],
      },
      debugColor: 0x8b7b66,
    });
  }

  // Right entry birch arch root groundcover (strictly anchored around birch trunk at x ≈ +1.15!)
  addGrounded({
    key: 'shrub-holly-berries-b',
    band: 'band0',
    height: 0.76,
    x: 0.82,
    z: -0.45,
    flipX: true,
    ySink: -0.05,
    shadowStrength: 0.56,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.018, 0.004], freq: 0.74, phase: 2.4, power: 1.7 },
  });
  addGrounded({
    key: 'rocks-mossy-snow-a',
    band: 'band0',
    height: 0.66,
    x: 0.46,
    z: -0.32,
    ySink: -0.04,
    shadowStrength: 0.56,
  });
  addGrounded({
    key: 'sedge-golden-wide-b',
    band: 'band0',
    height: 0.86,
    x: 0.66,
    z: -0.38,
    ySink: -0.05,
    shadowStrength: 0.50,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.026, 0.005], freq: 0.85, phase: 1.2, power: 1.75 },
  });
  addGrounded({
    key: 'shrub-dwarf-pine-b',
    band: 'band0',
    height: 0.82,
    x: 1.22,
    z: -0.72,
    ySink: -0.05,
    shadowStrength: 0.52,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.015, 0.004], freq: 0.78, phase: 2.6, power: 1.7 },
  });

  // Right overhead canopy bough strictly BEHIND right foreground birch trunk (world-anchored!)
  addAerialBough({
    key: 'bough-spruce-heavy-right',
    height: 2.02,
    x: 1.05,
    yCenter: 3.22,
    z: -1.12,
    wind: { rootUv: [1.0, 0.85], ampWorld: [0.032, 0.014], freq: 0.58, phase: 2.2, power: 1.6 },
  });

  // Right entry flanking spruce & leaning twin birches (world-anchored!)
  addGrounded({
    key: 'spruce-dense-snowbase',
    band: 'portal',
    height: 4.55,
    x: 1.68,
    z: -1.52,
    ySink: -0.06,
    shadowWidthScale: 0.90,
    shadowDepth: 2.1,
    shadowStrength: 0.62,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'birch-lean-pair-snowbase',
    band: 'portal',
    height: 5.75,
    x: 2.25,
    z: -1.95,
    ySink: -0.08,
    shadowStrength: 0.58,
    debugColor: 0xa9957b,
  });

  // =========================================================================
  // 4. BANK 2: WORLD-ANCHORED MID S-BEND CURVING WOODS (ALL Tier-A 2K, ZERO trail intersection!)
  // =========================================================================
  addGrounded({
    key: 'birch-crooked-frosted-snowbase',
    band: 'band1',
    height: 4.30,
    x: -4.35,
    z: -3.75,
    ySink: -0.08,
    shadowStrength: 0.58,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'spruce-conical-snowbase',
    band: 'band1',
    height: 3.95,
    x: -4.42,
    z: -5.25,
    ySink: -0.06,
    shadowWidthScale: 0.92,
    shadowDepth: 2.0,
    shadowStrength: 0.62,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'pine-sapling-slender-snowbase',
    band: 'band1',
    height: 3.35,
    x: -3.45,
    z: -4.45,
    ySink: -0.06,
    shadowStrength: 0.54,
    debugColor: 0x657d6c,
  });
  addGrounded({
    key: 'deciduous-spreading-forks-snowbase',
    band: 'band1',
    height: 4.35,
    x: -3.95,
    z: -6.55,
    ySink: -0.08,
    shadowStrength: 0.56,
    debugColor: 0x8b7b66,
  });
  addGrounded({
    key: 'spruce-conical-snowbase',
    band: 'band1',
    height: 4.35,
    x: -4.65,
    z: -7.55,
    ySink: -0.08,
    shadowStrength: 0.60,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'spruce-dense-snowbase',
    band: 'band1',
    height: 3.95,
    x: -2.92,
    z: -7.85,
    flipX: true,
    ySink: -0.08,
    shadowWidthScale: 0.92,
    shadowDepth: 1.9,
    shadowStrength: 0.62,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'bramble-thicket-wide-a',
    band: 'band0',
    height: 0.84,
    x: -2.65,
    z: -7.68,
    ySink: -0.05,
    shadowStrength: 0.52,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.018, 0.004], freq: 0.74, phase: 1.3, power: 1.7 },
  });
  addGrounded({
    key: 'sedge-golden-wide-a',
    band: 'band0',
    height: 0.88,
    x: -2.28,
    z: -7.62,
    ySink: -0.05,
    shadowStrength: 0.48,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.024, 0.005], freq: 0.82, phase: 1.8, power: 1.75 },
  });
  addGrounded({
    key: 'rocks-mossy-snow-b',
    band: 'band0',
    height: 0.68,
    x: -2.85,
    z: -7.52,
    flipX: true,
    ySink: -0.04,
    shadowStrength: 0.56,
  });

  // Right inner-bend bank (ALL Tier-A 2K sprites, world-anchored, clear of trail!)
  addGrounded({
    key: 'alder-winter-buds-snowbase',
    band: 'band1',
    height: 4.42,
    x: 0.58,
    z: -4.15,
    ySink: -0.07,
    shadowWidthScale: 0.78,
    shadowDepth: 1.5,
    shadowStrength: 0.58,
    debugColor: 0x8b7b66,
  });
  addGrounded({
    key: 'sedge-golden-wide-b',
    band: 'tuft',
    height: 0.84,
    x: 0.36,
    z: -4.02,
    ySink: -0.05,
    shadowStrength: 0.50,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.025, 0.005], freq: 0.86, phase: 0.4, power: 1.75 },
  });
  addGrounded({
    key: 'spruce-dense-snowbase',
    band: 'band1',
    height: 4.65,
    x: 1.62,
    z: -4.95,
    flipX: true,
    ySink: -0.07,
    shadowWidthScale: 0.92,
    shadowDepth: 2.1,
    shadowStrength: 0.62,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'shrub-dwarf-pine-a',
    band: 'band0',
    height: 0.82,
    x: 1.02,
    z: -4.65,
    ySink: -0.05,
    shadowStrength: 0.56,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.016, 0.004], freq: 0.74, phase: 1.9, power: 1.7 },
  });
  addGrounded({
    key: 'shrub-juniper-mound-b',
    band: 'band0',
    height: 0.62,
    x: 0.52,
    z: -4.35,
    ySink: -0.04,
    shadowStrength: 0.52,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.012, 0.003], freq: 0.78, phase: 0.9, power: 1.7 },
  });
  addGrounded({
    key: 'deciduous-spreading-forks-snowbase',
    band: 'band1',
    height: 5.25,
    x: 2.95,
    z: -5.85,
    flipX: true,
    ySink: -0.07,
    shadowStrength: 0.58,
    debugColor: 0xa9957b,
  });
  addAerialBough({
    key: 'bough-pine-frosted-right',
    height: 1.68,
    x: 2.45,
    yCenter: 3.40,
    z: -6.05,
    wind: { rootUv: [1.0, 0.65], ampWorld: [0.028, 0.011], freq: 0.62, phase: 1.4, power: 1.65 },
  });
  addGrounded({
    key: 'birch-crooked-frosted-snowbase',
    band: 'band1',
    height: 4.65,
    x: 1.55,
    z: -6.85,
    ySink: -0.07,
    shadowWidthScale: 0.80,
    shadowDepth: 1.6,
    shadowStrength: 0.58,
    debugColor: 0xa9957b,
  });

  // =========================================================================
  // 5. BANK 3: CLEARING-THRESHOLD RIGHT WOODS + OUTER FLANKS (Revealed naturally on wide screens!)
  // =========================================================================
  addGrounded({
    key: 'spruce-conical-snowbase',
    band: 'band1',
    height: 4.95,
    x: 2.58,
    z: -7.22,
    ySink: -0.07,
    shadowWidthScale: 0.92,
    shadowDepth: 2.1,
    shadowStrength: 0.62,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'bramble-thicket-wide-b',
    band: 'band0',
    height: 0.92,
    x: 1.88,
    z: -7.05,
    ySink: -0.05,
    shadowStrength: 0.54,
    wind: { rootUv: [0.5, 0.0], ampWorld: [0.018, 0.004], freq: 0.72, phase: 2.7, power: 1.7 },
  });
  addGrounded({
    key: 'birch-triple-slender-snowbase',
    band: 'band1',
    height: 5.55,
    x: 3.78,
    z: -7.25,
    ySink: -0.07,
    shadowStrength: 0.56,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'spruce-wild-snowbase',
    band: 'band1',
    height: 5.05,
    x: 4.85,
    z: -7.10,
    ySink: -0.07,
    shadowStrength: 0.58,
    debugColor: 0x4f7147,
  });

  // Outer-flank woodland depth (fixed world coords -> widening the browser reveals lush deeper forest!)
  addGrounded({
    key: 'spruce-dense-snowbase',
    band: 'band1',
    height: 4.95,
    x: -5.85,
    z: -1.45,
    flipX: true,
    ySink: -0.07,
    shadowStrength: 0.56,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'spruce-wild-snowbase',
    band: 'band1',
    height: 4.85,
    x: -6.45,
    z: -4.85,
    ySink: -0.07,
    shadowStrength: 0.54,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'birch-crooked-frosted-snowbase',
    band: 'band1',
    height: 5.15,
    x: -6.95,
    z: -8.65,
    flipX: true,
    ySink: -0.07,
    shadowStrength: 0.52,
    debugColor: 0xa9957b,
  });
  addGrounded({
    key: 'spruce-conical-snowbase',
    band: 'band1',
    height: 4.85,
    x: 3.65,
    z: -1.35,
    flipX: true,
    ySink: -0.07,
    shadowStrength: 0.56,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'spruce-wild-snowbase',
    band: 'band1',
    height: 5.15,
    x: 4.65,
    z: -3.65,
    ySink: -0.07,
    shadowStrength: 0.54,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'spruce-dense-snowbase',
    band: 'band1',
    height: 5.25,
    x: 6.25,
    z: -6.45,
    flipX: true,
    ySink: -0.07,
    shadowStrength: 0.54,
    debugColor: 0x4f7147,
  });
  addGrounded({
    key: 'pine-frosted-slender-a-snowbase',
    band: 'band1',
    height: 4.65,
    x: -9.4,
    z: -11.4,
    ySink: -0.07,
    shadowStrength: 0.42,
  });
  addGrounded({
    key: 'pine-frosted-slender-b-snowbase',
    band: 'band1',
    height: 4.85,
    x: 8.6,
    z: -11.2,
    ySink: -0.07,
    shadowStrength: 0.42,
  });

  // =========================================================================
  // MANUAL MODE GROUND CLUTTER TIERS (0..2.0x) + SHEET 3 SNOWDRIFTS (0..2.0x)
  // =========================================================================
  const manualTrailSamples = buildManualTrailSamples();
  const manualRigDesk = solveCameraRig(cameraRigSpec, 1440 / 900);
  const manualDesktopKfs = buildTrajectoryCameras(
    manualRigDesk,
    Array.from({ length: 17 }, (_, i) => i / 16),
  );
  const manualClearsTrail = (
    x: number,
    z: number,
    w: number,
    key: string,
    flipX: boolean,
    pad = 0.12,
  ): boolean => {
    const tr = sampleTrailAtZ(manualTrailSamples, z);
    if (!tr) return true;
    const [b0, b1] = getSpriteBaseWorldSpanX(x, w, key, flipX);
    const halfClear = tr.halfWidth * 0.62 + pad;
    return b1 < tr.x - halfClear || b0 > tr.x + halfClear;
  };

  {
    const baseClutter = sprites.filter(
      (s) => (s.band === 'band0' || s.band === 'tuft') && !s.isSnowdrift && !isSnowdriftKey(s.key),
    );
    for (let i = 0; i < baseClutter.length; i++) {
      const frac = (i + 0.65) / Math.max(1, baseClutter.length);
      baseClutter[i].densityTier = Number(THREE.MathUtils.clamp(frac * 0.96, 0.05, 0.99).toFixed(3));
    }

    // Extra lush groundcover clutter wave (densityTier 1.06..1.96)
    const manualLushClutter: Array<{ key: string; x: number; z: number; h: number; flipX?: boolean; tier: number }> = [
      { key: 'shrub-juniper-mound-a', x: -3.95, z: -0.55, h: 0.56, tier: 1.08 },
      { key: 'shrub-holly-berries-b', x: 1.55, z: -1.10, h: 0.68, flipX: true, tier: 1.18 },
      { key: 'sedge-golden-wide-a', x: -4.25, z: -3.20, h: 0.72, tier: 1.28 },
      { key: 'rocks-mossy-snow-a', x: 2.35, z: -3.65, h: 0.58, tier: 1.38 },
      { key: 'shrub-dwarf-pine-b', x: -4.15, z: -5.80, h: 0.78, flipX: true, tier: 1.48 },
      { key: 'bramble-thicket-wide-a', x: 2.95, z: -5.95, h: 0.72, tier: 1.58 },
      { key: 'shrub-holly-berries-a', x: -3.65, z: -8.30, h: 0.66, tier: 1.68 },
      { key: 'shrub-juniper-mound-b', x: 3.45, z: -8.50, h: 0.58, flipX: true, tier: 1.78 },
      { key: 'sedge-golden-wide-b', x: -5.25, z: -12.60, h: 0.78, tier: 1.88 },
      { key: 'rocks-mossy-snow-b', x: -5.85, z: -15.40, h: 0.62, flipX: true, tier: 1.96 },
    ];
    for (const lc of manualLushClutter) {
      if (!hasSprite(lc.key)) continue;
      let h = lc.h;
      let w = h * spriteAspect(lc.key);
      const flipX = Boolean(lc.flipX);
      if (!manualClearsTrail(lc.x, lc.z, w, lc.key, flipX, 0.14)) continue;
      let yC = h * 0.5 - 0.05;
      const tr = maxProjectedTexelRatioForSprite(manualDesktopKfs, lc.x, yC, lc.z, w, h, lc.key, 1440, 900);
      if (tr > 1.22) {
        const sc = 1.15 / tr;
        if (sc < 0.65) continue;
        h *= sc;
        w = h * spriteAspect(lc.key);
        yC = h * 0.5 - 0.05;
      }
      sprites.push({
        id: `band0#${sprites.length}_${lc.key}`,
        key: lc.key,
        band: 'band0',
        layerRole: getAssetLayerRole(lc.key),
        x: lc.x,
        y: yC,
        z: lc.z,
        width: w,
        height: h,
        flipX,
        rotY: lc.x < 0 ? 0.05 : -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(lc.z, 0.05),
        shadow: { width: w * 1.06, depth: Math.min(1.6, w * 0.65), strength: 0.52, colorHex: 0xbcc8de },
        densityTier: lc.tier,
        debugColor: 0x657d6c,
      });
    }

    // Sheet 3 Trunk-Base Collars for exposed Manual corridor trunks
    const bareCollarKeys = new Set([
      'birch-trio-snowbase',
      'pine-brown-tall-snowbase',
      'pine-sapling-slender-snowbase',
      'portal-trunks-left-snowbase',
      'birch-triple-slender-snowbase',
      'birch-portal-heavy-snowbase',
      'birch-crooked-frosted-snowbase',
    ]);
    const hasRootsMound = hasSprite('snowdrift-mossy-roots');
    const hasSnowSaddle = hasSprite('snowdrift-trunk-saddle');
    const manualCollarTrunks = sprites
      .filter((s) => (s.band === 'portal' || s.band === 'band1') && bareCollarKeys.has(s.key) && s.z <= 1.5 && s.z >= -16.5)
      .sort((a, b) => b.z - a.z);
    let cIdx = 0;
    for (const trunk of manualCollarTrunks) {
      if ((!hasRootsMound && !hasSnowSaddle) || cIdx >= 10) break;
      const [u0, u1] = getTrunkContactU(trunk.key, trunk.flipX);
      const sx = trunk.x + ((u0 + u1) * 0.5 - 0.5) * trunk.width;
      const sz = trunk.z + 0.04;
      const preferRoots = trunk.key === 'pine-brown-tall-snowbase' || trunk.key === 'pine-sapling-slender-snowbase';
      const key = preferRoots
        ? (hasRootsMound ? 'snowdrift-mossy-roots' : 'snowdrift-trunk-saddle')
        : (cIdx % 2 === 0 && hasSnowSaddle ? 'snowdrift-trunk-saddle' : (hasRootsMound ? 'snowdrift-mossy-roots' : 'snowdrift-trunk-saddle'));
      const flipX = cIdx % 2 === 1;
      const isSaddle = key === 'snowdrift-trunk-saddle';
      const trunkSpanW = Math.max(0.32, (u1 - u0) * trunk.width);
      let h = isSaddle
        ? THREE.MathUtils.clamp(0.18 + trunkSpanW * 0.08, 0.18, 0.24)
        : THREE.MathUtils.clamp(0.34 + trunkSpanW * 0.18, 0.32, 0.46);
      const collarDrop = (h: number) => Math.max(0.09, h * 0.23);
      const [, trunkV0] = getAlphaBboxNorm(trunk.key);
      const trunkBaseY = trunk.y - trunk.height * 0.5 + trunkV0 * trunk.height;
      let w = h * spriteAspect(key) * (isSaddle ? 1.18 : 1.0);
      if (!manualClearsTrail(sx, sz, w * 0.88, key, flipX, 0.08)) continue;
      if (Math.hypot(sx - 4.0, sz - -13.65) < 2.2) continue;
      // Anchor collar opaque core (vUv.y >= 0.24) right at/below trunkBaseY so ZERO dark trunk stump peeks underneath!
      let yC = trunkBaseY + h * 0.5 - collarDrop(h);
      const tr = maxProjectedTexelRatioForSprite(manualDesktopKfs, sx, yC, sz, w, h, key, 1440, 900);
      if (tr > 1.22) {
        const sc = 1.15 / tr;
        if (sc < 0.62) continue;
        h *= sc;
        w = h * spriteAspect(key) * (isSaddle ? 1.18 : 1.0);
        yC = trunkBaseY + h * 0.5 - collarDrop(h);
      }
      const tier = cIdx < 6 ? Number((0.12 + (cIdx / 5) * 0.82).toFixed(3)) : Number((1.12 + ((cIdx - 6) / 3) * 0.78).toFixed(3));
      sprites.push({
        id: `band0#${sprites.length}_${key}`,
        key,
        band: 'band0',
        layerRole: getAssetLayerRole(key),
        x: sx,
        y: yC,
        z: sz,
        width: w,
        height: h,
        flipX,
        rotY: trunk.rotY * 0.5,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: Number((trunk.renderOrder + 0.05).toFixed(3)),
        densityTier: tier,
        isSnowdrift: true,
        debugColor: 0x8ea9c4,
      });
      cIdx++;
    }

    // Sheet 3 Corridor Snowbanks & Clearing Drifts (Manual mode — tucked tightly into flank hedgerows!)
    const manualDrifts: Array<{ key: string; x: number; z: number; h: number; flipX?: boolean; tier: number }> = [
      { key: 'snowdrift-pine-needles', x: -4.45, z: -1.60, h: 0.36, tier: 0.22 },
      { key: 'snowdrift-windswept-sedge', x: 2.35, z: -2.55, h: 0.48, flipX: true, tier: 0.38 },
      { key: 'log-fallen-birch-snow', x: -4.55, z: -4.90, h: 0.52, tier: 0.54 },
      { key: 'snowdrift-stones-twigs', x: 3.10, z: -6.20, h: 0.48, flipX: true, tier: 0.70 },
      { key: 'snowdrift-pine-needles', x: -5.35, z: -11.80, h: 0.40, tier: 0.86 },
      { key: 'log-fallen-birch-snow', x: -5.85, z: -15.20, h: 0.56, flipX: true, tier: 0.96 },
      { key: 'snowdrift-stones-twigs', x: -4.15, z: -3.30, h: 0.46, tier: 1.16 },
      { key: 'snowdrift-windswept-sedge', x: 3.45, z: -8.10, h: 0.52, tier: 1.38 },
      { key: 'snowdrift-stones-twigs', x: -5.45, z: -13.40, h: 0.48, flipX: true, tier: 1.62 },
      { key: 'snowdrift-pine-needles', x: 6.65, z: -17.20, h: 0.46, tier: 1.88 },
    ];
    for (const md of manualDrifts) {
      if (!hasSprite(md.key)) continue;
      let h = md.h;
      let w = h * spriteAspect(md.key);
      const flipX = Boolean(md.flipX);
      if (!manualClearsTrail(md.x, md.z, w, md.key, flipX, 0.14)) continue;
      if (Math.hypot(md.x - 4.0, md.z - -13.65) < 2.35) continue;
      let yC = h * 0.5 - 0.05;
      const tr = maxProjectedTexelRatioForSprite(manualDesktopKfs, md.x, yC, md.z, w, h, md.key, 1440, 900);
      if (tr > 1.22) {
        const sc = 1.15 / tr;
        if (sc < 0.65) continue;
        h *= sc;
        w = h * spriteAspect(md.key);
        yC = h * 0.5 - 0.05;
      }
      sprites.push({
        id: `band0#${sprites.length}_${md.key}`,
        key: md.key,
        band: 'band0',
        layerRole: getAssetLayerRole(md.key),
        x: md.x,
        y: yC,
        z: md.z,
        width: w,
        height: h,
        flipX,
        rotY: md.x < 0 ? 0.05 : -0.05,
        opacity: 1.0,
        enableNearFade: true,
        renderOrder: worldZToRenderOrder(md.z, 0.04),
        densityTier: md.tier,
        isSnowdrift: true,
        debugColor: 0x8ea9c4,
      });
    }
  }

  const uniqueSpecies = new Set(sprites.map((s) => s.key)).size;
  const shadowCount = sprites.filter((s) => Boolean(s.shadow)).length + cardinal.shadows.length + 3;

  const plan: ScenePlan = {
    mode: 'manual',
    request: { ...request, mode: 'manual' },
    trailSamples: manualTrailSamples,
    cameraRigSpec,
    sprites,
    hero: {
      pos: [1.65, 0, heroZ],
      height: WORLD.treeHeight,
      ySink: -0.05,
      renderOrder: worldZToRenderOrder(heroZ),
    },
    cardinal,
    mistVeils: buildSharedMistVeils(),
    stats: {
      mode: 'manual',
      opening: request.opening,
      seed: request.seed,
      density: request.density,
      trailBend: request.trailBend,
      corridorWidth: request.corridorWidth ?? 1.0,
      portalCount: sprites.filter((s) => s.band === 'portal').length,
      band0Count: sprites.filter((s) => s.band === 'band0').length,
      band1Count: sprites.filter((s) => s.band === 'band1').length,
      band2Count: sprites.filter((s) => s.band === 'band2').length,
      band3Count: sprites.filter((s) => s.band === 'band3').length,
      tuftCount: sprites.filter((s) => s.band === 'tuft').length,
      cardinalClusterCount: sprites.filter((s) => s.band === 'cardinalCluster').length,
      shadowCount,
      totalSprites: sprites.length,
      uniqueSpecies,
      minCamClearanceM: 2.35,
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

  if (!opts?.skipValidation) {
    runAllPlanValidators(plan);
    plan.validated = true;
  } else {
    plan.validated = false;
  }
  plan.stats.generationMs = Number((performance.now() - t0).toFixed(2));
  return plan;
}
