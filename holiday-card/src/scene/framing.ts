import * as THREE from 'three';
import { worldZToRenderOrder } from './runtimeCatalog';
import type { CameraRigSpec, CardinalRigSpec, SpriteInstanceSpec, TrailSample } from './layout/types';

export const REFERENCE_DESKTOP_FOV_DEG = 38;
export const REFERENCE_DESKTOP_ASPECT = 1.60;
export const TALL_SPREAD_MAX_FOV_DEG = 46;
export const MAX_VERTICAL_FOV_DEG = 48;
export const MAX_CAMERA_YAW_DEG = 7.5;
export const PORTRAIT_BREAKPOINT_ASPECT = 0.78;
export const TALL_SPREAD_MAX_ASPECT = 1.05;

export interface AuditViewport {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly aspect: number;
}

export const AUDIT_VIEWPORTS: readonly AuditViewport[] = [
  { name: '1440x900', width: 1440, height: 900, aspect: 1440 / 900 },
  { name: '1024x768', width: 1024, height: 768, aspect: 1024 / 768 },
  { name: '900x750', width: 900, height: 750, aspect: 900 / 750 },
  { name: '390x844', width: 390, height: 844, aspect: 390 / 844 },
] as const;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Smooth tall-narrow-spread relief factor across aspect ∈ [0.78, 1.05]:
 *  - Strictly 0 for aspect >= 1.05 (so 900x750 [1.20], 1024x768 [1.33], and 1440x900 [1.60] stay bit-identical!)
 *  - Strictly 0 for aspect < 0.78 (portrait mode takes over atomically with CSS @container stage (aspect-ratio < 0.78))
 *  - Rises smoothly toward 1.0 at aspect = 0.78 so tall half-screen spreads (720x900, 780x900, 830x900) keep
 *    hero tree, Star of Bethlehem, left copy column, and entrance cardinal 100% unclipped.
 */
export function getTallSpreadFactor(aspect: number): number {
  if (aspect < PORTRAIT_BREAKPOINT_ASPECT || aspect >= TALL_SPREAD_MAX_ASPECT) return 0;
  const tLin = THREE.MathUtils.clamp(
    (TALL_SPREAD_MAX_ASPECT - aspect) / (TALL_SPREAD_MAX_ASPECT - PORTRAIT_BREAKPOINT_ASPECT),
    0,
    1,
  );
  return THREE.MathUtils.lerp(
    smoothstep(TALL_SPREAD_MAX_ASPECT, PORTRAIT_BREAKPOINT_ASPECT, aspect),
    tLin,
    0.45,
  );
}

/**
 * Node 3 — Physical Fixed Desktop Lens + Tall-Spread & Portrait Breathing:
 *  - Across ALL wide/narrow landscape viewports (aspect >= 1.05: 900x750, 1024x768, 1440x900),
 *    vertical FOV stays strictly constant at 38° so resizing never rescales landscape framing.
 *  - Across tall narrow spreads (aspect ∈ [0.78, 1.05]: 720x900, 780x900, 830x900), vFov gently
 *    opens from 38° up to 46° so side-by-side copy + hero tree + entrance cardinal never clip.
 *  - Below aspect = 0.78 (all portrait viewports: 700x900, 650x900, 580x900, 390x844), vFov holds
 *    at 48° in lockstep with CSS @container stage (aspect-ratio < 0.78) for centered vertical breathing.
 */
export function solveVerticalFovDeg(aspect: number): number {
  if (aspect < PORTRAIT_BREAKPOINT_ASPECT) {
    return MAX_VERTICAL_FOV_DEG;
  }
  const tall = getTallSpreadFactor(aspect);
  return THREE.MathUtils.lerp(REFERENCE_DESKTOP_FOV_DEG, TALL_SPREAD_MAX_FOV_DEG, tall);
}

/** Smooth narrow-desktop transition factor: 0 at aspect >= 1.55, 1 at aspect <= 1.05. */
export function getNarrowFactor(aspect: number): number {
  return smoothstep(1.55, 1.05, aspect);
}

/** Portrait layout switch synchronized 1:1 with CSS @container stage (aspect-ratio < 0.78). */
export function getPortraitFactor(aspect: number): number {
  return aspect < PORTRAIT_BREAKPOINT_ASPECT ? 1 : 0;
}

/** Computes horizontal camera heading yaw around -Z in degrees (+right, -left). */
export function computeCameraYawDeg(pos: THREE.Vector3, look: THREE.Vector3): number {
  const dz = Math.max(0.001, -(look.z - pos.z));
  return THREE.MathUtils.radToDeg(Math.atan2(look.x - pos.x, dz));
}

/**
 * Softly constrains camera yaw around -Z within [-maxYawDeg, +maxYawDeg] so 2D watercolor
 * billboards never foreshorten into thin cards while still leaning gently into trail curves.
 */
export function clampLookTargetYaw(
  pos: THREE.Vector3,
  look: THREE.Vector3,
  maxYawDeg = MAX_CAMERA_YAW_DEG,
): THREE.Vector3 {
  const dz = Math.max(0.001, -(look.z - pos.z));
  const maxDx = dz * Math.tan(THREE.MathUtils.degToRad(maxYawDeg));
  const dx = look.x - pos.x;
  if (Math.abs(dx) > maxDx) {
    look.x = pos.x + Math.sign(dx) * maxDx;
  }
  return look;
}

export interface FramingFactors {
  aspect: number;
  fov: number;
  narrowFactor: number;
  tallFactor: number;
  portraitFactor: number;
}

export function solveFramingFactors(aspect: number): FramingFactors {
  const safeAspect = Math.max(0.35, aspect);
  return {
    aspect: safeAspect,
    fov: solveVerticalFovDeg(safeAspect),
    narrowFactor: getNarrowFactor(safeAspect),
    tallFactor: getTallSpreadFactor(safeAspect),
    portraitFactor: getPortraitFactor(safeAspect),
  };
}

export interface SolvedCameraRig extends FramingFactors {
  posCurve: THREE.CatmullRomCurve3;
  lookCurve: THREE.CatmullRomCurve3;
  walkCurveMode: 'manual' | 'procedural';
}

/**
 * Near-uniform steady-cruise walk progress mapping p ∈ [0, 1] -> spline parameter u ∈ [0, 1]:
 *  - Constant unhurried velocity across p ∈ [0.00, 0.84] (du/dp ≈ 1.059 — zero startup stall
 *    and zero mid-walk speed surge, eliminating double-S-curve compounding with autoplay!)
 *  - Smooth C1 cosine arrival cushion across p ∈ [0.84, 1.00] tapering gently from 1.0 -> 0.30.
 */
export function evalWalkU(progress: number, _mode?: 'manual' | 'procedural'): number {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const pCruiseEnd = 0.84;
  const vEnd = 0.30;
  const decelSpan = 1.0 - pCruiseEnd;
  const totalArea = pCruiseEnd + decelSpan * (vEnd + (1.0 - vEnd) * 0.5);

  if (p <= pCruiseEnd) {
    return p / totalArea;
  }
  const s = (p - pCruiseEnd) / decelSpan;
  const decelArea =
    decelSpan * (vEnd * s + (1.0 - vEnd) * 0.5 * (s + Math.sin(Math.PI * s) / Math.PI));
  return THREE.MathUtils.clamp((pCruiseEnd + decelArea) / totalArea, 0, 1);
}

/**
 * Steady-cruise autoplay ease t ∈ [0, 1] -> progress p ∈ [0, 1]:
 *  - t ∈ [0.00, 0.10]: crisp gentle startup ramp from 0.38 -> 1.00 walking pace (unmistakable start!)
 *  - t ∈ [0.10, 0.78]: exact 1.00 steady unhurried cruise (ZERO middle speed spike!)
 *  - t ∈ [0.78, 1.00]: smooth cosine cushion tapering down to 0.00 rest in the clearing!
 */
export function steadyWalkEase(tRaw: number): number {
  const t = THREE.MathUtils.clamp(tRaw, 0, 1);
  const tRamp = 0.10;
  const tDecel = 0.78;
  const v0 = 0.38;
  const decelSpan = 1.0 - tDecel;

  const aRamp = tRamp * (v0 + (1.0 - v0) * 0.5);
  const aCruise = tDecel - tRamp;
  const aDecel = decelSpan * 0.5;
  const total = aRamp + aCruise + aDecel;

  if (t <= tRamp) {
    const s = t / tRamp;
    const area = tRamp * (v0 * s + (1.0 - v0) * 0.5 * (s - Math.sin(Math.PI * s) / Math.PI));
    return area / total;
  }
  if (t <= tDecel) {
    return (aRamp + (t - tRamp)) / total;
  }
  const s = (t - tDecel) / decelSpan;
  const area = decelSpan * 0.5 * (s + Math.sin(Math.PI * s) / Math.PI);
  return THREE.MathUtils.clamp((aRamp + aCruise + area) / total, 0, 1);
}

export function solveCameraRig(spec: CameraRigSpec, aspect: number): SolvedCameraRig {
  const factors = solveFramingFactors(aspect);
  const p = factors.portraitFactor;
  const nDesktop = factors.narrowFactor * (1 - p);
  const lookShiftX = (spec.narrowLookOffsetX ?? 0) * nDesktop;

  const posPts = spec.desktopPosKnots.map((d, i) => {
    const m = spec.mobilePosKnots[Math.min(i, spec.mobilePosKnots.length - 1)];
    return new THREE.Vector3(
      THREE.MathUtils.lerp(d[0], m[0], p),
      THREE.MathUtils.lerp(d[1], m[1], p),
      THREE.MathUtils.lerp(d[2], m[2], p),
    );
  });

  const lookPts = spec.desktopLookKnots.map((d, i) => {
    const m = spec.mobileLookKnots[Math.min(i, spec.mobileLookKnots.length - 1)];
    return new THREE.Vector3(
      THREE.MathUtils.lerp(d[0] + lookShiftX, m[0], p),
      THREE.MathUtils.lerp(d[1], m[1], p),
      THREE.MathUtils.lerp(d[2], m[2], p),
    );
  });

  return {
    ...factors,
    posCurve: new THREE.CatmullRomCurve3(posPts, false, 'centripetal', 0.5),
    lookCurve: new THREE.CatmullRomCurve3(lookPts, false, 'centripetal', 0.5),
    walkCurveMode: spec.walkCurveMode,
  };
}

export interface SolvedTransform {
  x: number;
  y: number;
  z: number;
  scale: number;
}

/**
 * Computes world anchor & scale for any ScenePlan sprite at any aspect ratio.
 *
 * WORLD-ANCHOR INVARIANT:
 * Every forest sprite (portal, band0, band1, band2, band3, tuft) stays at FIXED 3D world
 * coordinates regardless of window width! ONLY the foreground cardinal hedgerow skirt
 * (`band === 'cardinalCluster'`) applies gentle narrow/portrait framing tuck alongside the cardinal.
 */
export function solveSpriteTransform(
  spec: SpriteInstanceSpec,
  framing: FramingFactors,
): SolvedTransform {
  if (spec.band !== 'cardinalCluster') {
    return { x: spec.x, y: 0, z: spec.z, scale: 1.0 };
  }

  const p = framing.portraitFactor;
  const nDesktop = framing.narrowFactor * (1 - p);

  const narrowX = spec.x + (spec.narrowOffsetX ?? 0) * nDesktop;
  const narrowScale = THREE.MathUtils.lerp(1.0, spec.narrowScale ?? 1.0, nDesktop);

  const mX = spec.mobileX ?? spec.x;
  const mY = spec.mobileYOffset ?? 0;
  const mZ = spec.mobileZ ?? spec.z;
  const mScale = spec.mobileScale ?? 1.0;

  return {
    x: THREE.MathUtils.lerp(narrowX, mX, p),
    y: THREE.MathUtils.lerp(0, mY, p),
    z: THREE.MathUtils.lerp(spec.z, mZ, p),
    scale: THREE.MathUtils.lerp(narrowScale, mScale, p),
  };
}

export type CardinalPositionMode = 'end' | 'start';
export type CardinalStartPreset = 'right-portal' | 'left-birch' | 'mid-guide';
export type CardinalSide = 'right' | 'left';

export interface CardinalStartPresetConfig {
  readonly side: CardinalSide;
  readonly z: number;
  /** Lateral offset (meters) from the snow trail centerline at z (+ = right of trail, - = left of trail). */
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** Gentle narrow-desktop, tall-spread & portrait-mobile framing tuck relative to desktop baseline. */
  readonly narrowXDelta: number;
  readonly narrowZDelta: number;
  readonly narrowScaleMul: number;
  readonly tallXDelta: number;
  readonly mobileXDelta: number;
  readonly mobileZDelta: number;
  readonly mobileYDelta: number;
  readonly mobileScaleMul: number;
}

export const CARDINAL_START_PRESETS: Readonly<Record<CardinalStartPreset, CardinalStartPresetConfig>> = {
  /** Default Start preset: mirrored left-side sentinel tucked into the bright left birch snowbank with full snowy hedgerow skirt. */
  'left-birch': {
    side: 'left',
    z: 0.40,
    x: -1.05,
    y: -0.10,
    scale: 0.64,
    narrowXDelta: 0.56,
    narrowZDelta: -0.10,
    narrowScaleMul: 0.94,
    tallXDelta: 0.14,
    mobileXDelta: 1.38,
    mobileZDelta: 0.35,
    mobileYDelta: 0.04,
    mobileScaleMul: 1.15,
  },
  /** Bold close foreground right-corner sentinel — crisp over bright snow on all 4 viewports, exiting completely before mobile p=10%. */
  'right-portal': {
    side: 'right',
    z: 1.05,
    x: 1.56,
    y: -0.02,
    scale: 0.64,
    narrowXDelta: -0.14,
    narrowZDelta: -0.15,
    narrowScaleMul: 0.96,
    tallXDelta: -0.14,
    mobileXDelta: -0.96,
    mobileZDelta: 1.35,
    mobileYDelta: 0.60,
    mobileScaleMul: 0.72,
  },
  /** Deeper inner-corridor guide beside the curving blue footsteps — luminous pale snow contrast across all 4 viewports, prominent through p=10% and clean by 20%. */
  'mid-guide': {
    side: 'left',
    z: -0.08,
    x: -0.52,
    y: 0.04,
    scale: 0.68,
    narrowXDelta: 0.38,
    narrowZDelta: 0.00,
    narrowScaleMul: 0.96,
    tallXDelta: 0.10,
    mobileXDelta: 0.80,
    mobileZDelta: 0.66,
    mobileYDelta: 0.02,
    mobileScaleMul: 1.10,
  },
} as const;

export interface CardinalPlacementLook {
  cardinalPos: CardinalPositionMode;
  cardinalPreset: CardinalStartPreset;
  cardinalSide: CardinalSide;
  cardinalZ: number;
  cardinalX: number;
  cardinalY: number;
  cardinalScale: number;
}

export interface SolvedCardinalStartTransform extends SolvedTransform {
  flipX: boolean;
  renderOrder: number;
}

/**
 * Linearly interpolates snow trail centerline X & halfWidth at a given world Z (returns null if outside Z range).
 */
export function sampleTrailAtZ(
  trailSamples: readonly TrailSample[],
  z: number,
): { x: number; halfWidth: number } | null {
  if (trailSamples.length < 2) return null;
  const first = trailSamples[0];
  const last = trailSamples[trailSamples.length - 1];
  const zMax = Math.max(first.z, last.z);
  const zMin = Math.min(first.z, last.z);
  if (z > zMax + 0.05 || z < zMin - 0.05) return null;

  for (let i = 0; i < trailSamples.length - 1; i++) {
    const a = trailSamples[i];
    const b = trailSamples[i + 1];
    if ((z <= a.z && z >= b.z) || (z >= a.z && z <= b.z)) {
      const denom = b.z - a.z;
      const t = Math.abs(denom) < 1e-6 ? 0 : (z - a.z) / denom;
      return {
        x: THREE.MathUtils.lerp(a.x, b.x, t),
        halfWidth: THREE.MathUtils.lerp(a.halfWidth, b.halfWidth, t),
      };
    }
  }
  return null;
}

/**
 * Computes responsive 3D world anchor, scale, horizontal flip, and Painter's Order for the
 * entrance-corridor Cardinal + Winterberry Perch (`cardinalPos === 'start'`).
 */
export function solveCardinalStartTransform(
  trailSamples: readonly TrailSample[],
  look: CardinalPlacementLook,
  framing: FramingFactors,
): SolvedCardinalStartTransform {
  const preset = CARDINAL_START_PRESETS[look.cardinalPreset] ?? CARDINAL_START_PRESETS['right-portal'];
  const p = framing.portraitFactor;
  const n = framing.narrowFactor;
  const tall = framing.tallFactor;
  const sideFlipMul = look.cardinalSide === preset.side ? 1 : -1;

  const deskZ = look.cardinalZ;
  const narrowZ = deskZ + preset.narrowZDelta;
  const mobZ = deskZ + preset.mobileZDelta;

  const deskTrailX = sampleTrailAtZ(trailSamples, deskZ)?.x ?? -2.20;
  const mobTrailX = sampleTrailAtZ(trailSamples, mobZ)?.x ?? deskTrailX;

  const deskX = deskTrailX + look.cardinalX;
  const narrowX = deskX + preset.narrowXDelta * sideFlipMul;
  const mobX = mobTrailX + look.cardinalX + preset.mobileXDelta * sideFlipMul;

  const dnX = THREE.MathUtils.lerp(deskX, narrowX, n) + preset.tallXDelta * sideFlipMul * tall;
  const dnY = look.cardinalY;
  const dnZ = THREE.MathUtils.lerp(deskZ, narrowZ, n);
  const dnS = THREE.MathUtils.lerp(look.cardinalScale, look.cardinalScale * preset.narrowScaleMul, n);

  const x = THREE.MathUtils.lerp(dnX, mobX, p);
  const y = THREE.MathUtils.lerp(dnY, look.cardinalY + preset.mobileYDelta, p);
  const z = THREE.MathUtils.lerp(dnZ, mobZ, p);
  const scale = THREE.MathUtils.lerp(dnS, look.cardinalScale * preset.mobileScaleMul, p);

  return {
    x,
    y,
    z,
    scale,
    flipX: look.cardinalSide === 'left',
    renderOrder: worldZToRenderOrder(z),
  };
}

/**
 * Computes responsive world anchor & scale for the Cardinal + Berry Bush group across
 * wide desktop (1440x900), narrow desktop (1024x768, 900x750), and portrait mobile (390x844).
 */
export function solveCardinalTransform(
  spec: CardinalRigSpec,
  framing: FramingFactors,
): SolvedTransform {
  const p = framing.portraitFactor;
  const n = framing.narrowFactor;

  // Step 1: Desktop -> Narrow Desktop tuck
  const dnX = THREE.MathUtils.lerp(spec.desktopPos[0], spec.narrowPos[0], n);
  const dnY = THREE.MathUtils.lerp(spec.desktopPos[1], spec.narrowPos[1], n);
  const dnZ = THREE.MathUtils.lerp(spec.desktopPos[2], spec.narrowPos[2], n);
  const dnS = THREE.MathUtils.lerp(spec.desktopScale, spec.narrowScale, n);

  // Step 2: Blend smoothly into full Portrait Mobile restack
  return {
    x: THREE.MathUtils.lerp(dnX, spec.mobilePos[0], p),
    y: THREE.MathUtils.lerp(dnY, spec.mobilePos[1], p),
    z: THREE.MathUtils.lerp(dnZ, spec.mobilePos[2], p),
    scale: THREE.MathUtils.lerp(dnS, spec.mobileScale, p),
  };
}

export interface TrajectoryKeyframe {
  progress: number;
  cam: THREE.PerspectiveCamera;
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

export function evaluateCameraPose(
  rig: SolvedCameraRig,
  progress: number,
  outPos = new THREE.Vector3(),
  outLook = new THREE.Vector3(),
): { pos: THREE.Vector3; look: THREE.Vector3 } {
  const u = evalWalkU(progress, rig.walkCurveMode);
  rig.posCurve.getPoint(u, outPos);
  rig.lookCurve.getPoint(u, outLook);
  clampLookTargetYaw(outPos, outLook, MAX_CAMERA_YAW_DEG);
  return { pos: outPos, look: outLook };
}

export function buildTrajectoryCameras(
  rig: SolvedCameraRig,
  beats: readonly number[],
): TrajectoryKeyframe[] {
  return beats.map((progress) => {
    const cam = new THREE.PerspectiveCamera(rig.fov, rig.aspect, 0.12, 135);
    const { pos, look } = evaluateCameraPose(rig, progress);
    cam.position.copy(pos);
    cam.lookAt(look);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    return { progress, cam, pos, look };
  });
}
