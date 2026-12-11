import type { EdgePolicy, LayerRole } from '../assetCatalog';

export type SceneMode = 'manual' | 'procedural';
export type ProceduralOpeningMode = 'keyhole' | 'obscured';

export interface SceneLayoutRequest {
  mode: SceneMode;
  seed: number;
  density: number;
  trailBend: number;
  corridorWidth: number;
  opening: ProceduralOpeningMode;
}

export interface SeedPreset {
  id: string;
  label: string;
  seed: number;
  density: number;
  trailBend: number;
  corridorWidth?: number;
}

export const DEFAULT_SEED = 1225;
export const DEFAULT_PROCEDURAL_CORRIDOR_WIDTH = 0.55;
export const DEFAULT_LAYOUT_REQUEST: Readonly<SceneLayoutRequest> = {
  mode: 'procedural',
  seed: DEFAULT_SEED,
  density: 1.0,
  trailBend: 1.0,
  corridorWidth: DEFAULT_PROCEDURAL_CORRIDOR_WIDTH,
  opening: 'obscured',
};

export const SEED_PRESETS: readonly SeedPreset[] = [
  { id: 'birch-bend', label: 'Birch Bend', seed: 1225, density: 1.0, trailBend: 1.0 },
  { id: 'cathedral', label: 'Cathedral', seed: 2026, density: 1.12, trailBend: 1.08 },
  { id: 'quiet-glade', label: 'Quiet Glade', seed: 409, density: 0.92, trailBend: 0.95 },
  { id: 'deep-pine', label: 'Deep Pine', seed: 7711, density: 1.16, trailBend: 1.12 },
];

export interface TrailSample {
  x: number;
  z: number;
  halfWidth: number;
  arcLen: number;
}

export interface CameraRigSpec {
  desktopPosKnots: ReadonlyArray<readonly [number, number, number]>;
  mobilePosKnots: ReadonlyArray<readonly [number, number, number]>;
  desktopLookKnots: ReadonlyArray<readonly [number, number, number]>;
  mobileLookKnots: ReadonlyArray<readonly [number, number, number]>;
  /** Gentle camera X offset on narrow desktop (1024x768, 900x750) if needed */
  narrowLookOffsetX?: number;
  walkCurveMode: 'manual' | 'procedural';
}

export type SpriteBand =
  | 'portal'
  | 'band0'
  | 'band1'
  | 'band2'
  | 'band3'
  | 'tuft'
  | 'cardinalCluster';

export interface SpriteWindSpec {
  rootUv: [number, number];
  ampWorld: [number, number];
  freq: number;
  phase: number;
  power?: number;
  regionMask?: [number, number, number, number];
}

export interface SpriteShadowSpec {
  offsetX?: number;
  offsetZ?: number;
  width: number;
  depth: number;
  strength: number;
  colorHex: number;
  renderOrder?: number;
  /** Tight inner trunk-collar contact shadow directly at root base (prevents raw floating trunks!) */
  collarWidth?: number;
  collarDepth?: number;
  collarStrength?: number;
}

export interface SpriteInstanceSpec {
  id: string;
  key: string;
  band: SpriteBand;
  layerRole: LayerRole;
  /** World X anchor on desktop (1440x900) */
  x: number;
  /** Local vertical center relative to y=0 ground (before scale) */
  y: number;
  /** World Z anchor on desktop */
  z: number;
  width: number;
  height: number;
  flipX: boolean;
  rotY: number;
  opacity: number;
  aerialMist?: number;
  enableNearFade?: boolean;
  renderOrder: number;
  shadow?: SpriteShadowSpec;
  wind?: SpriteWindSpec;
  debugColor?: number;
  /** Live ground-density visibility tier in (0..2.0] for Ground Clutter & Snowdrifts knobs. */
  densityTier?: number;
  /** True for Sheet 3 native feathered snowdrift & trunk-collar sprites (graded via snow-ground shader!). */
  isSnowdrift?: boolean;
  // Responsive placement overrides
  narrowOffsetX?: number;
  narrowScale?: number;
  mobileX?: number;
  mobileYOffset?: number;
  mobileZ?: number;
  mobileScale?: number;
}

export interface HeroTreeSpec {
  pos: readonly [number, number, number];
  height: number;
  ySink: number;
  renderOrder: number;
}

export interface CardinalShadowSpec {
  offsetX: number;
  offsetZ: number;
  width: number;
  depth: number;
  strength: number;
  rotY: number;
  colorHex: number;
}

export interface CardinalRigSpec {
  berryHeight: number;
  desktopPos: readonly [number, number, number];
  desktopScale: number;
  /** Narrow desktop tuck (applied proportionally via narrowFactor * (1 - portraitFactor)) */
  narrowPos: readonly [number, number, number];
  narrowScale: number;
  /** Portrait mobile (390x844) restacked anchor */
  mobilePos: readonly [number, number, number];
  mobileScale: number;
  renderOrder: number;
  shadows: readonly CardinalShadowSpec[];
}

export interface MistVeilSpec {
  name: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  opacity: number;
  crestHeight: number;
  driftSpeed: number;
  counterSpeed: number;
  phase: number;
  renderOrder: number;
  colorCool?: number;
  colorWarm?: number;
}

export type EdgeSide = 'top' | 'right' | 'bottom' | 'left';

export interface EdgeExposureViolation {
  progress: number;
  viewport: string;
  id: string;
  key: string;
  band: string;
  edge: EdgeSide;
  policy: EdgePolicy;
  flipX: boolean;
  renderOrder: number;
  sampleNdc: [number, number];
  bottomWorldY?: number;
  reason: string;
}

export interface LayerRoleViolation {
  id: string;
  key: string;
  role: string;
  worldZ: number;
  renderOrder: number;
  reason: string;
}

export interface CardinalVisibilityViolation {
  viewport: string;
  progress: number;
  ndcMinX: number;
  ndcMaxX: number;
  ndcMinY: number;
  ndcMaxY: number;
  pillClearancePx?: number;
  reason: string;
}

export interface WorldAnchorViolation {
  id: string;
  key: string;
  band: string;
  reason: string;
}

export interface TrailIntersectionViolation {
  viewport: string;
  id: string;
  key: string;
  band: string;
  z: number;
  trailX: number;
  trailClearHalfW: number;
  baseSpanX: [number, number];
  reason: string;
}

export interface GhostFadeViolation {
  viewport: string;
  progress: number;
  id: string;
  key: string;
  band: string;
  viewZ: number;
  effectiveAlpha: number;
  reason: string;
}

export interface ScenePlanStats {
  mode: SceneMode;
  opening: ProceduralOpeningMode;
  seed: number;
  density: number;
  trailBend: number;
  corridorWidth: number;
  portalCount: number;
  band0Count: number;
  band1Count: number;
  band2Count: number;
  band3Count: number;
  tuftCount: number;
  cardinalClusterCount: number;
  shadowCount: number;
  totalSprites: number;
  uniqueSpecies: number;
  minCamClearanceM: number;
  maxTexelRatio: number;
  worstTexelSprite: string;
  maxAbsCameraYawDeg: number;
  maxCamTrailOffsetM: number;
  heroObscuredAtStart: boolean;
  heroObscuredAtStartMobile: boolean;
  generationMs: number;
  layerRoleViolations: number;
  layerRoleViolationDetails: LayerRoleViolation[];
  exposureViolations: EdgeExposureViolation[];
  cardinalViolations: CardinalVisibilityViolation[];
  worldAnchorViolations: WorldAnchorViolation[];
  trailIntersectionViolations: TrailIntersectionViolation[];
  ghostFadeViolations: GhostFadeViolation[];
}

export interface ProduceScenePlanOptions {
  /** Skip non-mutating invariant validators during clean customer boot (computed lazily on demand). */
  skipValidation?: boolean;
}

export interface ScenePlan {
  mode: SceneMode;
  request: SceneLayoutRequest;
  trailSamples: TrailSample[];
  cameraRigSpec: CameraRigSpec;
  sprites: SpriteInstanceSpec[];
  hero: HeroTreeSpec;
  cardinal: CardinalRigSpec;
  mistVeils: MistVeilSpec[];
  stats: ScenePlanStats;
  /** True once `runAllPlanValidators` has populated all invariant fields on `stats`. */
  validated?: boolean;
  /** Optional cached edge-exposure result from procedural self-healing to avoid double work on lazy validation. */
  _cachedExposureViolations?: EdgeExposureViolation[];
}
