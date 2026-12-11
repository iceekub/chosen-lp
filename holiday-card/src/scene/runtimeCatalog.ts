import * as THREE from 'three';
import runtimeMetricsRaw from './runtimeMetrics.json';

export interface FairyLightDef {
  u: number;
  v: number;
  size: number;
  wave: number;
  colorIdx?: number;
}

export interface TreeOrnamentDef {
  id: string;
  slug: string;
  kind: string;
  hasString: boolean;
  placement: string;
  bbox: { x: number; y: number; w: number; h: number };
  anchorCanvas: { x: number; y: number };
  anchorLocal: { x: number; y: number };
  atlasUv: readonly number[];
}

export type EdgePolicy = 'free' | 'ground' | 'cover-or-screen';

export type LayerRole =
  | 'bg-mist'
  | 'opaque-tree'
  | 'groundcover'
  | 'canopy'
  | 'hero'
  | 'backdrop';

export type TexelTier = 'A' | 'B' | 'C';

export interface SpriteEdgeConstraints {
  top: EdgePolicy;
  right: EdgePolicy;
  bottom: EdgePolicy;
  left: EdgePolicy;
}

export interface AssetCatalogEntry {
  nativeWidth: number;
  nativeHeight: number;
  aspect: number;
  layerRole: LayerRole;
  texelTier: TexelTier;
  edgeConstraints?: SpriteEdgeConstraints;
  alphaBboxNorm?: readonly [number, number, number, number];
  baseUNorm?: readonly [number, number];
  trunkContactU?: readonly [number, number];
}

export interface RuntimeWoodlandMetrics {
  starUv: { u: number; v: number };
  treeTrunkU: number;
  treeTrimmedWidthPx: number;
  treeTrimmedHeightPx: number;
  fairyLights: FairyLightDef[];
  fairyLightsFull?: FairyLightDef[];
  treeOrnaments: TreeOrnamentDef[];
  treeHullKinds?: Record<string, 'conifer' | 'deciduous'>;
  aspect: Record<string, number>;
  alphaBboxNorm: Record<string, readonly number[]>;
  baseUNorm: Record<string, readonly number[]>;
  trunkContactU?: Record<string, readonly number[]>;
  berryWidthPx: number;
  berryHeightPx: number;
  cardinalFrameWidthPx: number;
  cardinalFrameHeightPx: number;
  cardinalOffsetXInBerryPx: number;
  cardinalOffsetYInBerryPx: number;
  cardinalAlphaBboxNorm: readonly [number, number, number, number];
  berryRootU: number;
  berryRootVThree: number;
  berryPerchU: number;
  berryPerchVThree: number;
  sizes: Record<string, readonly number[]>;
}

export interface WoodlandMetrics extends RuntimeWoodlandMetrics {
  ornamentsExcluded: number;
  nativeWidth: Record<string, number>;
  nativeHeight: Record<string, number>;
  edgeConstraints: Record<string, SpriteEdgeConstraints>;
  layerRole: Record<string, LayerRole>;
  texelTier: Record<string, TexelTier>;
  catalog: Record<string, AssetCatalogEntry>;
}

export const RUNTIME_METRICS: RuntimeWoodlandMetrics =
  runtimeMetricsRaw as unknown as RuntimeWoodlandMetrics;

/**
 * Shared World Metric Constants (1 unit = 1 meter, continuous watercolor snowfield at y = 0).
 */
export const WORLD = {
  fogColor: 0xedf1ee,
  fogDensity: 0.0110,
  treePos: new THREE.Vector3(1.65, 0, -23.0),
  treeHeight: 4.95,
  clearingCenterX: 1.25,
  clearingCenterZ: -22.8,
  clearingRadius: 7.4,
  forestHorizonZ: -38.8,
  skyBackdropZ: -63.0,
} as const;

/**
 * Strict Two-Tier Pure Painter's-Order Z-Mapping (shared across Manual & Procedural):
 *  - bg-mist tier (z <= -24.5m): strictly inside [5.0 .. 22.0], HARD CEILING <= 24.9
 *    (with Mist-2 animated watercolor white mist veils at 14.6, 23.4 & 23.8 — strictly < 25.0!)
 *  - opaque tier (portal, band0..2, hero, cardinalCluster, z >= -24.0m): strictly >= 25.0
 */
export const BG_MIST_Z_CEILING = -24.5;
export const BG_MIST_RENDER_ORDER_CEILING = 24.9;
export const OPAQUE_RENDER_ORDER_FLOOR = 25.0;
export const SNOW_POINTS_ORDER = 510;
export const DEBUG_OVERLAY_ORDER = 520;

export function bgMistZToRenderOrder(z: number, tieBreak = 0): number {
  const clampedZ = Math.min(z, BG_MIST_Z_CEILING);
  const base = 5.0 + THREE.MathUtils.clamp((clampedZ + 33.5) / 9.0, 0, 1) * 17.0;
  return Number(Math.min(BG_MIST_RENDER_ORDER_CEILING - 1.5, base + tieBreak).toFixed(3));
}

export function worldZToRenderOrder(z: number, tieBreak = 0): number {
  const base = OPAQUE_RENDER_ORDER_FLOOR + THREE.MathUtils.clamp((z + 24.0) / 30.5, 0, 1) * 100.0;
  return Number(Math.max(OPAQUE_RENDER_ORDER_FLOOR, base + tieBreak).toFixed(3));
}

export function spriteAspect(key: string): number {
  const asp = RUNTIME_METRICS.aspect?.[key];
  if (typeof asp === 'number' && asp > 0) return asp;
  const sz = RUNTIME_METRICS.sizes[key];
  if (!sz || sz[1] <= 0) return 0.7;
  return sz[0] / sz[1];
}

export function getAssetNativeSize(key: string): readonly [number, number] {
  const sz = RUNTIME_METRICS.sizes[key];
  if (!sz || sz.length < 2) return [0, 0];
  return [sz[0], sz[1]];
}

export function getAlphaBboxNorm(key: string): readonly [number, number, number, number] {
  const norm = RUNTIME_METRICS.alphaBboxNorm?.[key];
  if (norm && norm.length === 4) {
    return [norm[0], norm[1], norm[2], norm[3]];
  }
  return [0, 0, 1, 1];
}

/**
 * Tight bottom-3.5% (alpha >= 96) trunk ground-contact UV span [u0, u1], isolating slender saplings
 * and off-center trunks (e.g. birch-lean-pair-snowbase at u ≈ 0.19) for watercolor cast shadows & root skirts.
 */
export function getTrunkContactU(key: string, flipX = false): readonly [number, number] {
  const raw = RUNTIME_METRICS.trunkContactU?.[key] ?? RUNTIME_METRICS.baseUNorm?.[key];
  const u0 = raw && raw.length === 2 ? raw[0] : 0.35;
  const u1 = raw && raw.length === 2 ? raw[1] : 0.65;
  return flipX ? [1 - u1, 1 - u0] : [u0, u1];
}

/** 6 native feathered RGBA watercolor snowdrift & trunk-collar sprites. */
export const SNOWDRIFT_KEYS = new Set([
  'snowdrift-pine-needles',
  'snowdrift-trunk-saddle',
  'log-fallen-birch-snow',
  'snowdrift-windswept-sedge',
  'snowdrift-mossy-roots',
  'snowdrift-stones-twigs',
]);

export function isSnowdriftKey(key: string): boolean {
  return SNOWDRIFT_KEYS.has(key);
}
