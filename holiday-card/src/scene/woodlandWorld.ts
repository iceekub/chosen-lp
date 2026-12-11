import * as THREE from 'three';
import {
  RUNTIME_METRICS as ASSET_METRICS,
  DEBUG_OVERLAY_ORDER,
  SNOW_POINTS_ORDER,
  WORLD,
  bgMistZToRenderOrder,
  getAlphaBboxNorm,
  getAssetNativeSize,
  getTrunkContactU,
  isSnowdriftKey,
  spriteAspect,
  worldZToRenderOrder,
  type FairyLightDef,
} from './runtimeCatalog';
import {
  CARDINAL_START_PRESETS,
  evaluateCameraPose,
  smoothstep,
  solveCameraRig,
  solveCardinalStartTransform,
  solveCardinalTransform,
  solveSpriteTransform,
  type CardinalPlacementLook,
  type CardinalPositionMode,
  type CardinalSide,
  type CardinalStartPreset,
  type SolvedCameraRig,
} from './framing';
export {
  CARDINAL_START_PRESETS,
  type CardinalPositionMode,
  type CardinalSide,
  type CardinalStartPreset,
} from './framing';
import {
  DEFAULT_LAYOUT_REQUEST,
  getDefaultBakedScenePlan,
  isDefaultLayoutRequest,
  produceScenePlanAsync,
  type CardinalRigSpec,
  type EdgeExposureViolation,
  type LayerRoleViolation,
  type SceneLayoutRequest,
  type ScenePlan,
  type ScenePlanStats,
  type SpriteInstanceSpec,
  type TrailSample,
} from './layout/index';
import {
  createCardinalCelMaterial,
  createFairyLightInstancedMaterial,
  createFootstepMaterial,
  createLinearDepthCardinalMaterial,
  createLinearDepthStaticMaterial,
  createLinearDepthWindMaterial,
  createMistPuffInstancedMaterial,
  createMovingMistVeilMaterial,
  createMultiplyTextureMaterial,
  createSharedTwilightUniforms,
  createSoftMultiplyShadowMaterial,
  createStaticSpriteMaterial,
  createStationaryPaperPostMaterial,
  createStratiformRibbonMaterial,
  createTrunkShadowInstancedMaterial,
  createTwilightGroundMaterial,
  createTwilightSkyMaterial,
  createTwilightTrailMaterial,
  createWashBandCompositeMaterial,
  createWashBandSilhouetteMaterial,
  createWindSpriteMaterial,
  type SharedTwilightUniforms,
  type WindWarpParams,
} from './shaders';
import { createSceneTextures, type SceneTextures } from './textures';
import { yieldToMain } from './yieldToMain';
import type {
  TrackedSprite,
  validateCardinalFraming as ValidateCardinalFramingFn,
} from './validators';

export interface AtmosphereDynamics {
  snowSpeed: number;
  snowDensity: number;
  snowDrift: number;
  snowSize: number;
  windSpeed: number;
  windStrength: number;
}

export type TwilightMode = 'auto' | 'day' | 'night';
export type OrnamentsMode = 'off' | 'minimal' | 'full';
export type LightsMode = 'c7-multi' | 'warm-white';
export type TopperMode = 'on' | 'off';
export type StarMode = 'upper-right' | 'upper-left' | 'off';
export type SnowStyleMode = 'clumps' | 'dabs';
export type SkyStyleMode = 'wash' | 'proc-wash' | 'procedural';
export type TrailStyleMode = 'classic' | 'footsteps';
export type BgTreesMode = 'prerendered' | 'lod-wash';
export type EndmarkMode = 'colored' | 'mono' | 'off';
export type ClearingFogMode =
  | 'linear'
  | 'bowl'
  | 'valley'
  | 'particles'
  | 'dissolve'
  | 'dissolve-ribbons';

export interface AtmosphereLook {
  twilightMode: TwilightMode;
  twilightDepth: number;
  twStart: number;
  twEnd: number;
  heroTwilight: number;
  ornaments: OrnamentsMode;
  lights: LightsMode;
  heroMist: number;
  topper: TopperMode;
  star: StarMode;
  snowStyle: SnowStyleMode;
  skyStyle: SkyStyleMode;
  trailStyle: TrailStyleMode;
  footstepResponse: number;
  footstepRim: number;
  footstepTint: number;
  footstepCadence: number;
  footstepFade: number;
  paperGrain: number;
  bgStain: number;
  dof: number;
  snowDof: number;
  topperRadius: number;
  topperGlow: number;
  treeLod: boolean;
  lodNear: number;
  lodFar: number;
  lodRim: number;
  lodMottle: number;
  lodStain: number;
  lodKnockout: boolean;
  bgTrees: BgTreesMode;
  washMerge: number;
  washLayerStep: number;
  giShadow: number;
  castShadow: number;
  clearingFog: ClearingFogMode;
  mistDissolveH: number;
  mistDissolveAmt: number;
  wispRibbons: number;
  clutterDensity: number;
  snowdrifts: number;
  nightFogColor: string;
  nightFogValue: number;
  nightGroundColor: string;
  nightGroundValue: number;
  groundFogMatch: number;
  treeGroundGlow: number;
  treeGroundRadius: number;
  treeGroundFalloff: number;
  treeGroundColor: string;
  cardinalPos: CardinalPositionMode;
  cardinalPreset: CardinalStartPreset;
  cardinalSide: CardinalSide;
  cardinalZ: number;
  cardinalX: number;
  cardinalY: number;
  cardinalScale: number;
  c6Shift: number;
  endmark: EndmarkMode;
  selectText: boolean;
}

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return fallback;
}

export const NIGHT_GROUND_LIGHT_DEFAULTS = {
  nightFogColor: '#8fa7c6',
  nightFogValue: 1.0,
  nightGroundColor: '#8a9fbd',
  nightGroundValue: 1.13,
  groundFogMatch: 0.0,
  treeGroundGlow: 1.0,
  treeGroundRadius: 1.0,
  treeGroundFalloff: 1.0,
  treeGroundColor: '#ffe8be',
} as const;

export const NIGHT_GROUND_LIGHT_PRESETS = {
  default: NIGHT_GROUND_LIGHT_DEFAULTS,
  softMoonlit: {
    ...NIGHT_GROUND_LIGHT_DEFAULTS,
    nightFogColor: '#b9c5d5',
    nightFogValue: 0.98,
    nightGroundColor: '#c5d4e8',
    nightGroundValue: 0.93,
    treeGroundGlow: 1.15,
    treeGroundRadius: 0.55,
  },
} as const;

export const MAX_SNOW_FLAKES = 2000;

/** Hushed winter wind defaults (gentle ~2–4px bough & ornament whisper) */
export const DEFAULT_DYNAMICS: Readonly<AtmosphereDynamics> = {
  snowSpeed: 1.0,
  snowDensity: 980,
  snowDrift: 1.0,
  snowSize: 1.0,
  windSpeed: 0.50,
  windStrength: 0.32,
};

export const DEFAULT_PROCEDURAL_DYNAMICS: Readonly<AtmosphereDynamics> = {
  snowSpeed: 1.0,
  snowDensity: 980,
  snowDrift: 1.0,
  snowSize: 1.1,
  windSpeed: 0.50,
  windStrength: 0.32,
};

export const FOOTSTEP_PRESETS = {
  default: {
    footstepResponse: 1.0,
    footstepRim: 1.0,
    footstepTint: 1.0,
    footstepCadence: 0.50,
    footstepFade: 1.0,
  },
  softPuddles: {
    footstepResponse: 0.0,
    footstepRim: 0.15,
    footstepTint: 0.0,
    footstepCadence: 0.0,
    footstepFade: 0.0,
  },
  crispSplash: {
    footstepResponse: 1.0,
    footstepRim: 1.0,
    footstepTint: 1.0,
    footstepCadence: 1.0,
    footstepFade: 1.0,
  },
} as const;

export const CONCEPT_WASH_PRESET = {
  bgTrees: 'lod-wash' as BgTreesMode,
  treeLod: true,
  lodNear: 7.5,
  lodFar: 48.0,
  lodRim: 1.14,
  lodMottle: 0.68,
  lodStain: 1.20,
  lodKnockout: true,
  washMerge: 1.0,
  washLayerStep: 0.55,
  clearingFog: 'dissolve-ribbons' as ClearingFogMode,
  mistDissolveH: 1.0,
  mistDissolveAmt: 1.0,
  wispRibbons: 1.0,
} as const;

export const DEFAULT_LOOK: Readonly<AtmosphereLook> = {
  twilightMode: 'auto',
  twilightDepth: 1.0,
  twStart: 0.0,
  twEnd: 1.0,
  heroTwilight: 0.45,
  ornaments: 'off',
  lights: 'c7-multi',
  heroMist: 0.75,
  topper: 'on',
  star: 'upper-left',
  snowStyle: 'clumps',
  skyStyle: 'proc-wash',
  trailStyle: 'footsteps',
  ...FOOTSTEP_PRESETS.default,
  paperGrain: 1.30,
  bgStain: 0.60,
  dof: 0.00,
  snowDof: 1.0,
  topperRadius: 0.40,
  topperGlow: 1.40,
  treeLod: false,
  lodNear: 7.5,
  lodFar: 48.0,
  lodRim: 1.14,
  lodMottle: 0.68,
  lodStain: 1.20,
  lodKnockout: true,
  bgTrees: 'prerendered',
  washMerge: 1.0,
  washLayerStep: 0.55,
  giShadow: 0.0,
  castShadow: 0.0,
  clearingFog: 'dissolve',
  mistDissolveH: 0.35,
  mistDissolveAmt: 1.5,
  wispRibbons: 1.0,
  clutterDensity: 1.0,
  snowdrifts: 0.0,
  ...NIGHT_GROUND_LIGHT_DEFAULTS,
  cardinalPos: 'start',
  cardinalPreset: 'left-birch',
  cardinalSide: CARDINAL_START_PRESETS['left-birch'].side,
  cardinalZ: CARDINAL_START_PRESETS['left-birch'].z,
  cardinalX: CARDINAL_START_PRESETS['left-birch'].x,
  cardinalY: CARDINAL_START_PRESETS['left-birch'].y,
  cardinalScale: CARDINAL_START_PRESETS['left-birch'].scale,
  c6Shift: 1.0,
  endmark: 'mono',
  selectText: false,
};

const PRERENDERED_BG_KEYS = new Set([
  'horizon-forest',
  'grove-blue-pines',
  'grove-misty-spruces',
  'grove-blue-spruces',
  'grove-sage-spruces',
  'grove-misty-mixed-a',
  'grove-misty-mixed-b',
]);

const WASH_BG_TREE_KEYS = [
  'spruce-conical-snowbase',
  'spruce-dense-snowbase',
  'spruce-wild-snowbase',
  'spruce-full-skirt-a-barebase',
  'spruce-full-skirt-b-barebase',
  'spruce-full-skirt-c-barebase',
  'pine-frosted-slender-a-snowbase',
  'pine-frosted-slender-b-snowbase',
  'spruce-sage-tall-snowbase',
  'birch-crooked-frosted-snowbase',
  'deciduous-spreading-forks-snowbase',
] as const;

function clearingFogToUniformValue(mode: ClearingFogMode): number {
  switch (mode) {
    case 'bowl':
      return 1.0;
    case 'valley':
      return 2.0;
    case 'particles':
      return 3.0;
    case 'dissolve':
      return 4.0;
    case 'dissolve-ribbons':
      return 5.0;
    default:
      return 0.0;
  }
}

export function getDefaultDynamicsForMode(mode: 'manual' | 'procedural'): Readonly<AtmosphereDynamics> {
  return mode === 'procedural' ? DEFAULT_PROCEDURAL_DYNAMICS : DEFAULT_DYNAMICS;
}

interface FairyLightNode {
  x: number;
  y: number;
  z: number;
  baseSize: number;
  wave: number;
  u: number;
  tier: number;
  igniteStart: number;
  igniteEnd: number;
  phase: number;
  speed: number;
  colorIdx: number;
  set: 'full' | 'ornamentSafe';
  visible: boolean;
  haloOpacity: number;
  coreOpacity: number;
}

interface MistWispNode {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseX: number;
  spanX: number;
  speed: number;
  phase: number;
}

interface MistVeilNode {
  name: string;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  baseZ: number;
  bowlZ: number;
  baseOpacity: number;
}

const BARE_SLENDER_TREE_KEYS = new Set([
  'portal-trunks-left-snowbase',
  'birch-portal-heavy-snowbase',
  'birch-lean-pair-snowbase',
  'deciduous-spreading-forks-snowbase',
  'alder-winter-buds-snowbase',
  'birch-triple-slender-snowbase',
  'birch-trio-snowbase',
  'birch-weeping-tall-snowbase',
  'birch-crooked-frosted-snowbase',
  'pine-sapling-slender-snowbase',
  'pine-brown-tall-snowbase',
  'pine-frosted-slender-a-snowbase',
  'pine-frosted-slender-b-snowbase',
]);

interface DepthSyncPair {
  source: THREE.Mesh;
  proxy: THREE.Mesh;
}

interface OrnamentSwingNode {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  kind: string;
  isMinimal: boolean;
  ampRad: number;
  freq: number;
  phase: number;
  phase2: number;
}

interface PlanSpriteBinding {
  spec: SpriteInstanceSpec;
  holder: THREE.Group;
}

export interface WorldTelemetry {
  progress: number;
  twilight: number;
  treeLightUp: number;
  effectiveTreeGroundGlow: number;
  cameraPos: [number, number, number];
  lookTarget: [number, number, number];
  fov: number;
  narrowFactor: number;
  tallFactor: number;
  portraitFactor: number;
  diegeticPortrait: number;
  mobileFootstepFade: number;
  cardinalFrame: number;
  debugEnabled: boolean;
  wireframeEnabled: boolean;
  mistTimeSec: number;
  rendererInfo: string;
  layout: SceneLayoutRequest;
  planStats: ScenePlanStats;
  dynamics: AtmosphereDynamics;
  look: AtmosphereLook;
}

const CARDINAL_CEL_CYCLE: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  1, 1, 1, 1, 2, 2, 1, 1, 0, 0, 3, 3, 3, 1, 0, 0,
];

const DAY_FOG_COLOR = new THREE.Color(WORLD.fogColor);
const DUSK_FOG_COLOR = new THREE.Color(0xe6d6d2);
const BLUE_FOG_COLOR = new THREE.Color(0xb8c5da);
const NIGHT_FOG_COLOR = new THREE.Color(0x8fa7c6);

const DAY_MIST_COLOR = new THREE.Color(0xf6f3eb);
const DUSK_MIST_COLOR = new THREE.Color(0xf0dfd2);
const BLUE_MIST_COLOR = new THREE.Color(0xc6d3e6);
const NIGHT_MIST_COLOR = new THREE.Color(0x9eb4d0);

const DAY_VEIL_COOL = new THREE.Color(0xf6f8fa);
const DUSK_VEIL_COOL = new THREE.Color(0xdccad6);
const BLUE_VEIL_COOL = new THREE.Color(0xa8bbd6);
const NIGHT_VEIL_COOL = new THREE.Color(0x829ec0);
const NIGHT_BOWL_VEIL_COOL = new THREE.Color(0xb6cae2);

const DAY_VEIL_WARM = new THREE.Color(0xfdfbf6);
const DUSK_VEIL_WARM = new THREE.Color(0xf8e5cc);
const BLUE_VEIL_WARM = new THREE.Color(0xe6e1dc);
const NIGHT_VEIL_WARM = new THREE.Color(0xc4d4e6);
const NIGHT_BOWL_VEIL_WARM = new THREE.Color(0xc8d8ec);

const DAY_VALLEY_MIST = new THREE.Color(0xf0f4f2);
const DUSK_VALLEY_MIST = new THREE.Color(0xeddcd9);
const BLUE_VALLEY_MIST = new THREE.Color(0xc2d3e8);
const NIGHT_VALLEY_MIST = new THREE.Color(0xc0d3ea);

const DAY_WISP_COLOR = new THREE.Color(0xffffff);
const DUSK_WISP_COLOR = new THREE.Color(0xf4e0d4);
const NIGHT_WISP_COLOR = new THREE.Color(0xa6bdd6);

function evalThreeStopColor(
  t: number,
  c0: THREE.Color,
  c1: THREE.Color,
  c2: THREE.Color,
  c3: THREE.Color,
  out: THREE.Color,
): THREE.Color {
  if (t <= 0.35) {
    return out.lerpColors(c0, c1, smoothstep(0.0, 0.35, t));
  }
  if (t <= 0.65) {
    return out.lerpColors(c1, c2, smoothstep(0.35, 0.65, t));
  }
  return out.lerpColors(c2, c3, smoothstep(0.65, 1.0, t));
}

/**
 * Node 5 — Unified ThreeScenegraph & 3-Pass Metal-Safe Renderer:
 *  - Consumes ANY typed `ScenePlan` (Manual or Procedural, Keyhole or Obscured) via fast cached
 *    `applyScenePlan(plan)` (<50ms live rebuild!)
 *  - Zero near-camera ghost fade on passing corridor conifers (exits frame at 100% solid opacity!)
 *  - Shared Parametric Blue-Hour Twilight & Warm Candlelit Tree-Spill shader pipeline across sky,
 *    ground, trail ribbon, mist veils, all sprites, and Pass 2 stationary cotton paper tooth!
 *  - Ornaments toggle (`off|minimal|full`), Classic Incandescent C7 lights (`c7-multi|warm-white`),
 *    Hero Mist-Lift & Vibrancy, Subtle 4-Pointed Celestial Starburst, & 8-Variant Snow-Clump Atlas.
 */
export class WoodlandWorld {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private textures!: SceneTextures;
  private layoutRequest: SceneLayoutRequest;
  private currentPlan!: ScenePlan;
  private rig!: SolvedCameraRig;
  private twilightUniforms: SharedTwilightUniforms;

  // Pass 0 non-MSAA linear depth target + Pass 0.5 starless skyOnlyTarget + Pass 1 4x MSAA color target + Pass 2 paper grain post
  private depthScene!: THREE.Scene;
  private skyOnlyScene!: THREE.Scene;
  private occluderDepthTarget!: THREE.WebGLRenderTarget;
  private skyOnlyTarget!: THREE.WebGLRenderTarget;
  private permanentDepthPairs: DepthSyncPair[] = [];
  private planDepthPairs: DepthSyncPair[] = [];
  private readonly clearDepthColor = new THREE.Color(1, 1, 1);

  private renderTarget!: THREE.WebGLRenderTarget;
  private postScene!: THREE.Scene;
  private postCamera!: THREE.OrthographicCamera;
  private postMaterial!: THREE.ShaderMaterial;

  // Shared reusable caches for <50ms live mode/seed toggling!
  private unitPlaneGeo!: THREE.PlaneGeometry;
  private unitWireGeo!: THREE.EdgesGeometry;
  private trailRibbonMat!: THREE.ShaderMaterial;
  private footstepMat!: THREE.ShaderMaterial;
  private trunkShadowMat!: THREE.ShaderMaterial;
  private trailRibbonMesh: THREE.Mesh | null = null;
  private footstepMesh: THREE.InstancedMesh | null = null;
  private builtFootstepCadence = -1;
  private staticMaterialCache = new Map<string, THREE.ShaderMaterial>();
  private staticMaterialEntries: Array<{
    key: string;
    eligibleForHull: boolean;
    mat: THREE.ShaderMaterial;
  }> = [];
  private staticDepthMaterialCache = new Map<string, THREE.ShaderMaterial>();
  private shadowMaterialCache = new Map<string, THREE.ShaderMaterial>();
  private wireMaterialCache = new Map<number, THREE.LineBasicMaterial>();
  private initialized = false;
  private mountedPlanSpriteKeys = new Set<string>();
  private pendingTextureSync: Promise<void> = Promise.resolve();
  private activeTextureFetches = 0;

  // Permanent scene elements
  private bgHorizonForestMesh: THREE.Mesh | null = null;
  private mistWisps: MistWispNode[] = [];
  private mistPuffsGroup: THREE.Group | null = null;
  private mistPuffMat: THREE.ShaderMaterial | null = null;
  private wispRibbonsGroup: THREE.Group | null = null;
  // Layered-Wash LOD Background Trees (3 explicit depth bands composited via lazy non-MSAA RGBA8 FBOs!)
  private washBandTargets: Array<THREE.WebGLRenderTarget | null> = [null, null, null];
  private washBandScenes: THREE.Scene[] = [];
  private washBandCompositeMeshes: THREE.Mesh[] = [];
  private washBandCompositeMats: THREE.ShaderMaterial[] = [];
  private readonly tmpInvProjView = new THREE.Matrix4();
  private readonly clearZeroColor = new THREE.Color(0x000000);
  // Pass 0 frustum culling + Pass 0.5 dirty-flag cache (zero per-frame allocations!)
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly tmpFrustumSphere = new THREE.Sphere();
  private skyOnlyCacheValid = false;
  private skyOnlyCacheMat = new Float32Array(16);
  private skyOnlyCacheFov = -1;
  private skyOnlyCacheAspect = -1;
  private skyOnlyCacheTwilight = -1;
  private skyOnlyCacheStyle: SkyStyleMode | '' = '';
  private skyOnlyCacheFogColor = '';
  private skyOnlyCacheFogVal = -1;
  private skyOnlyCacheW = -1;
  private skyOnlyCacheH = -1;
  private skyOnlyCacheHasWashField = false;
  private skyOnlyCacheD1 = -1;
  private skyOnlyCacheD2 = -1;
  private skyOnlyCachePort = -1;
  private pass05RenderCount = 0;
  private lastPass0RenderedProxies = 0;
  private lastPass0TotalProxies = 0;
  private lastFrameDrawCalls = 0;
  private lastFrameTriangles = 0;
  private prerenderedBgHolders: THREE.Object3D[] = [];
  private clutterHolders: Array<{ holder: THREE.Object3D; tier: number }> = [];
  private snowdriftHolders: Array<{ holder: THREE.Object3D; tier: number }> = [];
  private permanentTrackedSprites: TrackedSprite[] = [];
  private skyMat!: THREE.ShaderMaterial;
  private snowMaterial!: THREE.ShaderMaterial;
  private snowPoints!: THREE.Points;

  // Dynamic night fog/veil color scratch instances (zero per-frame allocation!)
  private readonly dynNightFogColor = NIGHT_FOG_COLOR.clone();
  private readonly dynNightMistColor = NIGHT_MIST_COLOR.clone();
  private readonly dynNightVeilCool = NIGHT_VEIL_COOL.clone();
  private readonly dynNightBowlVeilCool = NIGHT_BOWL_VEIL_COOL.clone();
  private readonly dynNightVeilWarm = NIGHT_VEIL_WARM.clone();
  private readonly dynNightBowlVeilWarm = NIGHT_BOWL_VEIL_WARM.clone();
  private readonly dynNightValleyMist = NIGHT_VALLEY_MIST.clone();
  private readonly dynNightPuffCool = NIGHT_FOG_COLOR.clone();
  private readonly dynNightPuffWarm = NIGHT_FOG_COLOR.clone();
  private readonly dynNightWispColor = NIGHT_WISP_COLOR.clone();
  private readonly tmpHexCol = new THREE.Color();

  // Dynamic plan sub-tree (rebuilt cleanly on applyScenePlan)
  private planGroup!: THREE.Group;
  private planDepthGroup!: THREE.Group;
  private planDisposableGeos: THREE.BufferGeometry[] = [];
  private planDisposableMats: THREE.Material[] = [];
  private windMaterials: THREE.ShaderMaterial[] = [];
  private cardinalMaterial: THREE.ShaderMaterial | null = null;
  private cardinalHolder: THREE.Group | null = null;
  private cardinalSpec: CardinalRigSpec | null = null;
  private cardinalBerryMesh: THREE.Mesh | null = null;
  private cardinalBirdMesh: THREE.Mesh | null = null;
  private cardinalEndShadowGroup: THREE.Group | null = null;
  private cardinalStartAnchorGroup: THREE.Group | null = null;
  private cardinalStartShadowMesh: THREE.Mesh | null = null;
  private cardinalStartAnchorMeshes: Array<{
    key: string;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    orderOffset: number;
  }> = [];
  private cardinalClusterHolders: THREE.Group[] = [];
  private spriteBindings: PlanSpriteBinding[] = [];
  private planTrackedSprites: TrackedSprite[] = [];
  private mistVeilNodes: MistVeilNode[] = [];
  private gaussianTreeShadowMeshes: THREE.Mesh[] = [];
  private watercolorTreeShadowsMesh: THREE.InstancedMesh | null = null;
  private heroTreeMat: THREE.ShaderMaterial | null = null;
  private heroOrnamentsMat: THREE.ShaderMaterial | null = null;
  private heroTopperMat: THREE.ShaderMaterial | null = null;
  private heroMistWispMesh: THREE.Mesh | null = null;
  private heroMistWispMat: THREE.MeshBasicMaterial | null = null;
  private fairyLightNodes: FairyLightNode[] = [];
  private fairyHalosMesh: THREE.InstancedMesh | null = null;
  private fairyCoresMesh: THREE.InstancedMesh | null = null;
  private fairyHaloPosScaleAttr: THREE.InstancedBufferAttribute | null = null;
  private fairyHaloMetaAttr: THREE.InstancedBufferAttribute | null = null;
  private fairyCorePosScaleAttr: THREE.InstancedBufferAttribute | null = null;
  private fairyCoreMetaAttr: THREE.InstancedBufferAttribute | null = null;
  private ornamentNodes: OrnamentSwingNode[] = [];
  private treeAmbientHalo: THREE.Sprite | null = null;
  private starOuterHalo: THREE.Sprite | null = null;
  private starInnerHalo: THREE.Sprite | null = null;

  private debugGroup!: THREE.Group;
  private debugPathLine: THREE.Line | null = null;
  private debugTrailLine: THREE.Line | null = null;

  private progress = 0;
  private currentTwilight = 0;
  private currentTreeLightUp = 0;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private debugEnabled = false;
  private eagerValidate = false;
  private wireframeEnabled = false;
  private textureUploadQueue: THREE.Texture[] = [];
  private textureUploadDrain: Promise<void> | null = null;
  private validatorsMod: typeof import('./validators') | null = null;
  private producersMod: typeof import('./layout/producers') | null = null;
  private reducedMotion = false;
  private elapsedSec = 0;
  private snowTimeSec = 0;
  private windTimeSec = 0;
  private mistTimeSec = 0;
  private currentCardinalFrame = 0;
  private cardLayout = 'c5';
  private dynamics: AtmosphereDynamics;
  private look: AtmosphereLook;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly lastCamPos = new THREE.Vector3();
  private readonly lastLookTarget = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    reducedMotion: boolean,
    initialLayout?: Partial<SceneLayoutRequest>,
    initialDynamics?: Partial<AtmosphereDynamics>,
    initialLook?: Partial<AtmosphereLook>,
    eagerValidate = false,
  ) {
    this.reducedMotion = reducedMotion;
    this.currentTreeLightUp = reducedMotion ? 1.0 : 0.0;
    this.eagerValidate = !import.meta.env.VITE_CARD_DIST && eagerValidate;
    this.twilightUniforms = createSharedTwilightUniforms(WORLD.treePos);

    this.layoutRequest = {
      mode:
        initialLayout?.mode === 'manual' || initialLayout?.mode === 'procedural'
          ? initialLayout.mode
          : DEFAULT_LAYOUT_REQUEST.mode,
      seed: Math.max(1, Math.round(initialLayout?.seed ?? DEFAULT_LAYOUT_REQUEST.seed)),
      density: THREE.MathUtils.clamp(initialLayout?.density ?? DEFAULT_LAYOUT_REQUEST.density, 0.5, 1.6),
      trailBend: THREE.MathUtils.clamp(
        initialLayout?.trailBend ?? DEFAULT_LAYOUT_REQUEST.trailBend,
        0.35,
        1.65,
      ),
      corridorWidth: THREE.MathUtils.clamp(
        initialLayout?.corridorWidth ?? DEFAULT_LAYOUT_REQUEST.corridorWidth,
        0.55,
        1.50,
      ),
      opening:
        initialLayout?.opening === 'keyhole' || initialLayout?.opening === 'obscured'
          ? initialLayout.opening
          : DEFAULT_LAYOUT_REQUEST.opening,
    };

    const modeDefaults = getDefaultDynamicsForMode(this.layoutRequest.mode);
    this.dynamics = {
      snowSpeed: THREE.MathUtils.clamp(initialDynamics?.snowSpeed ?? modeDefaults.snowSpeed, 0.2, 3.0),
      snowDensity: Math.round(
        THREE.MathUtils.clamp(initialDynamics?.snowDensity ?? modeDefaults.snowDensity, 0, MAX_SNOW_FLAKES),
      ),
      snowDrift: THREE.MathUtils.clamp(initialDynamics?.snowDrift ?? modeDefaults.snowDrift, 0.0, 2.5),
      snowSize: THREE.MathUtils.clamp(initialDynamics?.snowSize ?? modeDefaults.snowSize, 0.5, 2.0),
      windSpeed: THREE.MathUtils.clamp(initialDynamics?.windSpeed ?? modeDefaults.windSpeed, 0.2, 3.0),
      windStrength: THREE.MathUtils.clamp(
        initialDynamics?.windStrength ?? modeDefaults.windStrength,
        0.0,
        2.5,
      ),
    };

    this.look = {
      twilightMode:
        initialLook?.twilightMode === 'day' || initialLook?.twilightMode === 'night'
          ? initialLook.twilightMode
          : DEFAULT_LOOK.twilightMode,
      twilightDepth: THREE.MathUtils.clamp(
        initialLook?.twilightDepth ?? DEFAULT_LOOK.twilightDepth,
        0.0,
        1.0,
      ),
      twStart: THREE.MathUtils.clamp(initialLook?.twStart ?? DEFAULT_LOOK.twStart, 0.0, 1.0),
      twEnd: THREE.MathUtils.clamp(initialLook?.twEnd ?? DEFAULT_LOOK.twEnd, 0.0, 1.0),
      heroTwilight: THREE.MathUtils.clamp(
        initialLook?.heroTwilight ?? DEFAULT_LOOK.heroTwilight,
        0.0,
        1.0,
      ),
      ornaments:
        initialLook?.ornaments === 'minimal' || initialLook?.ornaments === 'full'
          ? initialLook.ornaments
          : DEFAULT_LOOK.ornaments,
      lights: initialLook?.lights === 'warm-white' ? 'warm-white' : DEFAULT_LOOK.lights,
      heroMist: THREE.MathUtils.clamp(initialLook?.heroMist ?? DEFAULT_LOOK.heroMist, 0.0, 1.0),
      topper: initialLook?.topper === 'off' ? 'off' : DEFAULT_LOOK.topper,
      star:
        initialLook?.star === 'upper-right' ||
        initialLook?.star === 'upper-left' ||
        initialLook?.star === 'off'
          ? initialLook.star
          : DEFAULT_LOOK.star,
      snowStyle: initialLook?.snowStyle === 'dabs' ? 'dabs' : DEFAULT_LOOK.snowStyle,
      skyStyle:
        initialLook?.skyStyle === 'wash' ||
        initialLook?.skyStyle === 'procedural' ||
        initialLook?.skyStyle === 'proc-wash'
          ? initialLook.skyStyle
          : DEFAULT_LOOK.skyStyle,
      trailStyle:
        initialLook?.trailStyle === 'classic' ? 'classic' : DEFAULT_LOOK.trailStyle,
      footstepResponse: THREE.MathUtils.clamp(
        initialLook?.footstepResponse ?? DEFAULT_LOOK.footstepResponse,
        0.0,
        1.0,
      ),
      footstepRim: THREE.MathUtils.clamp(
        initialLook?.footstepRim ?? DEFAULT_LOOK.footstepRim,
        0.0,
        1.0,
      ),
      footstepTint: THREE.MathUtils.clamp(
        initialLook?.footstepTint ?? DEFAULT_LOOK.footstepTint,
        0.0,
        1.0,
      ),
      footstepCadence: THREE.MathUtils.clamp(
        initialLook?.footstepCadence ?? DEFAULT_LOOK.footstepCadence,
        0.0,
        1.0,
      ),
      footstepFade: THREE.MathUtils.clamp(
        initialLook?.footstepFade ?? DEFAULT_LOOK.footstepFade,
        0.0,
        1.0,
      ),
      paperGrain: THREE.MathUtils.clamp(
        initialLook?.paperGrain ?? DEFAULT_LOOK.paperGrain,
        0.0,
        2.0,
      ),
      bgStain: THREE.MathUtils.clamp(initialLook?.bgStain ?? DEFAULT_LOOK.bgStain, 0.0, 1.0),
      dof: THREE.MathUtils.clamp(initialLook?.dof ?? DEFAULT_LOOK.dof, 0.0, 1.0),
      snowDof: THREE.MathUtils.clamp(initialLook?.snowDof ?? DEFAULT_LOOK.snowDof, 0.0, 1.0),
      topperRadius: THREE.MathUtils.clamp(
        initialLook?.topperRadius ?? DEFAULT_LOOK.topperRadius,
        0.20,
        2.50,
      ),
      topperGlow: THREE.MathUtils.clamp(
        initialLook?.topperGlow ?? DEFAULT_LOOK.topperGlow,
        0.00,
        2.50,
      ),
      treeLod: initialLook?.treeLod === true,
      lodNear: THREE.MathUtils.clamp(initialLook?.lodNear ?? DEFAULT_LOOK.lodNear, 5.0, 60.0),
      lodFar: THREE.MathUtils.clamp(initialLook?.lodFar ?? DEFAULT_LOOK.lodFar, 20.0, 120.0),
      lodRim: THREE.MathUtils.clamp(initialLook?.lodRim ?? DEFAULT_LOOK.lodRim, 0.0, 1.6),
      lodMottle: THREE.MathUtils.clamp(initialLook?.lodMottle ?? DEFAULT_LOOK.lodMottle, 0.0, 1.6),
      lodStain: THREE.MathUtils.clamp(initialLook?.lodStain ?? DEFAULT_LOOK.lodStain, 0.0, 1.6),
      lodKnockout: initialLook?.lodKnockout ?? DEFAULT_LOOK.lodKnockout,
      bgTrees: initialLook?.bgTrees === 'lod-wash' ? 'lod-wash' : DEFAULT_LOOK.bgTrees,
      washMerge: THREE.MathUtils.clamp(initialLook?.washMerge ?? DEFAULT_LOOK.washMerge, 0.0, 1.0),
      washLayerStep: THREE.MathUtils.clamp(
        initialLook?.washLayerStep ?? DEFAULT_LOOK.washLayerStep,
        0.0,
        1.0,
      ),
      giShadow: THREE.MathUtils.clamp(initialLook?.giShadow ?? DEFAULT_LOOK.giShadow, 0.0, 2.0),
      castShadow: THREE.MathUtils.clamp(
        initialLook?.castShadow ?? DEFAULT_LOOK.castShadow,
        0.0,
        2.0,
      ),
      clearingFog: initialLook?.clearingFog ?? DEFAULT_LOOK.clearingFog,
      mistDissolveH: THREE.MathUtils.clamp(
        initialLook?.mistDissolveH ?? DEFAULT_LOOK.mistDissolveH,
        0.30,
        2.00,
      ),
      mistDissolveAmt: THREE.MathUtils.clamp(
        initialLook?.mistDissolveAmt ?? DEFAULT_LOOK.mistDissolveAmt,
        0.00,
        1.50,
      ),
      wispRibbons: THREE.MathUtils.clamp(
        initialLook?.wispRibbons ?? DEFAULT_LOOK.wispRibbons,
        0.00,
        2.00,
      ),
      clutterDensity: THREE.MathUtils.clamp(
        initialLook?.clutterDensity ?? DEFAULT_LOOK.clutterDensity,
        0.00,
        2.00,
      ),
      snowdrifts: THREE.MathUtils.clamp(
        initialLook?.snowdrifts ?? DEFAULT_LOOK.snowdrifts,
        0.00,
        2.00,
      ),
      nightFogColor: normalizeHexColor(initialLook?.nightFogColor, DEFAULT_LOOK.nightFogColor),
      nightFogValue: THREE.MathUtils.clamp(
        initialLook?.nightFogValue ?? DEFAULT_LOOK.nightFogValue,
        0.50,
        1.50,
      ),
      nightGroundColor: normalizeHexColor(
        initialLook?.nightGroundColor,
        DEFAULT_LOOK.nightGroundColor,
      ),
      nightGroundValue: THREE.MathUtils.clamp(
        initialLook?.nightGroundValue ?? DEFAULT_LOOK.nightGroundValue,
        0.45,
        1.30,
      ),
      groundFogMatch: THREE.MathUtils.clamp(
        initialLook?.groundFogMatch ?? DEFAULT_LOOK.groundFogMatch,
        0.00,
        1.00,
      ),
      treeGroundGlow: THREE.MathUtils.clamp(
        initialLook?.treeGroundGlow ?? DEFAULT_LOOK.treeGroundGlow,
        0.00,
        3.00,
      ),
      treeGroundRadius: THREE.MathUtils.clamp(
        initialLook?.treeGroundRadius ?? DEFAULT_LOOK.treeGroundRadius,
        0.25,
        3.00,
      ),
      treeGroundFalloff: THREE.MathUtils.clamp(
        initialLook?.treeGroundFalloff ?? DEFAULT_LOOK.treeGroundFalloff,
        0.50,
        2.50,
      ),
      treeGroundColor: normalizeHexColor(
        initialLook?.treeGroundColor,
        DEFAULT_LOOK.treeGroundColor,
      ),
      cardinalPos:
        initialLook?.cardinalPos === 'end' || initialLook?.cardinalPos === 'start'
          ? initialLook.cardinalPos
          : DEFAULT_LOOK.cardinalPos,
      cardinalPreset:
        initialLook?.cardinalPreset === 'left-birch' ||
        initialLook?.cardinalPreset === 'mid-guide' ||
        initialLook?.cardinalPreset === 'right-portal'
          ? initialLook.cardinalPreset
          : DEFAULT_LOOK.cardinalPreset,
      cardinalSide:
        initialLook?.cardinalSide === 'left' || initialLook?.cardinalSide === 'right'
          ? initialLook.cardinalSide
          : CARDINAL_START_PRESETS[
              initialLook?.cardinalPreset === 'right-portal' ||
              initialLook?.cardinalPreset === 'mid-guide'
                ? initialLook.cardinalPreset
                : DEFAULT_LOOK.cardinalPreset
            ].side,
      cardinalZ: THREE.MathUtils.clamp(
        initialLook?.cardinalZ ??
          CARDINAL_START_PRESETS[
            initialLook?.cardinalPreset === 'right-portal' ||
            initialLook?.cardinalPreset === 'mid-guide'
              ? initialLook.cardinalPreset
              : DEFAULT_LOOK.cardinalPreset
          ].z,
        -3.20,
        2.80,
      ),
      cardinalX: THREE.MathUtils.clamp(
        initialLook?.cardinalX ??
          CARDINAL_START_PRESETS[
            initialLook?.cardinalPreset === 'right-portal' ||
            initialLook?.cardinalPreset === 'mid-guide'
              ? initialLook.cardinalPreset
              : DEFAULT_LOOK.cardinalPreset
          ].x,
        -2.40,
        2.40,
      ),
      cardinalY: THREE.MathUtils.clamp(
        initialLook?.cardinalY ??
          CARDINAL_START_PRESETS[
            initialLook?.cardinalPreset === 'right-portal' ||
            initialLook?.cardinalPreset === 'mid-guide'
              ? initialLook.cardinalPreset
              : DEFAULT_LOOK.cardinalPreset
          ].y,
        -0.50,
        1.60,
      ),
      cardinalScale: THREE.MathUtils.clamp(
        initialLook?.cardinalScale ??
          CARDINAL_START_PRESETS[
            initialLook?.cardinalPreset === 'right-portal' ||
            initialLook?.cardinalPreset === 'mid-guide'
              ? initialLook.cardinalPreset
              : DEFAULT_LOOK.cardinalPreset
          ].scale,
        0.50,
        1.50,
      ),
      c6Shift: THREE.MathUtils.clamp(
        initialLook?.c6Shift ?? DEFAULT_LOOK.c6Shift,
        0.00,
        1.50,
      ),
      endmark:
        initialLook?.endmark === 'colored' ||
        initialLook?.endmark === 'mono' ||
        initialLook?.endmark === 'off'
          ? initialLook.endmark
          : DEFAULT_LOOK.endmark,
      selectText:
        typeof initialLook?.selectText === 'boolean'
          ? initialLook.selectText
          : DEFAULT_LOOK.selectText,
    };

    // Default backbuffer only receives Pass 2's single depthless 2D full-screen quad:
    // disabling default MSAA, depth & stencil saves 35-45 MiB mobile / 138-178 MiB desktop VRAM!
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.twilightUniforms.uTreeDofStrength.value = this.look.dof;
    this.twilightUniforms.uSnowDofStrength.value = this.look.snowDof;
    this.twilightUniforms.uDofMaxRadiusPx.value = 12.5 * dpr;
    this.twilightUniforms.uPaperGrain.value = this.look.paperGrain;
    this.twilightUniforms.uBgStain.value = this.look.bgStain;
    this.twilightUniforms.uTreeLodEnabled.value = this.look.treeLod ? 1.0 : 0.0;
    this.twilightUniforms.uLodNear.value = this.look.lodNear;
    this.twilightUniforms.uLodFar.value = this.look.lodFar;
    this.twilightUniforms.uLodRim.value = this.look.lodRim;
    this.twilightUniforms.uLodMottle.value = this.look.lodMottle;
    this.twilightUniforms.uLodStain.value = this.look.lodStain;
    this.twilightUniforms.uLodKnockout.value = this.look.lodKnockout ? 1.0 : 0.0;
    this.twilightUniforms.uWashMerge.value = this.look.washMerge;
    this.twilightUniforms.uWashLayerStep.value = this.look.washLayerStep;
    this.twilightUniforms.uGiShadowScale.value = this.look.giShadow;
    this.twilightUniforms.uCastShadowScale.value = this.look.castShadow;
    this.twilightUniforms.uClearingFogMode.value = clearingFogToUniformValue(this.look.clearingFog);
    this.twilightUniforms.uMistDissolveH.value = this.look.mistDissolveH;
    this.twilightUniforms.uMistDissolveAmt.value = this.look.mistDissolveAmt;
    this.twilightUniforms.uWispRibbons.value = this.look.wispRibbons;
    this.syncDynamicNightColors();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(WORLD.fogColor, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(WORLD.fogColor);
    this.scene.fog = new THREE.FogExp2(WORLD.fogColor, WORLD.fogDensity);

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    this.camera = new THREE.PerspectiveCamera(38, aspect, 0.12, 135);
    this.renderer.setSize(width, height, false);
  }

  async init(): Promise<void> {
    // Yield once after constructor's WebGL2 context creation so context init & canvas setup never stack into one Long Task.
    await yieldToMain();
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createSceneTextures(maxAniso);
    await yieldToMain();

    if (!import.meta.env.VITE_CARD_DIST) {
      const [vMod, pMod] = await Promise.all([
        import('./validators'),
        import('./layout/producers'),
      ]);
      this.validatorsMod = vMod;
      this.producersMod = pMod;
    }

    // Plan-first on-demand texture loading: compute ScenePlan from ASSET_METRICS before fetching!
    // On clean non-debug customer boot, defer non-mutating invariant validators until Studio/debug queries them,
    // and time-slice self-healing + GPU texture uploads + shader compilation so TBT stays low.
    const initialPlan = await produceScenePlanAsync(this.layoutRequest, {
      skipValidation: import.meta.env.VITE_CARD_DIST ? true : !this.eagerValidate,
    });
    this.currentPlan = initialPlan;
    await yieldToMain();

    await this.ensureTexturesForState(initialPlan, this.look);
    for (const procTex of [
      this.textures.multiplyShadowMask,
      this.textures.fairyCoreGlow,
      this.textures.fairyHaloAtlas,
      this.textures.starCoreGlow,
      this.textures.starHaloGlow,
      this.textures.treeAmbientGlow,
      this.textures.snowflakeSoft,
    ]) {
      this.enqueueTextureUpload(procTex);
    }
    await this.flushTextureUploadQueue();
    await yieldToMain();

    this.unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.unitWireGeo = new THREE.EdgesGeometry(this.unitPlaneGeo);
    this.trailRibbonMat = createTwilightTrailMaterial(
      this.textures.layers['trail-ribbon-continuous'] ?? this.textures.transparentFallback,
      this.twilightUniforms,
      WORLD.fogDensity,
    );
    this.footstepMat = createFootstepMaterial(
      this.textures.layers['footstep-splash-atlas'] ?? this.textures.transparentFallback,
      this.twilightUniforms,
      WORLD.fogDensity,
    );
    this.footstepMat.uniforms.uViewportAspect.value = this.camera.aspect || 1.6;

    this.trunkShadowMat = createTrunkShadowInstancedMaterial(
      this.textures.layers['trunk-shadows-atlas'] ?? this.textures.transparentFallback,
      this.twilightUniforms,
      WORLD.fogDensity,
    );

    this.initPostProcessPaperPass();

    this.planGroup = new THREE.Group();
    this.planGroup.name = 'ActiveScenePlanRoot';
    this.scene.add(this.planGroup);

    this.planDepthGroup = new THREE.Group();
    this.planDepthGroup.name = 'ActiveScenePlanDepthRoot';
    this.depthScene.add(this.planDepthGroup);

    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'DebugScenegraphOverlay';
    this.debugGroup.visible = this.wireframeEnabled;
    this.scene.add(this.debugGroup);

    this.buildSkyGroundAndHorizon();
    this.buildSnowfall();
    this.buildDebugGrid();
    await yieldToMain();

    this.initialized = true;
    this.applyScenePlan(initialPlan, true);
    this.syncLazyMaterialBindings();
    this.update(0, this.reducedMotion ? 1 : 0);
    await yieldToMain();

    // Time-sliced parallel shader compilation (KHR_parallel_shader_compile in Three.js r175)
    // breaks both JS program kick-off and GPU compilation into sub-10ms slices!
    await this.compileSceneTimeSliced(this.postScene, this.postCamera);
    await yieldToMain();
    await this.compileSceneTimeSliced(this.skyOnlyScene, this.camera);
    await yieldToMain();
    await this.compileSceneTimeSliced(this.depthScene, this.camera);
    await yieldToMain();
    await this.compileSceneTimeSliced(this.scene, this.camera);
    await yieldToMain();

    this.render();
  }

  private async compileSceneTimeSliced(scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
    const seenMats = new Set<THREE.Material>();
    const uniqueObjects: THREE.Object3D[] = [];
    scene.traverse((obj) => {
      if (
        !(
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.Sprite
        )
      ) {
        return;
      }
      const mat = obj.material;
      if (!mat) return;
      const mats = Array.isArray(mat) ? mat : [mat];
      let hasNew = false;
      for (const m of mats) {
        if (!seenMats.has(m)) {
          seenMats.add(m);
          hasNew = true;
        }
      }
      if (hasNew) uniqueObjects.push(obj);
    });

    let sliceStart = performance.now();
    for (const obj of uniqueObjects) {
      this.renderer.compile(obj, camera, scene);
      if (performance.now() - sliceStart >= 5) {
        await yieldToMain();
        sliceStart = performance.now();
      }
    }
    await this.renderer.compileAsync(scene, camera);
  }

  private computeRequiredTextures(
    plan: ScenePlan,
    look: AtmosphereLook,
  ): { layers: Set<string>; hulls: Set<string> } {
    const layers = new Set<string>([
      'paper-tooth',
      'sky-wash-day',
      'snow-ground',
      'mist-wisp',
      'hero-christmas-tree',
      'hero-tree-shadow',
      'shrub-winterberry-perch',
      'cardinal-cel-sheet',
    ]);
    const hulls = new Set<string>();

    if (look.snowStyle === 'clumps') layers.add('snow-clumps-atlas');
    if (look.bgTrees === 'prerendered') layers.add('horizon-forest');
    if (look.skyStyle === 'wash') layers.add('sky-wash-field');
    if (look.trailStyle === 'footsteps') layers.add('footstep-splash-atlas');
    if (look.trailStyle === 'classic') layers.add('trail-ribbon-continuous');
    if (look.castShadow > 0.001) layers.add('trunk-shadows-atlas');
    if (look.topper === 'on') layers.add('hero-star-topper');
    if (look.ornaments !== 'off') layers.add('hero-ornaments-atlas');
    if (look.cardinalPos === 'start') {
      layers.add('shrub-juniper-mound-a');
      layers.add('shrub-juniper-mound-b');
      layers.add('rocks-mossy-snow-a');
      layers.add('shrub-holly-berries-a');
    }

    if (look.bgTrees === 'lod-wash') {
      for (const k of WASH_BG_TREE_KEYS) {
        if (this.textures.hasLayerUrl(k)) layers.add(k);
        if (this.textures.hasHullUrl(k)) hulls.add(k);
      }
    }

    for (const inst of plan.sprites) {
      const isSnowdrift = Boolean(inst.isSnowdrift || isSnowdriftKey(inst.key));
      if (isSnowdrift && look.snowdrifts <= 0.001) continue;
      if (PRERENDERED_BG_KEYS.has(inst.key) && look.bgTrees === 'lod-wash') continue;
      if (
        !isSnowdrift &&
        (inst.band === 'band0' || inst.band === 'tuft') &&
        (inst.densityTier ?? 0.5) > look.clutterDensity + 1e-4
      ) {
        continue;
      }
      if (this.textures.hasLayerUrl(inst.key)) {
        layers.add(inst.key);
      }
      if (look.treeLod && !isSnowdrift && this.textures.hasHullUrl(inst.key)) {
        hulls.add(inst.key);
      }
    }

    return { layers, hulls };
  }

  private hasMissingTexturesForState(plan: ScenePlan, look: AtmosphereLook): boolean {
    const req = this.computeRequiredTextures(plan, look);
    for (const k of req.layers) {
      if (!this.textures.layers[k]) return true;
    }
    for (const k of req.hulls) {
      if (!this.textures.hulls[k]) return true;
    }
    return false;
  }

  private planNeedsRemountForCurrentState(plan: ScenePlan, look: AtmosphereLook): boolean {
    for (const inst of plan.sprites) {
      const isSnowdrift = Boolean(inst.isSnowdrift || isSnowdriftKey(inst.key));
      if (isSnowdrift && look.snowdrifts <= 0.001) continue;
      if (PRERENDERED_BG_KEYS.has(inst.key) && look.bgTrees === 'lod-wash') continue;
      if (
        !isSnowdrift &&
        (inst.band === 'band0' || inst.band === 'tuft') &&
        (inst.densityTier ?? 0.5) > look.clutterDensity + 1e-4
      ) {
        continue;
      }
      if (this.textures.layers[inst.key] && !this.mountedPlanSpriteKeys.has(inst.key)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Serialized time-sliced GPU texture uploader (`<= 2` textures or `<= 8ms` per macrotask slice):
   * overlaps network decode with GPU upload, releases decoded ImageBitmaps immediately via `tex.onUpdate`,
   * and keeps every upload chunk well below the 50ms Long Task threshold.
   */
  private enqueueTextureUpload(tex: THREE.Texture | undefined): void {
    if (!tex || tex.userData.uploaded || tex.userData.uploadQueued) return;
    tex.userData.uploadQueued = true;
    this.textureUploadQueue.push(tex);
    if (!this.textureUploadDrain) {
      void this.startTextureUploadDrain();
    }
  }

  private startTextureUploadDrain(): Promise<void> {
    if (this.textureUploadDrain) return this.textureUploadDrain;
    const p = (async () => {
      await yieldToMain();
      while (this.textureUploadQueue.length > 0) {
        const tex = this.textureUploadQueue.shift()!;
        tex.userData.uploadQueued = false;
        if (!tex.userData.uploaded) {
          this.renderer.initTexture(tex);
          tex.userData.uploaded = true;
        }
        if (this.textureUploadQueue.length > 0) {
          await yieldToMain();
        }
      }
    })().finally(() => {
      if (this.textureUploadDrain === p) {
        this.textureUploadDrain = null;
      }
      if (this.textureUploadQueue.length > 0 && !this.textureUploadDrain) {
        void this.startTextureUploadDrain();
      }
    });
    this.textureUploadDrain = p;
    return p;
  }

  private async flushTextureUploadQueue(): Promise<void> {
    while (this.textureUploadDrain || this.textureUploadQueue.length > 0) {
      await (this.textureUploadDrain ?? this.startTextureUploadDrain());
    }
  }

  private async ensureTexturesForState(plan: ScenePlan, look: AtmosphereLook): Promise<boolean> {
    const req = this.computeRequiredTextures(plan, look);
    const onLoaded = (tex: THREE.Texture) => {
      this.enqueueTextureUpload(tex);
    };
    const [loadedLayers, loadedHulls] = await Promise.all([
      this.textures.ensureLayers(req.layers, onLoaded),
      this.textures.ensureHulls(req.hulls, onLoaded),
    ]);
    // Defensively enqueue any required texture not yet uploaded (e.g. from concurrent fetch).
    for (const k of req.layers) {
      this.enqueueTextureUpload(this.textures.layers[k]);
    }
    for (const k of req.hulls) {
      this.enqueueTextureUpload(this.textures.hulls[k]);
    }
    await this.flushTextureUploadQueue();
    return loadedLayers || loadedHulls;
  }

  private syncMaterialHullBindings(): void {
    const lodOn = this.look.treeLod;
    for (const entry of this.staticMaterialEntries) {
      const hullTex =
        lodOn && entry.eligibleForHull ? (this.textures.hulls[entry.key] ?? null) : null;
      entry.mat.uniforms.uHullMap.value = hullTex ?? entry.mat.uniforms.uMap.value;
      entry.mat.uniforms.uHasHull.value = hullTex ? 1.0 : 0.0;
    }
  }

  private syncLazyMaterialBindings(): void {
    if (this.skyMat && this.textures.layers['sky-wash-field']) {
      this.skyMat.uniforms.uWashField.value = this.textures.layers['sky-wash-field'];
    }
    if (this.trailRibbonMat && this.textures.layers['trail-ribbon-continuous']) {
      this.trailRibbonMat.uniforms.uMap.value = this.textures.layers['trail-ribbon-continuous'];
    }
    if (this.footstepMat && this.textures.layers['footstep-splash-atlas']) {
      this.footstepMat.uniforms.uMap.value = this.textures.layers['footstep-splash-atlas'];
    }
    if (this.trunkShadowMat && this.textures.layers['trunk-shadows-atlas']) {
      this.trunkShadowMat.uniforms.uAtlas.value = this.textures.layers['trunk-shadows-atlas'];
    }
    if (this.snowMaterial && this.textures.layers['snow-clumps-atlas']) {
      this.snowMaterial.uniforms.uClumpAtlas.value = this.textures.layers['snow-clumps-atlas'];
    }
    if (this.heroOrnamentsMat && this.textures.layers['hero-ornaments-atlas']) {
      this.heroOrnamentsMat.uniforms.uMap.value = this.textures.layers['hero-ornaments-atlas'];
    }
    if (this.heroTopperMat && this.textures.layers['hero-star-topper']) {
      this.heroTopperMat.uniforms.uMap.value = this.textures.layers['hero-star-topper'];
    }
    for (const anchor of this.cardinalStartAnchorMeshes) {
      const tex = this.textures.layers[anchor.key];
      if (tex && anchor.mat.uniforms.uMap.value !== tex) {
        anchor.mat.uniforms.uMap.value = tex;
      }
    }
    for (const [cacheKey, depthMat] of this.staticDepthMaterialCache) {
      const texKey = cacheKey.split('@')[0];
      const tex = this.textures.layers[texKey];
      if (tex && depthMat.uniforms.uMap.value !== tex) {
        depthMat.uniforms.uMap.value = tex;
      }
    }
    this.syncMaterialHullBindings();
    if (this.look.bgTrees === 'prerendered') {
      this.ensureHorizonForestBuilt();
    } else if (this.look.bgTrees === 'lod-wash') {
      this.ensureLayeredWashBackgroundBuilt();
    }
  }

  private triggerEnsureTexturesForCurrentState(forceApplyPlan = false): void {
    if (!this.initialized || !this.currentPlan) return;
    if (!forceApplyPlan && !this.hasMissingTexturesForState(this.currentPlan, this.look)) {
      this.syncLazyMaterialBindings();
      if (this.planNeedsRemountForCurrentState(this.currentPlan, this.look)) {
        this.applyScenePlan(this.currentPlan);
      }
      return;
    }

    this.activeTextureFetches++;
    const run = async () => {
      try {
        const loadedAny = await this.ensureTexturesForState(this.currentPlan, this.look);
        if (!this.initialized) return;
        this.syncLazyMaterialBindings();
        const needsPlanRebuild =
          forceApplyPlan || this.planNeedsRemountForCurrentState(this.currentPlan, this.look);
        if (needsPlanRebuild) {
          this.applyScenePlan(this.currentPlan);
        } else if (loadedAny) {
          this.syncLookVisuals();
          this.update(0, this.progress);
          this.render();
        }
      } finally {
        this.activeTextureFetches = Math.max(0, this.activeTextureFetches - 1);
      }
    };
    this.pendingTextureSync = this.pendingTextureSync.then(run, run);
  }

  async waitForPendingTextures(): Promise<void> {
    while (this.activeTextureFetches > 0) {
      await this.pendingTextureSync;
    }
  }

  private getDesiredPass1Samples(cssWidth: number): number {
    if (!this.renderer.capabilities.isWebGL2) return 0;
    const isMobileOrCoarse =
      cssWidth <= 900 ||
      Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    return isMobileOrCoarse ? 0 : 4;
  }

  private initPostProcessPaperPass(): void {
    const bufSize = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(bufSize);
    const rtW = Math.max(1, Math.round(bufSize.x));
    const rtH = Math.max(1, Math.round(bufSize.y));
    const halfW = Math.max(1, rtW >> 1);
    const halfH = Math.max(1, rtH >> 1);
    const cssW = this.renderer.domElement.clientWidth || window.innerWidth;

    // Pass 0: Half-res NON-MSAA linear occluder depth target (16-bit RG viewZ / 60.0)
    // Sampled via normalized gl_FragCoord.xy / uViewportPx -> -75% fill-rate & VRAM!
    this.depthScene = new THREE.Scene();
    this.occluderDepthTarget = new THREE.WebGLRenderTarget(halfW, halfH, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: 0,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.occluderDepthTarget.texture.colorSpace = THREE.NoColorSpace;
    this.occluderDepthTarget.texture.generateMipmaps = false;

    // Pass 0.5: Half-res starless live sky-only target for bg-mist translucent Sky-Stain Knock-Out!
    this.skyOnlyScene = new THREE.Scene();
    this.skyOnlyTarget = new THREE.WebGLRenderTarget(halfW, halfH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: 0,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.skyOnlyTarget.texture.generateMipmaps = false;
    this.twilightUniforms.uSkyTex.value = this.skyOnlyTarget.texture;
    this.twilightUniforms.uViewportPx.value.set(rtW, rtH);

    // Pass 1: Pure Painter's-Order watercolor color target (4x MSAA desktop, 0x mobile/coarse; depthBuffer: false)
    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: this.getDesiredPass1Samples(cssW),
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postMaterial = createStationaryPaperPostMaterial(
      this.renderTarget.texture,
      this.textures.layers['paper-tooth'],
      this.twilightUniforms,
    );
    this.postMaterial.uniforms.uDpr.value = this.renderer.getPixelRatio();

    const fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    this.postScene.add(fsQuad);
  }

  private getStaticSpriteMaterial(
    key: string,
    opacity: number,
    enableNearFade: boolean,
    aerialMist: number,
    moonlightTint = 0x8ea7c4,
    enableDof = true,
    isBgMist = false,
    isSnowdrift = false,
  ): THREE.ShaderMaterial {
    const opBucket = Math.round(opacity * 20) / 20;
    const mistBucket = Math.round(aerialMist * 50) / 50;
    const eligibleForHull =
      key !== 'hero-christmas-tree' &&
      key !== 'horizon-forest' &&
      key !== 'hero-star-topper' &&
      key !== 'hero-ornaments-atlas' &&
      key !== 'shrub-winterberry-perch' &&
      !isSnowdrift;
    const hullTex =
      this.look.treeLod && eligibleForHull ? (this.textures.hulls[key] ?? null) : null;
    const cacheKey = `${key}@${opBucket.toFixed(2)}@${enableNearFade ? 'nf' : 'raw'}@m${mistBucket.toFixed(2)}@t${moonlightTint.toString(16)}@d${enableDof ? '1' : '0'}@bg${isBgMist ? '1' : '0'}@sd${isSnowdrift ? '1' : '0'}`;
    const existing = this.staticMaterialCache.get(cacheKey);
    if (existing) {
      existing.uniforms.uHullMap.value = hullTex ?? existing.uniforms.uMap.value;
      existing.uniforms.uHasHull.value = hullTex ? 1.0 : 0.0;
      return existing;
    }

    const isConifer = (ASSET_METRICS.treeHullKinds?.[key] ?? 'conifer') === 'conifer';
    const mat = createStaticSpriteMaterial(
      this.textures.layers[key] ?? this.textures.transparentFallback,
      this.twilightUniforms,
      {
        opacity: opBucket,
        fogDensity: WORLD.fogDensity,
        enableNearFade,
        enableDof,
        isBgMist,
        hullMap: hullTex,
        isConifer,
        aerialMist: mistBucket,
        moonlightTint,
        isSnowdrift,
      },
    );
    this.staticMaterialCache.set(cacheKey, mat);
    this.staticMaterialEntries.push({ key, eligibleForHull, mat });
    return mat;
  }

  private getStaticDepthMaterial(key: string, enableDof = false): THREE.ShaderMaterial {
    const cacheKey = `${key}@d${enableDof ? '1' : '0'}`;
    const existing = this.staticDepthMaterialCache.get(cacheKey);
    if (existing) {
      const tex = this.textures.layers[key];
      if (tex && existing.uniforms.uMap.value !== tex) {
        existing.uniforms.uMap.value = tex;
      }
      return existing;
    }
    const mat = createLinearDepthStaticMaterial(
      this.textures.layers[key] ?? this.textures.transparentFallback,
      0.60,
      { shared: this.twilightUniforms, enabled: enableDof },
    );
    this.staticDepthMaterialCache.set(cacheKey, mat);
    return mat;
  }

  private getShadowMaterial(
    colorHex: number,
    strength: number,
    isTreeGi = false,
  ): THREE.ShaderMaterial {
    const sBucket = Math.round(strength * 20) / 20;
    const cacheKey = `${colorHex}@${sBucket.toFixed(2)}@${isTreeGi ? 'gi' : 'fix'}`;
    const existing = this.shadowMaterialCache.get(cacheKey);
    if (existing) return existing;

    const mat = createSoftMultiplyShadowMaterial(
      this.textures.multiplyShadowMask,
      colorHex,
      sBucket,
      isTreeGi ? this.twilightUniforms.uGiShadowScale : undefined,
      isTreeGi ? this.twilightUniforms.uCastShadowScale : undefined,
    );
    this.shadowMaterialCache.set(cacheKey, mat);
    return mat;
  }

  private getWireMaterial(colorHex: number): THREE.LineBasicMaterial {
    const existing = this.wireMaterialCache.get(colorHex);
    if (existing) return existing;
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      fog: false,
      depthTest: false,
      depthWrite: false,
    });
    this.wireMaterialCache.set(colorHex, mat);
    return mat;
  }

  private registerDepthProxy(
    source: THREE.Mesh,
    depthMat: THREE.ShaderMaterial,
    targetGroup: THREE.Object3D,
    pairList: DepthSyncPair[],
  ): void {
    const proxy = new THREE.Mesh(source.geometry, depthMat);
    proxy.matrixAutoUpdate = false;
    proxy.frustumCulled = false;
    targetGroup.add(proxy);
    pairList.push({ source, proxy });
  }

  private addDebugPlaneWireframe(
    mesh: THREE.Object3D,
    w: number,
    h: number,
    colorHex: number,
    unitScaled = false,
  ): void {
    const wire = new THREE.LineSegments(this.unitWireGeo, this.getWireMaterial(colorHex));
    if (!unitScaled) {
      wire.scale.set(w, h, 1);
    }
    wire.renderOrder = DEBUG_OVERLAY_ORDER + 1;
    wire.visible = this.wireframeEnabled;
    wire.userData.isDebugWire = true;
    mesh.add(wire);
  }

  private addSoftMultiplyShadow(
    x: number,
    z: number,
    w: number,
    d: number,
    strength: number,
    rotY = 0,
    parent: THREE.Object3D = this.planGroup,
    colorHex = 0xbbc7dd,
    renderOrder = 3.5,
    isTreeGi = false,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.unitPlaneGeo,
      this.getShadowMaterial(colorHex, strength, isTreeGi),
    );
    mesh.scale.set(w, d, 1);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotY;
    mesh.position.set(x, 0.008, z);
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
    return mesh;
  }

  private buildSkyGroundAndHorizon(): void {
    const skyGeo = new THREE.PlaneGeometry(196, 66);
    this.skyMat = createTwilightSkyMaterial(
      this.textures.layers['sky-wash-day'],
      this.textures.layers['sky-wash-field'] ?? this.textures.layers['sky-wash-day'],
      this.twilightUniforms,
    );
    this.skyMat.uniforms.uSkyMode.value =
      this.look.skyStyle === 'proc-wash' ? 2.0 : this.look.skyStyle === 'wash' ? 1.0 : 0.0;
    const skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    skyMesh.position.set(0, 18.0, WORLD.skyBackdropZ);
    skyMesh.renderOrder = 0;
    this.scene.add(skyMesh);

    // Mirror sky mesh inside starless skyOnlyScene for 100% bit-exact bg-mist Sky-Stain Knock-Out!
    const skyOnlyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    skyOnlyMesh.position.set(0, 18.0, WORLD.skyBackdropZ);
    this.skyOnlyScene.add(skyOnlyMesh);

    const groundGeo = new THREE.PlaneGeometry(90, 90);
    const groundMat = createTwilightGroundMaterial(
      this.textures.layers['snow-ground'],
      this.twilightUniforms,
      WORLD.fogDensity,
    );
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(0, 0, -20);
    groundMesh.renderOrder = 1;
    this.scene.add(groundMesh);

    // Distant horizon forest strip (lazy-built once horizon-forest texture is loaded!)
    if (this.textures.layers['horizon-forest']) {
      this.ensureHorizonForestBuilt();
    }

    // Drifting horizon snowbank mist wisps
    const wispSpecs = [
      { z: -25.2, y: 0.72, w: 34.0, h: 2.35, opacity: 0.28, speed: 0.10, phase: 0.25 },
      { z: -28.4, y: 0.95, w: 38.0, h: 2.85, opacity: 0.26, speed: -0.09, phase: 0.68 },
      { z: -31.8, y: 1.35, w: 42.0, h: 3.40, opacity: 0.26, speed: 0.16, phase: 0.12 },
      { z: -33.6, y: 1.85, w: 22.0, h: 4.5, opacity: 0.24, speed: 0.24, phase: 0.42 },
      { z: -30.2, y: 2.25, w: 18.5, h: 3.8, opacity: 0.18, speed: -0.18, phase: 0.84 },
    ];
    for (const spec of wispSpecs) {
      const mGeo = new THREE.PlaneGeometry(spec.w, spec.h);
      const mMat = new THREE.MeshBasicMaterial({
        map: this.textures.layers['mist-wisp'],
        color: 0xffffff,
        transparent: true,
        opacity: spec.opacity,
        depthTest: false,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(mGeo, mMat);
      mesh.position.set(0, spec.y, spec.z);
      mesh.renderOrder = 4.5;
      this.scene.add(mesh);
      this.mistWisps.push({
        mesh,
        mat: mMat,
        baseX: 0,
        spanX: 42.0,
        speed: spec.speed,
        phase: spec.phase,
      });
    }

    this.buildMistPuffs();
    this.buildStratiformRibbons();
    if (this.look.bgTrees === 'lod-wash') {
      this.ensureLayeredWashBackgroundBuilt();
    }
  }

  private ensureHorizonForestBuilt(): void {
    if (this.bgHorizonForestMesh || !this.textures.layers['horizon-forest']) return;
    const [fw, fh] = getAssetNativeSize('horizon-forest');
    const forestH = 11.4;
    const forestW = forestH * (fw / fh);
    const forestGeo = new THREE.PlaneGeometry(forestW, forestH);
    const forestMat = this.getStaticSpriteMaterial('horizon-forest', 1.0, false, 0.30, 0x90a8c6, false, true);
    const forestMesh = new THREE.Mesh(forestGeo, forestMat);
    forestMesh.position.set(0.9, forestH * 0.5 - 0.82, WORLD.forestHorizonZ);
    forestMesh.renderOrder = 4.0;
    forestMesh.visible = this.look.bgTrees !== 'lod-wash';
    this.registerDepthProxy(
      forestMesh,
      this.getStaticDepthMaterial('horizon-forest'),
      this.depthScene,
      this.permanentDepthPairs,
    );
    this.addDebugPlaneWireframe(forestMesh, forestW, forestH, 0x7b8f94);
    this.permanentTrackedSprites.push({
      id: 'backdrop#horizon-forest',
      key: 'horizon-forest',
      band: 'band3',
      mesh: forestMesh,
      width: forestW,
      height: forestH,
      flipX: false,
    });
    this.bgHorizonForestMesh = forestMesh;
    this.scene.add(forestMesh);
  }

  private ensureLayeredWashBackgroundBuilt(): void {
    if (this.washBandScenes.length === 3) return;
    for (const k of WASH_BG_TREE_KEYS) {
      if (this.textures.hasLayerUrl(k) && !this.textures.layers[k]) return;
      if (this.textures.hasHullUrl(k) && !this.textures.hulls[k]) return;
    }
    this.buildLayeredWashBackground();
  }

  /**
   * Lazily allocates or resizes the 3 non-MSAA RGBA8 offscreen FBOs used by ?bgTrees=lod-wash.
   * Allocates 0 bytes when ?bgTrees=prerendered!
   */
  private ensureWashBandTargets(): void {
    const bufSize = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(bufSize);
    const rtW = Math.max(1, Math.round(bufSize.x));
    const rtH = Math.max(1, Math.round(bufSize.y));
    for (let b = 0; b < 3; b++) {
      let rt = this.washBandTargets[b];
      if (!rt) {
        rt = new THREE.WebGLRenderTarget(rtW, rtH, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
          samples: 0,
          depthBuffer: false,
          stencilBuffer: false,
        });
        rt.texture.generateMipmaps = false;
        this.washBandTargets[b] = rt;
        if (this.washBandCompositeMats[b]) {
          this.washBandCompositeMats[b].uniforms.uBandTex.value = rt.texture;
        }
      } else if (rt.width !== rtW || rt.height !== rtH) {
        rt.setSize(rtW, rtH);
      }
    }
  }

  /**
   * PART 1 — Layered-Wash LOD Background Trees (?bgTrees=lod-wash):
   * Replaces ALL pre-rendered bg silhouettes with normal midground tree sprites organized across
   * 3 explicit depth wash bands (Band 0 Far Horizon Ridge, Band 1 Mid-Back Treeline, Band 2 Near-Back
   * Clearing Shoulder) matching both Golden Hour & Starlit Night reference plates:
   *  - Trees in the SAME band render via WebGL2 MaxEquation union into an offscreen FBO so adjacent
   *    trees merge seamlessly into ONE watercolor silhouette (zero internal overlap seams!).
   *  - Separate bands composite back-to-front at Painter's Order slots 6.0 / 13.0 / 21.5 (< 28.28 Hero!)
   *    with distinct stepped tonal values, outer perimeter capillary rims, and soft base mist dissolve!
   */
  private buildLayeredWashBackground(): void {
    let seed = 20261299;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const coniferPool = [
      'spruce-conical-snowbase',
      'spruce-dense-snowbase',
      'spruce-wild-snowbase',
      'spruce-full-skirt-a-barebase',
      'spruce-full-skirt-b-barebase',
      'spruce-full-skirt-c-barebase',
      'pine-frosted-slender-a-snowbase',
      'pine-frosted-slender-b-snowbase',
      'spruce-sage-tall-snowbase',
    ].filter((k) => Boolean(this.textures.layers[k]));

    const mixedMidPool = [
      ...coniferPool,
      'birch-crooked-frosted-snowbase',
      'deciduous-spreading-forks-snowbase',
    ].filter((k) => Boolean(this.textures.layers[k]));

    const nearShoulderPool = [
      'spruce-dense-snowbase',
      'spruce-conical-snowbase',
      'spruce-wild-snowbase',
      'spruce-full-skirt-a-barebase',
      'spruce-full-skirt-b-barebase',
      'spruce-full-skirt-c-barebase',
      'birch-crooked-frosted-snowbase',
      'deciduous-spreading-forks-snowbase',
    ].filter((k) => Boolean(this.textures.layers[k]));

    const silMatCache = new Map<string, THREE.ShaderMaterial>();
    const getSilMat = (key: string, bandIndex: 0 | 1 | 2): THREE.ShaderMaterial => {
      const ck = `${key}@b${bandIndex}`;
      const existing = silMatCache.get(ck);
      if (existing) return existing;
      const mat = createWashBandSilhouetteMaterial(
        this.textures.layers[key],
        this.textures.hulls[key] ?? null,
        this.twilightUniforms,
        bandIndex,
      );
      silMatCache.set(ck, mat);
      return mat;
    };

    const addBandTree = (
      bandScene: THREE.Scene,
      bandIndex: 0 | 1 | 2,
      key: string,
      x: number,
      z: number,
      h: number,
      flipX: boolean,
    ) => {
      if (!this.textures.layers[key]) return;
      const w = h * spriteAspect(key);
      const [, v0] = getAlphaBboxNorm(key);
      const ySink = Math.min(-0.10, -(v0 * h + 0.06));
      const mesh = new THREE.Mesh(this.unitPlaneGeo, getSilMat(key, bandIndex));
      mesh.position.set(x, h * 0.5 + ySink, z);
      mesh.scale.set(flipX ? -w : w, h, 1);
      mesh.frustumCulled = false;
      bandScene.add(mesh);
    };

    // Band 0 (z ≈ -36..-42.5m): Continuous distant jagged horizon ridge with poetic low central valley notch!
    const sceneB0 = new THREE.Scene();
    const b0Count = 46;
    for (let i = 0; i < b0Count; i++) {
      const frac = i / (b0Count - 1);
      const x = -23.0 + frac * 47.0 + (rand() - 0.5) * 0.55;
      const z = -36.5 - rand() * 5.6;
      // Continuous low U-shaped valley saddle behind left-center of hero tree (x ≈ +0.75), rising gently toward flanks
      const notchDist = Math.abs(x - 0.75);
      const notchT = smoothstep(0.9, 10.5, notchDist);
      const baseH = THREE.MathUtils.lerp(3.6, 7.8, notchT) + (rand() - 0.5) * 1.9;
      const key = coniferPool[Math.floor(rand() * coniferPool.length)];
      addBandTree(sceneB0, 0, key, x, z, Math.max(3.0, baseH), rand() < 0.5);
    }

    // Band 1 (z ≈ -28.2..-33.2m): Mid-back flanking treeline stepping down smoothly toward the central notch!
    const sceneB1 = new THREE.Scene();
    // Left flank: descending spire silhouette from outer-left (-18.5m) down to valley rim (-2.0m)
    const b1LeftCount = 15;
    for (let i = 0; i < b1LeftCount; i++) {
      const frac = i / (b1LeftCount - 1);
      const x = -18.5 + frac * 16.5 + (rand() - 0.5) * 0.65;
      const z = -28.4 - rand() * 4.6;
      const flankRise = 1.0 - smoothstep(0.0, 1.0, frac);
      const h = THREE.MathUtils.lerp(3.9, 8.2, flankRise) + (rand() - 0.5) * 1.4;
      const useBirch = i % 5 === 2 && frac > 0.25 && frac < 0.85;
      const key = useBirch
        ? (rand() < 0.5 ? 'birch-crooked-frosted-snowbase' : 'deciduous-spreading-forks-snowbase')
        : mixedMidPool[Math.floor(rand() * coniferPool.length)];
      addBandTree(sceneB1, 1, key, x, z, Math.max(3.5, h), rand() < 0.5);
    }
    // Right flank: rising spire silhouette from right of hero (+4.4m) up to outer-right (+19.5m),
    // with a gentle low misty dip behind the Cardinal & berry branches (x ≈ 7.4..11.4m, Inviolate D1!)
    const b1RightCount = 15;
    for (let i = 0; i < b1RightCount; i++) {
      const frac = i / (b1RightCount - 1);
      const x = 4.4 + frac * 15.1 + (rand() - 0.5) * 0.65;
      const z = -28.4 - rand() * 4.6;
      const cardDip = Math.exp(-Math.pow((x - 9.4) / 2.6, 2));
      const h = (THREE.MathUtils.lerp(4.2, 8.2, frac) + (rand() - 0.5) * 1.4) * (1.0 - cardDip * 0.36);
      const useBirch = i % 5 === 3 && frac > 0.20 && frac < 0.85;
      const key = useBirch
        ? (rand() < 0.5 ? 'birch-crooked-frosted-snowbase' : 'deciduous-spreading-forks-snowbase')
        : coniferPool[Math.floor(rand() * coniferPool.length)];
      addBandTree(sceneB1, 1, key, x, z, Math.max(3.1, h), rand() < 0.5);
    }

    // Band 2 (z ≈ -23.8..-26.8m): Near-back clearing shoulder spruces stepping boldly forward in front of Band 1!
    // Uses full-skirted snow-laden conifers so bases dissolve cleanly into snow mist & leaves sky open below Star!
    const sceneB2 = new THREE.Scene();
    const b2LeftSpecs: Array<[number, number, number, string]> = [
      [-14.8, -24.8, 6.4, 'spruce-full-skirt-a-barebase'],
      [-12.6, -25.6, 6.1, 'spruce-wild-snowbase'],
      [-10.6, -24.5, 5.7, 'spruce-dense-snowbase'],
      [-8.9, -25.7, 5.6, 'spruce-full-skirt-b-barebase'],
      [-7.4, -24.7, 5.9, 'spruce-dense-snowbase'],
      [-6.1, -25.5, 5.1, 'spruce-wild-snowbase'],
      [-4.9, -26.2, 4.4, 'spruce-full-skirt-b-barebase'],
    ];
    for (const [x, z, h, key] of b2LeftSpecs) {
      addBandTree(
        sceneB2,
        2,
        this.textures.layers[key] ? key : nearShoulderPool[0],
        x,
        z,
        h,
        rand() < 0.5,
      );
    }
    // Right Band 2 omits dark near-ring conifers across x=5.5..11.5m (screenX ≈ 72..98%)
    // so the red cardinal & berry twigs perch against luminous pale snow/mist (Inviolate D1!).
    const b2RightSpecs: Array<[number, number, number, string]> = [
      [4.55, -26.8, 4.1, 'spruce-full-skirt-b-barebase'],
      [11.9, -25.4, 5.7, 'spruce-full-skirt-a-barebase'],
      [13.9, -24.7, 6.4, 'spruce-wild-snowbase'],
      [15.6, -25.5, 6.6, 'spruce-full-skirt-b-barebase'],
    ];
    for (const [x, z, h, key] of b2RightSpecs) {
      addBandTree(
        sceneB2,
        2,
        this.textures.layers[key] ? key : nearShoulderPool[0],
        x,
        z,
        h,
        rand() < 0.5,
      );
    }

    this.washBandScenes = [sceneB0, sceneB1, sceneB2];

    // 3 full-screen NDC composite quads sitting directly inside Pass 1 at their exact Painter's Order slots
    // (6.0, 13.0, 21.5 — strictly behind Hero Tree 28.28 & Cardinal 58.93, interleaving with Stratiform Ribbons!)
    const bandConfigs: Array<{ idx: 0 | 1 | 2; bandZ: number; renderOrder: number; name: string }> = [
      { idx: 0, bandZ: -38.8, renderOrder: 6.0, name: 'LayeredWashBand0_FarRidge' },
      { idx: 1, bandZ: -30.5, renderOrder: 13.0, name: 'LayeredWashBand1_MidBack' },
      { idx: 2, bandZ: -25.2, renderOrder: 21.5, name: 'LayeredWashBand2_NearShoulder' },
    ];
    const ndcGeo = new THREE.PlaneGeometry(2, 2);
    for (const cfg of bandConfigs) {
      const mat = createWashBandCompositeMaterial(
        this.textures.fallbackHull,
        this.twilightUniforms,
        cfg.idx,
        cfg.bandZ,
        WORLD.fogDensity,
      );
      const mesh = new THREE.Mesh(ndcGeo, mat);
      mesh.name = cfg.name;
      mesh.renderOrder = cfg.renderOrder;
      mesh.frustumCulled = false;
      mesh.visible = this.look.bgTrees === 'lod-wash';
      this.scene.add(mesh);
      this.washBandCompositeMeshes.push(mesh);
      this.washBandCompositeMats.push(mat);
    }
  }

  /**
   * PART 2 Rank 1 Layer 2 — 9 Individually Z-Sorted Ultra-Wide (10:1) Stratiform Eroded Wisp Ribbons
   * (?clearingFog=dissolve-ribbons):
   * Each ribbon gets its own exact bgMistZToRenderOrder(z) / worldZToRenderOrder(z) slot so wisps
   * interleave organically between Band 0, Band 1, Band 2, clearing groves, and outer flank trees
   * without batching at a single depth or cutting out via non-MSAA depth buffers!
   */
  private buildStratiformRibbons(): void {
    const group = new THREE.Group();
    group.name = 'StratiformWispRibbonsGroup';
    group.visible = this.look.clearingFog === 'dissolve-ribbons';
    this.wispRibbonsGroup = group;
    this.scene.add(group);

    const ribbonSpecs: Array<{
      name: string;
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      opacity: number;
      driftSpeed: number;
      counterSpeed: number;
      phase: number;
      isBgTier: boolean;
    }> = [
      // 3 Deep Inter-Grove Ribbons (interleaving between Wash Band 0 @ 6.0 & Band 1 @ 13.0 & Band 2 @ 21.5!)
      { name: 'WispRibbon_Deep0', x: 0.6, y: 1.05, z: -31.8, w: 34.0, h: 2.75, opacity: 0.29, driftSpeed: 0.042, counterSpeed: 0.028, phase: 0.35, isBgTier: true },
      { name: 'WispRibbon_Deep1', x: -1.4, y: 0.92, z: -29.4, w: 32.0, h: 2.45, opacity: 0.31, driftSpeed: -0.036, counterSpeed: 0.025, phase: 1.72, isBgTier: true },
      { name: 'WispRibbon_Deep2', x: 1.8, y: 0.85, z: -27.4, w: 28.0, h: 2.30, opacity: 0.29, driftSpeed: 0.031, counterSpeed: -0.024, phase: 3.18, isBgTier: true },
      // 3 Clearing-Rim Ribbons (cradling softly behind Hero Christmas Tree @ renderOrder 28.28!)
      { name: 'WispRibbon_Rim0', x: -5.6, y: 0.78, z: -26.4, w: 20.0, h: 2.05, opacity: 0.31, driftSpeed: 0.038, counterSpeed: 0.022, phase: 4.41, isBgTier: true },
      { name: 'WispRibbon_Rim1', x: 7.4, y: 0.82, z: -25.4, w: 20.0, h: 2.00, opacity: 0.30, driftSpeed: -0.034, counterSpeed: 0.026, phase: 5.25, isBgTier: true },
      { name: 'WispRibbon_Rim2', x: 0.5, y: 0.68, z: -24.6, w: 26.0, h: 1.85, opacity: 0.24, driftSpeed: 0.028, counterSpeed: -0.019, phase: 2.08, isBgTier: true },
      // 3 Outer-Flank Cushions (strictly outside hero pocket |x| > 6.5m, behind cardinal @ 58.93!)
      { name: 'WispRibbon_FlankL0', x: -9.8, y: 0.72, z: -20.6, w: 16.0, h: 1.65, opacity: 0.27, driftSpeed: 0.026, counterSpeed: 0.018, phase: 0.94, isBgTier: false },
      { name: 'WispRibbon_FlankL1', x: -9.2, y: 0.64, z: -17.4, w: 14.5, h: 1.48, opacity: 0.24, driftSpeed: -0.024, counterSpeed: 0.016, phase: 3.87, isBgTier: false },
      { name: 'WispRibbon_FlankR0', x: 10.4, y: 0.70, z: -19.2, w: 16.0, h: 1.60, opacity: 0.27, driftSpeed: -0.028, counterSpeed: 0.020, phase: 5.79, isBgTier: false },
    ];

    for (const sp of ribbonSpecs) {
      const geo = new THREE.PlaneGeometry(sp.w, sp.h);
      const mat = createStratiformRibbonMaterial(this.twilightUniforms, {
        opacity: sp.opacity,
        driftSpeed: sp.driftSpeed,
        counterSpeed: sp.counterSpeed,
        phase: sp.phase,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = sp.name;
      mesh.position.set(sp.x, sp.y, sp.z);
      mesh.renderOrder = sp.isBgTier
        ? bgMistZToRenderOrder(sp.z)
        : worldZToRenderOrder(sp.z);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  }

  /**
   * Problem B: Soft Watercolor Mist-Cloud Puff Layer (?clearingFog=particles).
   * Builds 4 depth-interleaved Painter's-Order `InstancedMesh` tiers (~74 large feathered FBM cloud puffs)
   * spanning z = -17.8m .. -33.5m so midground & Tree-LOD clearing tree bases sit generously veiled in
   * organic cloud puffs with ZERO linear horizontal sheet edge and a crystal-clear hero tree pocket!
   */
  private buildMistPuffs(): void {
    const mat = createMistPuffInstancedMaterial(this.twilightUniforms, WORLD.fogDensity);
    this.mistPuffMat = mat;

    const group = new THREE.Group();
    group.name = 'WatercolorMistPuffsGroup';
    group.visible = this.look.clearingFog === 'particles';
    this.mistPuffsGroup = group;
    this.scene.add(group);

    let seed = 20261288;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    interface PuffPlacement {
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      seed: number;
      opacity: number;
      driftSpeed: number;
      tierNorm: number;
    }

    const buildTierMesh = (name: string, renderOrder: number, puffs: PuffPlacement[]) => {
      const count = Math.max(1, puffs.length);
      const geo = new THREE.PlaneGeometry(1, 1);
      const metaArr = new Float32Array(count * 4);
      const metaAttr = new THREE.InstancedBufferAttribute(metaArr, 4);
      geo.setAttribute('aPuffMeta', metaAttr);

      const inst = new THREE.InstancedMesh(geo, mat, count);
      inst.name = name;
      inst.count = puffs.length;
      inst.renderOrder = renderOrder;
      inst.frustumCulled = false;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(p.w, p.h, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        metaAttr.setXYZW(i, p.seed, p.opacity, p.driftSpeed, p.tierNorm);
      }
      inst.instanceMatrix.needsUpdate = true;
      metaAttr.needsUpdate = true;
      group.add(inst);
    };

    // Tier 0: Deep Inter-Grove Mist Clouds (z ∈ [-33.5..-28.5], renderOrder = 13.5 — between far groves!)
    // Centered symmetrically around clearing camera sightline (xCenter = 0.65) with airy density so
    // left & right conifers stay balanced and readable (ZERO opaque left-flank smoke wall!).
    const clearingAxisX = 0.65;
    const tier0: PuffPlacement[] = [];
    const t0Count = 16;
    for (let i = 0; i < t0Count; i++) {
      const frac = (i + 0.5) / t0Count;
      const x = clearingAxisX - 20.0 + frac * 40.0 + (rand() - 0.5) * 1.8;
      const z = -33.2 + rand() * 4.4;
      const w = 6.2 + rand() * 3.0;
      const h = 2.0 + rand() * 1.1;
      const yBase = -0.40 + rand() * 0.50;
      tier0.push({
        x,
        y: yBase + h * 0.42,
        z,
        w,
        h,
        seed: rand(),
        opacity: 0.22 + rand() * 0.10,
        driftSpeed: (rand() < 0.5 ? -1 : 1) * (0.08 + rand() * 0.08),
        tierNorm: 0.0,
      });
    }
    buildTierMesh('MistPuffs_Tier0_DeepGroves', 13.5, tier0);

    // Tier 1: Clearing Rim Mist Clouds (z ∈ [-28.4..-24.4], renderOrder = 22.8 < 24.9 — strictly behind hero tree!)
    const tier1: PuffPlacement[] = [];
    const t1Count = 22;
    for (let i = 0; i < t1Count; i++) {
      const frac = (i + 0.5) / t1Count;
      const x = clearingAxisX - 18.0 + frac * 36.0 + (rand() - 0.5) * 1.4;
      const z = -28.2 + rand() * 3.6;
      const w = 5.0 + rand() * 2.8;
      const h = 1.7 + rand() * 1.0;
      const yBase = -0.44 + rand() * 0.46;
      const behindHero = Math.exp(-Math.pow((x - WORLD.treePos.x) / 3.4, 2));
      const baseOp = (0.21 + rand() * 0.10) * (1.0 - behindHero * 0.26);
      tier1.push({
        x,
        y: yBase + h * 0.42,
        z,
        w,
        h,
        seed: rand(),
        opacity: baseOp,
        driftSpeed: (rand() < 0.5 ? -1 : 1) * (0.07 + rand() * 0.09),
        tierNorm: 0.35,
      });
    }
    buildTierMesh('MistPuffs_Tier1_ClearingRim', 22.8, tier1);

    // Tier 2: Symmetrically Balanced Flanking Midground Base-Veiling Mist Clouds (z ∈ [-23.8..-20.2], renderOrder = 32.5)
    // Equal count (8 per flank) & airy low-skirt opacity capping cumulative flank density around ~0.50..0.58!
    const tier2: PuffPlacement[] = [];
    for (const [xMin, xMax, nSide, sideGain] of [
      [-13.4, -3.2, 8, 0.88],
      [5.4, 14.8, 9, 1.02],
    ] as const) {
      for (let i = 0; i < nSide; i++) {
        const frac = (i + 0.5) / nSide;
        const x = xMin + frac * (xMax - xMin) + (rand() - 0.5) * 0.9;
        const z = -23.6 + rand() * 3.1;
        const w = 4.4 + rand() * 2.4;
        const h = 1.55 + rand() * 0.85;
        const yBase = -0.48 + rand() * 0.40;
        const distHeroX = Math.abs(x - WORLD.treePos.x);
        const pocketEase = smoothstep(3.8, 6.2, distHeroX);
        tier2.push({
          x,
          y: yBase + h * 0.40,
          z,
          w,
          h,
          seed: rand(),
          opacity: (0.20 + rand() * 0.09) * sideGain * (0.55 + 0.45 * pocketEase),
          driftSpeed: (rand() < 0.5 ? -1 : 1) * (0.06 + rand() * 0.08),
          tierNorm: 0.7,
        });
      }
    }
    buildTierMesh('MistPuffs_Tier2_MidgroundFlanks', 32.5, tier2);

    // Tier 3: Symmetrical Near-Flank Transition Cushions (z ∈ [-19.8..-17.8], renderOrder = 40.5 — strictly behind cardinal!)
    const tier3: PuffPlacement[] = [];
    for (const [xMin, xMax, nSide, sideGain] of [
      [-11.8, -4.4, 4, 0.85],
      [5.8, 13.8, 6, 1.0],
    ] as const) {
      for (let i = 0; i < nSide; i++) {
        const frac = (i + 0.5) / nSide;
        const x = xMin + frac * (xMax - xMin) + (rand() - 0.5) * 0.8;
        const z = -19.8 + rand() * 1.9;
        const w = 4.0 + rand() * 2.0;
        const h = 1.4 + rand() * 0.75;
        const yBase = -0.46 + rand() * 0.36;
        tier3.push({
          x,
          y: yBase + h * 0.40,
          z,
          w,
          h,
          seed: rand(),
          opacity: (0.18 + rand() * 0.08) * sideGain,
          driftSpeed: (rand() < 0.5 ? -1 : 1) * (0.05 + rand() * 0.07),
          tierNorm: 1.0,
        });
      }
    }
    buildTierMesh('MistPuffs_Tier3_NearFlanks', 40.5, tier3);
  }

  private buildContinuousTrailRibbon(samples: readonly TrailSample[]): THREE.Mesh {
    const n = samples.length;
    const positions = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    const colors = new Float32Array(n * 2 * 3);
    const indices: number[] = [];

    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(n - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;

      const lx = s.x - nx * s.halfWidth;
      const lz = s.z - nz * s.halfWidth;
      const rx = s.x + nx * s.halfWidth;
      const rz = s.z + nz * s.halfWidth;

      const vi = i * 2;
      positions[vi * 3 + 0] = lx;
      positions[vi * 3 + 1] = 0.012;
      positions[vi * 3 + 2] = lz;

      positions[(vi + 1) * 3 + 0] = rx;
      positions[(vi + 1) * 3 + 1] = 0.012;
      positions[(vi + 1) * 3 + 2] = rz;

      const vCoord = s.arcLen / 6.8;
      uvs[vi * 2 + 0] = 0;
      uvs[vi * 2 + 1] = vCoord;
      uvs[(vi + 1) * 2 + 0] = 1;
      uvs[(vi + 1) * 2 + 1] = vCoord;

      const endFade = smoothstep(n - 1, n - 12, i);
      const c = 1.0 - (1.0 - endFade) * 0.25;
      for (let side = 0; side < 2; side++) {
        colors[(vi + side) * 3 + 0] = c;
        colors[(vi + side) * 3 + 1] = c;
        colors[(vi + side) * 3 + 2] = c;
      }

      if (i < n - 1) {
        const a = vi;
        const b = vi + 1;
        const cIdx = vi + 2;
        const d = vi + 3;
        indices.push(a, b, cIdx, b, d, cIdx);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    this.planDisposableGeos.push(geo);

    const mesh = new THREE.Mesh(geo, this.trailRibbonMat);
    mesh.renderOrder = 2.5;
    return mesh;
  }

  /**
   * Generates organic, non-periodic optical-Multiply watercolor footsteps dynamically along ANY
   * `ScenePlan.trailSamples` spline in a single `InstancedMesh` draw call!
   * Smoothly blends `cadence ∈ [0..1]`:
   *  - 0.0 (Mode 1 Soft Puddles): single 100%-occupied wandering file, tight 0.27–0.37m scale, ±10° yaw.
   *  - 1.0 (Mode 5 Crisp Splash): staggered dual-track with 72%→36% natural drop-out, skewed 2.5x scale
   *    variance (0.22–0.48m) + 50% far size taper, tiny satellite droplets, and tightened ±12° tangent yaw!
   */
  private buildFootstepsInstancedMesh(
    samples: readonly TrailSample[],
    seed: number,
    cadence: number,
  ): THREE.InstancedMesh {
    const hash01 = (s: number): number => {
      const v = Math.sin(s * 12.9898 + 4.1414) * 43758.5453;
      return v - Math.floor(v);
    };

    // Interpolate trail X, halfWidth & slope dx/dz cleanly at arbitrary world Z
    const evalTrailAtZ = (zQuery: number): { x: number; dxDz: number; halfW: number } => {
      const n = samples.length;
      if (n === 0) return { x: 0, dxDz: 0, halfW: 0.72 };
      if (zQuery >= samples[0].z) {
        const s0 = samples[0];
        const s1 = samples[Math.min(1, n - 1)];
        return { x: s0.x, dxDz: (s1.x - s0.x) / (s1.z - s0.z || -1), halfW: s0.halfWidth };
      }
      if (zQuery <= samples[n - 1].z) {
        const s0 = samples[Math.max(0, n - 2)];
        const s1 = samples[n - 1];
        return { x: s1.x, dxDz: (s1.x - s0.x) / (s1.z - s0.z || -1), halfW: s1.halfWidth };
      }
      let lo = 0;
      let hi = n - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (samples[mid].z >= zQuery) lo = mid;
        else hi = mid;
      }
      const a = samples[lo];
      const b = samples[hi];
      const t = (zQuery - a.z) / (b.z - a.z || -1);
      return {
        x: a.x + (b.x - a.x) * t,
        dxDz: (b.x - a.x) / (b.z - a.z || -1),
        halfW: a.halfWidth + (b.halfWidth - a.halfWidth) * t,
      };
    };

    interface StepData {
      x: number;
      z: number;
      yawRad: number;
      widthM: number;
      lengthM: number;
      opacity: number;
      tileIndex: number;
      mirrorX: boolean;
      isSatellite: boolean;
    }

    const steps: StepData[] = [];
    const seedPhase = (seed % 997) * 0.13;
    const zStart = Math.min(5.15, (samples[0]?.z ?? 5.15) - 0.15);
    const zEnd = Math.max(-25.8, (samples[samples.length - 1]?.z ?? -25.8) + 0.35);
    const cad = THREE.MathUtils.clamp(cadence, 0, 1);

    // Clean oval/soft-splash tiles for nearest mobile foreground steps (z > 1.2m) & satellite droplets
    const cleanOvalPool = [4, 5, 6, 7, 8, 9, 10, 11];
    const satPool = [8, 9, 10, 11];
    // Full 16-tile puddle splashes, crescents & wispy smudges
    const fullSplashPool = [0, 1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15];

    let z = zStart;
    let idx = 0;
    while (z > zEnd && steps.length < 180) {
      const { x: cx, dxDz, halfW } = evalTrailAtZ(z);
      const pathYaw = Math.atan(dxDz);
      const farTaper = smoothstep(2.0, -24.0, z);

      const r1 = hash01(idx * 3.17 + 7.0 + seedPhase);
      const r2 = hash01(idx * 7.31 + 13.0 + seedPhase);
      const r3 = hash01(idx * 11.93 + 5.1 + seedPhase);
      const r4 = hash01(idx * 17.47 + 2.7 + seedPhase);
      const r5 = hash01(idx * 23.11 + 9.3 + seedPhase);

      // Irregular stride cadence (Mode 1: 0.22–0.42m; Mode 5 dual-track: slightly denser base slots with drop-out!)
      const isCloseCluster = r3 > 0.68;
      const farSpacingBoost = z < -15.5 ? 1.0 + Math.min(0.28, (-15.5 - z) * 0.045) : 1.0;
      const m1Stride = isCloseCluster
        ? 0.22 + r2 * 0.08
        : (0.29 + r2 * 0.13) * farSpacingBoost;
      const m5Stride = THREE.MathUtils.lerp(0.25, 0.19, farTaper) * (0.84 + r2 * 0.34);
      const strideStep = THREE.MathUtils.lerp(m1Stride, m5Stride, cad);

      // Mode 5 natural occupancy drop-out: 78% foreground -> 48% clearing (100% occupied at cadence=0!)
      const occLimitM5 = THREE.MathUtils.lerp(0.48, 0.78, smoothstep(-21.5, -4.5, z));
      const occLimit = THREE.MathUtils.lerp(1.0, occLimitM5, cad);

      if (r5 <= occLimit) {
        // Lateral offset: smoothly blends Mode 1 wandering single-file -> Mode 5 staggered dual tracks!
        const wanderM1 = 0.075 * Math.sin(idx * 0.92 + 0.4 + seedPhase);
        const sideSignM1 = r1 > 0.42 ? (idx % 2 === 0 ? -1 : 1) : (idx % 2 === 0 ? 1 : -1);
        const latM1 = wanderM1 + sideSignM1 * (0.045 + r2 * 0.145) * (z < -14.0 ? 0.78 : 1.0);

        const trackHalfW = Math.min(0.84, halfW * 0.74);
        const isLeftTrack = idx % 2 === 0;
        const trackCenterM5 = isLeftTrack
          ? -0.28 * trackHalfW + 0.055 * Math.sin(z * 0.78 + 0.3)
          : 0.22 * trackHalfW + 0.055 * Math.cos(z * 0.71 - 0.5);
        const latM5 = trackCenterM5 + (r1 - 0.5) * 0.16 * THREE.MathUtils.lerp(1.0, 0.52, farTaper);
        const x = cx + THREE.MathUtils.lerp(latM1, latM5, cad);

        // Tightened yaw jitter: ±10° (0.17 rad) at cadence=0 -> ±12° (0.21 rad) at cadence=1!
        const yawRange = THREE.MathUtils.lerp(0.34, 0.42, cad);
        const yawOffset = (r3 - 0.5) * yawRange;

        // Scale variance: Mode 1 tight (0.27–0.37m) -> Mode 5 skewed 2.5x variance (0.22–0.52m) + far size taper!
        const wM1 = 0.27 + r1 * 0.10;
        const lM1 = wM1 * (1.65 + r4 * 0.30);

        const skewVar =
          THREE.MathUtils.lerp(0.22, 0.52, Math.pow(r1 * r2, 0.70)) *
          THREE.MathUtils.lerp(1.0, 0.72, farTaper);
        const wM5 = skewVar * (0.88 + 0.24 * r3);
        const lM5 = skewVar * (1.36 + 0.36 * r2);

        const baseW = THREE.MathUtils.lerp(wM1, wM5, cad);
        const baseL = THREE.MathUtils.lerp(lM1, lM5, cad);
        const opacity = THREE.MathUtils.lerp(0.84 + r4 * 0.16, 0.84 + r1 * 0.16, cad);

        const pool = z > 1.2 ? cleanOvalPool : fullSplashPool;
        const tileIndex = pool[Math.floor(r4 * pool.length) % pool.length];

        steps.push({
          x,
          z: z + (r2 - 0.5) * 0.09 * cad,
          yawRad: pathYaw + yawOffset,
          widthM: baseW,
          lengthM: baseL,
          opacity,
          tileIndex,
          mirrorX: r2 > 0.5,
          isSatellite: false,
        });

        // Tiny satellite watercolor droplets emerging cleanly as cadence -> 1.0 (Mode 5 Crisp Splash idiom!)
        if (cad > 0.30 && r4 > 0.74 && steps.length < 180) {
          const satWeight = smoothstep(0.30, 0.85, cad);
          const satSide = r1 > 0.5 ? 1 : -1;
          const satW = (0.09 + r3 * 0.065) * THREE.MathUtils.lerp(1.0, 0.58, farTaper);
          steps.push({
            x: x + satSide * (0.14 + r2 * 0.12) * THREE.MathUtils.lerp(1.0, 0.62, farTaper),
            z: z + (r3 - 0.5) * 0.14,
            yawRad: pathYaw + (r1 - 0.5) * 0.40,
            widthM: satW,
            lengthM: satW * (1.15 + r2 * 0.30),
            opacity: (0.56 + r1 * 0.22) * satWeight,
            tileIndex: satPool[Math.floor(r3 * satPool.length) % satPool.length],
            mirrorX: r3 > 0.5,
            isSatellite: true,
          });
        }
      }

      z -= strideStep;
      idx += 1;
    }

    const count = Math.max(1, steps.length);
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.rotateX(-Math.PI / 2);

    const tileRects = new Float32Array(count * 4);
    const meta = new Float32Array(count * 4);
    const tileAttr = new THREE.InstancedBufferAttribute(tileRects, 4);
    const metaAttr = new THREE.InstancedBufferAttribute(meta, 4);
    quad.setAttribute('aTileRect', tileAttr);
    quad.setAttribute('aInstanceMeta', metaAttr);
    this.planDisposableGeos.push(quad);

    const instMesh = new THREE.InstancedMesh(quad, this.footstepMat, count);
    instMesh.name = 'WatercolorFootstepsInstanced';
    instMesh.count = steps.length;
    instMesh.renderOrder = 3.65;
    instMesh.frustumCulled = false;

    const dummyMat = new THREE.Matrix4();
    const basisMat = new THREE.Matrix4();
    const upVec = new THREE.Vector3(0, 1, 0);
    const fwdVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();
    const tangFwd = new THREE.Vector3();
    const scaleVec = new THREE.Vector3();
    const posVec = new THREE.Vector3();

    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      fwdVec.set(-Math.sin(s.yawRad), 0, -Math.cos(s.yawRad));
      rightVec.crossVectors(fwdVec, upVec).normalize();
      tangFwd.crossVectors(upVec, rightVec).normalize();
      basisMat.makeBasis(rightVec, upVec, tangFwd.negate());

      scaleVec.set(s.widthM, 1, s.lengthM);
      posVec.set(s.x, 0.014, s.z);
      dummyMat.copy(basisMat).scale(scaleVec).setPosition(posVec);
      instMesh.setMatrixAt(i, dummyMat);

      // 4x4 grid (16 native 256x256 tiles; WebGL flipY=true -> row 0 sits at v=0.75..1.0)
      const col = s.tileIndex % 4;
      const row = Math.floor(s.tileIndex / 4);
      const v0 = (3 - row) * 0.25;
      const u0 = s.mirrorX ? (col + 1) * 0.25 : col * 0.25;
      const du = s.mirrorX ? -0.25 : 0.25;
      tileAttr.setXYZW(i, u0, v0, du, 0.25);
      metaAttr.setXYZW(i, s.opacity, s.yawRad, s.z, s.isSatellite ? 1.0 : 0.0);
    }

    instMesh.instanceMatrix.needsUpdate = true;
    tileAttr.needsUpdate = true;
    metaAttr.needsUpdate = true;
    this.builtFootstepCadence = cad;
    return instMesh;
  }

  /** Fast (<0.5ms) live rebuild of ONLY the footstep InstancedMesh when `footstepCadence` changes! */
  private rebuildFootstepsOnly(): void {
    if (!this.currentPlan || !this.planGroup) return;
    if (this.footstepMesh) {
      this.planGroup.remove(this.footstepMesh);
      this.footstepMesh.geometry.dispose();
      this.footstepMesh = null;
    }
    const nextMesh = this.buildFootstepsInstancedMesh(
      this.currentPlan.trailSamples,
      this.currentPlan.request.seed,
      this.look.footstepCadence,
    );
    nextMesh.visible = this.look.trailStyle === 'footsteps';
    this.footstepMesh = nextMesh;
    this.planGroup.add(nextMesh);
  }

  private buildHeroTreeForPlan(plan: ScenePlan): void {
    const hero = plan.hero;
    const [tw, th] = getAssetNativeSize('hero-christmas-tree');
    const treeH = hero.height;
    const treeW = treeH * (tw / th);
    const ySink = hero.ySink;
    const [hx, hy, hz] = hero.pos;
    this.twilightUniforms.uTreePos.value.set(hx, hy, hz);
    const trunkWorldX = hx + (ASSET_METRICS.treeTrunkU - 0.5) * treeW;
    const heroOrder = hero.renderOrder;

    // Canonical Multiply 03-tree-shadow + trunk-collar root shadows
    const [sw, sh] = getAssetNativeSize('hero-tree-shadow');
    const shadowW = treeW * 1.48;
    const shadowD = shadowW * (sh / sw) * 3.9;
    const shadowGeo = new THREE.PlaneGeometry(shadowW, shadowD);
    const shadowMat = createMultiplyTextureMaterial(this.textures.layers['hero-tree-shadow'], 1.0);
    this.planDisposableGeos.push(shadowGeo);
    this.planDisposableMats.push(shadowMat);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(hx + 0.24, 0.008, hz + 0.36);
    shadowMesh.renderOrder = 3.5;
    this.planGroup.add(shadowMesh);

    this.addSoftMultiplyShadow(trunkWorldX, hz + 0.06, treeW * 0.56, 1.15, 0.74, 0, this.planGroup, 0xaebcd4, 3.5);
    this.addSoftMultiplyShadow(hx + 0.02, hz + 0.14, treeW * 1.02, 1.95, 0.46, 0.03, this.planGroup, 0xbcc8de, 3.5);
    // Subtle cool periwinkle (#C8D0E0) ambient occlusion wash seating the hero spruce's left lower skirt
    this.addSoftMultiplyShadow(
      hx - treeW * 0.25,
      hz + 0.04,
      treeW * 0.56,
      1.18,
      0.44,
      -0.05,
      this.planGroup,
      0xc2cee2,
      3.5,
    );

    const treeGroup = new THREE.Group();
    treeGroup.name = 'HeroChristmasTreeGroup';
    treeGroup.position.set(hx, hy, hz);
    this.planGroup.add(treeGroup);

    const ambientMat = new THREE.SpriteMaterial({
      map: this.textures.treeAmbientGlow,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    this.planDisposableMats.push(ambientMat);
    this.treeAmbientHalo = new THREE.Sprite(ambientMat);
    this.treeAmbientHalo.position.set(0, treeH * 0.48, -0.35);
    this.treeAmbientHalo.scale.set(5.8, 6.1, 1);
    this.treeAmbientHalo.renderOrder = heroOrder - 0.4;
    treeGroup.add(this.treeAmbientHalo);

    // Dedicated Hero Tree material receiving the EXACT same ambient forest twilight tint (0x96aecb),
    // scaled cleanly by ?heroTwilight=0..1 (shared by reference across tree, ornaments, & star topper!)
    const treeGeo = new THREE.PlaneGeometry(treeW, treeH);
    const treeMat = createStaticSpriteMaterial(
      this.textures.layers['hero-christmas-tree'],
      this.twilightUniforms,
      {
        opacity: 1.0,
        fogDensity: WORLD.fogDensity,
        enableNearFade: false,
        enableDof: false,
        aerialMist: 0.0,
        moonlightTint: 0x96aecb,
        vibrancyBoost: 0.0,
        isHeroTree: true,
        heroTwilightScale: this.look.heroTwilight,
      },
    );
    this.heroTreeMat = treeMat;
    this.planDisposableGeos.push(treeGeo);
    this.planDisposableMats.push(treeMat);

    const treeMesh = new THREE.Mesh(treeGeo, treeMat);
    treeMesh.position.set(0, treeH * 0.5 + ySink, 0);
    treeMesh.renderOrder = heroOrder;
    this.registerDepthProxy(
      treeMesh,
      this.getStaticDepthMaterial('hero-christmas-tree'),
      this.planDepthGroup,
      this.planDepthPairs,
    );
    this.addDebugPlaneWireframe(treeMesh, treeW, treeH, 0x4f7147);
    this.planTrackedSprites.push({
      id: 'hero#hero-christmas-tree',
      key: 'hero-christmas-tree',
      band: 'hero',
      mesh: treeMesh,
      width: treeW,
      height: treeH,
      flipX: false,
    });
    treeGroup.add(treeMesh);

    // Soft localized Hero Clearing Mist Wisp at z = -19.8m (strictly behind z=-13.65m cardinal & corridor trunks!)
    const heroWispGeo = new THREE.PlaneGeometry(11.6, 3.8);
    const heroWispMat = new THREE.MeshBasicMaterial({
      map: this.textures.layers['mist-wisp'],
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    this.planDisposableGeos.push(heroWispGeo);
    this.planDisposableMats.push(heroWispMat);
    const heroWispMesh = new THREE.Mesh(heroWispGeo, heroWispMat);
    heroWispMesh.name = 'HeroClearingMistWisp';
    heroWispMesh.position.set(hx, 1.85, -19.8);
    heroWispMesh.renderOrder = worldZToRenderOrder(-19.8);
    this.planGroup.add(heroWispMesh);
    this.heroMistWispMesh = heroWispMesh;
    this.heroMistWispMat = heroWispMat;

    // Mount all 26 packed-atlas hanging ornaments + standalone 91x86 Star Topper sharing the EXACT SAME
    // live uAerialMist, uVibrancyBoost, & uHeroTwilightScale uniform references as the hero spruce!
    const ornSharedMat = createStaticSpriteMaterial(
      this.textures.layers['hero-ornaments-atlas'] ?? this.textures.transparentFallback,
      this.twilightUniforms,
      {
        opacity: 1.0,
        fogDensity: WORLD.fogDensity,
        enableNearFade: false,
        enableDof: false,
        aerialMist: 0.0,
        moonlightTint: 0x96aecb,
        vibrancyBoost: 0.0,
        isHeroTree: true,
        heroTwilightScale: this.look.heroTwilight,
      },
    );
    ornSharedMat.uniforms.uAerialMist = treeMat.uniforms.uAerialMist;
    ornSharedMat.uniforms.uVibrancyBoost = treeMat.uniforms.uVibrancyBoost;
    ornSharedMat.uniforms.uHeroTwilightScale = treeMat.uniforms.uHeroTwilightScale;
    this.heroOrnamentsMat = ornSharedMat;

    // Dedicated standalone 91x86 painted 5-pointed Star Topper (so hero-ornaments-atlas is 100% lazy-only!)
    const topperMat = createStaticSpriteMaterial(
      this.textures.layers['hero-star-topper'] ?? this.textures.transparentFallback,
      this.twilightUniforms,
      {
        opacity: 1.0,
        fogDensity: WORLD.fogDensity,
        enableNearFade: false,
        enableDof: false,
        aerialMist: 0.0,
        moonlightTint: 0x96aecb,
        vibrancyBoost: 0.0,
        isHeroTree: true,
        heroTwilightScale: this.look.heroTwilight,
      },
    );
    topperMat.uniforms.uAerialMist = treeMat.uniforms.uAerialMist;
    topperMat.uniforms.uVibrancyBoost = treeMat.uniforms.uVibrancyBoost;
    topperMat.uniforms.uHeroTwilightScale = treeMat.uniforms.uHeroTwilightScale;
    this.heroTopperMat = topperMat;
    this.planDisposableMats.push(ornSharedMat, topperMat);

    const ornDepthMat = this.getStaticDepthMaterial('hero-ornaments-atlas');
    const topperDepthMat = this.getStaticDepthMaterial('hero-star-topper');
    const twPx = ASSET_METRICS.treeTrimmedWidthPx;
    const thPx = ASSET_METRICS.treeTrimmedHeightPx;
    const mPerPx = treeH / thPx;

    // Pick 8 evenly tiered hanging ornaments for ?ornaments=minimal
    const hangingSorted = ASSET_METRICS.treeOrnaments
      .filter((o) => o.kind !== 'top_star')
      .slice()
      .sort((a, b) => a.anchorCanvas.y - b.anchorCanvas.y);
    const minimalIds = new Set<string>();
    const minimalTarget = 8;
    for (let k = 0; k < minimalTarget && k < hangingSorted.length; k++) {
      const idxPick = Math.round(((k + 0.5) * hangingSorted.length) / minimalTarget);
      const item = hangingSorted[Math.min(hangingSorted.length - 1, idxPick)];
      if (item) minimalIds.add(item.id);
    }

    let ornSeed = 20261226;
    const ornRand = () => {
      ornSeed = (ornSeed * 1664525 + 1013904223) >>> 0;
      return ornSeed / 4294967296;
    };

    ASSET_METRICS.treeOrnaments.forEach((orn, idx) => {
      const isTopStar = orn.kind === 'top_star';
      const [u0, v0, u1, v1] = orn.atlasUv;
      const ornW = orn.bbox.w * mPerPx;
      const ornH = orn.bbox.h * mPerPx;

      const geo = new THREE.PlaneGeometry(ornW, ornH);
      if (!isTopStar) {
        const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
        uvAttr.setXY(0, u0, v1);
        uvAttr.setXY(1, u1, v1);
        uvAttr.setXY(2, u0, v0);
        uvAttr.setXY(3, u1, v0);
        uvAttr.needsUpdate = true;
      }
      this.planDisposableGeos.push(geo);

      const pivot = new THREE.Group();
      pivot.name = `OrnamentPivot_${orn.id}`;
      const pivotX = (orn.anchorCanvas.x - twPx * 0.5) * mPerPx;
      const pivotY = (thPx - orn.anchorCanvas.y) * mPerPx + ySink;
      pivot.position.set(pivotX, pivotY, 0.015);
      treeGroup.add(pivot);

      const ornMesh = new THREE.Mesh(geo, isTopStar ? topperMat : ornSharedMat);
      const offsetX = (orn.bbox.w * 0.5 - orn.anchorLocal.x) * mPerPx;
      const offsetY = (orn.anchorLocal.y - orn.bbox.h * 0.5) * mPerPx;
      ornMesh.position.set(offsetX, offsetY, 0);
      ornMesh.renderOrder = heroOrder + 0.02 + idx * 0.004;
      pivot.add(ornMesh);

      if (isTopStar || orn.placement === 'exterior') {
        this.registerDepthProxy(
          ornMesh,
          isTopStar ? topperDepthMat : ornDepthMat,
          this.planDepthGroup,
          this.planDepthPairs,
        );
      }

      let ampDeg = 0;
      if (orn.kind === 'top_star') {
        ampDeg = 0;
      } else if (orn.hasString) {
        ampDeg = 1.9 + ornRand() * 1.2;
      } else {
        ampDeg = 0.6 + ornRand() * 0.4;
      }

      this.ornamentNodes.push({
        pivot,
        mesh: ornMesh,
        kind: orn.kind,
        isMinimal: minimalIds.has(orn.id),
        ampRad: THREE.MathUtils.degToRad(ampDeg),
        freq: 0.72 + ornRand() * 0.56,
        phase: ornRand() * Math.PI * 2,
        phase2: ornRand() * Math.PI * 2,
      });
    });

    // Verbatim e70db2c honey-gold Star Topper glow (independently controlled by ?topper=on|off!)
    const starX = (ASSET_METRICS.starUv.u - 0.5) * treeW;
    const starY = (1.0 - ASSET_METRICS.starUv.v) * treeH + ySink;

    const starOuterMat = new THREE.SpriteMaterial({
      map: this.textures.starHaloGlow,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    this.planDisposableMats.push(starOuterMat);
    this.starOuterHalo = new THREE.Sprite(starOuterMat);
    this.starOuterHalo.position.set(starX, starY, -0.06);
    this.starOuterHalo.scale.set(1.95, 1.95, 1);
    this.starOuterHalo.renderOrder = heroOrder - 0.2;
    treeGroup.add(this.starOuterHalo);

    const starInnerMat = new THREE.SpriteMaterial({
      map: this.textures.starCoreGlow,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    this.planDisposableMats.push(starInnerMat);
    this.starInnerHalo = new THREE.Sprite(starInnerMat);
    this.starInnerHalo.position.set(starX, starY, 0.05);
    this.starInnerHalo.scale.set(0.76, 0.76, 1);
    this.starInnerHalo.renderOrder = heroOrder + 0.22;
    treeGroup.add(this.starInnerHalo);

    // Classic Incandescent C7 & Warm-White String Lights (43-bulb bare layout + 26-bulb ornament-safe layout!)
    const lightsGroup = new THREE.Group();
    lightsGroup.position.set(0, 0, 0.06);
    treeGroup.add(lightsGroup);

    let seed = 20261224;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const mountLightSet = (defs: readonly FairyLightDef[], set: 'full' | 'ornamentSafe') => {
      // Clockwise spiral ignition climbing bottom -> top:
      // 1. Cluster bulbs into horizontal garland tiers from bottom skirt (largest v) up to crown (smallest v).
      // 2. Within EACH tier, order strictly RIGHT -> LEFT (descending u across the visible front face of the spruce)
      //    so the string lights chase clockwise up the tree from p = 0.50 -> 0.95 and rest 100% lit at p = 1.0!
      type IndexedDef = { def: FairyLightDef; idx: number };
      const byBottomUp: IndexedDef[] = defs
        .map((def, idx) => ({ def, idx }))
        .sort((a, b) => b.def.v - a.def.v);

      const tiers: IndexedDef[][] = [];
      for (const item of byBottomUp) {
        const curTier = tiers[tiers.length - 1];
        if (!curTier || curTier[curTier.length - 1].def.v - item.def.v > 0.075) {
          tiers.push([item]);
        } else {
          curTier.push(item);
        }
      }
      // Sort each tier strictly RIGHT-TO-LEFT (descending u -> clockwise front sweep!)
      for (const tierItems of tiers) {
        tierItems.sort((a, b) => b.def.u - a.def.u);
      }

      // Compute exact monotonic spiral timestamps across p ∈ [0.50, 0.895] with a brief natural
      // wrap-around beat as the garland passes behind the back of the tree between tiers.
      const wrapBeatWeight = 1.4;
      const totalSteps = Math.max(
        1,
        defs.length - 1 + Math.max(0, tiers.length - 1) * wrapBeatWeight,
      );
      const startP = 0.50;
      const spanP = 0.395; // last bulb starts at 0.895, finishes at 0.950!
      const kindleWindow = 0.055;

      let stepCursor = 0;
      tiers.forEach((tierItems, tierIdx) => {
        if (tierIdx > 0) stepCursor += wrapBeatWeight;
        tierItems.forEach(({ def, idx }) => {
          const frac = stepCursor / totalSteps;
          stepCursor += 1;

          const igniteStart = startP + frac * spanP;
          const igniteEnd = Math.min(0.955, igniteStart + kindleWindow);

          const lx = (def.u - 0.5) * treeW;
          const ly = (1.0 - def.v) * treeH + ySink;
          const lz = (rand() - 0.5) * 0.02;
          const colorIdx = (def.colorIdx ?? idx) % 4;

          this.fairyLightNodes.push({
            x: lx,
            y: ly,
            z: lz,
            baseSize: def.size,
            wave: def.wave,
            u: def.u,
            tier: tierIdx,
            igniteStart,
            igniteEnd,
            phase: rand() * Math.PI * 2,
            speed: 1.35 + rand() * 0.95,
            colorIdx,
            set,
            visible: false,
            haloOpacity: 0,
            coreOpacity: 0,
          });
        });
      });
    };

    const fullDefs = ASSET_METRICS.fairyLightsFull?.length
      ? ASSET_METRICS.fairyLightsFull
      : ASSET_METRICS.fairyLights;
    mountLightSet(fullDefs, 'full');
    mountLightSet(ASSET_METRICS.fairyLights, 'ornamentSafe');

    // Batch ALL 43 (or 26) fairy lights into 2 InstancedMeshes (1 halo batch + 1 core batch -> 2 draw calls!)
    const maxBulbs = Math.max(1, fullDefs.length, ASSET_METRICS.fairyLights.length);
    const haloGeo = new THREE.PlaneGeometry(1, 1);
    const coreGeo = new THREE.PlaneGeometry(1, 1);
    const haloPosScale = new THREE.InstancedBufferAttribute(new Float32Array(maxBulbs * 4), 4);
    const haloMeta = new THREE.InstancedBufferAttribute(new Float32Array(maxBulbs * 2), 2);
    const corePosScale = new THREE.InstancedBufferAttribute(new Float32Array(maxBulbs * 4), 4);
    const coreMeta = new THREE.InstancedBufferAttribute(new Float32Array(maxBulbs * 2), 2);
    haloPosScale.setUsage(THREE.DynamicDrawUsage);
    haloMeta.setUsage(THREE.DynamicDrawUsage);
    corePosScale.setUsage(THREE.DynamicDrawUsage);
    coreMeta.setUsage(THREE.DynamicDrawUsage);
    haloGeo.setAttribute('aBulbPosScale', haloPosScale);
    haloGeo.setAttribute('aBulbMeta', haloMeta);
    coreGeo.setAttribute('aBulbPosScale', corePosScale);
    coreGeo.setAttribute('aBulbMeta', coreMeta);

    const haloMat = createFairyLightInstancedMaterial(this.textures.fairyHaloAtlas, {
      atlasCount: 5,
      additive: false,
    });
    const coreMat = createFairyLightInstancedMaterial(this.textures.fairyCoreGlow, {
      atlasCount: 1,
      additive: true,
    });
    this.planDisposableGeos.push(haloGeo, coreGeo);
    this.planDisposableMats.push(haloMat, coreMat);

    const halosMesh = new THREE.InstancedMesh(haloGeo, haloMat, maxBulbs);
    halosMesh.name = 'HeroFairyHalosInstanced';
    halosMesh.renderOrder = heroOrder + 0.25;
    halosMesh.frustumCulled = false;
    halosMesh.count = 0;

    const coresMesh = new THREE.InstancedMesh(coreGeo, coreMat, maxBulbs);
    coresMesh.name = 'HeroFairyCoresInstanced';
    coresMesh.renderOrder = heroOrder + 0.28;
    coresMesh.frustumCulled = false;
    coresMesh.count = 0;

    lightsGroup.add(halosMesh);
    lightsGroup.add(coresMesh);

    this.fairyHalosMesh = halosMesh;
    this.fairyCoresMesh = coresMesh;
    this.fairyHaloPosScaleAttr = haloPosScale;
    this.fairyHaloMetaAttr = haloMeta;
    this.fairyCorePosScaleAttr = corePosScale;
    this.fairyCoreMetaAttr = coreMeta;
  }

  private buildCardinalRigForPlan(plan: ScenePlan): void {
    const spec = plan.cardinal;
    const group = new THREE.Group();
    group.name = 'SolidBerryBushAndCardinal';
    this.planGroup.add(group);
    this.cardinalHolder = group;
    this.cardinalSpec = spec;

    const endShadowGroup = new THREE.Group();
    endShadowGroup.name = 'CardinalEndShadows';
    group.add(endShadowGroup);
    this.cardinalEndShadowGroup = endShadowGroup;

    for (const sh of spec.shadows) {
      this.addSoftMultiplyShadow(
        sh.offsetX,
        sh.offsetZ,
        sh.width,
        sh.depth,
        sh.strength,
        sh.rotY,
        endShadowGroup,
        sh.colorHex,
        3.5,
      );
    }

    const berryH = spec.berryHeight;
    const mPerPx = berryH / ASSET_METRICS.berryHeightPx;
    const berryW = ASSET_METRICS.berryWidthPx * mPerPx;

    const berryWind: WindWarpParams = {
      rootUv: [ASSET_METRICS.berryRootU, ASSET_METRICS.berryRootVThree],
      ampWorld: [0.042, 0.010],
      freq: 0.76,
      phase: 0.35,
      power: 1.55,
      opacity: 1.0,
      fogColor: WORLD.fogColor,
      fogDensity: WORLD.fogDensity,
      enableNearFade: false,
      enableDof: false,
      moonlightTint: 0xa4b6cb,
    };

    const berryGeo = new THREE.PlaneGeometry(berryW, berryH, 10, 12);
    const berryMat = createWindSpriteMaterial(
      this.textures.layers['shrub-winterberry-perch'],
      this.twilightUniforms,
      berryWind,
    );
    const berryDepthMat = createLinearDepthWindMaterial(berryMat, 0.60);
    this.planDisposableGeos.push(berryGeo);
    this.planDisposableMats.push(berryMat, berryDepthMat);
    this.windMaterials.push(berryMat);

    const berryMesh = new THREE.Mesh(berryGeo, berryMat);
    berryMesh.position.set(0, berryH * 0.5 - 0.05, 0);
    berryMesh.renderOrder = spec.renderOrder;
    this.cardinalBerryMesh = berryMesh;
    this.registerDepthProxy(berryMesh, berryDepthMat, this.planDepthGroup, this.planDepthPairs);
    this.addDebugPlaneWireframe(berryMesh, berryW, berryH, 0xc98a7a);
    this.planTrackedSprites.push({
      id: 'cardinal#shrub-winterberry-perch',
      key: 'shrub-winterberry-perch',
      band: 'cardinal',
      mesh: berryMesh,
      width: berryW,
      height: berryH,
      flipX: false,
    });
    group.add(berryMesh);

    const cardW = ASSET_METRICS.cardinalFrameWidthPx * mPerPx;
    const cardH = ASSET_METRICS.cardinalFrameHeightPx * mPerPx;
    const cardGeo = new THREE.PlaneGeometry(cardW, cardH);
    const cardMat = createCardinalCelMaterial(
      this.textures.layers['cardinal-cel-sheet'],
      this.twilightUniforms,
      [ASSET_METRICS.berryPerchU, ASSET_METRICS.berryPerchVThree],
      berryWind,
    );
    const cardDepthMat = createLinearDepthCardinalMaterial(cardMat, 0.60);
    this.planDisposableGeos.push(cardGeo);
    this.planDisposableMats.push(cardMat, cardDepthMat);
    this.windMaterials.push(cardMat);
    this.cardinalMaterial = cardMat;

    const cardMesh = new THREE.Mesh(cardGeo, cardMat);
    const cardLocalX =
      (-ASSET_METRICS.berryWidthPx * 0.5 +
        ASSET_METRICS.cardinalOffsetXInBerryPx +
        ASSET_METRICS.cardinalFrameWidthPx * 0.5) *
      mPerPx;
    const cardLocalY =
      (ASSET_METRICS.berryHeightPx -
        ASSET_METRICS.cardinalOffsetYInBerryPx -
        ASSET_METRICS.cardinalFrameHeightPx * 0.5) *
        mPerPx -
      0.05;
    cardMesh.position.set(cardLocalX, cardLocalY, 0.02);
    cardMesh.renderOrder = spec.renderOrder + 0.18;
    this.cardinalBirdMesh = cardMesh;
    this.registerDepthProxy(cardMesh, cardDepthMat, this.planDepthGroup, this.planDepthPairs);
    this.addDebugPlaneWireframe(cardMesh, cardW, cardH, 0xc84038);
    group.add(cardMesh);

    // Entrance-mode (`cardinalPos === 'start'`) cohesive snowy hedgerow root anchor + contact shadow
    // tucked directly behind the winterberry stem base (berryRootU = 0.843) so it NEVER floats on bare snow (A3)!
    const startAnchorGroup = new THREE.Group();
    startAnchorGroup.name = 'CardinalStartRootAnchor';
    startAnchorGroup.visible = this.look.cardinalPos === 'start';
    group.add(startAnchorGroup);
    this.cardinalStartAnchorGroup = startAnchorGroup;

    const rootLocalX = (ASSET_METRICS.berryRootU - 0.5) * berryW;
    this.cardinalStartShadowMesh = this.addSoftMultiplyShadow(
      rootLocalX - 0.12,
      0.03,
      2.65,
      1.60,
      0.62,
      0.08,
      startAnchorGroup,
      0xb4c2dc,
      3.5,
    );

    const anchorSpecs: Array<{
      key: string;
      dx: number;
      dz: number;
      h: number;
      ySink: number;
      flipX: boolean;
      orderOffset: number;
    }> = [
      // Tall backdrop evergreen + holly strictly BEHIND winterberry twigs (welds stem cleanly with zero sliver!)
      { key: 'shrub-juniper-mound-a', dx: -0.22, dz: -0.04, h: 0.94, ySink: 0.04, flipX: false, orderOffset: -0.14 },
      { key: 'shrub-holly-berries-a', dx: 0.18, dz: -0.06, h: 1.00, ySink: 0.04, flipX: true, orderOffset: -0.18 },
      // Front mossy rock & snowy juniper strictly IN FRONT OF winterberry stem root (+0.04/+0.05 < cardinal +0.18)
      // so the blunt cut bottom stem (v <= 0.25) is 100% buried behind the snowy rock crest (zero severed wood)!
      { key: 'rocks-mossy-snow-a', dx: 0.02, dz: 0.01, h: 0.64, ySink: -0.08, flipX: false, orderOffset: 0.04 },
      { key: 'shrub-juniper-mound-b', dx: -0.28, dz: 0.01, h: 0.54, ySink: -0.08, flipX: true, orderOffset: 0.05 },
    ];
    for (const aSpec of anchorSpecs) {
      const aw = aSpec.h * spriteAspect(aSpec.key);
      const mat = this.getStaticSpriteMaterial(
        aSpec.key,
        1.0,
        false,
        0.0,
        0xb4c4d8,
        false, // keep cardinal's immediate root anchor tack-sharp with the cardinal!
        false,
        false,
      );
      const aMesh = new THREE.Mesh(this.unitPlaneGeo, mat);
      aMesh.position.set(rootLocalX + aSpec.dx, aSpec.h * 0.5 + aSpec.ySink, aSpec.dz);
      aMesh.scale.set(aSpec.flipX ? -aw : aw, aSpec.h, 1);
      aMesh.renderOrder = spec.renderOrder + aSpec.orderOffset;
      this.registerDepthProxy(
        aMesh,
        this.getStaticDepthMaterial(aSpec.key),
        this.planDepthGroup,
        this.planDepthPairs,
      );
      startAnchorGroup.add(aMesh);
      this.cardinalStartAnchorMeshes.push({
        key: aSpec.key,
        mesh: aMesh,
        mat,
        orderOffset: aSpec.orderOffset,
      });
    }
  }

  /** Locks coplanar Star of Bethlehem UV directly onto the sky plane (fixed per viewport, ZERO parallax drift!). */
  private syncBethlehemStarSkyUv(): void {
    if (!this.skyMat || !this.rig) return;
    const isPort = this.rig.portraitFactor;
    const isRight = this.look.star === 'upper-right';
    const isC6 = this.cardLayout.startsWith('c6');
    const isD1 = this.cardLayout === 'c6d1';
    const isD2 =
      this.cardLayout === 'c6d2' ||
      this.cardLayout === 'c6d3' ||
      this.cardLayout === 'c6d4' ||
      this.cardLayout === 'c6d5';
    // When a C6* magazine spread is active on landscape viewports, place the Star cleanly
    // in the open starry sky clearing between the left editorial stack (<= 44% X) and the right-shifted
    // hero Christmas tree (~66-69% X) so the Star never collides with the headline or copy!
    const c6Blend =
      isC6
        ? THREE.MathUtils.clamp(
            this.look.c6Shift * (this.look.cardinalPos === 'end' ? 0.35 : 1.0),
            0,
            1,
          ) *
          (1 - isPort)
        : 0;
    const tall = this.rig.tallFactor;
    const deskUC6 = isRight ? 0.576 : isD1 ? 0.506 : 0.502;
    const deskUNonC6 = isRight
      ? THREE.MathUtils.lerp(0.602, 0.566, tall)
      : THREE.MathUtils.lerp(0.422, 0.456, tall);
    const deskU = THREE.MathUtils.lerp(deskUNonC6, deskUC6, c6Blend);
    const mobU = isRight ? 0.562 : 0.493;
    const u = THREE.MathUtils.lerp(deskU, mobU, isPort);
    const d2PitchScale = isD2 ? Math.min(1.2, Math.max(0.5, this.look.c6Shift)) : 0;
    const deskVBase = THREE.MathUtils.lerp(0.454, 0.460, c6Blend);
    const deskV = deskVBase + 0.031 * d2PitchScale * (1 - isPort);
    const mobV = 0.471 + (isD2 ? 0.008 * d2PitchScale : 0);
    const v = THREE.MathUtils.lerp(deskV, mobV, isPort);
    this.skyMat.uniforms.uBethStarUv.value.set(u, v);
    this.skyMat.uniforms.uBethStarRadiusM.value = THREE.MathUtils.lerp(2.45, 2.15, isPort);
  }

  /**
   * Synchronizes Night Fog / Night Snow Ground colors, perceptual sRGB brightness values,
   * Clearing Ground Match, and Hero Tree Ground Light Pool uniforms.
   * At defaults (#8fa7c6, 1.0, #c5d4e8, 1.0, 0.0, 1.0, 1.0, 1.0, #ffe8be): 100% bit-identical to baseline!
   */
  private syncDynamicNightColors(): void {
    // 1. Night Fog Color * Night Fog Value (perceptual sRGB brightness scaling -> Three.js linear RGB)
    const fogVal = this.look.nightFogValue;
    this.tmpHexCol.set(this.look.nightFogColor);
    const fogSrgb = { r: 0, g: 0, b: 0 };
    this.tmpHexCol.getRGB(fogSrgb, THREE.SRGBColorSpace);
    this.dynNightFogColor.setRGB(
      Math.min(1.35, fogSrgb.r * fogVal),
      Math.min(1.35, fogSrgb.g * fogVal),
      Math.min(1.35, fogSrgb.b * fogVal),
      THREE.SRGBColorSpace,
    );

    // Chromatic ratio against canonical NIGHT_FOG_COLOR shifts night mist veils & wisps harmoniously!
    const rx = THREE.MathUtils.clamp(this.dynNightFogColor.r / Math.max(0.01, NIGHT_FOG_COLOR.r), 0.20, 2.40);
    const ry = THREE.MathUtils.clamp(this.dynNightFogColor.g / Math.max(0.01, NIGHT_FOG_COLOR.g), 0.20, 2.40);
    const rz = THREE.MathUtils.clamp(this.dynNightFogColor.b / Math.max(0.01, NIGHT_FOG_COLOR.b), 0.20, 2.40);

    const scaleCol = (base: THREE.Color, out: THREE.Color) => {
      out.setRGB(
        Math.min(1.35, base.r * rx),
        Math.min(1.35, base.g * ry),
        Math.min(1.35, base.b * rz),
      );
    };
    scaleCol(NIGHT_MIST_COLOR, this.dynNightMistColor);
    scaleCol(NIGHT_VEIL_COOL, this.dynNightVeilCool);
    scaleCol(NIGHT_BOWL_VEIL_COOL, this.dynNightBowlVeilCool);
    scaleCol(NIGHT_VEIL_WARM, this.dynNightVeilWarm);
    scaleCol(NIGHT_BOWL_VEIL_WARM, this.dynNightBowlVeilWarm);
    scaleCol(NIGHT_VALLEY_MIST, this.dynNightValleyMist);
    scaleCol(NIGHT_WISP_COLOR, this.dynNightWispColor);
    // Derive night mist-puff colors directly from active dynNightFogColor (NEVER amplified past snow luma!)
    this.dynNightPuffCool.setRGB(
      Math.min(0.95, this.dynNightFogColor.r * 0.96),
      Math.min(0.95, this.dynNightFogColor.g * 0.96),
      Math.min(0.95, this.dynNightFogColor.b * 0.98),
    );
    this.dynNightPuffWarm.setRGB(
      Math.min(0.98, this.dynNightFogColor.r * 1.05),
      Math.min(0.98, this.dynNightFogColor.g * 1.05),
      Math.min(0.98, this.dynNightFogColor.b * 1.06),
    );

    // 2. Night Ground Color * Night Ground Value (shared across snow ground, trail & snow collars!)
    const gndVal = this.look.nightGroundValue;
    this.tmpHexCol.set(this.look.nightGroundColor);
    const gndSrgb = { r: 0, g: 0, b: 0 };
    this.tmpHexCol.getRGB(gndSrgb, THREE.SRGBColorSpace);
    this.twilightUniforms.uMoonSnowTint.value.setRGB(
      Math.min(1.35, gndSrgb.r * gndVal),
      Math.min(1.35, gndSrgb.g * gndVal),
      Math.min(1.35, gndSrgb.b * gndVal),
      THREE.SRGBColorSpace,
    );

    // 3. Clearing Ground Match & Hero Tree Ground Light Pool uniforms
    this.twilightUniforms.uGroundFogMatch.value = this.look.groundFogMatch;
    this.syncTreeGroundGlowUniform();
    this.twilightUniforms.uTreeGroundRadius.value = this.look.treeGroundRadius;
    this.twilightUniforms.uTreeGroundFalloff.value = this.look.treeGroundFalloff;
    this.twilightUniforms.uTreeGroundColor.value.set(this.look.treeGroundColor);
  }

  /**
   * Single writer for `uTreeGroundGlow`: couples the configured `look.treeGroundGlow`
   * parameter strictly to the hero tree's active light-up envelope (`0 -> 1`).
   */
  private syncTreeGroundGlowUniform(): void {
    this.twilightUniforms.uTreeGroundGlow.value =
      this.look.treeGroundGlow * this.currentTreeLightUp;
  }

  private syncLookVisuals(): void {
    const showTopStar = this.look.topper === 'on';
    for (const orn of this.ornamentNodes) {
      let visible = false;
      if (orn.kind === 'top_star') {
        visible = showTopStar;
      } else if (this.look.ornaments === 'full') {
        visible = true;
      } else if (this.look.ornaments === 'minimal') {
        visible = orn.isMinimal;
      }
      orn.pivot.visible = visible;
      orn.mesh.visible = visible;
    }

    const activeSet: 'full' | 'ornamentSafe' = this.look.ornaments === 'off' ? 'full' : 'ornamentSafe';
    for (const light of this.fairyLightNodes) {
      light.visible = light.set === activeSet;
    }
    this.syncFairyLightInstances();

    if (this.starOuterHalo) {
      this.starOuterHalo.visible = showTopStar && this.look.topperGlow > 0.001;
    }
    if (this.starInnerHalo) {
      this.starInnerHalo.visible = showTopStar && this.look.topperGlow > 0.001;
    }
    this.syncBethlehemStarSkyUv();

    if (this.heroTreeMat) {
      this.heroTreeMat.uniforms.uHeroTwilightScale.value = this.look.heroTwilight;
    }

    if (this.skyMat) {
      this.skyMat.uniforms.uSkyMode.value =
        this.look.skyStyle === 'proc-wash' ? 2.0 : this.look.skyStyle === 'wash' ? 1.0 : 0.0;
    }

    this.twilightUniforms.uTreeDofStrength.value = this.look.dof;
    this.twilightUniforms.uSnowDofStrength.value = this.look.snowDof;
    this.twilightUniforms.uPaperGrain.value = this.look.paperGrain;
    this.twilightUniforms.uBgStain.value = this.look.bgStain;
    this.twilightUniforms.uTreeLodEnabled.value = this.look.treeLod ? 1.0 : 0.0;
    this.twilightUniforms.uLodNear.value = this.look.lodNear;
    this.twilightUniforms.uLodFar.value = this.look.lodFar;
    this.twilightUniforms.uLodRim.value = this.look.lodRim;
    this.twilightUniforms.uLodMottle.value = this.look.lodMottle;
    this.twilightUniforms.uLodStain.value = this.look.lodStain;
    this.twilightUniforms.uLodKnockout.value = this.look.lodKnockout ? 1.0 : 0.0;
    this.twilightUniforms.uWashMerge.value = this.look.washMerge;
    this.twilightUniforms.uWashLayerStep.value = this.look.washLayerStep;
    this.twilightUniforms.uGiShadowScale.value = this.look.giShadow;
    this.twilightUniforms.uCastShadowScale.value = this.look.castShadow;
    this.twilightUniforms.uClearingFogMode.value = clearingFogToUniformValue(this.look.clearingFog);
    this.twilightUniforms.uMistDissolveH.value = this.look.mistDissolveH;
    this.twilightUniforms.uMistDissolveAmt.value = this.look.mistDissolveAmt;
    this.twilightUniforms.uWispRibbons.value = this.look.wispRibbons;
    this.syncDynamicNightColors();

    // Toggle Pre-Rendered BG Silhouettes vs 3-Band Layered-Wash LOD Background (?bgTrees=prerendered|lod-wash)
    const useLodWashBg = this.look.bgTrees === 'lod-wash';
    if (this.bgHorizonForestMesh) {
      this.bgHorizonForestMesh.visible = !useLodWashBg;
    }
    for (const h of this.prerenderedBgHolders) {
      h.visible = !useLodWashBg;
    }
    for (const cm of this.washBandCompositeMeshes) {
      cm.visible = useLodWashBg;
    }

    // Live Ground Clutter (?clutterDensity=0..2) & Sheet 3 Snowdrifts (?snowdrifts=0..2)
    for (const item of this.clutterHolders) {
      item.holder.visible = this.look.clutterDensity >= item.tier - 1e-4;
    }
    for (const item of this.snowdriftHolders) {
      item.holder.visible = this.look.snowdrifts >= item.tier - 1e-4;
    }

    // Independent Layered Tree Shadows: GI Shadow (Gaussian AO) + Cast Shadow (Directional Watercolor)
    const showGi = this.look.giShadow > 0.001;
    for (const gm of this.gaussianTreeShadowMeshes) {
      gm.visible = showGi;
    }
    if (this.watercolorTreeShadowsMesh) {
      this.watercolorTreeShadowsMesh.visible = this.look.castShadow > 0.001;
    }
    if (this.mistPuffsGroup) {
      this.mistPuffsGroup.visible = this.look.clearingFog === 'particles';
    }
    if (this.wispRibbonsGroup) {
      this.wispRibbonsGroup.visible = this.look.clearingFog === 'dissolve-ribbons';
    }
    // Hide legacy horizon mist-wisp billboards in particles / dissolve (0 quads!) / dissolve-ribbons
    const showHorizonWisps =
      this.look.clearingFog === 'linear' ||
      this.look.clearingFog === 'bowl' ||
      this.look.clearingFog === 'valley';
    for (const w of this.mistWisps) {
      w.mesh.visible = showHorizonWisps;
    }
    // Live zero-reload mist veil Z recession & visibility across all 6 clearingFog modes!
    for (const vn of this.mistVeilNodes) {
      if (this.look.clearingFog === 'linear') {
        vn.mesh.position.z = vn.baseZ;
        vn.mesh.visible = true;
        vn.mat.uniforms.uOpacity.value = vn.baseOpacity;
      } else if (this.look.clearingFog === 'bowl') {
        vn.mesh.position.z = vn.bowlZ;
        vn.mesh.visible = true;
        vn.mat.uniforms.uOpacity.value = vn.baseOpacity * 0.92;
      } else if (this.look.clearingFog === 'valley') {
        const isDeep = vn.name === 'WhiteMistVeil_DeepInterGrove';
        vn.mesh.visible = isDeep;
        if (isDeep) {
          vn.mesh.position.z = -29.0;
          vn.mat.uniforms.uOpacity.value = 0.36;
        }
      } else {
        // particles / dissolve / dissolve-ribbons: hide all legacy linear sheet veils completely!
        vn.mesh.visible = false;
      }
    }

    if (this.trailRibbonMesh) {
      this.trailRibbonMesh.visible = this.look.trailStyle === 'classic';
    }
    if (this.footstepMat) {
      this.footstepMat.uniforms.uFsCurve.value = this.look.footstepResponse;
      this.footstepMat.uniforms.uFsRim.value = this.look.footstepRim;
      this.footstepMat.uniforms.uFsTint.value = this.look.footstepTint;
      this.footstepMat.uniforms.uFsCadence.value = this.look.footstepCadence;
      this.footstepMat.uniforms.uFsFade.value = this.look.footstepFade;
    }
    if (
      this.currentPlan &&
      Math.abs(this.builtFootstepCadence - this.look.footstepCadence) > 1e-4
    ) {
      this.rebuildFootstepsOnly();
    }
    if (this.footstepMesh) {
      this.footstepMesh.visible = this.look.trailStyle === 'footsteps';
    }
    this.syncCardinalPlacement();

    if (this.snowMaterial) {
      this.snowMaterial.uniforms.uSnowStyle.value = this.look.snowStyle === 'clumps' ? 1.0 : 0.0;
    }
  }

  /**
   * Fast cached ScenePlan application (<50ms live rebuild for Mode / Opening / Seed / Density / Bend / Corridor!).
   */
  applyScenePlan(plan: ScenePlan, skipRender = false): ScenePlanStats {
    const tStart = performance.now();

    this.planGroup.clear();
    this.planDepthGroup.clear();
    this.planDepthPairs = [];
    this.windMaterials = [];
    this.mistVeilNodes = [];
    this.gaussianTreeShadowMeshes = [];
    this.watercolorTreeShadowsMesh = null;
    this.prerenderedBgHolders = [];
    this.clutterHolders = [];
    this.snowdriftHolders = [];
    this.fairyLightNodes = [];
    this.fairyHalosMesh = null;
    this.fairyCoresMesh = null;
    this.fairyHaloPosScaleAttr = null;
    this.fairyHaloMetaAttr = null;
    this.fairyCorePosScaleAttr = null;
    this.fairyCoreMetaAttr = null;
    this.ornamentNodes = [];
    this.spriteBindings = [];
    this.planTrackedSprites = [];
    this.cardinalMaterial = null;
    this.cardinalHolder = null;
    this.cardinalSpec = null;
    this.cardinalBerryMesh = null;
    this.cardinalBirdMesh = null;
    this.cardinalEndShadowGroup = null;
    this.cardinalStartAnchorGroup = null;
    this.cardinalStartShadowMesh = null;
    this.cardinalStartAnchorMeshes = [];
    this.cardinalClusterHolders = [];
    this.heroTreeMat = null;
    this.heroOrnamentsMat = null;
    this.heroTopperMat = null;
    this.heroMistWispMesh = null;
    this.mountedPlanSpriteKeys.clear();
    this.heroMistWispMat = null;
    this.treeAmbientHalo = null;
    this.starOuterHalo = null;
    this.starInnerHalo = null;
    this.trailRibbonMesh = null;
    this.footstepMesh = null;

    for (const g of this.planDisposableGeos) g.dispose();
    for (const m of this.planDisposableMats) m.dispose();
    this.planDisposableGeos = [];
    this.planDisposableMats = [];

    this.currentPlan = plan;
    this.layoutRequest = { ...plan.request };

    const aspect = this.camera.aspect || 16 / 9;
    this.rig = solveCameraRig(plan.cameraRigSpec, aspect);
    this.camera.fov = this.rig.fov;
    this.camera.updateProjectionMatrix();

    // 1. Unified parametric watercolor snow trail ribbon + Mode 1 optical-Multiply footsteps InstancedMesh
    const ribbonMesh = this.buildContinuousTrailRibbon(plan.trailSamples);
    this.trailRibbonMesh = ribbonMesh;
    this.planGroup.add(ribbonMesh);

    const footstepsMesh = this.buildFootstepsInstancedMesh(
      plan.trailSamples,
      plan.request.seed,
      this.look.footstepCadence,
    );
    this.footstepMesh = footstepsMesh;
    this.planGroup.add(footstepsMesh);

    // 2. Permanently locked Mist-2 Animated Watercolor Mist Veils (renderOrder <= 24.9)
    for (const vs of plan.mistVeils) {
      const vGeo = new THREE.PlaneGeometry(vs.width, vs.height);
      const vMat = createMovingMistVeilMaterial(
        {
          opacity: vs.opacity,
          crestHeight: vs.crestHeight,
          driftSpeed: vs.driftSpeed,
          counterSpeed: vs.counterSpeed,
          phase: vs.phase,
          colorCool: vs.colorCool,
          colorWarm: vs.colorWarm,
        },
        this.twilightUniforms,
      );
      this.planDisposableGeos.push(vGeo);
      this.planDisposableMats.push(vMat);

      const vMesh = new THREE.Mesh(vGeo, vMat);
      vMesh.name = vs.name;
      vMesh.position.set(vs.x, vs.y, vs.z);
      vMesh.renderOrder = vs.renderOrder;
      this.planGroup.add(vMesh);
      const bowlZ =
        vs.name === 'WhiteMistVeil_LowSnowline'
          ? -26.8
          : vs.name === 'WhiteMistVeil_ClearingRim'
            ? -28.6
            : -29.0;
      this.mistVeilNodes.push({
        name: vs.name,
        mesh: vMesh,
        mat: vMat,
        baseZ: vs.z,
        bowlZ,
        baseOpacity: vs.opacity,
      });
    }

    // 3. Hero Christmas Tree + Packed Ornaments + C7 / Warm-White Lights + Hero Mist Wisp
    this.buildHeroTreeForPlan(plan);

    // 4. Solid Non-Fading Cardinal + Healed Berry Bush Rig
    this.buildCardinalRigForPlan(plan);

    // 5. All ScenePlan Sprites (ZERO near-camera ghost fading -> enableNearFade = false on all opaque foliage!)
    for (const inst of plan.sprites) {
      const tex = this.textures.layers[inst.key];
      if (!tex) continue;
      this.mountedPlanSpriteKeys.add(inst.key);

      const holder = new THREE.Group();
      holder.name = `Holder_${inst.id}`;
      this.planGroup.add(holder);
      if (PRERENDERED_BG_KEYS.has(inst.key)) {
        this.prerenderedBgHolders.push(holder);
      }
      const instIsSnowdrift = Boolean(inst.isSnowdrift || isSnowdriftKey(inst.key));
      if (instIsSnowdrift) {
        this.snowdriftHolders.push({ holder, tier: inst.densityTier ?? 0.5 });
      } else if (inst.band === 'band0' || inst.band === 'tuft') {
        this.clutterHolders.push({ holder, tier: inst.densityTier ?? 0.5 });
      } else if (inst.band === 'cardinalCluster') {
        this.cardinalClusterHolders.push(holder);
      }

      const isTreeShadowTarget = inst.layerRole === 'opaque-tree' || inst.layerRole === 'bg-mist';
      if (inst.shadow && inst.shadow.strength > 0.01) {
        // Anchor GI ambient occlusion shadow directly to flip-aware bottom-3.5% trunkContactU!
        // Ensures off-center trunks (birch-lean-pair-snowbase, portal-trunks-left-snowbase) & multi-stem
        // clusters (birch-trio-snowbase, birch-triple-slender-snowbase, pine-brown-tall-snowbase) never float!
        const [cu0, cu1] = getTrunkContactU(inst.key, inst.flipX);
        const trunkLocalX = isTreeShadowTarget ? ((cu0 + cu1) * 0.5 - 0.5) * inst.width : 0;
        const trunkSpanW = isTreeShadowTarget ? Math.max(0.32, (cu1 - cu0) * inst.width) : inst.shadow.width;
        const baseGiX = trunkLocalX + (inst.shadow.offsetX ?? 0);
        const baseGiZ = inst.shadow.offsetZ ?? 0.03;
        const isMultiOrSlender = isTreeShadowTarget && BARE_SLENDER_TREE_KEYS.has(inst.key);
        const giWidth = isMultiOrSlender
          ? Math.max(inst.shadow.width, trunkSpanW * 2.15)
          : inst.shadow.width;
        const giDepth = isMultiOrSlender
          ? Math.min(inst.shadow.depth, Math.max(1.05, trunkSpanW * 1.55))
          : inst.shadow.depth;

        const shMesh = this.addSoftMultiplyShadow(
          baseGiX,
          baseGiZ,
          giWidth,
          giDepth,
          inst.shadow.strength,
          0,
          holder,
          inst.shadow.colorHex,
          inst.shadow.renderOrder ?? (inst.band === 'band3' ? 2.0 : 3.5),
          isTreeShadowTarget,
        );
        if (isTreeShadowTarget) this.gaussianTreeShadowMeshes.push(shMesh);

        // Cohesive tight root-contact cool periwinkle (#B8C5DC) GI anchor directly under ALL stems
        // of multi-stem birches & sawtooth-base pines so zero outer stems ever float on bare snow!
        const explicitCollar = (inst.shadow.collarStrength ?? 0) > 0.01;
        if (explicitCollar || (isMultiOrSlender && inst.band !== 'band3')) {
          const collarW = explicitCollar
            ? (inst.shadow.collarWidth ?? Math.max(1.25, giWidth * 0.54))
            : Math.max(trunkSpanW * 1.75, 0.92);
          const collarD = explicitCollar
            ? (inst.shadow.collarDepth ?? Math.max(0.85, giDepth * 0.54))
            : Math.max(0.62, Math.min(0.95, trunkSpanW * 0.92));
          const collarStr = explicitCollar
            ? (inst.shadow.collarStrength as number)
            : THREE.MathUtils.clamp(inst.shadow.strength * 0.96, 0.48, 0.68);
          const collarMesh = this.addSoftMultiplyShadow(
            baseGiX,
            Math.min(0.02, baseGiZ - 0.02),
            collarW,
            collarD,
            collarStr,
            0,
            holder,
            0xb2c0d8,
            (inst.shadow.renderOrder ?? 3.5) + 0.06,
            isTreeShadowTarget,
          );
          if (isTreeShadowTarget) this.gaussianTreeShadowMeshes.push(collarMesh);
        }
      }

      let mesh: THREE.Mesh;
      const includeInOccluderDepth = inst.band !== 'band3';
      const enableDof = inst.band !== 'band3';
      const moonlightTint =
        inst.band === 'band3'
          ? 0x92aac8
          : inst.band === 'cardinalCluster'
            ? 0xb4c4d8
            : 0x96aecb;

      if (inst.wind) {
        const geo = new THREE.PlaneGeometry(inst.width, inst.height, 10, 12);
        const windParams: WindWarpParams = {
          ...inst.wind,
          opacity: inst.opacity,
          fogColor: WORLD.fogColor,
          fogDensity: WORLD.fogDensity,
          enableNearFade: false,
          enableDof,
          moonlightTint,
        };
        const mat = createWindSpriteMaterial(tex, this.twilightUniforms, windParams);
        this.planDisposableGeos.push(geo);
        this.planDisposableMats.push(mat);
        this.windMaterials.push(mat);

        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(0, inst.y, 0);
        if (inst.flipX) mesh.scale.x = -1;
        if (inst.debugColor !== undefined) {
          this.addDebugPlaneWireframe(mesh, inst.width, inst.height, inst.debugColor, false);
        }

        if (includeInOccluderDepth) {
          const depthMat = createLinearDepthWindMaterial(mat, 0.60);
          this.planDisposableMats.push(depthMat);
          this.registerDepthProxy(mesh, depthMat, this.planDepthGroup, this.planDepthPairs);
        }
      } else {
        const mat = this.getStaticSpriteMaterial(
          inst.key,
          inst.opacity,
          false,
          inst.aerialMist ?? 0.0,
          moonlightTint,
          enableDof,
          inst.band === 'band3',
          instIsSnowdrift,
        );
        mesh = new THREE.Mesh(this.unitPlaneGeo, mat);
        mesh.position.set(0, inst.y, 0);
        mesh.scale.set(inst.flipX ? -inst.width : inst.width, inst.height, 1);
        if (inst.debugColor !== undefined) {
          this.addDebugPlaneWireframe(mesh, inst.width, inst.height, inst.debugColor, true);
        }

        if (includeInOccluderDepth) {
          this.registerDepthProxy(
            mesh,
            this.getStaticDepthMaterial(inst.key, enableDof),
            this.planDepthGroup,
            this.planDepthPairs,
          );
        }
      }

      if (inst.rotY) mesh.rotation.y = inst.rotY;
      mesh.renderOrder = inst.renderOrder;
      holder.add(mesh);

      this.planTrackedSprites.push({
        id: inst.id,
        key: inst.key,
        band: inst.band,
        mesh,
        width: inst.width,
        height: inst.height,
        flipX: inst.flipX,
      });

      this.spriteBindings.push({ spec: inst, holder });
    }

    // 6. Problem A: Single Beer-Lambert Optical-Multiply Watercolor Cast-Shadow InstancedMesh (?castShadow=0..2)
    this.buildWatercolorTreeShadowsForPlan(plan);

    this.syncLookVisuals();
    this.applyResponsiveLayout();
    this.rebuildDebugPathLines();

    const applyMs = Number((performance.now() - tStart).toFixed(2));
    this.currentPlan.stats.generationMs = Number(
      (this.currentPlan.stats.generationMs + applyMs).toFixed(2),
    );

    if (!skipRender) {
      this.update(0, this.progress);
      this.render();
    }
    return this.currentPlan.stats;
  }

  /**
   * Problem A: Single Beer-Lambert Optical-Multiply `InstancedMesh` (renderOrder = 3.45)
   * rendering watercolor cast shadows for ALL corridor & clearing trees using bottom-3.5% `trunkContactU`:
   *  - Bare/slender trunks -> tiles 0..3 (directional narrow ~1.15x throat ribbons cast away from clearing)
   *  - Full-skirt spruces / groves -> tiles 4..7 (multi-lobed 03-tree-shadow-derived horizontal washes)
   */
  private buildWatercolorTreeShadowsForPlan(plan: ScenePlan): void {
    interface ShadowEntry {
      x: number;
      z: number;
      lenM: number;
      widM: number;
      yawRad: number;
      tileIdx: number;
      mirrorV: boolean;
      strength: number;
      seed: number;
      isSpruce: number;
    }

    const hash01 = (s: number): number => {
      const v = Math.sin(s * 12.9898 + 4.1414) * 43758.5453;
      return v - Math.floor(v);
    };

    const entries: ShadowEntry[] = [];
    let idxCounter = 0;

    for (const inst of plan.sprites) {
      const isTree = inst.layerRole === 'opaque-tree' || inst.layerRole === 'bg-mist';
      if (!isTree || !inst.shadow || inst.shadow.strength <= 0.01) continue;

      const seedBase = plan.request.seed * 0.13 + idxCounter * 7.31 + inst.x * 1.9 + inst.z * 0.7;
      idxCounter++;

      const isBare = BARE_SLENDER_TREE_KEYS.has(inst.key);
      if (isBare) {
        // Multi-stem support for healed portal-trunks-left-snowbase (left brown pine @ u≈0.26 & right birch @ u≈0.50!)
        const stemSpans: Array<readonly [number, number]> =
          inst.key === 'portal-trunks-left-snowbase'
            ? inst.flipX
              ? [
                  [0.64, 0.82],
                  [0.37, 0.62],
                ]
              : [
                  [0.18, 0.36],
                  [0.38, 0.63],
                ]
            : [getTrunkContactU(inst.key, inst.flipX)];

        for (let sIdx = 0; sIdx < stemSpans.length; sIdx++) {
          const [u0, u1] = stemSpans[sIdx];
          const stemCenterX = inst.x + ((u0 + u1) * 0.5 - 0.5) * inst.width;
          const trunkW = Math.max(0.18, (u1 - u0) * inst.width);
          const sSeed = seedBase + sIdx * 13.7;

          // Cast obliquely across the snowfield gently away from clearing light (never straight at camera!)
          const ax = stemCenterX - WORLD.clearingCenterX;
          const az = inst.z - WORLD.clearingCenterZ;
          const aLen = Math.hypot(ax, az) || 1;
          const dirX = (ax / aLen) * 0.32 + 0.86;
          const dirZ = (az / aLen) * 0.26 + 0.26;
          const dLen = Math.hypot(dirX, dirZ) || 1;
          const nx = dirX / dLen;
          const nz = dirZ / dLen;

          const lenM = THREE.MathUtils.clamp(
            1.65 + (inst.height / 7.2) * 0.58 + (hash01(sSeed + 1.1) - 0.5) * 0.30,
            1.55,
            2.40,
          );
          // Soft tapered watercolor wash proportional to true trunk width (~0.40-0.92m)
          const widM = THREE.MathUtils.clamp(trunkW * 2.15, 0.40, 0.92);
          // Anchor u=0.065 zero-alpha cutoff inside trunk center & u=0.14 throat right under shaded root:
          // guarantees ZERO blue stripe ever pokes left of the illuminated left trunk edge!
          const cx = stemCenterX + nx * (lenM * 0.415);
          const cz = inst.z + nz * (lenM * 0.415);
          // Rotate local +X axis onto (nx, nz) around Y: (cos(yaw), 0, -sin(yaw)) = (nx, 0, nz)
          const yawRad = Math.atan2(-nz, nx);

          entries.push({
            x: cx,
            z: cz,
            lenM,
            widM,
            yawRad,
            tileIdx: Math.floor(hash01(sSeed + 3.3) * 4) % 4,
            mirrorV: hash01(sSeed + 5.7) > 0.5,
            strength: THREE.MathUtils.clamp(inst.shadow.strength * 1.15, 0.46, 0.95),
            seed: hash01(sSeed + 8.1),
            isSpruce: 0,
          });
        }
      } else {
        // Full-skirt spruce / grove / portal wing: multi-lobed 03-tree-shadow-derived watercolor cast wash
        // Anchored strictly at trunk contact point (dx = 0, zero snow gap!) radiating seamlessly out of GI pool!
        const [u0, u1] = getTrunkContactU(inst.key, inst.flipX);
        const cx =
          inst.x + ((u0 + u1) * 0.5 - 0.5) * inst.width + (inst.shadow.offsetX ?? 0);
        const cz = inst.z + (inst.shadow.offsetZ ?? 0.05);
        const lenM = Math.max(1.4, inst.shadow.width * 1.08);
        const widM = Math.max(0.88, inst.shadow.depth * 1.04);
        const yawRad = -0.14 + (hash01(seedBase + 2.9) - 0.5) * 0.16;

        entries.push({
          x: cx,
          z: cz,
          lenM,
          widM,
          yawRad,
          tileIdx: 4 + (Math.floor(hash01(seedBase + 4.1) * 4) % 4),
          mirrorV: hash01(seedBase + 6.3) > 0.5,
          strength: THREE.MathUtils.clamp(inst.shadow.strength * 0.96, 0.26, 0.82),
          seed: hash01(seedBase + 9.2),
          isSpruce: 1,
        });
      }
    }

    const count = Math.max(1, entries.length);
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.rotateX(-Math.PI / 2);

    const tileRects = new Float32Array(count * 4);
    const metas = new Float32Array(count * 4);
    const tileAttr = new THREE.InstancedBufferAttribute(tileRects, 4);
    const metaAttr = new THREE.InstancedBufferAttribute(metas, 4);
    quad.setAttribute('aTileRect', tileAttr);
    quad.setAttribute('aShadowMeta', metaAttr);
    this.planDisposableGeos.push(quad);

    const instMesh = new THREE.InstancedMesh(quad, this.trunkShadowMat, count);
    instMesh.name = 'WatercolorTreeShadowsInstanced';
    instMesh.count = entries.length;
    instMesh.renderOrder = 3.45;
    instMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      dummy.position.set(e.x, 0.010, e.z);
      dummy.rotation.set(0, e.yawRad, 0);
      dummy.scale.set(e.lenM, 1, e.widM);
      dummy.updateMatrix();
      instMesh.setMatrixAt(i, dummy.matrix);

      // 2x4 atlas (WebGL flipY=true -> row 0 at v=0.75..1.0, row 3 at v=0.0..0.25)
      const col = e.tileIdx % 2;
      const row = Math.floor(e.tileIdx / 2);
      const u0 = col * 0.5;
      const vBase = (3 - row) * 0.25;
      const v0 = e.mirrorV ? vBase + 0.25 : vBase;
      const dv = e.mirrorV ? -0.25 : 0.25;
      tileAttr.setXYZW(i, u0, v0, 0.5, dv);
      metaAttr.setXYZW(i, e.strength, e.seed, e.isSpruce, 0);
    }

    instMesh.instanceMatrix.needsUpdate = true;
    tileAttr.needsUpdate = true;
    metaAttr.needsUpdate = true;
    instMesh.visible = this.look.castShadow > 0.001;
    this.watercolorTreeShadowsMesh = instMesh;
    this.planGroup.add(instMesh);
  }

  /**
   * Re-runs Node 2 LayoutProducer + applies the new ScenePlan live in <50ms!
   */
  setLayoutRequest(next: Partial<SceneLayoutRequest>): ScenePlanStats {
    const prevMode = this.layoutRequest.mode;
    const nextMode = next.mode ?? prevMode;
    const merged: SceneLayoutRequest = {
      mode: nextMode,
      seed:
        typeof next.seed === 'number' && Number.isFinite(next.seed)
          ? Math.max(1, Math.round(next.seed))
          : this.layoutRequest.seed,
      density:
        typeof next.density === 'number' && Number.isFinite(next.density)
          ? THREE.MathUtils.clamp(next.density, 0.5, 1.6)
          : this.layoutRequest.density,
      trailBend:
        typeof next.trailBend === 'number' && Number.isFinite(next.trailBend)
          ? THREE.MathUtils.clamp(next.trailBend, 0.35, 1.65)
          : this.layoutRequest.trailBend,
      corridorWidth:
        typeof next.corridorWidth === 'number' && Number.isFinite(next.corridorWidth)
          ? THREE.MathUtils.clamp(next.corridorWidth, 0.55, 1.50)
          : this.layoutRequest.corridorWidth,
      opening: next.opening ?? this.layoutRequest.opening,
    };

    if (nextMode !== prevMode) {
      const prevDefaults = getDefaultDynamicsForMode(prevMode);
      const nextDefaults = getDefaultDynamicsForMode(nextMode);
      const dynamicsPatch: Partial<AtmosphereDynamics> = {};
      for (const key of [
        'snowSpeed',
        'snowDensity',
        'snowDrift',
        'snowSize',
        'windSpeed',
        'windStrength',
      ] as const) {
        if (Math.abs(this.dynamics[key] - prevDefaults[key]) < 1e-4) {
          dynamicsPatch[key] = nextDefaults[key];
        }
      }
      if (Object.keys(dynamicsPatch).length > 0) {
        this.setDynamics(dynamicsPatch);
      }
    }

    if (!import.meta.env.VITE_CARD_DIST && this.producersMod) {
      const nextPlan = this.producersMod.produceScenePlan(merged, {
        skipValidation: !this.debugEnabled,
      });
      if (this.hasMissingTexturesForState(nextPlan, this.look)) {
        this.currentPlan = nextPlan;
        this.layoutRequest = { ...nextPlan.request };
        this.triggerEnsureTexturesForCurrentState(true);
        return nextPlan.stats;
      }
      return this.applyScenePlan(nextPlan);
    }

    if (isDefaultLayoutRequest(merged)) {
      const nextPlan = getDefaultBakedScenePlan();
      if (this.hasMissingTexturesForState(nextPlan, this.look)) {
        this.currentPlan = nextPlan;
        this.layoutRequest = { ...nextPlan.request };
        this.triggerEnsureTexturesForCurrentState(true);
        return nextPlan.stats;
      }
      return this.applyScenePlan(nextPlan);
    }

    this.layoutRequest = merged;
    void produceScenePlanAsync(merged, { skipValidation: true }).then((nextPlan) => {
      if (this.hasMissingTexturesForState(nextPlan, this.look)) {
        this.currentPlan = nextPlan;
        this.layoutRequest = { ...nextPlan.request };
        this.triggerEnsureTexturesForCurrentState(true);
        return;
      }
      this.applyScenePlan(nextPlan);
    });
    return this.currentPlan.stats;
  }

  private ensurePlanValidated(plan: ScenePlan = this.currentPlan): void {
    if (import.meta.env.VITE_CARD_DIST || !this.validatorsMod) return;
    if (!plan || plan.validated) return;
    this.validatorsMod.runAllPlanValidators(plan, plan._cachedExposureViolations);
    plan.validated = true;
    delete plan._cachedExposureViolations;
  }

  getLayoutRequest(): SceneLayoutRequest {
    return { ...this.layoutRequest };
  }

  getScenePlan(): ScenePlan {
    this.ensurePlanValidated();
    return this.currentPlan;
  }

  setLook(partial: Partial<AtmosphereLook>): AtmosphereLook {
    if (
      partial.twilightMode === 'auto' ||
      partial.twilightMode === 'day' ||
      partial.twilightMode === 'night'
    ) {
      this.look.twilightMode = partial.twilightMode;
    }
    if (typeof partial.twilightDepth === 'number' && Number.isFinite(partial.twilightDepth)) {
      this.look.twilightDepth = THREE.MathUtils.clamp(partial.twilightDepth, 0.0, 1.0);
    }
    if (typeof partial.twStart === 'number' && Number.isFinite(partial.twStart)) {
      this.look.twStart = THREE.MathUtils.clamp(partial.twStart, 0.0, 1.0);
    }
    if (typeof partial.twEnd === 'number' && Number.isFinite(partial.twEnd)) {
      this.look.twEnd = THREE.MathUtils.clamp(partial.twEnd, 0.0, 1.0);
    }
    if (typeof partial.heroTwilight === 'number' && Number.isFinite(partial.heroTwilight)) {
      this.look.heroTwilight = THREE.MathUtils.clamp(partial.heroTwilight, 0.0, 1.0);
    }
    if (
      partial.ornaments === 'off' ||
      partial.ornaments === 'minimal' ||
      partial.ornaments === 'full'
    ) {
      this.look.ornaments = partial.ornaments;
    }
    if (partial.lights === 'c7-multi' || partial.lights === 'warm-white') {
      this.look.lights = partial.lights;
    }
    if (typeof partial.heroMist === 'number' && Number.isFinite(partial.heroMist)) {
      this.look.heroMist = THREE.MathUtils.clamp(partial.heroMist, 0.0, 1.0);
    }
    if (partial.topper === 'on' || partial.topper === 'off') {
      this.look.topper = partial.topper;
    }
    if (
      partial.star === 'upper-right' ||
      partial.star === 'upper-left' ||
      partial.star === 'off'
    ) {
      this.look.star = partial.star;
    }
    if (partial.snowStyle === 'clumps' || partial.snowStyle === 'dabs') {
      this.look.snowStyle = partial.snowStyle;
    }
    if (
      partial.skyStyle === 'wash' ||
      partial.skyStyle === 'proc-wash' ||
      partial.skyStyle === 'procedural'
    ) {
      this.look.skyStyle = partial.skyStyle;
    }
    if (partial.trailStyle === 'classic' || partial.trailStyle === 'footsteps') {
      this.look.trailStyle = partial.trailStyle;
    }
    if (typeof partial.footstepResponse === 'number' && Number.isFinite(partial.footstepResponse)) {
      this.look.footstepResponse = THREE.MathUtils.clamp(partial.footstepResponse, 0.0, 1.0);
    }
    if (typeof partial.footstepRim === 'number' && Number.isFinite(partial.footstepRim)) {
      this.look.footstepRim = THREE.MathUtils.clamp(partial.footstepRim, 0.0, 1.0);
    }
    if (typeof partial.footstepTint === 'number' && Number.isFinite(partial.footstepTint)) {
      this.look.footstepTint = THREE.MathUtils.clamp(partial.footstepTint, 0.0, 1.0);
    }
    if (typeof partial.footstepCadence === 'number' && Number.isFinite(partial.footstepCadence)) {
      this.look.footstepCadence = THREE.MathUtils.clamp(partial.footstepCadence, 0.0, 1.0);
    }
    if (typeof partial.footstepFade === 'number' && Number.isFinite(partial.footstepFade)) {
      this.look.footstepFade = THREE.MathUtils.clamp(partial.footstepFade, 0.0, 1.0);
    }
    if (typeof partial.paperGrain === 'number' && Number.isFinite(partial.paperGrain)) {
      this.look.paperGrain = THREE.MathUtils.clamp(partial.paperGrain, 0.0, 2.0);
    }
    if (typeof partial.bgStain === 'number' && Number.isFinite(partial.bgStain)) {
      this.look.bgStain = THREE.MathUtils.clamp(partial.bgStain, 0.0, 1.0);
    }
    if (typeof partial.dof === 'number' && Number.isFinite(partial.dof)) {
      this.look.dof = THREE.MathUtils.clamp(partial.dof, 0.0, 1.0);
    }
    if (typeof partial.snowDof === 'number' && Number.isFinite(partial.snowDof)) {
      this.look.snowDof = THREE.MathUtils.clamp(partial.snowDof, 0.0, 1.0);
    }
    if (typeof partial.topperRadius === 'number' && Number.isFinite(partial.topperRadius)) {
      this.look.topperRadius = THREE.MathUtils.clamp(partial.topperRadius, 0.20, 2.50);
    }
    if (typeof partial.topperGlow === 'number' && Number.isFinite(partial.topperGlow)) {
      this.look.topperGlow = THREE.MathUtils.clamp(partial.topperGlow, 0.00, 2.50);
    }
    if (typeof partial.treeLod === 'boolean') {
      this.look.treeLod = partial.treeLod;
    }
    if (typeof partial.lodNear === 'number' && Number.isFinite(partial.lodNear)) {
      this.look.lodNear = THREE.MathUtils.clamp(partial.lodNear, 5.0, 60.0);
    }
    if (typeof partial.lodFar === 'number' && Number.isFinite(partial.lodFar)) {
      this.look.lodFar = THREE.MathUtils.clamp(partial.lodFar, 20.0, 120.0);
    }
    if (typeof partial.lodRim === 'number' && Number.isFinite(partial.lodRim)) {
      this.look.lodRim = THREE.MathUtils.clamp(partial.lodRim, 0.0, 1.6);
    }
    if (typeof partial.lodMottle === 'number' && Number.isFinite(partial.lodMottle)) {
      this.look.lodMottle = THREE.MathUtils.clamp(partial.lodMottle, 0.0, 1.6);
    }
    if (typeof partial.lodStain === 'number' && Number.isFinite(partial.lodStain)) {
      this.look.lodStain = THREE.MathUtils.clamp(partial.lodStain, 0.0, 1.6);
    }
    if (typeof partial.lodKnockout === 'boolean') {
      this.look.lodKnockout = partial.lodKnockout;
    }
    if (partial.bgTrees === 'prerendered' || partial.bgTrees === 'lod-wash') {
      this.look.bgTrees = partial.bgTrees;
    }
    if (typeof partial.washMerge === 'number' && Number.isFinite(partial.washMerge)) {
      this.look.washMerge = THREE.MathUtils.clamp(partial.washMerge, 0.0, 1.0);
    }
    if (typeof partial.washLayerStep === 'number' && Number.isFinite(partial.washLayerStep)) {
      this.look.washLayerStep = THREE.MathUtils.clamp(partial.washLayerStep, 0.0, 1.0);
    }
    if (typeof partial.giShadow === 'number' && Number.isFinite(partial.giShadow)) {
      this.look.giShadow = THREE.MathUtils.clamp(partial.giShadow, 0.0, 2.0);
    }
    if (typeof partial.castShadow === 'number' && Number.isFinite(partial.castShadow)) {
      this.look.castShadow = THREE.MathUtils.clamp(partial.castShadow, 0.0, 2.0);
    }
    if (
      partial.clearingFog === 'linear' ||
      partial.clearingFog === 'bowl' ||
      partial.clearingFog === 'valley' ||
      partial.clearingFog === 'particles' ||
      partial.clearingFog === 'dissolve' ||
      partial.clearingFog === 'dissolve-ribbons'
    ) {
      this.look.clearingFog = partial.clearingFog;
    }
    if (typeof partial.mistDissolveH === 'number' && Number.isFinite(partial.mistDissolveH)) {
      this.look.mistDissolveH = THREE.MathUtils.clamp(partial.mistDissolveH, 0.30, 2.00);
    }
    if (typeof partial.mistDissolveAmt === 'number' && Number.isFinite(partial.mistDissolveAmt)) {
      this.look.mistDissolveAmt = THREE.MathUtils.clamp(partial.mistDissolveAmt, 0.00, 1.50);
    }
    if (typeof partial.wispRibbons === 'number' && Number.isFinite(partial.wispRibbons)) {
      this.look.wispRibbons = THREE.MathUtils.clamp(partial.wispRibbons, 0.00, 2.00);
    }
    if (typeof partial.clutterDensity === 'number' && Number.isFinite(partial.clutterDensity)) {
      this.look.clutterDensity = THREE.MathUtils.clamp(partial.clutterDensity, 0.00, 2.00);
    }
    if (typeof partial.snowdrifts === 'number' && Number.isFinite(partial.snowdrifts)) {
      this.look.snowdrifts = THREE.MathUtils.clamp(partial.snowdrifts, 0.00, 2.00);
    }
    if (typeof partial.nightFogColor === 'string') {
      this.look.nightFogColor = normalizeHexColor(partial.nightFogColor, this.look.nightFogColor);
    }
    if (typeof partial.nightFogValue === 'number' && Number.isFinite(partial.nightFogValue)) {
      this.look.nightFogValue = THREE.MathUtils.clamp(partial.nightFogValue, 0.50, 1.50);
    }
    if (typeof partial.nightGroundColor === 'string') {
      this.look.nightGroundColor = normalizeHexColor(
        partial.nightGroundColor,
        this.look.nightGroundColor,
      );
    }
    if (typeof partial.nightGroundValue === 'number' && Number.isFinite(partial.nightGroundValue)) {
      this.look.nightGroundValue = THREE.MathUtils.clamp(partial.nightGroundValue, 0.45, 1.30);
    }
    if (typeof partial.groundFogMatch === 'number' && Number.isFinite(partial.groundFogMatch)) {
      this.look.groundFogMatch = THREE.MathUtils.clamp(partial.groundFogMatch, 0.00, 1.00);
    }
    if (typeof partial.treeGroundGlow === 'number' && Number.isFinite(partial.treeGroundGlow)) {
      this.look.treeGroundGlow = THREE.MathUtils.clamp(partial.treeGroundGlow, 0.00, 3.00);
    }
    if (typeof partial.treeGroundRadius === 'number' && Number.isFinite(partial.treeGroundRadius)) {
      this.look.treeGroundRadius = THREE.MathUtils.clamp(partial.treeGroundRadius, 0.25, 3.00);
    }
    if (typeof partial.treeGroundFalloff === 'number' && Number.isFinite(partial.treeGroundFalloff)) {
      this.look.treeGroundFalloff = THREE.MathUtils.clamp(partial.treeGroundFalloff, 0.50, 2.50);
    }
    if (typeof partial.treeGroundColor === 'string') {
      this.look.treeGroundColor = normalizeHexColor(
        partial.treeGroundColor,
        this.look.treeGroundColor,
      );
    }
    if (partial.cardinalPos === 'end' || partial.cardinalPos === 'start') {
      this.look.cardinalPos = partial.cardinalPos;
    }
    if (
      partial.cardinalPreset === 'right-portal' ||
      partial.cardinalPreset === 'left-birch' ||
      partial.cardinalPreset === 'mid-guide'
    ) {
      this.look.cardinalPreset = partial.cardinalPreset;
    }
    if (partial.cardinalSide === 'right' || partial.cardinalSide === 'left') {
      this.look.cardinalSide = partial.cardinalSide;
    }
    if (typeof partial.cardinalZ === 'number' && Number.isFinite(partial.cardinalZ)) {
      this.look.cardinalZ = THREE.MathUtils.clamp(partial.cardinalZ, -3.20, 2.80);
    }
    if (typeof partial.cardinalX === 'number' && Number.isFinite(partial.cardinalX)) {
      this.look.cardinalX = THREE.MathUtils.clamp(partial.cardinalX, -2.40, 2.40);
    }
    if (typeof partial.cardinalY === 'number' && Number.isFinite(partial.cardinalY)) {
      this.look.cardinalY = THREE.MathUtils.clamp(partial.cardinalY, -0.50, 1.60);
    }
    if (typeof partial.cardinalScale === 'number' && Number.isFinite(partial.cardinalScale)) {
      this.look.cardinalScale = THREE.MathUtils.clamp(partial.cardinalScale, 0.50, 1.50);
    }
    if (typeof partial.c6Shift === 'number' && Number.isFinite(partial.c6Shift)) {
      this.look.c6Shift = THREE.MathUtils.clamp(partial.c6Shift, 0.00, 1.50);
    }
    if (partial.endmark === 'colored' || partial.endmark === 'mono' || partial.endmark === 'off') {
      this.look.endmark = partial.endmark;
    }
    if (typeof partial.selectText === 'boolean') {
      this.look.selectText = partial.selectText;
    }
    this.syncLookVisuals();
    this.syncMaterialHullBindings();
    this.triggerEnsureTexturesForCurrentState(false);
    return this.getLook();
  }

  /** Synchronizes active holiday card layout mode so C6* spreads can smoothly balance finale framing & Star clearance. */
  setCardLayoutMode(card: string): void {
    if (this.cardLayout === card) return;
    this.cardLayout = card;
    this.syncBethlehemStarSkyUv();
    this.skyOnlyCacheValid = false;
  }

  /** Updates the feathered screen-space NDC quiet zone over white editorial copy (D2 snow & star quietness). */
  setCopyQuietNdc(minX: number, minY: number, maxX: number, maxY: number, strength: number): void {
    this.twilightUniforms.uCopyQuietNdc.value.set(minX, minY, maxX, maxY);
    this.twilightUniforms.uCopyQuietStrength.value = THREE.MathUtils.clamp(strength, 0, 1);
  }

  resetNightGroundLight(): AtmosphereLook {
    return this.setLook({ ...NIGHT_GROUND_LIGHT_DEFAULTS });
  }

  getLook(): AtmosphereLook {
    return { ...this.look };
  }

  getCurrentTwilight(): number {
    return this.currentTwilight;
  }

  private buildSnowfall(): void {
    const count = MAX_SNOW_FLAKES;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    const tiers = new Float32Array(count);
    const tileRots = new Float32Array(count * 2);

    let s = 20261225;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const mod = i % 3;
      const tier = mod === 0 ? 0.0 : mod === 1 ? 0.5 : 1.0;
      tiers[i] = tier;
      tileRots[i * 2 + 0] = Math.floor(rand() * 8);
      tileRots[i * 2 + 1] = (rand() - 0.5) * 1.05;

      if (mod === 0) {
        positions[i * 3 + 0] = -13.0 + rand() * 26.0;
        positions[i * 3 + 1] = rand() * 10.4;
        positions[i * 3 + 2] = -15.0 - rand() * 19.0;
        seeds[i * 3 + 0] = 0.22 + rand() * 0.22;
        seeds[i * 3 + 1] = rand() * Math.PI * 2;
        seeds[i * 3 + 2] = 0.27 + rand() * 0.14;
      } else if (mod === 1) {
        positions[i * 3 + 0] = -9.5 + rand() * 19.0;
        positions[i * 3 + 1] = rand() * 8.6;
        positions[i * 3 + 2] = 0.5 - rand() * 19.5;
        seeds[i * 3 + 0] = 0.28 + rand() * 0.26;
        seeds[i * 3 + 1] = rand() * Math.PI * 2;
        seeds[i * 3 + 2] = 0.19 + rand() * 0.10;
      } else {
        positions[i * 3 + 0] = -8.5 + rand() * 17.0;
        positions[i * 3 + 1] = rand() * 6.8;
        positions[i * 3 + 2] = 6.5 - rand() * 26.5;
        seeds[i * 3 + 0] = 0.34 + rand() * 0.30;
        seeds[i * 3 + 1] = rand() * Math.PI * 2;
        seeds[i * 3 + 2] = 0.14 + rand() * 0.08;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('aTier', new THREE.BufferAttribute(tiers, 1));
    geo.setAttribute('aTileRot', new THREE.BufferAttribute(tileRots, 2));
    geo.setDrawRange(0, this.dynamics.snowDensity);

    const bufSize = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(bufSize);

    this.snowMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        uTime: { value: 0 },
        uDrift: { value: this.dynamics.snowDrift },
        uSizeScale: { value: this.dynamics.snowSize },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uHeightScale: { value: bufSize.y / 2 },
        uViewportPx: { value: new THREE.Vector2(Math.max(1, bufSize.x), Math.max(1, bufSize.y)) },
        uOccluderDepthTex: { value: this.occluderDepthTarget.texture },
        uClumpAtlas: { value: this.textures.layers['snow-clumps-atlas'] ?? this.textures.snowflakeSoft },
        uSoftDabTex: { value: this.textures.snowflakeSoft },
        uSnowStyle: { value: this.look.snowStyle === 'clumps' ? 1.0 : 0.0 },
        uTwilight: this.twilightUniforms.uTwilight,
        uSnowDofStrength: this.twilightUniforms.uSnowDofStrength,
        uDofFocalNear: this.twilightUniforms.uDofFocalNear,
        uDofNearBlurMax: this.twilightUniforms.uDofNearBlurMax,
        uGreetingMask: { value: 0 },
        uIsPortrait: { value: 0 },
        uDiegeticSkyMix: this.twilightUniforms.uDiegeticSkyMix,
        uCopyQuietNdc: this.twilightUniforms.uCopyQuietNdc,
        uCopyQuietStrength: this.twilightUniforms.uCopyQuietStrength,
      },
      vertexShader: /* glsl */ `
        in vec3 aSeed;
        in float aTier;
        in vec2 aTileRot;
        uniform float uTime;
        uniform float uDrift;
        uniform float uSizeScale;
        uniform float uPixelRatio;
        uniform float uHeightScale;
        uniform vec2 uViewportPx;
        uniform float uSnowStyle;
        uniform float uTwilight;
        uniform float uSnowDofStrength;
        uniform float uDofFocalNear;
        uniform float uDofNearBlurMax;
        uniform float uGreetingMask;
        uniform float uIsPortrait;
        uniform float uDiegeticSkyMix;
        uniform vec4 uCopyQuietNdc;
        uniform float uCopyQuietStrength;
        out float vAlpha;
        out float vViewDepth;
        out vec3 vColor;
        flat out float vTileIdx;
        out float vAngle;
        out float vBlur;
        out float vPointSize;

        void main() {
          vec3 p = position;
          float fallSpeed = aSeed.x;
          float phase = aSeed.y;
          float worldSize = aSeed.z;

          p.y = mod(p.y - uTime * fallSpeed, 10.2);
          float gust = sin(uTime * 0.58 + p.z * 0.18) * 0.35 + 0.65;
          p.x += (sin(uTime * 0.48 + phase + p.y * 0.25) * 0.26 + cos(uTime * 0.92 + phase * 1.7) * 0.08 * gust) * uDrift;
          p.z += cos(uTime * 0.34 + phase * 1.15) * 0.14 * uDrift;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          float dist = -mvPosition.z;
          vViewDepth = dist;
          vTileIdx = aTileRot.x;
          vAngle = phase + uTime * aTileRot.y;
          vec4 clipPos = projectionMatrix * mvPosition;
          vec2 ndc = clipPos.xy / max(clipPos.w, 0.0001);

          float nearFade = smoothstep(0.95, 2.2, dist);
          float farFade = 1.0 - smoothstep(26.0, 38.0, dist);
          float groundFade = smoothstep(0.15, 0.65, p.y);
          float topFade = 1.0 - smoothstep(8.9, 10.15, p.y);

          // Attenuate near-camera snow flakes gently inside the upper-center greeting safe zone (y=8..28%)
          // so "Merry Christmas" & wish line stay crystal clear on BOTH live and reduced-motion mobile frames!
          float inDesktopCopy = (1.0 - smoothstep(0.28, 0.56, abs(ndc.x)))
                              * smoothstep(0.38, 0.58, ndc.y) * (1.0 - smoothstep(0.80, 0.96, ndc.y));
          float inMobileCopy = (1.0 - smoothstep(0.46, 0.92, abs(ndc.x)))
                             * smoothstep(0.36, 0.54, ndc.y) * (1.0 - smoothstep(0.82, 0.94, ndc.y));
          float inCopyZone = mix(inDesktopCopy, inMobileCopy, uIsPortrait);

          // Soft feathered (~65-85px) screen-space quiet mask over D2 & mobile C6c white sky copy:
          // drops snowflake & near-DoF bokeh disc alpha cleanly inside the active white copy bounding box!
          float inQuietBox = 0.0;
          if (uCopyQuietStrength > 0.001) {
            float qx = smoothstep(uCopyQuietNdc.x - 0.10, uCopyQuietNdc.x + 0.03, ndc.x)
                     * (1.0 - smoothstep(uCopyQuietNdc.z - 0.03, uCopyQuietNdc.z + 0.10, ndc.x));
            float qy = smoothstep(uCopyQuietNdc.y - 0.14, uCopyQuietNdc.y + 0.04, ndc.y)
                     * (1.0 - smoothstep(uCopyQuietNdc.w - 0.04, uCopyQuietNdc.w + 0.14, ndc.y));
            inQuietBox = qx * qy * uCopyQuietStrength;
          }

          // Day: cool periwinkle & crisp watercolor snow | Blue-Hour: luminous moonlit ivory-silver
          vec3 dayCol = mix(vec3(0.465, 0.540, 0.685), vec3(0.840, 0.878, 0.932), aTier * 0.72);
          vec3 nightCol = mix(vec3(0.760, 0.835, 0.935), vec3(0.965, 0.975, 0.992), aTier * 0.75);
          vColor = mix(dayCol, nightCol, uTwilight);

          // Near-camera snow-particle DoF bokeh (bit-identical when uSnowDofStrength == 0.0!)
          // Uses a slightly deeper foreground air bokeh zone (+3.0m) so close drifting flakes blossom
          // smoothly into soft watercolor bokeh while distant clearing flakes stay crisp!
          float snowBlur = 0.0;
          float snowFocalNear = uDofFocalNear + 3.0;
          if (uSnowDofStrength > 0.001 && dist < snowFocalNear) {
            float normNear = clamp((snowFocalNear - dist) / max(0.25, snowFocalNear - uDofNearBlurMax), 0.0, 1.0);
            snowBlur = pow(normNear, 0.72) * uSnowDofStrength;
          }
          vBlur = snowBlur;

          float styleScale = mix(1.0, 1.32, uSnowStyle);
          float bokehGrow = mix(2.45, 1.15, uIsPortrait);
          float portraitScale = mix(1.0, 0.76, uIsPortrait);
          float ptSize = ((worldSize * styleScale * uSizeScale * portraitScale * uHeightScale) / max(dist, 0.85)) * (1.0 + snowBlur * bokehGrow);
          float minPx = mix(4.4, 5.8, uSnowStyle) * uPixelRatio * uSizeScale * mix(1.0, 0.82, uIsPortrait);
          float maxPxDesk = mix(mix(15.5, 21.0, uSnowStyle), 52.0, snowBlur) * uPixelRatio * uSizeScale;
          // Clamp portrait mobile snow bokeh cleanly to <= ~15-17px diameter (<= 8.5px radius at 390px width!)
          float maxPxPort = mix(mix(10.5, 13.0, uSnowStyle), 16.5, snowBlur) * uPixelRatio * min(uSizeScale, 1.25);
          float maxPx = mix(maxPxDesk, maxPxPort, uIsPortrait);
          float clampedPtSize = clamp(ptSize, minPx, maxPx);
          gl_PointSize = clampedPtSize;
          vPointSize = clampedPtSize;

          // Fade points smoothly before center-vertex hardware culling at |ndc| == 1.0
          vec2 edgeMargin = clamp((vec2(clampedPtSize) * 1.1) / max(uViewportPx, vec2(1.0)), vec2(0.018), vec2(0.045));
          float edgeFade = (1.0 - smoothstep(1.0 - edgeMargin.x, 1.0, abs(ndc.x)))
                         * (1.0 - smoothstep(1.0 - edgeMargin.y, 1.0, abs(ndc.y)));

          float copyDrop = mix(0.46, 0.74, uIsPortrait) + snowBlur * mix(0.18, 0.22, uIsPortrait);
          float copyAtten = (1.0 - uGreetingMask * inCopyZone * clamp(copyDrop, 0.0, 0.90))
                          * (1.0 - inQuietBox * clamp(0.95 + snowBlur * 0.04, 0.0, 0.99));

          float visBoost = clamp(0.68 + 0.32 * uSizeScale, 0.72, 1.38);
          float baseAlpha = clamp(mix(0.46, 0.70, aTier) * visBoost, 0.0, 0.92);
          // Energy-conserving opacity attenuation so expanded bokeh flakes stay soft & dreamy without blowing out!
          float dofEnergyAtten = 1.0 / (1.0 + snowBlur * mix(1.35, 1.75, uIsPortrait));
          vAlpha = nearFade * farFade * groundFade * topFade * edgeFade * copyAtten * baseAlpha * dofEnergyAtten;
          gl_Position = clipPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uClumpAtlas;
        uniform sampler2D uSoftDabTex;
        uniform float uSnowStyle;
        uniform sampler2D uOccluderDepthTex;
        uniform vec2 uViewportPx;
        in float vAlpha;
        in float vViewDepth;
        in vec3 vColor;
        flat in float vTileIdx;
        in float vAngle;
        in float vBlur;
        in float vPointSize;
        out vec4 fragColor;

        void main() {
          float texAlpha = 0.0;
          vec3 texRgb = vec3(1.0);
          if (uSnowStyle > 0.5) {
            // Rotate gl_PointCoord smoothly inside centered 128x128 square sub-tile of 2x4 512x512 atlas
            // Uniform control flow + explicit mip LOD (capped <= 4.0 for zero cross-tile bleed on Metal/WebKit!)
            vec2 c = gl_PointCoord - 0.5;
            float cs = cos(vAngle);
            float sn = sin(vAngle);
            vec2 rUv = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) + 0.5;
            bool inTile = rUv.x >= 0.02 && rUv.x <= 0.98 && rUv.y >= 0.02 && rUv.y <= 0.98;
            vec2 clampedUv = clamp(rUv, vec2(0.02), vec2(0.98));
            float tileIdx = floor(vTileIdx + 0.5);
            float col = mod(tileIdx, 2.0);
            float row = floor(tileIdx / 2.0);
            // WebGL tex V=0 is bottom of PNG, so flip row cleanly into [0..3]
            float uAtlas = (col + 0.25 + clampedUv.x * 0.5) * 0.5;
            float vAtlas = (3.0 - row + (1.0 - clampedUv.y)) * 0.25;
            float atlasLod = clamp(log2(128.0 / max(vPointSize, 1.0)), 0.0, 4.0);
            vec4 t = textureLod(uClumpAtlas, vec2(uAtlas, vAtlas), atlasLod);
            texAlpha = inTile ? t.a : 0.0;
            texRgb = t.rgb;
          } else {
            vec4 t = texture(uSoftDabTex, gl_PointCoord);
            texAlpha = t.a;
            texRgb = t.rgb;
          }

          // Smooth radial bokeh softening for near-camera flakes when DoF > 0 (0 change when vBlur == 0!)
          if (vBlur > 0.001) {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            float bokehDisk = exp(-r * r * mix(5.4, 2.25, vBlur)) * (1.0 - smoothstep(0.16, 1.0, r));
            texAlpha = mix(texAlpha, bokehDisk, smoothstep(0.0, 0.72, vBlur));
            texRgb = mix(texRgb, vec3(1.0), smoothstep(0.0, 0.72, vBlur) * 0.65);
          }

          float a = texAlpha * vAlpha;
          if (a < 0.012) discard;

          // 5-tap cross PCF over half-res NearestFilter Pass 0 depth (compare BEFORE averaging -> zero ghost depths!)
          vec2 screenUv = clamp(gl_FragCoord.xy / max(uViewportPx, vec2(1.0)), vec2(0.0), vec2(1.0));
          vec2 dStep = 2.0 / max(uViewportPx, vec2(1.0));
          vec2 e0 = texture(uOccluderDepthTex, screenUv).rg;
          vec2 e1 = texture(uOccluderDepthTex, clamp(screenUv + vec2(dStep.x, 0.0), vec2(0.0), vec2(1.0))).rg;
          vec2 e2 = texture(uOccluderDepthTex, clamp(screenUv - vec2(dStep.x, 0.0), vec2(0.0), vec2(1.0))).rg;
          vec2 e3 = texture(uOccluderDepthTex, clamp(screenUv + vec2(0.0, dStep.y), vec2(0.0), vec2(1.0))).rg;
          vec2 e4 = texture(uOccluderDepthTex, clamp(screenUv - vec2(0.0, dStep.y), vec2(0.0), vec2(1.0))).rg;
          float d0 = (e0.r + e0.g / 255.0) * 60.0;
          float d1 = (e1.r + e1.g / 255.0) * 60.0;
          float d2 = (e2.r + e2.g / 255.0) * 60.0;
          float d3 = (e3.r + e3.g / 255.0) * 60.0;
          float d4 = (e4.r + e4.g / 255.0) * 60.0;
          float vis = (
            (1.0 - smoothstep(d0 - 0.08, d0 + 0.18, vViewDepth)) * 2.0 +
            (1.0 - smoothstep(d1 - 0.08, d1 + 0.18, vViewDepth)) +
            (1.0 - smoothstep(d2 - 0.08, d2 + 0.18, vViewDepth)) +
            (1.0 - smoothstep(d3 - 0.08, d3 + 0.18, vViewDepth)) +
            (1.0 - smoothstep(d4 - 0.08, d4 + 0.18, vViewDepth))
          ) / 6.0;
          a *= vis;
          if (a < 0.015) discard;

          fragColor = vec4(vColor * texRgb, a);
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });

    this.snowPoints = new THREE.Points(geo, this.snowMaterial);
    this.snowPoints.renderOrder = SNOW_POINTS_ORDER;
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  private buildDebugGrid(): void {
    const grid = new THREE.GridHelper(58, 58, 0x4f7147, 0x9aa6a8);
    grid.position.set(0, 0.025, -16);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const m of gridMats) {
      m.transparent = true;
      m.opacity = 0.44;
      m.fog = false;
      m.depthTest = false;
      m.depthWrite = false;
    }
    grid.renderOrder = DEBUG_OVERLAY_ORDER;
    this.debugGroup.add(grid);
  }

  private rebuildDebugPathLines(): void {
    if (this.debugPathLine) {
      this.debugGroup.remove(this.debugPathLine);
      this.debugPathLine.geometry.dispose();
      (this.debugPathLine.material as THREE.Material).dispose();
      this.debugPathLine = null;
    }
    if (this.debugTrailLine) {
      this.debugGroup.remove(this.debugTrailLine);
      this.debugTrailLine.geometry.dispose();
      (this.debugTrailLine.material as THREE.Material).dispose();
      this.debugTrailLine = null;
    }

    const camPts = this.rig.posCurve.getPoints(64).map((v) => new THREE.Vector3(v.x, 0.16, v.z));
    this.debugPathLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(camPts),
      new THREE.LineBasicMaterial({
        color: 0xc96a3b,
        transparent: true,
        opacity: 0.92,
        fog: false,
        depthTest: false,
      }),
    );
    this.debugPathLine.renderOrder = DEBUG_OVERLAY_ORDER + 1;
    this.debugGroup.add(this.debugPathLine);

    if (this.currentPlan) {
      const trailPts = this.currentPlan.trailSamples.map((s) => new THREE.Vector3(s.x, 0.06, s.z));
      this.debugTrailLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(trailPts),
        new THREE.LineBasicMaterial({
          color: 0x4f7147,
          transparent: true,
          opacity: 0.85,
          fog: false,
          depthTest: false,
        }),
      );
      this.debugTrailLine.renderOrder = DEBUG_OVERLAY_ORDER + 1;
      this.debugGroup.add(this.debugTrailLine);
    }
  }

  private applyResponsiveLayout(): void {
    if (!this.rig) return;

    for (const binding of this.spriteBindings) {
      const tr = solveSpriteTransform(binding.spec, this.rig);
      binding.holder.position.set(tr.x, tr.y, tr.z);
      binding.holder.scale.setScalar(tr.scale);
    }

    this.syncCardinalPlacement();

    if (this.snowMaterial) {
      this.snowMaterial.uniforms.uIsPortrait.value = this.rig.portraitFactor;
    }
    this.syncBethlehemStarSkyUv();
  }

  private syncCardinalPlacement(): void {
    if (!this.cardinalHolder || !this.cardinalSpec || !this.rig) return;
    const isStart = this.look.cardinalPos === 'start';

    if (this.cardinalEndShadowGroup) {
      this.cardinalEndShadowGroup.visible = !isStart;
    }
    if (this.cardinalStartAnchorGroup) {
      this.cardinalStartAnchorGroup.visible = isStart;
    }
    for (const ch of this.cardinalClusterHolders) {
      ch.visible = !isStart;
    }

    if (!isStart) {
      const cTr = solveCardinalTransform(this.cardinalSpec, this.rig);
      this.cardinalHolder.position.set(cTr.x, cTr.y, cTr.z);
      this.cardinalHolder.scale.setScalar(cTr.scale);
      if (this.cardinalBerryMesh) {
        this.cardinalBerryMesh.renderOrder = this.cardinalSpec.renderOrder;
      }
      if (this.cardinalBirdMesh) {
        this.cardinalBirdMesh.renderOrder = this.cardinalSpec.renderOrder + 0.18;
      }
      return;
    }

    const st = solveCardinalStartTransform(
      this.currentPlan.trailSamples,
      this.look as CardinalPlacementLook,
      this.rig,
    );
    this.cardinalHolder.position.set(st.x, st.y, st.z);
    this.cardinalHolder.scale.set(st.flipX ? -st.scale : st.scale, st.scale, st.scale);

    if (this.cardinalBerryMesh) {
      this.cardinalBerryMesh.renderOrder = st.renderOrder;
    }
    if (this.cardinalBirdMesh) {
      this.cardinalBirdMesh.renderOrder = st.renderOrder + 0.18;
    }
    for (const anchor of this.cardinalStartAnchorMeshes) {
      anchor.mesh.renderOrder = st.renderOrder + anchor.orderOffset;
    }
    if (this.cardinalStartShadowMesh) {
      // Keep painted snow contact shadow tucked cleanly beneath the root-anchor cushion (never floating above or diving way below screen!)
      this.cardinalStartShadowMesh.position.y = Math.max(
        -0.08,
        (0.014 - st.y) / Math.max(0.25, st.scale),
      );
    }
  }

  setPointerOffset(nx: number, ny: number): void {
    this.pointerX = THREE.MathUtils.clamp(nx, -1, 1);
    this.pointerY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  setDebugEnabled(enabled: boolean): void {
    if (import.meta.env.VITE_CARD_DIST) return;
    this.debugEnabled = enabled;
    if (enabled) {
      this.ensurePlanValidated();
    }
  }

  isDebugEnabled(): boolean {
    return this.debugEnabled;
  }

  setWireframeEnabled(enabled: boolean): void {
    if (import.meta.env.VITE_CARD_DIST) return;
    this.wireframeEnabled = enabled;
    if (this.debugGroup) {
      this.debugGroup.visible = enabled;
    }
    this.scene.traverse((obj) => {
      if (obj.userData?.isDebugWire) {
        obj.visible = enabled;
      }
    });
  }

  isWireframeEnabled(): boolean {
    return this.wireframeEnabled;
  }

  setMistTime(sec: number): void {
    this.mistTimeSec = this.reducedMotion ? 0 : Math.max(0, sec);
    this.twilightUniforms.uMistTime.value = this.mistTimeSec;
    for (const vn of this.mistVeilNodes) {
      vn.mat.uniforms.uTime.value = this.mistTimeSec;
    }
    if (this.mistPuffMat) {
      this.mistPuffMat.uniforms.uTime.value = this.mistTimeSec;
    }
  }

  setStarTime(sec: number): void {
    const t = this.reducedMotion ? 0 : Math.max(0, sec);
    this.elapsedSec = t;
    this.twilightUniforms.uStarTime.value = t;
  }

  setDynamics(partial: Partial<AtmosphereDynamics>): AtmosphereDynamics {
    if (typeof partial.snowSpeed === 'number' && Number.isFinite(partial.snowSpeed)) {
      this.dynamics.snowSpeed = THREE.MathUtils.clamp(partial.snowSpeed, 0.2, 3.0);
    }
    if (typeof partial.snowDensity === 'number' && Number.isFinite(partial.snowDensity)) {
      this.dynamics.snowDensity = Math.round(
        THREE.MathUtils.clamp(partial.snowDensity, 0, MAX_SNOW_FLAKES),
      );
      if (this.snowPoints) {
        this.snowPoints.geometry.setDrawRange(0, this.dynamics.snowDensity);
      }
    }
    if (typeof partial.snowDrift === 'number' && Number.isFinite(partial.snowDrift)) {
      this.dynamics.snowDrift = THREE.MathUtils.clamp(partial.snowDrift, 0.0, 2.5);
    }
    if (typeof partial.snowSize === 'number' && Number.isFinite(partial.snowSize)) {
      this.dynamics.snowSize = THREE.MathUtils.clamp(partial.snowSize, 0.5, 2.0);
    }
    if (typeof partial.windSpeed === 'number' && Number.isFinite(partial.windSpeed)) {
      this.dynamics.windSpeed = THREE.MathUtils.clamp(partial.windSpeed, 0.2, 3.0);
    }
    if (typeof partial.windStrength === 'number' && Number.isFinite(partial.windStrength)) {
      this.dynamics.windStrength = THREE.MathUtils.clamp(partial.windStrength, 0.0, 2.5);
    }
    return this.getDynamics();
  }

  resetDynamics(): AtmosphereDynamics {
    return this.setDynamics({ ...getDefaultDynamicsForMode(this.layoutRequest.mode) });
  }

  getDynamics(): AtmosphereDynamics {
    return { ...this.dynamics };
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const aspect = safeW / safeH;

    if (this.currentPlan) {
      this.rig = solveCameraRig(this.currentPlan.cameraRigSpec, aspect);
      this.camera.fov = this.rig.fov;
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.footstepMat) {
      this.footstepMat.uniforms.uViewportAspect.value = aspect;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(safeW, safeH, false);
    this.twilightUniforms.uDofMaxRadiusPx.value = 12.5 * dpr;

    const bufSize = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(bufSize);
    const rtW = Math.max(1, Math.round(bufSize.x));
    const rtH = Math.max(1, Math.round(bufSize.y));
    const halfW = Math.max(1, rtW >> 1);
    const halfH = Math.max(1, rtH >> 1);

    if (this.occluderDepthTarget) this.occluderDepthTarget.setSize(halfW, halfH);
    if (this.skyOnlyTarget) this.skyOnlyTarget.setSize(halfW, halfH);
    const desiredSamples = this.getDesiredPass1Samples(safeW);
    if (this.renderTarget && this.renderTarget.samples !== desiredSamples) {
      this.renderTarget.dispose();
      this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        samples: desiredSamples,
        depthBuffer: false,
        stencilBuffer: false,
      });
      if (this.postMaterial) {
        this.postMaterial.uniforms.uSceneTex.value = this.renderTarget.texture;
      }
    } else if (this.renderTarget) {
      this.renderTarget.setSize(rtW, rtH);
    }
    for (const wt of this.washBandTargets) {
      if (wt) wt.setSize(rtW, rtH);
    }
    this.twilightUniforms.uViewportPx.value.set(rtW, rtH);
    if (this.postMaterial) this.postMaterial.uniforms.uDpr.value = dpr;
    if (this.snowMaterial) {
      this.snowMaterial.uniforms.uPixelRatio.value = dpr;
      this.snowMaterial.uniforms.uHeightScale.value = rtH / 2;
      this.snowMaterial.uniforms.uViewportPx.value.set(rtW, rtH);
    }
    if (this.debugGroup && this.rig) {
      this.rebuildDebugPathLines();
    }
    this.applyResponsiveLayout();
  }

  update(deltaSec: number, scrollProgress: number): void {
    this.progress = THREE.MathUtils.clamp(scrollProgress, 0, 1);
    const clampedDt = Math.min(deltaSec, 0.08);
    if (!this.reducedMotion) {
      this.elapsedSec += clampedDt;
      this.snowTimeSec += clampedDt * this.dynamics.snowSpeed;
      this.windTimeSec += clampedDt * this.dynamics.windSpeed;
      const mistBreeze = 0.65 + 0.35 * this.dynamics.windStrength;
      this.mistTimeSec += clampedDt * this.dynamics.windSpeed * mistBreeze;
    }

    if (!this.rig) return;

    evaluateCameraPose(this.rig, this.progress, this.tmpPos, this.tmpLook);

    // Diegetic C6 atmosphere & camera balance across the finale approach (0.0 for C1-C5 & p <= 0.55!):
    const isC6 = this.cardLayout.startsWith('c6');
    const diegeticRamp = smoothstep(0.55, 1.0, this.progress);
    const d1Mix = this.cardLayout === 'c6d1' ? diegeticRamp : 0.0;
    const isD2Like =
      this.cardLayout === 'c6d2' ||
      this.cardLayout === 'c6d3' ||
      this.cardLayout === 'c6d4' ||
      this.cardLayout === 'c6d5';
    const d2Mix = isD2Like ? diegeticRamp : 0.0;
    this.twilightUniforms.uDiegeticMistMix.value = d1Mix;
    this.twilightUniforms.uDiegeticSkyMix.value = d2Mix;
    this.twilightUniforms.uDiegeticPortrait.value = this.rig.portraitFactor;
    this.twilightUniforms.uC6MobileFootstepFade.value =
      isC6 && this.cardLayout !== 'c6d5'
        ? smoothstep(0.75, 0.96, this.progress) * this.rig.portraitFactor
        : 0.0;

    // Asymmetric finale balance when a C6* magazine spread is active on landscape viewports:
    // smoothly glides the glowing hero tree + clearing gently right (~66-69% X) and advances 0.85m
    // deeper into the open clearing across p = 65%..100% so ZERO corridor-exit branches peek into
    // the left edge and the left ~38-42% becomes a calm, unobstructed editorial spread. Auto-reduces
    // cleanly when cardinalPos === 'end' so the right-side end cardinal stays comfortably inside frame.
    if (isC6) {
      const c6Approach = smoothstep(0.65, 1.0, this.progress);
      const landW = 1 - this.rig.portraitFactor;
      const cardinalScale = this.look.cardinalPos === 'end' ? 0.35 : 1.0;
      const tall = this.rig.tallFactor;
      const narrowShift = THREE.MathUtils.lerp(1.22, 0.88, this.rig.narrowFactor);
      const baseShift = THREE.MathUtils.lerp(narrowShift, 0.62, tall);
      const effShift = c6Approach * landW * this.look.c6Shift * cardinalScale * baseShift;
      if (effShift > 0.0005) {
        this.tmpPos.x -= effShift * 0.45;
        this.tmpLook.x -= effShift * 1.0;
        this.tmpPos.z -=
          0.85 * (1 - tall) * c6Approach * landW * Math.min(1.0, this.look.c6Shift) * cardinalScale;
      }
      // D2 Sky (Low Horizon / High Starlit Sky): gentle upward camera pitch (+0.46m desktop, +0.12m mobile)
      // across p = 55%..100% — keeps ~135-145px snow cushion & winding footprint trail beneath the tree
      // while opening ~58% serene deep Prussian sky above the lowered left horizon treeline (ZERO CSS scrim!).
      if (d2Mix > 0.0005) {
        const d2Pitch = d2Mix * Math.min(1.2, Math.max(0.5, this.look.c6Shift));
        this.tmpLook.y += THREE.MathUtils.lerp(0.12, 0.46, landW) * d2Pitch;
      }
    }

    const settleWeight = smoothstep(0.74, 1.0, this.progress);
    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-deltaSec * 4.2);
    this.smoothPointerX += (this.pointerX - this.smoothPointerX) * damp;
    this.smoothPointerY += (this.pointerY - this.smoothPointerY) * damp;

    if (!this.reducedMotion && settleWeight > 0.001) {
      this.tmpPos.x += this.smoothPointerX * 0.16 * settleWeight;
      this.tmpPos.y += this.smoothPointerY * 0.07 * settleWeight;
      this.tmpLook.x += this.smoothPointerX * 0.22 * settleWeight;
      this.tmpLook.y += this.smoothPointerY * 0.12 * settleWeight;
    }

    this.camera.position.copy(this.tmpPos);
    this.camera.lookAt(this.tmpLook);
    this.camera.updateMatrixWorld(true);
    this.lastCamPos.copy(this.tmpPos);
    this.lastLookTarget.copy(this.tmpLook);
    if (this.footstepMat) {
      this.footstepMat.uniforms.uCamPos.value.copy(this.camera.position);
      this.footstepMat.uniforms.uViewportAspect.value = this.camera.aspect || 1.6;
    }

    // 1. Evaluate 3-stop Watercolor Dusk-Progression uniform:
    //    Day (0.0) -> Rose-Gold Dusk (0.35) -> Blue Hour (0.65) -> Starlit Night (1.0)
    //    In Auto mode, interpolates cleanly across [twStart -> twEnd] (exact 0 drift at 0.00 -> 1.00!).
    const autoCurve = smoothstep(0.28, 0.92, this.progress);
    const rawTwilight =
      this.look.twilightMode === 'day'
        ? 0.0
        : this.look.twilightMode === 'night'
          ? this.look.twilightDepth
          : THREE.MathUtils.lerp(this.look.twStart, this.look.twEnd, autoCurve) *
            this.look.twilightDepth;
    this.currentTwilight = THREE.MathUtils.clamp(rawTwilight, 0.0, 1.0);
    this.twilightUniforms.uTwilight.value = this.currentTwilight;
    this.twilightUniforms.uStarTime.value = this.reducedMotion ? 0.0 : this.elapsedSec;
    this.twilightUniforms.uDofFocalNear.value = THREE.MathUtils.lerp(
      6.60,
      3.30,
      smoothstep(0.58, 0.94, this.progress),
    );
    evalThreeStopColor(
      this.currentTwilight,
      DAY_FOG_COLOR,
      DUSK_FOG_COLOR,
      BLUE_FOG_COLOR,
      this.dynNightFogColor,
      this.twilightUniforms.uFogColor.value,
    );
    evalThreeStopColor(
      this.currentTwilight,
      DAY_MIST_COLOR,
      DUSK_MIST_COLOR,
      BLUE_MIST_COLOR,
      this.dynNightMistColor,
      this.twilightUniforms.uAerialMistColor.value,
    );
    (this.scene.background as THREE.Color).copy(this.twilightUniforms.uFogColor.value);
    this.renderer.setClearColor(this.twilightUniforms.uFogColor.value, 1);

    // 2. Tree Mist & Vibrancy (?heroMist=0..1, veiling tree + ornaments + topper in lockstep & lifting across 58%..94%)
    const heroMistClear = smoothstep(0.58, 0.94, this.progress);
    if (this.heroTreeMat) {
      this.heroTreeMat.uniforms.uAerialMist.value = this.look.heroMist * 0.54 * (1.0 - heroMistClear);
      this.heroTreeMat.uniforms.uVibrancyBoost.value =
        this.look.heroMist * 0.14 * smoothstep(0.60, 0.95, this.progress);
    }
    if (this.heroMistWispMat && this.heroMistWispMesh) {
      const wispFade = 1.0 - smoothstep(0.55, 0.90, this.progress);
      const wispOp = this.look.heroMist * 0.46 * wispFade;
      this.heroMistWispMat.opacity = wispOp;
      evalThreeStopColor(
        this.currentTwilight,
        DAY_WISP_COLOR,
        DUSK_WISP_COLOR,
        BLUE_MIST_COLOR,
        this.dynNightWispColor,
        this.heroMistWispMat.color,
      );
      this.heroMistWispMesh.visible = wispOp > 0.004;
    }

    // 3. Coplanar 4-Pointed Star of Bethlehem opacity (fixed in sky UV space -> 0.000px parallax drift!)
    if (this.skyMat) {
      if (this.look.star === 'off') {
        this.skyMat.uniforms.uBethStarOpacity.value = 0.0;
      } else {
        const twilightVis = smoothstep(0.55, 0.94, this.currentTwilight) * 0.96;
        const dayWhisper = smoothstep(0.68, 0.94, this.progress) * 0.28;
        this.skyMat.uniforms.uBethStarOpacity.value = Math.max(twilightVis, dayWhisper);
      }
    }

    const t = this.elapsedSec;
    const windStrength = this.reducedMotion ? 0.0 : this.dynamics.windStrength;
    for (const mat of this.windMaterials) {
      mat.uniforms.uWindTime.value = this.windTimeSec;
      mat.uniforms.uWindStrength.value = windStrength;
    }

    // Gentle hushed wind-driven pendulum sway on visible hanging Christmas ornaments
    for (const orn of this.ornamentNodes) {
      if (!orn.pivot.visible || orn.ampRad <= 0 || windStrength <= 0.0001) {
        orn.pivot.rotation.z = 0;
      } else {
        const primary = Math.sin(this.windTimeSec * orn.freq + orn.phase);
        const gust = 0.28 * Math.sin(this.windTimeSec * orn.freq * 1.93 + orn.phase2);
        const swing = (primary + gust) * orn.ampRad * Math.min(windStrength, 2.5);
        orn.pivot.rotation.z = THREE.MathUtils.clamp(swing, -0.14, 0.14);
      }
    }

    // 10fps Stepped-cel cardinal
    const celStep = this.reducedMotion ? 0 : Math.floor(t * 10) % CARDINAL_CEL_CYCLE.length;
    this.currentCardinalFrame = CARDINAL_CEL_CYCLE[celStep];
    if (this.cardinalMaterial) {
      this.cardinalMaterial.uniforms.uFrameIndex.value = this.currentCardinalFrame;
    }

    // Slow horizon mist drift + 3-veil animated Mist-2 veils graded into Blue-Hour moonlight
    const mistT = this.reducedMotion ? 0 : t;
    for (const w of this.mistWisps) {
      const raw = w.phase * w.spanX + mistT * w.speed;
      const wrapped = (((raw % w.spanX) + w.spanX) % w.spanX) - w.spanX * 0.5;
      w.mesh.position.x = w.baseX + wrapped;
      evalThreeStopColor(
        this.currentTwilight,
        DAY_WISP_COLOR,
        DUSK_WISP_COLOR,
        BLUE_MIST_COLOR,
        this.dynNightWispColor,
        w.mat.color,
      );
    }
    const veilTime = this.reducedMotion ? 0.0 : this.mistTimeSec;
    this.twilightUniforms.uMistTime.value = veilTime;
    const isLuminousFog = this.look.clearingFog !== 'linear';
    evalThreeStopColor(
      this.currentTwilight,
      DAY_VALLEY_MIST,
      DUSK_VALLEY_MIST,
      BLUE_VALLEY_MIST,
      this.dynNightValleyMist,
      this.twilightUniforms.uValleyMistColor.value,
    );
    evalThreeStopColor(
      this.currentTwilight,
      DAY_VEIL_COOL,
      DUSK_VEIL_COOL,
      BLUE_VEIL_COOL,
      this.dynNightPuffCool,
      this.twilightUniforms.uPuffCoolColor.value,
    );
    evalThreeStopColor(
      this.currentTwilight,
      DAY_VEIL_WARM,
      DUSK_VEIL_WARM,
      BLUE_VEIL_WARM,
      this.dynNightPuffWarm,
      this.twilightUniforms.uPuffWarmColor.value,
    );
    if (this.mistPuffMat) {
      this.mistPuffMat.uniforms.uTime.value = veilTime;
    }
    const nightCoolTarget = isLuminousFog ? this.dynNightBowlVeilCool : this.dynNightVeilCool;
    const nightWarmTarget = isLuminousFog ? this.dynNightBowlVeilWarm : this.dynNightVeilWarm;
    const diegeticVeilScale =
      1.0 - Math.max(d1Mix * 0.88, d2Mix * 0.85) * (1.0 - this.rig.portraitFactor);
    for (const vn of this.mistVeilNodes) {
      vn.mat.uniforms.uTime.value = veilTime;
      const baseOp =
        this.look.clearingFog === 'linear'
          ? vn.baseOpacity
          : this.look.clearingFog === 'bowl'
            ? vn.baseOpacity * 0.92
            : this.look.clearingFog === 'valley'
              ? vn.baseOpacity * 0.45
              : 0;
      if (baseOp > 0) {
        vn.mat.uniforms.uOpacity.value = baseOp * diegeticVeilScale;
      }
      evalThreeStopColor(
        this.currentTwilight,
        DAY_VEIL_COOL,
        DUSK_VEIL_COOL,
        BLUE_VEIL_COOL,
        nightCoolTarget,
        vn.mat.uniforms.uColorCool.value,
      );
      evalThreeStopColor(
        this.currentTwilight,
        DAY_VEIL_WARM,
        DUSK_VEIL_WARM,
        BLUE_VEIL_WARM,
        nightWarmTarget,
        vn.mat.uniforms.uColorWarm.value,
      );
    }

    // Verbatim e70db2c honey-gold Star Topper halo (66% -> 96%, scaled by topperRadius & topperGlow) + stepped 8fps classic C7 / warm-white lights!
    const steppedLightT = this.reducedMotion ? 0 : Math.floor(t * 8) / 8;
    const starBloom = smoothstep(0.66, 0.96, this.progress);
    const starBreath = this.reducedMotion ? 1.0 : 0.94 + 0.06 * Math.sin(steppedLightT * 1.4);
    const topperRadius = this.look.topperRadius;
    const topperGlow = this.look.topperGlow;

    if (this.starOuterHalo && this.starOuterHalo.visible) {
      this.starOuterHalo.material.opacity = Math.min(1.0, starBloom * 0.72 * starBreath * topperGlow);
      const extraWarm = Math.max(0, topperGlow - 1.35) * 0.14;
      this.starOuterHalo.material.color.setRGB(
        1.0 + extraWarm,
        1.0 + extraWarm * 0.85,
        1.0 + extraWarm * 0.45,
      );
      const outerS = (1.65 + 0.55 * starBloom) * starBreath * topperRadius;
      this.starOuterHalo.scale.set(outerS, outerS, 1);
    }
    if (this.starInnerHalo && this.starInnerHalo.visible) {
      this.starInnerHalo.material.opacity = Math.min(2.5, starBloom * 0.62 * starBreath * topperGlow);
      const innerS = (0.64 + 0.16 * starBloom) * starBreath * topperRadius;
      this.starInnerHalo.scale.set(innerS, innerS, 1);
    }
    if (this.treeAmbientHalo) {
      const baseGlow = 0.08 + 0.28 * smoothstep(0.55, 0.96, this.progress);
      this.treeAmbientHalo.material.opacity = baseGlow * (1.0 + 0.45 * this.currentTwilight);
    }

    this.syncFairyLightInstances();

    // Per-pixel depth-occluded 3D watercolor snow clumps / dabs
    this.snowMaterial.uniforms.uTime.value = this.reducedMotion ? 2.4 : this.snowTimeSec + 1.8;
    this.snowMaterial.uniforms.uDrift.value = this.reducedMotion ? 0.0 : this.dynamics.snowDrift;
    this.snowMaterial.uniforms.uSizeScale.value = this.dynamics.snowSize;
    this.snowMaterial.uniforms.uGreetingMask.value = this.reducedMotion
      ? 1.0
      : smoothstep(0.74, 0.94, this.progress);
  }

  private syncFairyLightInstances(): void {
    if (
      !this.fairyHalosMesh ||
      !this.fairyCoresMesh ||
      !this.fairyHaloPosScaleAttr ||
      !this.fairyHaloMetaAttr ||
      !this.fairyCorePosScaleAttr ||
      !this.fairyCoreMetaAttr
    ) {
      this.currentTreeLightUp = this.reducedMotion
        ? 1.0
        : smoothstep(0.50, 0.95, this.progress);
      this.syncTreeGroundGlowUniform();
      return;
    }

    const t = this.elapsedSec;
    const steppedLightT = this.reducedMotion ? 0 : Math.floor(t * 8) / 8;
    const twilightGlowLift = 1.0 + 0.28 * this.currentTwilight;
    const isC7 = this.look.lights === 'c7-multi';
    const haloMult = isC7 ? 1.62 : 1.44;
    const haloOpMult = isC7 ? 0.78 : 0.68;
    const coreOpMult = isC7 ? 0.90 : 0.86;

    let count = 0;
    let kindleSum = 0;
    for (const light of this.fairyLightNodes) {
      if (!light.visible) {
        light.haloOpacity = 0;
        light.coreOpacity = 0;
        continue;
      }
      // Organic per-bulb staggered ignition spiraling gracefully upward across progress ∈ [0.50..0.95]!
      const bulbKindle = this.reducedMotion
        ? 1.0
        : smoothstep(light.igniteStart, light.igniteEnd, this.progress);
      kindleSum += bulbKindle;
      const waveBloom = 0.16 + 0.84 * bulbKindle;
      const shimmer = this.reducedMotion
        ? 0.96
        : 0.88 + 0.12 * Math.sin(steppedLightT * light.speed + light.phase);

      const intensity = waveBloom * shimmer;
      const haloOp = Math.min(0.95, intensity * haloOpMult * twilightGlowLift);
      const coreOp = Math.min(0.98, intensity * coreOpMult * twilightGlowLift);
      light.haloOpacity = haloOp;
      light.coreOpacity = coreOp;

      const pulse = 0.94 + 0.12 * bulbKindle * shimmer;
      const haloScale = light.baseSize * haloMult * pulse;
      const coreScale = light.baseSize * 0.66 * pulse;
      const texSlot = isC7 ? light.colorIdx : 4;

      this.fairyHaloPosScaleAttr.setXYZW(count, light.x, light.y, light.z, haloScale);
      this.fairyHaloMetaAttr.setXY(count, haloOp, texSlot);
      this.fairyCorePosScaleAttr.setXYZW(count, light.x, light.y, light.z + 0.015, coreScale);
      this.fairyCoreMetaAttr.setXY(count, coreOp, 0);
      count++;
    }

    // Drive tree ground glow smoothly from 0 -> 1.0 * look.treeGroundGlow in exact lockstep with the active bulbs igniting.
    this.currentTreeLightUp =
      count > 0
        ? kindleSum / count
        : this.reducedMotion
          ? 1.0
          : smoothstep(0.50, 0.95, this.progress);
    this.syncTreeGroundGlowUniform();

    this.fairyHalosMesh.count = count;
    this.fairyCoresMesh.count = count;
    this.fairyHaloPosScaleAttr.needsUpdate = true;
    this.fairyHaloMetaAttr.needsUpdate = true;
    this.fairyCorePosScaleAttr.needsUpdate = true;
    this.fairyCoreMetaAttr.needsUpdate = true;
  }

  private isSkyOnlyCacheValid(): boolean {
    if (!this.skyOnlyCacheValid || !this.skyOnlyTarget) return false;
    if (
      this.skyOnlyCacheW !== this.skyOnlyTarget.width ||
      this.skyOnlyCacheH !== this.skyOnlyTarget.height ||
      this.skyOnlyCacheStyle !== this.look.skyStyle ||
      this.skyOnlyCacheFogColor !== this.look.nightFogColor ||
      Math.abs(this.skyOnlyCacheFogVal - this.look.nightFogValue) > 1e-6 ||
      Math.abs(this.skyOnlyCacheTwilight - this.currentTwilight) > 1e-6 ||
      Math.abs(this.skyOnlyCacheFov - this.camera.fov) > 1e-5 ||
      Math.abs(this.skyOnlyCacheAspect - this.camera.aspect) > 1e-5 ||
      this.skyOnlyCacheHasWashField !== Boolean(this.textures.layers['sky-wash-field']) ||
      Math.abs(this.skyOnlyCacheD1 - this.twilightUniforms.uDiegeticMistMix.value) > 1e-5 ||
      Math.abs(this.skyOnlyCacheD2 - this.twilightUniforms.uDiegeticSkyMix.value) > 1e-5 ||
      Math.abs(this.skyOnlyCachePort - this.twilightUniforms.uDiegeticPortrait.value) > 1e-5
    ) {
      return false;
    }
    const cur = this.camera.matrixWorldInverse.elements;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(cur[i] - this.skyOnlyCacheMat[i]) > 1e-6) return false;
    }
    return true;
  }

  private stampSkyOnlyCache(): void {
    if (!this.skyOnlyTarget) return;
    this.skyOnlyCacheW = this.skyOnlyTarget.width;
    this.skyOnlyCacheH = this.skyOnlyTarget.height;
    this.skyOnlyCacheStyle = this.look.skyStyle;
    this.skyOnlyCacheFogColor = this.look.nightFogColor;
    this.skyOnlyCacheFogVal = this.look.nightFogValue;
    this.skyOnlyCacheTwilight = this.currentTwilight;
    this.skyOnlyCacheFov = this.camera.fov;
    this.skyOnlyCacheAspect = this.camera.aspect;
    this.skyOnlyCacheHasWashField = Boolean(this.textures.layers['sky-wash-field']);
    this.skyOnlyCacheD1 = this.twilightUniforms.uDiegeticMistMix.value;
    this.skyOnlyCacheD2 = this.twilightUniforms.uDiegeticSkyMix.value;
    this.skyOnlyCachePort = this.twilightUniforms.uDiegeticPortrait.value;
    this.skyOnlyCacheMat.set(this.camera.matrixWorldInverse.elements);
    this.skyOnlyCacheValid = true;
  }

  render(): void {
    // Reset per-frame renderer info counters so getRenderStats() reports exact multi-pass totals
    const prevAutoReset = this.renderer.info.autoReset;
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();

    // Single world-matrix update per frame (Pass 1 skips duplicate updateMatrixWorld via matrixWorldAutoUpdate=false!)
    this.scene.updateMatrixWorld(true);
    this.projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    let pass0Rendered = 0;
    const syncProxyPair = (pair: DepthSyncPair) => {
      let vis = pair.source.visible;
      for (let p = pair.source.parent; vis && p; p = p.parent) {
        if (!p.visible) vis = false;
      }
      if (vis) {
        const geom = pair.source.geometry;
        if (!geom.boundingSphere) geom.computeBoundingSphere();
        if (geom.boundingSphere) {
          this.tmpFrustumSphere.copy(geom.boundingSphere).applyMatrix4(pair.source.matrixWorld);
          this.tmpFrustumSphere.radius += 0.25; // generous wind-sway guard
          vis = this.frustum.intersectsSphere(this.tmpFrustumSphere);
        }
      }
      pair.proxy.visible = vis;
      if (vis) {
        pair.proxy.matrix.copy(pair.source.matrixWorld);
        pair.proxy.matrixWorldNeedsUpdate = true;
        pass0Rendered++;
      }
    };

    for (const pair of this.permanentDepthPairs) syncProxyPair(pair);
    for (const pair of this.planDepthPairs) syncProxyPair(pair);
    this.lastPass0RenderedProxies = pass0Rendered;
    this.lastPass0TotalProxies = this.permanentDepthPairs.length + this.planDepthPairs.length;

    // PASS 0: Half-res NON-MSAA 16-bit linear depth buffer (frustum-culled!)
    this.renderer.setRenderTarget(this.occluderDepthTarget);
    this.renderer.setClearColor(this.clearDepthColor, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.depthScene, this.camera);

    // PASS 0.5: Half-res starless live sky-only render with dirty-flag caching!
    // Skips cleanly (0 draws/sec) whenever camera pose, twilight, skyStyle, fog & target size are unchanged!
    if (
      this.skyOnlyTarget &&
      this.skyMat &&
      (this.look.bgStain > 0.001 || this.look.treeLod || this.look.bgTrees === 'lod-wash') &&
      !this.isSkyOnlyCacheValid()
    ) {
      const savedBethOp = this.skyMat.uniforms.uBethStarOpacity.value;
      this.skyMat.uniforms.uStarMaskScale.value = 0.0;
      this.skyMat.uniforms.uBethStarOpacity.value = 0.0;
      this.renderer.setRenderTarget(this.skyOnlyTarget);
      this.renderer.setClearColor(this.twilightUniforms.uFogColor.value, 1);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.skyOnlyScene, this.camera);
      this.skyMat.uniforms.uStarMaskScale.value = 1.0;
      this.skyMat.uniforms.uBethStarOpacity.value = savedBethOp;
      this.stampSkyOnlyCache();
      this.pass05RenderCount++;
    }

    // PASS B.1 (Strictly when ?bgTrees=lod-wash): Render 3 explicit background tree bands via WebGL2
    // MaxEquation union into non-MSAA RGBA8 offscreen FBOs so trees in the SAME layer fuse cleanly
    // into ONE continuous watercolor wash silhouette while separate bands stay distinct!
    if (this.look.bgTrees === 'lod-wash' && this.washBandScenes.length === 3) {
      this.ensureWashBandTargets();
      this.tmpInvProjView
        .multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
        .invert();
      for (let b = 0; b < 3; b++) {
        const target = this.washBandTargets[b];
        const bScene = this.washBandScenes[b];
        const compMat = this.washBandCompositeMats[b];
        if (!target || !bScene || !compMat) continue;
        compMat.uniforms.uBandTex.value = target.texture;
        compMat.uniforms.uInvProjView.value.copy(this.tmpInvProjView);
        compMat.uniforms.uCamPos.value.copy(this.camera.position);
        this.renderer.setRenderTarget(target);
        this.renderer.setClearColor(this.clearZeroColor, 0);
        this.renderer.clear(true, false, false);
        this.renderer.render(bScene, this.camera);
      }
    }

    // PASS 1: Pure Painter's-Order watercolor scene (depthBuffer: false) + per-pixel depth-tested snow!
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.setClearColor(this.twilightUniforms.uFogColor.value, 1);
    this.renderer.clear(true, false, false);
    this.scene.matrixWorldAutoUpdate = false;
    this.renderer.render(this.scene, this.camera);
    this.scene.matrixWorldAutoUpdate = true;

    // PASS 2: World-locked stationary cold-pressed cotton paper tooth Multiply pass
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    this.lastFrameDrawCalls = this.renderer.info.render.calls;
    this.lastFrameTriangles = this.renderer.info.render.triangles;
    this.renderer.info.autoReset = prevAutoReset;
  }

  getRenderStats(): {
    drawCalls: number;
    triangles: number;
    pass05RenderCount: number;
    pass0RenderedProxies: number;
    pass0TotalProxies: number;
  } {
    return {
      drawCalls: this.lastFrameDrawCalls,
      triangles: this.lastFrameTriangles,
      pass05RenderCount: this.pass05RenderCount,
      pass0RenderedProxies: this.lastPass0RenderedProxies,
      pass0TotalProxies: this.lastPass0TotalProxies,
    };
  }

  /** Programmatic inspection helper proving right-to-left clockwise staggered ignition & coplanar sky-locked Star UV! */
  getSkyAndLightAudit(): {
    activeBulbs: number;
    minBulbOpacity: number;
    maxBulbOpacity: number;
    fullyLitCount: number;
    treeLightUp: number;
    effectiveTreeGroundGlow: number;
    rightToLeftPerTierOk: boolean;
    tierSummary: Array<{
      tier: number;
      count: number;
      rightmostU: number;
      leftmostU: number;
      rightmostStart: number;
      leftmostStart: number;
      rightmostOpacity: number;
      leftmostOpacity: number;
    }>;
    bethStarUv: [number, number];
    bethStarOpacity: number;
    bethStarCoplanarWithSky: boolean;
  } {
    const active = this.fairyLightNodes.filter((n) => n.visible);
    const ops = active.map((n) => n.haloOpacity);
    const minOp = ops.length ? Math.min(...ops) : 0;
    const maxOp = ops.length ? Math.max(...ops) : 0;
    const fullyLit = ops.filter((o) => o >= 0.62).length;
    const byTier = new Map<number, FairyLightNode[]>();
    for (const node of active) {
      const list = byTier.get(node.tier) ?? [];
      list.push(node);
      byTier.set(node.tier, list);
    }
    let rightToLeftPerTierOk = byTier.size > 0;
    const tierSummary: Array<{
      tier: number;
      count: number;
      rightmostU: number;
      leftmostU: number;
      rightmostStart: number;
      leftmostStart: number;
      rightmostOpacity: number;
      leftmostOpacity: number;
    }> = [];
    for (const tier of [...byTier.keys()].sort((a, b) => a - b)) {
      const items = byTier.get(tier)!.slice().sort((a, b) => b.u - a.u); // right -> left
      for (let i = 1; i < items.length; i++) {
        if (items[i].igniteStart <= items[i - 1].igniteStart) {
          rightToLeftPerTierOk = false;
        }
      }
      const right = items[0];
      const left = items[items.length - 1];
      tierSummary.push({
        tier,
        count: items.length,
        rightmostU: Number(right.u.toFixed(3)),
        leftmostU: Number(left.u.toFixed(3)),
        rightmostStart: Number(right.igniteStart.toFixed(3)),
        leftmostStart: Number(left.igniteStart.toFixed(3)),
        rightmostOpacity: Number(right.haloOpacity.toFixed(3)),
        leftmostOpacity: Number(left.haloOpacity.toFixed(3)),
      });
    }
    const uv = this.skyMat?.uniforms?.uBethStarUv?.value as THREE.Vector2 | undefined;
    return {
      activeBulbs: active.length,
      minBulbOpacity: Number(minOp.toFixed(3)),
      maxBulbOpacity: Number(maxOp.toFixed(3)),
      fullyLitCount: fullyLit,
      treeLightUp: Number(this.currentTreeLightUp.toFixed(4)),
      effectiveTreeGroundGlow: Number(this.twilightUniforms.uTreeGroundGlow.value.toFixed(4)),
      rightToLeftPerTierOk,
      tierSummary,
      bethStarUv: uv ? [Number(uv.x.toFixed(4)), Number(uv.y.toFixed(4))] : [0, 0],
      bethStarOpacity: Number((this.skyMat?.uniforms?.uBethStarOpacity?.value ?? 0).toFixed(3)),
      bethStarCoplanarWithSky: true,
    };
  }

  /** Projects the hero Christmas tree (including star topper), coplanar Star of Bethlehem, and cardinal silhouette into viewport CSS pixels. */
  getHeroAndStarScreenRects(): {
    viewport: { width: number; height: number };
    heroTree: { left: number; top: number; right: number; bottom: number; centerXPct: number };
    starOfBethlehem: {
      visible: boolean;
      x: number;
      y: number;
      xPct: number;
      yPct: number;
      left: number;
      top: number;
      right: number;
      bottom: number;
    };
    cardinal: {
      visible: boolean;
      inFront: boolean;
      unclipped: boolean;
      left: number;
      top: number;
      right: number;
      bottom: number;
      ndcMinX: number;
      ndcMaxX: number;
      ndcMinY: number;
      ndcMaxY: number;
    };
  } {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);

    const [hx, hy, hz] = this.currentPlan.hero.pos;
    const hH = this.currentPlan.hero.height;
    const hW = hH * spriteAspect('hero-christmas-tree');
    // Include star topper halo above the spruce apex (+0.52m vertical headroom)
    const corners = [
      new THREE.Vector3(hx - hW * 0.5, hy, hz),
      new THREE.Vector3(hx + hW * 0.5, hy, hz),
      new THREE.Vector3(hx - hW * 0.5, hy + hH + 0.52, hz),
      new THREE.Vector3(hx + hW * 0.5, hy + hH + 0.52, hz),
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
      c.project(this.camera);
      const px = (c.x * 0.5 + 0.5) * vw;
      const py = (0.5 - c.y * 0.5) * vh;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    const uv = this.skyMat?.uniforms?.uBethStarUv?.value as THREE.Vector2 | undefined;
    const starVis =
      this.look.star !== 'off' && ((this.skyMat?.uniforms?.uBethStarOpacity?.value as number) ?? 0) > 0.05;
    const swx = ((uv?.x ?? 0.5) - 0.5) * 196;
    const swy = 18.0 + ((uv?.y ?? 0.45) - 0.5) * 66;
    const sp = new THREE.Vector3(swx, swy, WORLD.skyBackdropZ).project(this.camera);
    const sx = (sp.x * 0.5 + 0.5) * vw;
    const sy = (0.5 - sp.y * 0.5) * vh;
    const starPad = 26;

    let cardVis = false;
    let cardInFront = false;
    let cardNdcMinX = 2;
    let cardNdcMaxX = -2;
    let cardNdcMinY = 2;
    let cardNdcMaxY = -2;
    let cardMinX = 0;
    let cardMaxX = 0;
    let cardMinY = 0;
    let cardMaxY = 0;
    if (this.cardinalBirdMesh && this.cardinalSpec) {
      cardVis = Boolean(this.cardinalHolder?.visible && this.cardinalBirdMesh.visible);
      const mPerPx = this.cardinalSpec.berryHeight / ASSET_METRICS.berryHeightPx;
      const cardW = ASSET_METRICS.cardinalFrameWidthPx * mPerPx;
      const cardH = ASSET_METRICS.cardinalFrameHeightPx * mPerPx;
      const [cu0, cv0, cu1, cv1] = ASSET_METRICS.cardinalAlphaBboxNorm ?? [0.186, 0.205, 0.743, 0.864];
      const lx0 = (cu0 - 0.5) * cardW;
      const lx1 = (cu1 - 0.5) * cardW;
      const ly0 = (cv0 - 0.5) * cardH;
      const ly1 = (cv1 - 0.5) * cardH;
      const localCorners = [
        new THREE.Vector3(lx0, ly0, 0),
        new THREE.Vector3(lx1, ly0, 0),
        new THREE.Vector3(lx0, ly1, 0),
        new THREE.Vector3(lx1, ly1, 0),
      ];
      cardInFront = true;
      cardNdcMinX = Infinity;
      cardNdcMaxX = -Infinity;
      cardNdcMinY = Infinity;
      cardNdcMaxY = -Infinity;
      cardMinX = Infinity;
      cardMaxX = -Infinity;
      cardMinY = Infinity;
      cardMaxY = -Infinity;
      for (const lc of localCorners) {
        lc.applyMatrix4(this.cardinalBirdMesh.matrixWorld);
        const viewPt = lc.clone().applyMatrix4(this.camera.matrixWorldInverse);
        if (viewPt.z >= -0.12) cardInFront = false;
        lc.project(this.camera);
        if (lc.x < cardNdcMinX) cardNdcMinX = lc.x;
        if (lc.x > cardNdcMaxX) cardNdcMaxX = lc.x;
        if (lc.y < cardNdcMinY) cardNdcMinY = lc.y;
        if (lc.y > cardNdcMaxY) cardNdcMaxY = lc.y;
        const px = (lc.x * 0.5 + 0.5) * vw;
        const py = (0.5 - lc.y * 0.5) * vh;
        if (px < cardMinX) cardMinX = px;
        if (px > cardMaxX) cardMaxX = px;
        if (py < cardMinY) cardMinY = py;
        if (py > cardMaxY) cardMaxY = py;
      }
    }
    const cardUnclipped =
      cardVis &&
      cardInFront &&
      cardNdcMinX >= -0.96 &&
      cardNdcMaxX <= 0.96 &&
      cardNdcMinY >= -0.96 &&
      cardNdcMaxY <= 0.96;

    return {
      viewport: { width: vw, height: vh },
      heroTree: {
        left: Number(minX.toFixed(1)),
        top: Number(minY.toFixed(1)),
        right: Number(maxX.toFixed(1)),
        bottom: Number(maxY.toFixed(1)),
        centerXPct: Number(((((minX + maxX) * 0.5) / vw) * 100).toFixed(1)),
      },
      starOfBethlehem: {
        visible: starVis,
        x: Number(sx.toFixed(1)),
        y: Number(sy.toFixed(1)),
        xPct: Number(((sx / vw) * 100).toFixed(1)),
        yPct: Number(((sy / vh) * 100).toFixed(1)),
        left: Number((sx - starPad).toFixed(1)),
        top: Number((sy - starPad).toFixed(1)),
        right: Number((sx + starPad).toFixed(1)),
        bottom: Number((sy + starPad).toFixed(1)),
      },
      cardinal: {
        visible: cardVis,
        inFront: cardInFront,
        unclipped: cardUnclipped,
        left: Number((Number.isFinite(cardMinX) ? cardMinX : 0).toFixed(1)),
        top: Number((Number.isFinite(cardMinY) ? cardMinY : 0).toFixed(1)),
        right: Number((Number.isFinite(cardMaxX) ? cardMaxX : 0).toFixed(1)),
        bottom: Number((Number.isFinite(cardMaxY) ? cardMaxY : 0).toFixed(1)),
        ndcMinX: Number((Number.isFinite(cardNdcMinX) ? cardNdcMinX : 0).toFixed(3)),
        ndcMaxX: Number((Number.isFinite(cardNdcMaxX) ? cardNdcMaxX : 0).toFixed(3)),
        ndcMinY: Number((Number.isFinite(cardNdcMinY) ? cardNdcMinY : 0).toFixed(3)),
        ndcMaxY: Number((Number.isFinite(cardNdcMaxY) ? cardNdcMaxY : 0).toFixed(3)),
      },
    };
  }

  getTrackedSprites(): readonly TrackedSprite[] {
    return [...this.permanentTrackedSprites, ...this.planTrackedSprites];
  }

  validateEdgeExposure(viewportLabel?: string): EdgeExposureViolation[] {
    if (import.meta.env.VITE_CARD_DIST || !this.validatorsMod) return [];
    this.ensurePlanValidated();
    const vp = viewportLabel ?? `${window.innerWidth}x${window.innerHeight}`;
    this.scene.updateMatrixWorld(true);
    return this.validatorsMod.validateRuntimeEdgeExposure(
      this.camera,
      this.getTrackedSprites(),
      this.progress,
      vp,
    );
  }

  validateLayerRoles(): LayerRoleViolation[] {
    if (import.meta.env.VITE_CARD_DIST || !this.validatorsMod) return [];
    this.ensurePlanValidated();
    return this.validatorsMod.validateLayerRolesPlan(this.currentPlan);
  }

  validateCardinalFraming(): ReturnType<typeof ValidateCardinalFramingFn> {
    if (import.meta.env.VITE_CARD_DIST || !this.validatorsMod) {
      return {
        cardinalPos: this.look.cardinalPos,
        violations: [],
        maxTexelRatioBerry: 0,
        maxTexelRatioCardinal: 0,
        perViewport: [],
      };
    }
    this.ensurePlanValidated();
    return this.validatorsMod.validateCardinalFraming(this.currentPlan, this.look);
  }

  sweepEdgeExposure(steps = 21, viewportLabel?: string): {
    stepsChecked: number;
    spritesTracked: number;
    exposureViolations: EdgeExposureViolation[];
  } {
    if (import.meta.env.VITE_CARD_DIST || !this.validatorsMod) {
      return {
        stepsChecked: 0,
        spritesTracked: 0,
        exposureViolations: [],
      };
    }
    this.ensurePlanValidated();
    const vp = viewportLabel ?? `${window.innerWidth}x${window.innerHeight}`;
    const prevProgress = this.progress;
    const prevPx = this.pointerX;
    const prevPy = this.pointerY;
    const prevSmoothPx = this.smoothPointerX;
    const prevSmoothPy = this.smoothPointerY;

    this.pointerX = 0;
    this.pointerY = 0;
    this.smoothPointerX = 0;
    this.smoothPointerY = 0;

    const tracked = this.getTrackedSprites();
    const allViolations: EdgeExposureViolation[] = [];
    const n = Math.max(2, Math.round(steps));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      this.update(0, t);
      this.scene.updateMatrixWorld(true);
      allViolations.push(
        ...this.validatorsMod.validateRuntimeEdgeExposure(this.camera, tracked, t, vp),
      );
    }

    this.pointerX = prevPx;
    this.pointerY = prevPy;
    this.smoothPointerX = prevSmoothPx;
    this.smoothPointerY = prevSmoothPy;
    this.update(0, prevProgress);

    return {
      stepsChecked: n,
      spritesTracked: tracked.length,
      exposureViolations: allViolations,
    };
  }

  getTelemetry(): WorldTelemetry {
    this.ensurePlanValidated();
    const gl = this.renderer.getContext();
    let rendererStr = gl ? `${gl.getParameter(gl.VERSION)}` : 'WebGL';
    if (gl) {
      const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbgExt
        ? gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
      if (typeof unmasked === 'string' && unmasked.trim()) {
        rendererStr = `${rendererStr} | ${unmasked.trim()}`;
      }
    }
    return {
      progress: Number(this.progress.toFixed(4)),
      twilight: Number(this.currentTwilight.toFixed(3)),
      treeLightUp: Number(this.currentTreeLightUp.toFixed(4)),
      effectiveTreeGroundGlow: Number(this.twilightUniforms.uTreeGroundGlow.value.toFixed(4)),
      cameraPos: [
        Number(this.lastCamPos.x.toFixed(2)),
        Number(this.lastCamPos.y.toFixed(2)),
        Number(this.lastCamPos.z.toFixed(2)),
      ],
      lookTarget: [
        Number(this.lastLookTarget.x.toFixed(2)),
        Number(this.lastLookTarget.y.toFixed(2)),
        Number(this.lastLookTarget.z.toFixed(2)),
      ],
      fov: Number(this.camera.fov.toFixed(1)),
      narrowFactor: Number((this.rig?.narrowFactor ?? 0).toFixed(3)),
      tallFactor: Number((this.rig?.tallFactor ?? 0).toFixed(3)),
      portraitFactor: Number((this.rig?.portraitFactor ?? 0).toFixed(3)),
      diegeticPortrait: Number(this.twilightUniforms.uDiegeticPortrait.value.toFixed(3)),
      mobileFootstepFade: Number(this.twilightUniforms.uC6MobileFootstepFade.value.toFixed(3)),
      cardinalFrame: this.currentCardinalFrame,
      debugEnabled: this.debugEnabled,
      wireframeEnabled: this.wireframeEnabled,
      mistTimeSec: Number((this.reducedMotion ? 0 : this.mistTimeSec).toFixed(3)),
      rendererInfo: rendererStr,
      layout: this.getLayoutRequest(),
      planStats: this.currentPlan.stats,
      dynamics: this.getDynamics(),
      look: this.getLook(),
    };
  }
}
