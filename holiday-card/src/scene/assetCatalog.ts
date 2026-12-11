import metricsRaw from '../assets/layers/metrics.json';
import type {
  LayerRole,
  SpriteEdgeConstraints,
  TexelTier,
  WoodlandMetrics,
} from './runtimeCatalog';

export * from './runtimeCatalog';

export const ASSET_METRICS: WoodlandMetrics = metricsRaw as unknown as WoodlandMetrics;

export function hasSprite(key: string): boolean {
  return key in ASSET_METRICS.sizes;
}

export function getAssetLayerRole(key: string): LayerRole {
  return ASSET_METRICS.layerRole?.[key] ?? 'opaque-tree';
}

export function getAssetTexelTier(key: string): TexelTier {
  return ASSET_METRICS.texelTier?.[key] ?? 'C';
}

/**
 * Returns horizontal opaque UV span [u0, u1] of the bottom 16% ground-contact zone of a sprite
 * (accounting for horizontal mirror flipX) so trail-spline clearance uses the true trunk/mound base.
 */
export function getSpriteBaseU(key: string, flipX = false): readonly [number, number] {
  const raw = ASSET_METRICS.baseUNorm?.[key];
  const u0 = raw && raw.length === 2 ? raw[0] : 0.08;
  const u1 = raw && raw.length === 2 ? raw[1] : 0.92;
  return flipX ? [1 - u1, 1 - u0] : [u0, u1];
}

export function getSpriteBaseWorldSpanX(
  x: number,
  width: number,
  key: string,
  flipX = false,
): readonly [number, number] {
  const [u0, u1] = getSpriteBaseU(key, flipX);
  return [x + (u0 - 0.5) * width, x + (u1 - 0.5) * width];
}

const DEFAULT_CONSTRAINTS: SpriteEdgeConstraints = {
  top: 'free',
  right: 'free',
  bottom: 'free',
  left: 'free',
};

export function getEffectiveEdgeConstraints(key: string, flipX: boolean): SpriteEdgeConstraints {
  const raw = ASSET_METRICS.edgeConstraints?.[key] ?? DEFAULT_CONSTRAINTS;
  if (!flipX) return raw;
  return {
    top: raw.top,
    bottom: raw.bottom,
    left: raw.right,
    right: raw.left,
  };
}
