import * as THREE from 'three';
import {
  ASSET_METRICS,
  BG_MIST_RENDER_ORDER_CEILING,
  BG_MIST_Z_CEILING,
  OPAQUE_RENDER_ORDER_FLOOR,
  WORLD,
  getAlphaBboxNorm,
  getAssetNativeSize,
  getEffectiveEdgeConstraints,
  getSpriteBaseWorldSpanX,
  getTrunkContactU,
  spriteAspect,
} from './assetCatalog';
import {
  AUDIT_VIEWPORTS,
  buildTrajectoryCameras,
  computeCameraYawDeg,
  sampleTrailAtZ,
  solveCameraRig,
  solveCardinalStartTransform,
  solveCardinalTransform,
  solveSpriteTransform,
  type AuditViewport,
  type CardinalPlacementLook,
  type SolvedCameraRig,
  type TrajectoryKeyframe,
} from './framing';
export { sampleTrailAtZ } from './framing';
import type {
  CardinalVisibilityViolation,
  EdgeExposureViolation,
  EdgeSide,
  GhostFadeViolation,
  LayerRoleViolation,
  ScenePlan,
  SpriteInstanceSpec,
  TrailIntersectionViolation,
  WorldAnchorViolation,
} from './layout/types';

export interface ViewportTrajectorySet {
  readonly viewport: AuditViewport;
  readonly rig: SolvedCameraRig;
  readonly keyframes: readonly TrajectoryKeyframe[];
}

export interface TrackedSprite {
  id: string;
  key: string;
  band: string;
  mesh: THREE.Mesh;
  width: number;
  height: number;
  flipX: boolean;
}

export interface ProjectedBox {
  inFront: boolean;
  viewZ: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface NdcRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface PlanSpriteBox {
  id: string;
  key: string;
  band: string;
  x: number;
  yCenter: number;
  z: number;
  width: number;
  height: number;
  flipX: boolean;
  rotY: number;
  renderOrder: number;
  matrixWorld: THREE.Matrix4;
}

const BORDER_FLUSH_EPS = 0.032;
const OCCLUDER_MARGIN_NDC = 0.012;
const _projTmp = new THREE.Vector3();
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();

function clipSegmentToNearPlane(
  a: THREE.Vector3,
  b: THREE.Vector3,
  nearZ: number,
): [THREE.Vector3, THREE.Vector3] | null {
  const aIn = a.z <= nearZ;
  const bIn = b.z <= nearZ;
  if (!aIn && !bIn) return null;
  if (aIn && bIn) return [a.clone(), b.clone()];
  const t = (nearZ - a.z) / (b.z - a.z);
  const hit = new THREE.Vector3().lerpVectors(a, b, t);
  return aIn ? [a.clone(), hit] : [hit, b.clone()];
}

function clipPolygonToNearPlane(poly: THREE.Vector3[], nearZ: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const currIn = curr.z <= nearZ;
    const prevIn = prev.z <= nearZ;
    if (currIn !== prevIn) {
      const t = (nearZ - prev.z) / (curr.z - prev.z);
      out.push(new THREE.Vector3().lerpVectors(prev, curr, t));
    }
    if (currIn) {
      out.push(curr.clone());
    }
  }
  return out;
}

function projectViewToNdc(v: THREE.Vector3, proj: THREE.Matrix4): [number, number] {
  const p = v.clone().applyMatrix4(proj);
  return [p.x, p.y];
}

function clipSegmentToUnitBox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): [number, number, number, number] | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, x0 + 1],
    [dx, 1 - x0],
    [-dy, y0 + 1],
    [dy, 1 - y0],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [x0 + t0 * dx, y0 + t0 * dy, x0 + t1 * dx, y0 + t1 * dy];
}

function isFlushWithViewportEdge(side: EdgeSide, x: number, y: number): boolean {
  switch (side) {
    case 'left':
      return x <= -1 + BORDER_FLUSH_EPS;
    case 'right':
      return x >= 1 - BORDER_FLUSH_EPS;
    case 'top':
      return y >= 1 - BORDER_FLUSH_EPS;
    case 'bottom':
      return y <= -1 + BORDER_FLUSH_EPS;
  }
}

export function projectSpriteBox(
  kf: TrajectoryKeyframe,
  x: number,
  yCenter: number,
  z: number,
  width: number,
  height: number,
): ProjectedBox {
  _projTmp.set(x, yCenter, z).applyMatrix4(kf.cam.matrixWorldInverse);
  const viewZ = -_projTmp.z;
  if (viewZ < 0.35) {
    return { inFront: false, viewZ, minX: 99, maxX: 99, minY: 99, maxY: 99 };
  }

  const hw = width * 0.5;
  const hh = height * 0.5;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const corners: Array<[number, number]> = [
    [x - hw, yCenter - hh],
    [x + hw, yCenter - hh],
    [x - hw, yCenter + hh],
    [x + hw, yCenter + hh],
  ];
  for (const [cx, cy] of corners) {
    _projTmp.set(cx, cy, z).project(kf.cam);
    if (_projTmp.x < minX) minX = _projTmp.x;
    if (_projTmp.x > maxX) maxX = _projTmp.x;
    if (_projTmp.y < minY) minY = _projTmp.y;
    if (_projTmp.y > maxY) maxY = _projTmp.y;
  }
  return { inFront: true, viewZ, minX, maxX, minY, maxY };
}

/**
 * Returns true if the sprite creates an awkward border sliver incursion along left/right/top/bottom
 * edges at the given keyframe camera.
 */
export function hasEdgeSliver(
  box: ProjectedBox,
  checkTop = true,
  checkBottom = true,
  horizThreshNdc = 0.26,
): boolean {
  if (!box.inFront) return false;
  const vertOnScreen = box.maxY > -1.0 && box.minY < 1.0;
  const horizOnScreen = box.maxX > -1.0 && box.minX < 1.0;
  if (!vertOnScreen || !horizOnScreen) return false;

  const leftSliver = box.minX < -1.0 && box.maxX > -1.0 && box.maxX < -1.0 + horizThreshNdc;
  const rightSliver = box.maxX > 1.0 && box.minX < 1.0 && box.minX > 1.0 - horizThreshNdc;
  if (leftSliver || rightSliver) return true;

  if (checkTop && box.maxY > 1.0 && box.minY < 1.0 && box.minY > 0.76) return true;
  if (checkBottom && box.minY < -1.0 && box.maxY > -1.0 && box.maxY < -0.74) return true;

  return false;
}

/**
 * Detects disconnected upper-edge drooping canopy twigs whose supporting trunk lies off-screen
 * (prevents disembodied drooping tendrils hanging down from y=0 with no visible trunk in frame).
 */
export function hasDisconnectedCanopyTwigs(
  kf: TrajectoryKeyframe,
  x: number,
  yCenter: number,
  z: number,
  w: number,
  h: number,
): boolean {
  const b = projectSpriteBox(kf, x, yCenter, z, w, h);
  if (!b.inFront || b.maxX <= -1.0 || b.minX >= 1.0 || b.maxY <= -1.0 || b.minY >= 1.0) {
    return false;
  }
  _projTmp.set(x, yCenter, z).project(kf.cam);
  const trunkOffScreen = Math.abs(_projTmp.x) > 1.04;
  const horizIncursion = b.minX < -1.0 ? b.maxX - -1.0 : b.maxX > 1.0 ? 1.0 - b.minX : 2.0;
  if (trunkOffScreen && b.maxY > 1.02 && horizIncursion < 0.36) return true;
  return false;
}

/**
 * Computes maximum projected screen-pixel to native-texture-pixel ratio across trajectory stops
 * where the sprite is visible past the shader's near-fade dissolution plane (`smoothstep(2.85, 3.65, vFogDepth)` ->
 * alpha >= 0.20 at viewZ >= 3.08m for near-fade corridor/portal sprites; viewZ >= 1.65m otherwise).
 */
export function maxProjectedTexelRatioForSprite(
  kfs: readonly TrajectoryKeyframe[],
  x: number,
  yCenter: number,
  z: number,
  w: number,
  h: number,
  key: string,
  vpW = 1440,
  vpH = 900,
  nearFadeEnabled = true,
): number {
  const [natW, natH] = getAssetNativeSize(key);
  if (natW <= 0 || natH <= 0) return 0;
  const minVisibleViewZ = nearFadeEnabled ? 3.12 : 1.65;
  let worst = 0;
  for (const kf of kfs) {
    const b = projectSpriteBox(kf, x, yCenter, z, w, h);
    if (!b.inFront || b.viewZ < minVisibleViewZ) continue;
    if (b.maxX <= -1.0 || b.minX >= 1.0 || b.maxY <= -1.0 || b.minY >= 1.0) continue;
    const pxW = (b.maxX - b.minX) * 0.5 * vpW;
    const pxH = (b.maxY - b.minY) * 0.5 * vpH;
    const r = Math.max(pxW / natW, pxH / natH);
    if (r > worst) worst = r;
  }
  return worst;
}

function buildPlanMatrixWorld(
  x: number,
  yCenter: number,
  z: number,
  flipX: boolean,
  rotY: number,
): THREE.Matrix4 {
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0));
  const scale = new THREE.Vector3(flipX ? -1 : 1, 1, 1);
  mat.compose(new THREE.Vector3(x, yCenter, z), quat, scale);
  return mat;
}

function buildPlanSpriteBoxesForViewport(plan: ScenePlan, aspect: number): PlanSpriteBox[] {
  const rig = solveCameraRig(plan.cameraRigSpec, aspect);
  const boxes: PlanSpriteBox[] = [];

  for (const sp of plan.sprites) {
    const tr = solveSpriteTransform(sp, rig);
    const w = sp.width * tr.scale;
    const h = sp.height * tr.scale;
    const yCenter = tr.y + sp.y * tr.scale;
    boxes.push({
      id: sp.id,
      key: sp.key,
      band: sp.band,
      x: tr.x,
      yCenter,
      z: tr.z,
      width: w,
      height: h,
      flipX: sp.flipX,
      rotY: sp.rotY,
      renderOrder: sp.renderOrder,
      matrixWorld: buildPlanMatrixWorld(tr.x, yCenter, tr.z, sp.flipX, sp.rotY),
    });
  }

  // Hero Christmas tree
  const treeH = plan.hero.height;
  const treeW = treeH * spriteAspect('hero-christmas-tree');
  const treeYC = treeH * 0.5 + plan.hero.ySink;
  boxes.push({
    id: 'hero#hero-christmas-tree',
    key: 'hero-christmas-tree',
    band: 'hero',
    x: plan.hero.pos[0],
    yCenter: treeYC,
    z: plan.hero.pos[2],
    width: treeW,
    height: treeH,
    flipX: false,
    rotY: 0,
    renderOrder: plan.hero.renderOrder,
    matrixWorld: buildPlanMatrixWorld(plan.hero.pos[0], treeYC, plan.hero.pos[2], false, 0),
  });

  // Berry bush (cardinal perch)
  const cardTr = solveCardinalTransform(plan.cardinal, rig);
  const berryH = plan.cardinal.berryHeight * cardTr.scale;
  const berryW =
    berryH * (ASSET_METRICS.berryWidthPx / Math.max(1, ASSET_METRICS.berryHeightPx));
  const berryYC = cardTr.y + (plan.cardinal.berryHeight * 0.5 - 0.05) * cardTr.scale;
  boxes.push({
    id: 'cardinal#shrub-winterberry-perch',
    key: 'shrub-winterberry-perch',
    band: 'cardinal',
    x: cardTr.x,
    yCenter: berryYC,
    z: cardTr.z,
    width: berryW,
    height: berryH,
    flipX: false,
    rotY: 0,
    renderOrder: plan.cardinal.renderOrder,
    matrixWorld: buildPlanMatrixWorld(cardTr.x, berryYC, cardTr.z, false, 0),
  });

  // Distant horizon forest strip (sunk cleanly into y <= -0.02m snowline so feathered base never floats)
  const [fw, fh] = getAssetNativeSize('horizon-forest');
  if (fw > 0 && fh > 0) {
    const forestH = 11.4;
    const forestW = forestH * (fw / fh);
    const forestYC = forestH * 0.5 - 0.82;
    boxes.push({
      id: 'backdrop#horizon-forest',
      key: 'horizon-forest',
      band: 'band3',
      x: 0.9,
      yCenter: forestYC,
      z: WORLD.forestHorizonZ,
      width: forestW,
      height: forestH,
      flipX: false,
      rotY: 0,
      renderOrder: 4.0,
      matrixWorld: buildPlanMatrixWorld(0.9, forestYC, WORLD.forestHorizonZ, false, 0),
    });
  }

  return boxes;
}

export function getOpaqueLocalBounds(key: string, width: number, height: number): {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
} {
  const [u0, v0, u1, v1] = getAlphaBboxNorm(key);
  return {
    xMin: (u0 - 0.5) * width,
    xMax: (u1 - 0.5) * width,
    yMin: (v0 - 0.5) * height,
    yMax: (v1 - 0.5) * height,
  };
}

interface WorldCutEdge {
  side: EdgeSide;
  wa: THREE.Vector3;
  wb: THREE.Vector3;
}

const CUT_EDGE_SIDES: readonly EdgeSide[] = ['top', 'right', 'bottom', 'left'];

function buildWorldCutEdgesForSprite(
  key: string,
  width: number,
  height: number,
  flipX: boolean,
  matrixWorld: THREE.Matrix4,
): WorldCutEdge[] {
  const constraints = getEffectiveEdgeConstraints(key, flipX);
  const edges: WorldCutEdge[] = [];
  let b: ReturnType<typeof getOpaqueLocalBounds> | null = null;

  for (const side of CUT_EDGE_SIDES) {
    if (constraints[side] !== 'cover-or-screen') continue;
    if (!b) b = getOpaqueLocalBounds(key, width, height);
    let wa: THREE.Vector3;
    let wb: THREE.Vector3;
    if (side === 'top') {
      wa = new THREE.Vector3(b.xMin, b.yMax, 0).applyMatrix4(matrixWorld);
      wb = new THREE.Vector3(b.xMax, b.yMax, 0).applyMatrix4(matrixWorld);
    } else if (side === 'bottom') {
      wa = new THREE.Vector3(b.xMin, b.yMin, 0).applyMatrix4(matrixWorld);
      wb = new THREE.Vector3(b.xMax, b.yMin, 0).applyMatrix4(matrixWorld);
    } else {
      const useLocalMin = side === 'left' ? !flipX : flipX;
      const lx = useLocalMin ? b.xMin : b.xMax;
      wa = new THREE.Vector3(lx, b.yMin, 0).applyMatrix4(matrixWorld);
      wb = new THREE.Vector3(lx, b.yMax, 0).applyMatrix4(matrixWorld);
    }
    edges.push({ side, wa, wb });
  }
  return edges;
}

const _vaTmp = new THREE.Vector3();
const _vbTmp = new THREE.Vector3();

function projectCutEdgeSegmentToNdc(
  wa: THREE.Vector3,
  wb: THREE.Vector3,
  viewMatrix: THREE.Matrix4,
  projMatrix: THREE.Matrix4,
  nearZ: number,
): [number, number, number, number] | null {
  _vaTmp.copy(wa).applyMatrix4(viewMatrix);
  _vbTmp.copy(wb).applyMatrix4(viewMatrix);
  const nearClipped = clipSegmentToNearPlane(_vaTmp, _vbTmp, nearZ);
  if (!nearClipped) return null;
  const [x0, y0] = projectViewToNdc(nearClipped[0], projMatrix);
  const [x1, y1] = projectViewToNdc(nearClipped[1], projMatrix);
  const boxClipped = clipSegmentToUnitBox(x0, y0, x1, y1);
  if (!boxClipped) return null;
  const segLen = Math.hypot(boxClipped[2] - boxClipped[0], boxClipped[3] - boxClipped[1]);
  return segLen >= 0.025 ? boxClipped : null;
}

/**
 * O(1) placement-time border-flush check across ALL 4 target viewports using exact
 * `getOpaqueLocalBounds(key, width, height)` and `getEffectiveEdgeConstraints(key, flipX)`.
 * Returns `true` iff every `'cover-or-screen'` edge stays flush with (or outside) the viewport
 * border whenever visible across all supplied trajectories.
 */
export function areCutEdgesBorderFlush(
  key: string,
  x: number,
  yCenter: number,
  z: number,
  width: number,
  height: number,
  flipX: boolean,
  rotY: number,
  trajectories: readonly ViewportTrajectorySet[],
): boolean {
  const matrixWorld = buildPlanMatrixWorld(x, yCenter, z, flipX, rotY);
  const cutEdges = buildWorldCutEdgesForSprite(key, width, height, flipX, matrixWorld);
  if (cutEdges.length === 0) return true;

  for (const traj of trajectories) {
    for (const kf of traj.keyframes) {
      const viewMatrix = kf.cam.matrixWorldInverse;
      const projMatrix = kf.cam.projectionMatrix;
      const nearZ = -Math.max(kf.cam.near, 0.14);
      for (const edge of cutEdges) {
        const seg = projectCutEdgeSegmentToNdc(edge.wa, edge.wb, viewMatrix, projMatrix, nearZ);
        if (!seg) continue;
        if (
          !isFlushWithViewportEdge(edge.side, seg[0], seg[1]) ||
          !isFlushWithViewportEdge(edge.side, seg[2], seg[3])
        ) {
          return false;
        }
      }
    }
  }

  return true;
}

/**
 * Placement-time targeted `isCoveredByNearer` check for a candidate cut-edge sprite (e.g. an overhead
 * bough whose cut edge enters the frame behind nearer portal trunks). Only projects nearer sprites
 * (`renderOrder > candidate.renderOrder`) on the exact `(viewport, stop)` frames where a cut edge
 * projects inside screen bounds away from its border.
 */
export function isCandidateCutEdgeFlushOrCovered(
  candidate: {
    key: string;
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    flipX: boolean;
    rotY: number;
    renderOrder: number;
  },
  existingSprites: readonly SpriteInstanceSpec[],
  trajectories: readonly ViewportTrajectorySet[],
): boolean {
  const candMat = buildPlanMatrixWorld(
    candidate.x,
    candidate.y,
    candidate.z,
    candidate.flipX,
    candidate.rotY,
  );
  const cutEdges = buildWorldCutEdgesForSprite(
    candidate.key,
    candidate.width,
    candidate.height,
    candidate.flipX,
    candMat,
  );
  if (cutEdges.length === 0) return true;

  // Pre-filter strictly nearer sprites once (typically 1-6 foreground portal trunks!)
  const nearerSpecs = existingSprites.filter((s) => s.renderOrder > candidate.renderOrder);

  for (const traj of trajectories) {
    let nearerBoxes: PlanSpriteBox[] | null = null;
    for (const kf of traj.keyframes) {
      const viewMatrix = kf.cam.matrixWorldInverse;
      const projMatrix = kf.cam.projectionMatrix;
      const nearZ = -Math.max(kf.cam.near, 0.14);

      let nearerRects: Array<NdcRect | null | undefined> | null = null;
      const isCovered = (nx: number, ny: number): boolean => {
        if (nearerSpecs.length === 0) return false;
        if (!nearerBoxes) {
          nearerBoxes = nearerSpecs.map((sp) => {
            const tr = solveSpriteTransform(sp, traj.rig);
            const w = sp.width * tr.scale;
            const h = sp.height * tr.scale;
            const yCenter = tr.y + sp.y * tr.scale;
            return {
              id: sp.id,
              key: sp.key,
              band: sp.band,
              x: tr.x,
              yCenter,
              z: tr.z,
              width: w,
              height: h,
              flipX: sp.flipX,
              rotY: sp.rotY,
              renderOrder: sp.renderOrder,
              matrixWorld: buildPlanMatrixWorld(tr.x, yCenter, tr.z, sp.flipX, sp.rotY),
            };
          });
        }
        if (!nearerRects) {
          nearerRects = new Array(nearerBoxes.length).fill(undefined);
        }
        for (let j = 0; j < nearerBoxes.length; j++) {
          let r = nearerRects[j];
          if (r === undefined) {
            const occ = nearerBoxes[j];
            r = computeScreenRectForMatrix(
              occ.key,
              occ.width,
              occ.height,
              occ.matrixWorld,
              viewMatrix,
              projMatrix,
              nearZ,
            );
            nearerRects[j] = r;
          }
          if (!r) continue;
          if (
            nx >= r.minX + OCCLUDER_MARGIN_NDC &&
            nx <= r.maxX - OCCLUDER_MARGIN_NDC &&
            ny >= r.minY + OCCLUDER_MARGIN_NDC &&
            ny <= r.maxY - OCCLUDER_MARGIN_NDC
          ) {
            return true;
          }
        }
        return false;
      };

      for (const edge of cutEdges) {
        const seg = projectCutEdgeSegmentToNdc(edge.wa, edge.wb, viewMatrix, projMatrix, nearZ);
        if (!seg) continue;
        if (
          isFlushWithViewportEdge(edge.side, seg[0], seg[1]) &&
          isFlushWithViewportEdge(edge.side, seg[2], seg[3])
        ) {
          continue;
        }
        const nSamples = 7;
        for (let s = 0; s < nSamples; s++) {
          const t = s / (nSamples - 1);
          const sx = seg[0] + (seg[2] - seg[0]) * t;
          const sy = seg[1] + (seg[3] - seg[1]) * t;
          if (!isFlushWithViewportEdge(edge.side, sx, sy) && !isCovered(sx, sy)) {
            return false;
          }
        }
      }
    }
  }

  return true;
}

/**
 * Targeted occlusion-aware cut-edge check for procedural plan generation.
 * Inspects ONLY sprites in `plan.sprites` declaring `'cover-or-screen'` edges (~3-5 sprites),
 * checks screen-border flush in O(1), and lazily projects ONLY nearer opaque sprites
 * (`renderOrder > sp.renderOrder`) on the specific `(viewport, stop)` frames where a cut edge
 * enters the viewport away from its screen border.
 */
export function validateCutEdgesWithOcclusion(
  plan: ScenePlan,
  trajectories: readonly ViewportTrajectorySet[],
): EdgeExposureViolation[] {
  const cutIndices: number[] = [];
  for (let i = 0; i < plan.sprites.length; i++) {
    const sp = plan.sprites[i];
    const ec = getEffectiveEdgeConstraints(sp.key, sp.flipX);
    if (
      ec.top === 'cover-or-screen' ||
      ec.right === 'cover-or-screen' ||
      ec.bottom === 'cover-or-screen' ||
      ec.left === 'cover-or-screen'
    ) {
      cutIndices.push(i);
    }
  }
  if (cutIndices.length === 0) return [];

  const allViolations: EdgeExposureViolation[] = [];
  const seenKeys = new Set<string>();

  for (const traj of trajectories) {
    const vpName = traj.viewport.name;
    // Build transformed cut-edge geometry ONLY for the ~3-5 cut sprites in this viewport.
    const cutItems = cutIndices.map((idx) => {
      const sp = plan.sprites[idx];
      const tr = solveSpriteTransform(sp, traj.rig);
      const w = sp.width * tr.scale;
      const h = sp.height * tr.scale;
      const yCenter = tr.y + sp.y * tr.scale;
      const mat = buildPlanMatrixWorld(tr.x, yCenter, tr.z, sp.flipX, sp.rotY);
      return {
        sp,
        edges: buildWorldCutEdgesForSprite(sp.key, w, h, sp.flipX, mat),
      };
    });

    // Lazily populated only if at least one cut-edge sample lands inside this viewport!
    let allBoxes: PlanSpriteBox[] | null = null;
    const ensureAllBoxes = (): PlanSpriteBox[] => {
      if (!allBoxes) {
        allBoxes = buildPlanSpriteBoxesForViewport(plan, traj.viewport.aspect);
      }
      return allBoxes;
    };

    for (const kf of traj.keyframes) {
      const viewMatrix = kf.cam.matrixWorldInverse;
      const projMatrix = kf.cam.projectionMatrix;
      const nearZ = -Math.max(kf.cam.near, 0.14);

      let rectCache: Array<NdcRect | null | undefined> | null = null;
      const isCoveredByNearer = (targetId: string, targetOrder: number, nx: number, ny: number): boolean => {
        const boxes = ensureAllBoxes();
        if (!rectCache) {
          rectCache = new Array(boxes.length).fill(undefined);
        }
        for (let j = 0; j < boxes.length; j++) {
          const occ = boxes[j];
          if (occ.renderOrder <= targetOrder || occ.id === targetId) continue;
          let r = rectCache[j];
          if (r === undefined) {
            r = computeScreenRectForMatrix(
              occ.key,
              occ.width,
              occ.height,
              occ.matrixWorld,
              viewMatrix,
              projMatrix,
              nearZ,
            );
            rectCache[j] = r;
          }
          if (!r) continue;
          if (
            nx >= r.minX + OCCLUDER_MARGIN_NDC &&
            nx <= r.maxX - OCCLUDER_MARGIN_NDC &&
            ny >= r.minY + OCCLUDER_MARGIN_NDC &&
            ny <= r.maxY - OCCLUDER_MARGIN_NDC
          ) {
            return true;
          }
        }
        return false;
      };

      for (const item of cutItems) {
        const sp = item.sp;
        for (const edge of item.edges) {
          const dedup = `${vpName}|${sp.id}|${edge.side}`;
          if (seenKeys.has(dedup)) continue;

          const seg = projectCutEdgeSegmentToNdc(edge.wa, edge.wb, viewMatrix, projMatrix, nearZ);
          if (!seg) continue;

          if (
            isFlushWithViewportEdge(edge.side, seg[0], seg[1]) &&
            isFlushWithViewportEdge(edge.side, seg[2], seg[3])
          ) {
            continue;
          }

          let exposed = 0;
          let firstSample: [number, number] = [Number(seg[0].toFixed(3)), Number(seg[1].toFixed(3))];
          const nSamples = 7;
          for (let s = 0; s < nSamples; s++) {
            const t = s / (nSamples - 1);
            const sx = seg[0] + (seg[2] - seg[0]) * t;
            const sy = seg[1] + (seg[3] - seg[1]) * t;
            if (
              !isFlushWithViewportEdge(edge.side, sx, sy) &&
              !isCoveredByNearer(sp.id, sp.renderOrder, sx, sy)
            ) {
              if (exposed === 0) firstSample = [Number(sx.toFixed(3)), Number(sy.toFixed(3))];
              exposed++;
            }
          }

          if (exposed > 0) {
            seenKeys.add(dedup);
            allViolations.push({
              progress: Number(kf.progress.toFixed(3)),
              viewport: vpName,
              id: sp.id,
              key: sp.key,
              band: sp.band,
              edge: edge.side,
              policy: 'cover-or-screen',
              flipX: sp.flipX,
              renderOrder: sp.renderOrder,
              sampleNdc: firstSample,
              reason: `Cut ${edge.side} edge exposed inside viewport at NDC (${firstSample[0]}, ${firstSample[1]}) without nearer cover`,
            });
          }
        }
      }
    }
  }

  return allViolations;
}

function computeScreenRectForMatrix(
  key: string,
  width: number,
  height: number,
  matrixWorld: THREE.Matrix4,
  viewMatrix: THREE.Matrix4,
  projMatrix: THREE.Matrix4,
  nearZ: number,
): NdcRect | null {
  const b = getOpaqueLocalBounds(key, width, height);
  const corners = [
    new THREE.Vector3(b.xMin, b.yMin, 0),
    new THREE.Vector3(b.xMax, b.yMin, 0),
    new THREE.Vector3(b.xMax, b.yMax, 0),
    new THREE.Vector3(b.xMin, b.yMax, 0),
  ].map((pt) => pt.applyMatrix4(matrixWorld).applyMatrix4(viewMatrix));

  const clipped = clipPolygonToNearPlane(corners, nearZ);
  if (clipped.length < 3) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of clipped) {
    const [nx, ny] = projectViewToNdc(v, projMatrix);
    if (nx < minX) minX = nx;
    if (nx > maxX) maxX = nx;
    if (ny < minY) minY = ny;
    if (ny > maxY) maxY = ny;
  }

  if (maxX < -1 || minX > 1 || maxY < -1 || minY > 1) return null;
  return { minX, maxX, minY, maxY };
}

function runEdgeAuditOnBoxes(
  camera: THREE.PerspectiveCamera,
  boxes: readonly PlanSpriteBox[],
  progress: number,
  viewport: string,
): EdgeExposureViolation[] {
  camera.updateMatrixWorld(true);
  const viewMatrix = camera.matrixWorldInverse;
  const projMatrix = camera.projectionMatrix;
  const nearZ = -Math.max(camera.near, 0.14);

  const rectByIndex: Array<NdcRect | null | undefined> = new Array(boxes.length).fill(undefined);
  const getScreenRect = (idx: number): NdcRect | null => {
    const cached = rectByIndex[idx];
    if (cached !== undefined) return cached;
    const sp = boxes[idx];
    const computed = computeScreenRectForMatrix(
      sp.key,
      sp.width,
      sp.height,
      sp.matrixWorld,
      viewMatrix,
      projMatrix,
      nearZ,
    );
    rectByIndex[idx] = computed;
    return computed;
  };

  const isCoveredByNearer = (targetIdx: number, nx: number, ny: number): boolean => {
    const targetOrder = boxes[targetIdx].renderOrder;
    for (let j = 0; j < boxes.length; j++) {
      if (j === targetIdx) continue;
      if (boxes[j].renderOrder <= targetOrder) continue;
      const r = getScreenRect(j);
      if (!r) continue;
      if (
        nx >= r.minX + OCCLUDER_MARGIN_NDC &&
        nx <= r.maxX - OCCLUDER_MARGIN_NDC &&
        ny >= r.minY + OCCLUDER_MARGIN_NDC &&
        ny <= r.maxY - OCCLUDER_MARGIN_NDC
      ) {
        return true;
      }
    }
    return false;
  };

  const violations: EdgeExposureViolation[] = [];
  const sides: EdgeSide[] = ['top', 'right', 'bottom', 'left'];

  for (let i = 0; i < boxes.length; i++) {
    const sp = boxes[i];
    const constraints = getEffectiveEdgeConstraints(sp.key, sp.flipX);
    const hasCutSide =
      constraints.top === 'cover-or-screen' ||
      constraints.right === 'cover-or-screen' ||
      constraints.bottom === 'cover-or-screen' ||
      constraints.left === 'cover-or-screen';
    const b = getOpaqueLocalBounds(sp.key, sp.width, sp.height);
    // Fast skip: grounded sprite planted at y <= 0.05m with no cover-or-screen edges cannot violate!
    if (!hasCutSide && (constraints.bottom !== 'ground' || sp.yCenter + b.yMin <= 0.05)) {
      continue;
    }

    const rect = getScreenRect(i);
    if (!rect) continue;

    const localEdgeSegment = (side: EdgeSide): [THREE.Vector3, THREE.Vector3] => {
      if (side === 'top') return [_v0.set(b.xMin, b.yMax, 0), _v1.set(b.xMax, b.yMax, 0)];
      if (side === 'bottom') return [_v0.set(b.xMin, b.yMin, 0), _v1.set(b.xMax, b.yMin, 0)];
      const useLocalMin = side === 'left' ? !sp.flipX : sp.flipX;
      const lx = useLocalMin ? b.xMin : b.xMax;
      return [_v0.set(lx, b.yMin, 0), _v1.set(lx, b.yMax, 0)];
    };

    for (const side of sides) {
      const policy = constraints[side];
      if (policy === 'free') continue;

      const [la, lb] = localEdgeSegment(side);
      const wa = la.clone().applyMatrix4(sp.matrixWorld);
      const wb = lb.clone().applyMatrix4(sp.matrixWorld);

      if (policy === 'ground' && side === 'bottom') {
        const bottomWorldY = Math.min(wa.y, wb.y);
        if (bottomWorldY <= 0.05) continue;

        const va = wa.clone().applyMatrix4(viewMatrix);
        const vb = wb.clone().applyMatrix4(viewMatrix);
        const nearClipped = clipSegmentToNearPlane(va, vb, nearZ);
        if (!nearClipped) continue;
        const [x0, y0] = projectViewToNdc(nearClipped[0], projMatrix);
        const [x1, y1] = projectViewToNdc(nearClipped[1], projMatrix);
        const boxClipped = clipSegmentToUnitBox(x0, y0, x1, y1);
        if (!boxClipped) continue;

        const [cx0, cy0, cx1, cy1] = boxClipped;
        let exposed = 0;
        let firstSample: [number, number] = [cx0, cy0];
        const nSamples = 7;
        for (let s = 0; s < nSamples; s++) {
          const t = s / (nSamples - 1);
          const sx = cx0 + (cx1 - cx0) * t;
          const sy = cy0 + (cy1 - cy0) * t;
          if (!isFlushWithViewportEdge('bottom', sx, sy) && !isCoveredByNearer(i, sx, sy)) {
            if (exposed === 0) firstSample = [Number(sx.toFixed(3)), Number(sy.toFixed(3))];
            exposed++;
          }
        }
        if (exposed > 0) {
          violations.push({
            progress: Number(progress.toFixed(3)),
            viewport,
            id: sp.id,
            key: sp.key,
            band: sp.band,
            edge: 'bottom',
            policy: 'ground',
            flipX: sp.flipX,
            renderOrder: sp.renderOrder,
            sampleNdc: firstSample,
            bottomWorldY: Number(bottomWorldY.toFixed(3)),
            reason: `Grounded base floats at y=${bottomWorldY.toFixed(3)}m (>0.05m) without foreground cover`,
          });
        }
        continue;
      }

      if (policy === 'cover-or-screen') {
        const va = wa.clone().applyMatrix4(viewMatrix);
        const vb = wb.clone().applyMatrix4(viewMatrix);
        const nearClipped = clipSegmentToNearPlane(va, vb, nearZ);
        if (!nearClipped) continue;

        const [x0, y0] = projectViewToNdc(nearClipped[0], projMatrix);
        const [x1, y1] = projectViewToNdc(nearClipped[1], projMatrix);
        const boxClipped = clipSegmentToUnitBox(x0, y0, x1, y1);
        if (!boxClipped) continue;

        const [cx0, cy0, cx1, cy1] = boxClipped;
        const segLen = Math.hypot(cx1 - cx0, cy1 - cy0);
        if (segLen < 0.025) continue;

        let exposed = 0;
        let firstSample: [number, number] = [Number(cx0.toFixed(3)), Number(cy0.toFixed(3))];
        const nSamples = 7;
        for (let s = 0; s < nSamples; s++) {
          const t = s / (nSamples - 1);
          const sx = cx0 + (cx1 - cx0) * t;
          const sy = cy0 + (cy1 - cy0) * t;
          if (!isFlushWithViewportEdge(side, sx, sy) && !isCoveredByNearer(i, sx, sy)) {
            if (exposed === 0) firstSample = [Number(sx.toFixed(3)), Number(sy.toFixed(3))];
            exposed++;
          }
        }
        if (exposed > 0) {
          violations.push({
            progress: Number(progress.toFixed(3)),
            viewport,
            id: sp.id,
            key: sp.key,
            band: sp.band,
            edge: side,
            policy: 'cover-or-screen',
            flipX: sp.flipX,
            renderOrder: sp.renderOrder,
            sampleNdc: firstSample,
            reason: `Cut ${side} edge exposed inside viewport at NDC (${firstSample[0]}, ${firstSample[1]}) without nearer cover`,
          });
        }
      }
    }
  }

  return violations;
}

let yieldChannel: MessageChannel | null | undefined;
const yieldQueue: Array<() => void> = [];

function getYieldChannel(): MessageChannel | null {
  if (yieldChannel !== undefined) return yieldChannel;
  if (typeof MessageChannel !== 'undefined') {
    yieldChannel = new MessageChannel();
    yieldChannel.port1.onmessage = () => {
      const next = yieldQueue.shift();
      if (next) next();
    };
  } else {
    yieldChannel = null;
  }
  return yieldChannel;
}

/** Yield cleanly to the browser event loop between boot work slices so main thread stays responsive (<50ms). */
export function yieldToMain(): Promise<void> {
  const ch = getYieldChannel();
  if (ch) {
    return new Promise((resolve) => {
      yieldQueue.push(resolve);
      ch.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Node 4 Validator 1: Edge-Exposure Validator across 21 stops & all 4 target viewports.
 */
export function validateEdgeExposurePlan(
  plan: ScenePlan,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
  steps = 21,
): EdgeExposureViolation[] {
  const beats = Array.from({ length: steps }, (_, i) => Number((i / Math.max(1, steps - 1)).toFixed(3)));
  const allViolations: EdgeExposureViolation[] = [];
  const seenKeys = new Set<string>();

  for (const vp of viewports) {
    const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
    const kfs = buildTrajectoryCameras(rig, beats);
    const boxes = buildPlanSpriteBoxesForViewport(plan, vp.aspect);

    for (const kf of kfs) {
      const found = runEdgeAuditOnBoxes(kf.cam, boxes, kf.progress, vp.name);
      for (const v of found) {
        const dedup = `${vp.name}|${v.id}|${v.edge}`;
        if (!seenKeys.has(dedup)) {
          seenKeys.add(dedup);
          allViolations.push(v);
        }
      }
    }
  }

  return allViolations;
}

/**
 * Node 4 Validator 2: Layer-Role Structural Validator.
 * - Every `bg-mist` sprite sits strictly at `z <= -24.5m` AND `renderOrder <= 24.9`
 * - Every non-`bg-mist` sprite sits strictly at `renderOrder >= 25.0`
 * - Every mist veil sits strictly at `renderOrder <= 24.9`
 * - `pine-frosted-slender-a/b-snowbase` sit strictly at `z <= -7.5m`
 */
export function validateLayerRolesPlan(plan: ScenePlan): LayerRoleViolation[] {
  const violations: LayerRoleViolation[] = [];

  for (const sp of plan.sprites) {
    if (sp.layerRole === 'bg-mist') {
      if (sp.z > BG_MIST_Z_CEILING + 1e-4) {
        violations.push({
          id: sp.id,
          key: sp.key,
          role: sp.layerRole,
          worldZ: Number(sp.z.toFixed(2)),
          renderOrder: sp.renderOrder,
          reason: `bg-mist sprite at z=${sp.z.toFixed(2)}m must remain <= ${BG_MIST_Z_CEILING}m`,
        });
      }
      if (sp.renderOrder > BG_MIST_RENDER_ORDER_CEILING) {
        violations.push({
          id: sp.id,
          key: sp.key,
          role: sp.layerRole,
          worldZ: Number(sp.z.toFixed(2)),
          renderOrder: sp.renderOrder,
          reason: `bg-mist renderOrder=${sp.renderOrder} must be <= ${BG_MIST_RENDER_ORDER_CEILING}`,
        });
      }
    } else if (sp.layerRole !== 'backdrop') {
      if (sp.renderOrder < OPAQUE_RENDER_ORDER_FLOOR) {
        violations.push({
          id: sp.id,
          key: sp.key,
          role: sp.layerRole,
          worldZ: Number(sp.z.toFixed(2)),
          renderOrder: sp.renderOrder,
          reason: `opaque sprite renderOrder=${sp.renderOrder} must be >= ${OPAQUE_RENDER_ORDER_FLOOR}`,
        });
      }
    }

    if (
      sp.key === 'pine-frosted-slender-a-snowbase' ||
      sp.key === 'pine-frosted-slender-b-snowbase'
    ) {
      if (sp.z > -7.5) {
        violations.push({
          id: sp.id,
          key: sp.key,
          role: sp.layerRole,
          worldZ: Number(sp.z.toFixed(2)),
          renderOrder: sp.renderOrder,
          reason: `${sp.key} must remain behind corridor trees (z <= -7.5m)`,
        });
      }
    }
  }

  for (const veil of plan.mistVeils) {
    if (veil.renderOrder > BG_MIST_RENDER_ORDER_CEILING) {
      violations.push({
        id: veil.name,
        key: 'mist-veil',
        role: 'bg-mist',
        worldZ: Number(veil.z.toFixed(2)),
        renderOrder: veil.renderOrder,
        reason: `mist veil renderOrder=${veil.renderOrder} must stay <= ${BG_MIST_RENDER_ORDER_CEILING}`,
      });
    }
  }

  return violations;
}

/**
 * Node 4 Validator 3: Projected Texel-Density Validator (maxProjectedTexelRatio <= 1.25x across 21 stops on 1440x900).
 */
export function validateTexelDensityPlan(
  plan: ScenePlan,
  vpW = 1440,
  vpH = 900,
  steps = 21,
): { maxTexelRatio: number; worstSprite: string } {
  const beats = Array.from({ length: steps }, (_, i) => Number((i / Math.max(1, steps - 1)).toFixed(3)));
  const rig = solveCameraRig(plan.cameraRigSpec, vpW / vpH);
  const kfs = buildTrajectoryCameras(rig, beats);

  let maxTexelRatio = 0;
  let worstSprite = '';

  for (const sp of plan.sprites) {
    if (sp.band === 'band3' || sp.band === 'cardinalCluster') continue;
    const tr = solveSpriteTransform(sp, rig);
    const w = sp.width * tr.scale;
    const h = sp.height * tr.scale;
    const yC = tr.y + sp.y * tr.scale;
    const r = maxProjectedTexelRatioForSprite(
      kfs,
      tr.x,
      yC,
      tr.z,
      w,
      h,
      sp.key,
      vpW,
      vpH,
      sp.enableNearFade ?? true,
    );
    if (r > maxTexelRatio) {
      maxTexelRatio = r;
      worstSprite = `${sp.id}(${sp.key})`;
    }
  }

  return {
    maxTexelRatio: Number(maxTexelRatio.toFixed(2)),
    worstSprite,
  };
}

/**
 * Computes exact NDC bounds of the painted cardinal silhouette (beak, crest, breast, tail tip)
 * for a given ScenePlan, viewport, and progress stop.
 */
export function projectCardinalSilhouetteNdc(
  plan: ScenePlan,
  vp: AuditViewport,
  progress: number,
): ProjectedBox {
  const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
  const [kf] = buildTrajectoryCameras(rig, [progress]);
  const tr = solveCardinalTransform(plan.cardinal, rig);

  const berryH = plan.cardinal.berryHeight;
  const mPerPx = berryH / ASSET_METRICS.berryHeightPx;
  const cardW = ASSET_METRICS.cardinalFrameWidthPx * mPerPx;
  const cardH = ASSET_METRICS.cardinalFrameHeightPx * mPerPx;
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

  const [u0, v0, u1, v1] = ASSET_METRICS.cardinalAlphaBboxNorm ?? [0.186, 0.205, 0.743, 0.864];
  const worldX0 = tr.x + (cardLocalX + (u0 - 0.5) * cardW) * tr.scale;
  const worldX1 = tr.x + (cardLocalX + (u1 - 0.5) * cardW) * tr.scale;
  const worldY0 = tr.y + (cardLocalY + (v0 - 0.5) * cardH) * tr.scale;
  const worldY1 = tr.y + (cardLocalY + (v1 - 0.5) * cardH) * tr.scale;
  const worldZ = tr.z + 0.02 * tr.scale;

  const cx = (worldX0 + worldX1) * 0.5;
  const cy = (worldY0 + worldY1) * 0.5;
  return projectSpriteBox(kf, cx, cy, worldZ, worldX1 - worldX0, worldY1 - worldY0);
}

/**
 * Node 4 Validator 4: Cardinal Visibility & Figure-Ground Contrast Validator across ALL 4 viewports
 * (1440x900, 1024x768, 900x750, 390x844)!
 *  1. Asserts the entire cardinal silhouette (crest, beak, body, tail tip) stays 100% unclipped inside
 *     NDC X ∈ [-0.95, +0.96] at t = 1.0 (and unclipped at t = 0.65), plus >= 10px above mobile replay pill.
 *  2. Asserts ZERO dark `opaque-tree` sprites overlap behind the cardinal's silhouette at t = 1.0
 *     across all 4 viewports (preserving luminous pale sky/mist figure-ground contrast per Inviolate D1!).
 */
export function validateCardinalVisibilityPlan(
  plan: ScenePlan,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
): CardinalVisibilityViolation[] {
  const violations: CardinalVisibilityViolation[] = [];

  for (const vp of viewports) {
    const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
    const boxes = buildPlanSpriteBoxesForViewport(plan, vp.aspect);
    const opaqueTreesBehindCardinal = boxes.filter(
      (b) =>
        b.renderOrder < plan.cardinal.renderOrder &&
        b.band !== 'band3' &&
        b.band !== 'hero' &&
        (plan.sprites.find((s) => s.id === b.id)?.layerRole === 'opaque-tree'),
    );

    const checkOpaqueClutterAt = (progress: number, cardBox: ProjectedBox) => {
      if (!cardBox.inFront) return;
      const [kf] = buildTrajectoryCameras(rig, [progress]);
      const viewMatrix = kf.cam.matrixWorldInverse;
      const projMatrix = kf.cam.projectionMatrix;
      const nearZ = -Math.max(kf.cam.near, 0.14);
      const pad = 0.015;
      for (const tree of opaqueTreesBehindCardinal) {
        const tr = computeScreenRectForMatrix(
          tree.key,
          tree.width,
          tree.height,
          tree.matrixWorld,
          viewMatrix,
          projMatrix,
          nearZ,
        );
        if (!tr) continue;
        // Inset outer 6% empty margin of tree alpha bbox so true dark branches/trunks are checked accurately
        const insetX = (tr.maxX - tr.minX) * 0.06;
        const insetY = (tr.maxY - tr.minY) * 0.05;
        const overlaps =
          tr.maxX - insetX > cardBox.minX - pad &&
          tr.minX + insetX < cardBox.maxX + pad &&
          tr.maxY - insetY > cardBox.minY - pad &&
          tr.minY + insetY < cardBox.maxY + pad;
        if (overlaps) {
          violations.push({
            viewport: vp.name,
            progress,
            ndcMinX: Number(cardBox.minX.toFixed(3)),
            ndcMaxX: Number(cardBox.maxX.toFixed(3)),
            ndcMinY: Number(cardBox.minY.toFixed(3)),
            ndcMaxY: Number(cardBox.maxY.toFixed(3)),
            reason: `Dark opaque-tree "${tree.id}" overlaps behind cardinal silhouette at t=${progress} on ${vp.name} (tree X=[${tr.minX.toFixed(2)},${tr.maxX.toFixed(2)}], card X=[${cardBox.minX.toFixed(2)},${cardBox.maxX.toFixed(2)}])`,
          });
        }
      }
    };

    // Finale t = 1.0 strict framing + figure-ground contrast check
    const box100 = projectCardinalSilhouetteNdc(plan, vp, 1.0);
    let pillClearancePx: number | undefined;
    if (vp.aspect < 0.78) {
      const cardBottomPx = (1 - box100.minY) * 0.5 * vp.height;
      const pillTopPx = vp.height - 94;
      pillClearancePx = Number((pillTopPx - cardBottomPx).toFixed(1));
    }

    if (
      !box100.inFront ||
      box100.minX < -0.95 ||
      box100.maxX > 0.96 ||
      box100.minY < -0.94 ||
      box100.maxY > 0.95
    ) {
      violations.push({
        viewport: vp.name,
        progress: 1.0,
        ndcMinX: Number(box100.minX.toFixed(3)),
        ndcMaxX: Number(box100.maxX.toFixed(3)),
        ndcMinY: Number(box100.minY.toFixed(3)),
        ndcMaxY: Number(box100.maxY.toFixed(3)),
        pillClearancePx,
        reason: `Cardinal silhouette outside safe bounds at t=1.0 on ${vp.name}: X=[${box100.minX.toFixed(3)}, ${box100.maxX.toFixed(3)}], Y=[${box100.minY.toFixed(3)}, ${box100.maxY.toFixed(3)}]`,
      });
    } else if (pillClearancePx !== undefined && pillClearancePx < 10) {
      violations.push({
        viewport: vp.name,
        progress: 1.0,
        ndcMinX: Number(box100.minX.toFixed(3)),
        ndcMaxX: Number(box100.maxX.toFixed(3)),
        ndcMinY: Number(box100.minY.toFixed(3)),
        ndcMaxY: Number(box100.maxY.toFixed(3)),
        pillClearancePx,
        reason: `Cardinal bottom clears mobile replay pill by only ${pillClearancePx}px (< 10px required)`,
      });
    }
    checkOpaqueClutterAt(1.0, box100);

    // Mid-reveal t = 0.65 tail-margin + figure-ground contrast check
    const box65 = projectCardinalSilhouetteNdc(plan, vp, 0.65);
    if (!box65.inFront || box65.minX < -0.96 || box65.maxX > 0.97) {
      violations.push({
        viewport: vp.name,
        progress: 0.65,
        ndcMinX: Number(box65.minX.toFixed(3)),
        ndcMaxX: Number(box65.maxX.toFixed(3)),
        ndcMinY: Number(box65.minY.toFixed(3)),
        ndcMaxY: Number(box65.maxY.toFixed(3)),
        reason: `Cardinal clipped at t=0.65 on ${vp.name}: X=[${box65.minX.toFixed(3)}, ${box65.maxX.toFixed(3)}]`,
      });
    }
    checkOpaqueClutterAt(0.65, box65);
  }

  return violations;
}

/**
 * Checks whether the hero Christmas tree's crown & center silhouette is 100% covered in screen
 * space by nearer opaque corridor/portal trees at a given stop (used to prove ?opening=obscured!).
 */
export function isHeroTreeObscuredAtStop(
  plan: ScenePlan,
  progress = 0.0,
  vp: AuditViewport = AUDIT_VIEWPORTS[0],
): boolean {
  const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
  const [kf] = buildTrajectoryCameras(rig, [progress]);
  const boxes = buildPlanSpriteBoxesForViewport(plan, vp.aspect);

  const heroBox = boxes.find((b) => b.key === 'hero-christmas-tree');
  if (!heroBox) return false;

  const viewMatrix = kf.cam.matrixWorldInverse;
  const projMatrix = kf.cam.projectionMatrix;
  const nearZ = -Math.max(kf.cam.near, 0.14);

  const heroRect = computeScreenRectForMatrix(
    heroBox.key,
    heroBox.width,
    heroBox.height,
    heroBox.matrixWorld,
    viewMatrix,
    projMatrix,
    nearZ,
  );
  if (!heroRect) return true;

  // Gather nearer opaque/canopy tree boxes (exclude low groundcover/tufts and bg-mist)
  const nearerTreeRects: NdcRect[] = [];
  for (const b of boxes) {
    if (b === heroBox) continue;
    if (b.renderOrder <= heroBox.renderOrder) continue;
    if (b.band === 'band0' || b.band === 'tuft' || b.band === 'cardinalCluster' || b.band === 'cardinal') {
      continue;
    }
    const r = computeScreenRectForMatrix(
      b.key,
      b.width,
      b.height,
      b.matrixWorld,
      viewMatrix,
      projMatrix,
      nearZ,
    );
    if (r) {
      if (b.key === 'portal-birch-canopy-right') {
        // L-shaped cathedral arch: solid birch trunk on right [u>=0.68] & pine bough across top [v>=0.66];
        // lower-left [u<0.68, v<0.66] is the open cathedral keyhole window!
        const wNdc = r.maxX - r.minX;
        const hNdc = r.maxY - r.minY;
        nearerTreeRects.push(
          { minX: r.minX + wNdc * 0.68, maxX: r.maxX - wNdc * 0.04, minY: r.minY + hNdc * 0.04, maxY: r.maxY },
          { minX: r.minX + wNdc * 0.08, maxX: r.maxX - wNdc * 0.04, minY: r.minY + hNdc * 0.68, maxY: r.maxY },
        );
      } else {
        // Inset slightly so true foliage body covers hero tree, not just outer empty air margin
        const padX = (r.maxX - r.minX) * 0.12;
        const padY = (r.maxY - r.minY) * 0.08;
        nearerTreeRects.push({
          minX: r.minX + padX,
          maxX: r.maxX - padX,
          minY: r.minY + padY,
          maxY: r.maxY - padY,
        });
      }
    }
  }

  // Test conical crown + crowning Star topper (yf = 0.96) so obscured mode hides 100% of tree + Star!
  const yFracs = [0.22, 0.42, 0.62, 0.80, 0.96];
  let coveredCount = 0;
  let totalCount = 0;
  for (const yf of yFracs) {
    const halfSpan = yf > 0.90 ? 0.0 : (1 - yf * 0.72) * 0.34;
    const xFracs = halfSpan === 0 ? [0.5] : [0.5 - halfSpan, 0.5, 0.5 + halfSpan];
    for (const xf of xFracs) {
      const sx = THREE.MathUtils.lerp(heroRect.minX, heroRect.maxX, xf);
      const sy = THREE.MathUtils.lerp(heroRect.minY, heroRect.maxY, yf);
      totalCount++;
      if (nearerTreeRects.some((r) => sx >= r.minX && sx <= r.maxX && sy >= r.minY && sy <= r.maxY)) {
        coveredCount++;
      }
    }
  }
  return coveredCount === totalCount;
}

/**
 * Runtime Three.js mesh validator (for live __WOODLAND_DEBUG__.validateEdgeExposure()).
 */
export function validateRuntimeEdgeExposure(
  camera: THREE.PerspectiveCamera,
  sprites: readonly TrackedSprite[],
  progress = 0,
  viewport = 'unknown',
): EdgeExposureViolation[] {
  const boxes: PlanSpriteBox[] = [];
  for (const sp of sprites) {
    if (!sp.mesh.visible) continue;
    sp.mesh.updateMatrixWorld(true);
    const pos = new THREE.Vector3().setFromMatrixPosition(sp.mesh.matrixWorld);
    boxes.push({
      id: sp.id,
      key: sp.key,
      band: sp.band,
      x: pos.x,
      yCenter: pos.y,
      z: pos.z,
      width: sp.width,
      height: sp.height,
      flipX: sp.flipX || sp.mesh.scale.x < 0,
      rotY: sp.mesh.rotation.y,
      renderOrder: sp.mesh.renderOrder,
      matrixWorld: sp.mesh.matrixWorld,
    });
  }
  return runEdgeAuditOnBoxes(camera, boxes, progress, viewport);
}

/**
 * Mode-aware Cardinal framing & structural validator supporting BOTH:
 *  - `cardinalPos = 'end'`: validated at `p = 100%` via `validateCardinalVisibilityPlan`
 *  - `cardinalPos = 'start'`: validated at `p = 0%..25%` across all 4 viewports for:
 *      (1) Unclipped silhouette + mobile scroll-pill clearance
 *      (2) Minimum hero silhouette height `>= 8.5% vh` at `p = 0%`
 *      (3) Visible `CardinalStartRootAnchor` hedgerow skirt inside `[-1, 1] x [-1, 1]` at `p = 0%` (Inviolate A3)
 *      (4) Zero foreground trunk bisection of the winterberry stem across `p ∈ [0, 0.25]` (Inviolate B5)
 *      (5) Walk-past texel parity `<= 1.25x` (Inviolate B1)
 */
export function validateCardinalFraming(
  plan: ScenePlan,
  look: CardinalPlacementLook,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
): {
  cardinalPos: CardinalPlacementLook['cardinalPos'];
  violations: CardinalVisibilityViolation[];
  maxTexelRatioBerry: number;
  maxTexelRatioCardinal: number;
  perViewport: Array<{
    viewport: string;
    progress: number;
    ndcMinX: number;
    ndcMaxX: number;
    ndcMinY: number;
    ndcMaxY: number;
    silhouetteHeightVhPct?: number;
    anchorVisNdcW?: number;
    anchorVisNdcH?: number;
    trunkBisections?: number;
    pillClearancePx?: number;
  }>;
} {
  if (look.cardinalPos === 'end') {
    const violations = validateCardinalVisibilityPlan(plan, viewports);
    const perViewport = viewports.map((vp) => {
      const box = projectCardinalSilhouetteNdc(plan, vp, 1.0);
      const pillClearancePx =
        vp.aspect < 0.78
          ? Number((vp.height - 94 - (1 - box.minY) * 0.5 * vp.height).toFixed(1))
          : undefined;
      return {
        viewport: vp.name,
        progress: 1.0,
        ndcMinX: Number(box.minX.toFixed(3)),
        ndcMaxX: Number(box.maxX.toFixed(3)),
        ndcMinY: Number(box.minY.toFixed(3)),
        ndcMaxY: Number(box.maxY.toFixed(3)),
        pillClearancePx,
      };
    });
    return {
      cardinalPos: 'end',
      violations,
      maxTexelRatioBerry: 0,
      maxTexelRatioCardinal: 0,
      perViewport,
    };
  }

  const violations: CardinalVisibilityViolation[] = [];
  const perViewport: Array<{
    viewport: string;
    progress: number;
    ndcMinX: number;
    ndcMaxX: number;
    ndcMinY: number;
    ndcMaxY: number;
    silhouetteHeightVhPct?: number;
    anchorVisNdcW?: number;
    anchorVisNdcH?: number;
    trunkBisections?: number;
    pillClearancePx?: number;
  }> = [];

  const berryHBase = plan.cardinal.berryHeight;
  const mPerPx = berryHBase / ASSET_METRICS.berryHeightPx;
  const berryWBase = ASSET_METRICS.berryWidthPx * mPerPx;
  const cardWBase = ASSET_METRICS.cardinalFrameWidthPx * mPerPx;
  const cardHBase = ASSET_METRICS.cardinalFrameHeightPx * mPerPx;
  const cardLocalXBase =
    (-ASSET_METRICS.berryWidthPx * 0.5 +
      ASSET_METRICS.cardinalOffsetXInBerryPx +
      ASSET_METRICS.cardinalFrameWidthPx * 0.5) *
    mPerPx;
  const cardLocalYBase =
    (ASSET_METRICS.berryHeightPx -
      ASSET_METRICS.cardinalOffsetYInBerryPx -
      ASSET_METRICS.cardinalFrameHeightPx * 0.5) *
      mPerPx -
    0.05;
  const [cu0, cv0, cu1, cv1] = ASSET_METRICS.cardinalAlphaBboxNorm ?? [0.186, 0.205, 0.743, 0.864];
  const cardOpaquePxH = ASSET_METRICS.cardinalFrameHeightPx * (cv1 - cv0);
  const rootLocalX = (ASSET_METRICS.berryRootU - 0.5) * berryWBase;
  const perchLocalX = (ASSET_METRICS.berryPerchU - 0.5) * berryWBase;
  const perchLocalY = ASSET_METRICS.berryPerchVThree * berryHBase - 0.05;
  const anchorMinXLocal = rootLocalX - 0.85;
  const anchorMaxXLocal = rootLocalX + 0.55;
  const beats = Array.from({ length: 21 }, (_, i) => i * 0.05);
  const forestTrunks = plan.sprites.filter(
    (s) => s.layerRole === 'opaque-tree' && (s.band === 'portal' || s.band === 'band1'),
  );

  let maxTexelRatioBerry = 0;
  let maxTexelRatioCardinal = 0;

  for (const vp of viewports) {
    const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
    const st = solveCardinalStartTransform(plan.trailSamples, look, rig);
    const sign = st.flipX ? -1 : 1;
    const kfs = buildTrajectoryCameras(rig, beats);

    const projectCard = (kf: TrajectoryKeyframe): ProjectedBox => {
      const lx0 = (cardLocalXBase + (cu0 - 0.5) * cardWBase) * sign * st.scale;
      const lx1 = (cardLocalXBase + (cu1 - 0.5) * cardWBase) * sign * st.scale;
      const wx0 = st.x + Math.min(lx0, lx1);
      const wx1 = st.x + Math.max(lx0, lx1);
      const wy0 = st.y + (cardLocalYBase + (cv0 - 0.5) * cardHBase) * st.scale;
      const wy1 = st.y + (cardLocalYBase + (cv1 - 0.5) * cardHBase) * st.scale;
      return projectSpriteBox(
        kf,
        (wx0 + wx1) * 0.5,
        (wy0 + wy1) * 0.5,
        st.z + 0.02 * st.scale,
        wx1 - wx0,
        wy1 - wy0,
      );
    };

    const box0 = projectCard(kfs[0]);
    const silhouetteHeightVhPct = Number(((box0.maxY - box0.minY) * 50).toFixed(2));
    let pillClearancePx: number | undefined;
    if (vp.aspect < 0.78) {
      const cardBottomPx = (1 - box0.minY) * 0.5 * vp.height;
      const pillTopPx = vp.height - 94;
      pillClearancePx = Number((pillTopPx - cardBottomPx).toFixed(1));
    }

    // Gate A3: visible CardinalStartRootAnchor hedgerow overlap inside [-1, 1] x [-1, 1] at p = 0%
    const ax0 = st.x + Math.min(anchorMinXLocal * sign * st.scale, anchorMaxXLocal * sign * st.scale);
    const ax1 = st.x + Math.max(anchorMinXLocal * sign * st.scale, anchorMaxXLocal * sign * st.scale);
    const anchorBox0 = projectSpriteBox(
      kfs[0],
      (ax0 + ax1) * 0.5,
      st.y + 0.48 * st.scale,
      st.z - 0.04 * st.scale,
      ax1 - ax0,
      0.96 * st.scale,
    );
    const anchorVisNdcW = Number(
      Math.max(0, Math.min(1, anchorBox0.maxX) - Math.max(-1, anchorBox0.minX)).toFixed(3),
    );
    const anchorVisNdcH = Number(
      Math.max(0, Math.min(1, anchorBox0.maxY) - Math.max(-1, anchorBox0.minY)).toFixed(3),
    );

    // Gate B5: zero foreground forest trunk bisection of the winterberry stem across p ∈ [0, 0.25]
    let trunkBisections = 0;
    for (const kf of kfs.slice(0, 6)) {
      const p0v = new THREE.Vector3(st.x + rootLocalX * sign * st.scale, st.y, st.z).project(kf.cam);
      const p1v = new THREE.Vector3(
        st.x + perchLocalX * sign * st.scale,
        st.y + perchLocalY * st.scale,
        st.z,
      ).project(kf.cam);
      if (p0v.z > 1 || p1v.z > 1) continue;
      const sMinX = Math.min(p0v.x, p1v.x);
      const sMaxX = Math.max(p0v.x, p1v.x);
      const sMinY = Math.min(p0v.y, p1v.y);
      const sMaxY = Math.max(p0v.y, p1v.y);
      if (sMaxX < -1 || sMinX > 1 || sMaxY < -1 || sMinY > 1) continue;

      for (const trk of forestTrunks) {
        if (trk.renderOrder <= st.renderOrder) continue;
        const [tu0, tu1] = getTrunkContactU(trk.key, trk.flipX);
        const tw0 = trk.x + (tu0 - 0.5) * trk.width;
        const tw1 = trk.x + (tu1 - 0.5) * trk.width;
        const tb = projectSpriteBox(
          kf,
          (tw0 + tw1) * 0.5,
          trk.y,
          trk.z,
          Math.max(0.18, tw1 - tw0),
          trk.height,
        );
        if (!tb.inFront) continue;
        if (tb.maxX > sMinX && tb.minX < sMaxX && tb.maxY > sMinY && tb.minY < sMaxY) {
          trunkBisections++;
          violations.push({
            viewport: vp.name,
            progress: Number(kf.progress.toFixed(2)),
            ndcMinX: Number(sMinX.toFixed(3)),
            ndcMaxX: Number(sMaxX.toFixed(3)),
            ndcMinY: Number(sMinY.toFixed(3)),
            ndcMaxY: Number(sMaxY.toFixed(3)),
            reason: `Foreground trunk "${trk.id}" (ord=${trk.renderOrder}) bisects start winterberry stem (ord=${st.renderOrder}) at p=${kf.progress.toFixed(2)} on ${vp.name}`,
          });
        }
      }
    }

    perViewport.push({
      viewport: vp.name,
      progress: 0.0,
      ndcMinX: Number(box0.minX.toFixed(3)),
      ndcMaxX: Number(box0.maxX.toFixed(3)),
      ndcMinY: Number(box0.minY.toFixed(3)),
      ndcMaxY: Number(box0.maxY.toFixed(3)),
      silhouetteHeightVhPct,
      anchorVisNdcW,
      anchorVisNdcH,
      trunkBisections,
      pillClearancePx,
    });

    if (
      !box0.inFront ||
      box0.minX < -0.95 ||
      box0.maxX > 0.96 ||
      box0.minY < -0.94 ||
      box0.maxY > 0.95
    ) {
      violations.push({
        viewport: vp.name,
        progress: 0.0,
        ndcMinX: Number(box0.minX.toFixed(3)),
        ndcMaxX: Number(box0.maxX.toFixed(3)),
        ndcMinY: Number(box0.minY.toFixed(3)),
        ndcMaxY: Number(box0.maxY.toFixed(3)),
        pillClearancePx,
        reason: `Start cardinal silhouette outside safe bounds at t=0.0 on ${vp.name}: X=[${box0.minX.toFixed(3)}, ${box0.maxX.toFixed(3)}], Y=[${box0.minY.toFixed(3)}, ${box0.maxY.toFixed(3)}]`,
      });
    } else if (pillClearancePx !== undefined && pillClearancePx < 10) {
      violations.push({
        viewport: vp.name,
        progress: 0.0,
        ndcMinX: Number(box0.minX.toFixed(3)),
        ndcMaxX: Number(box0.maxX.toFixed(3)),
        ndcMinY: Number(box0.minY.toFixed(3)),
        ndcMaxY: Number(box0.maxY.toFixed(3)),
        pillClearancePx,
        reason: `Start cardinal bottom clears mobile scroll pill by only ${pillClearancePx}px (< 10px required)`,
      });
    }

    if (silhouetteHeightVhPct < 8.5) {
      violations.push({
        viewport: vp.name,
        progress: 0.0,
        ndcMinX: Number(box0.minX.toFixed(3)),
        ndcMaxX: Number(box0.maxX.toFixed(3)),
        ndcMinY: Number(box0.minY.toFixed(3)),
        ndcMaxY: Number(box0.maxY.toFixed(3)),
        reason: `Start cardinal silhouette too small at p=0.0 on ${vp.name}: ${silhouetteHeightVhPct.toFixed(1)}% vh (< 8.5% vh minimum)`,
      });
    }

    if (anchorVisNdcW < 0.12 || anchorVisNdcH < 0.12) {
      violations.push({
        viewport: vp.name,
        progress: 0.0,
        ndcMinX: Number(anchorBox0.minX.toFixed(3)),
        ndcMaxX: Number(anchorBox0.maxX.toFixed(3)),
        ndcMinY: Number(anchorBox0.minY.toFixed(3)),
        ndcMaxY: Number(anchorBox0.maxY.toFixed(3)),
        reason: `Start cardinal root anchor skirt insufficiently visible at p=0.0 on ${vp.name}: visible NDC ${anchorVisNdcW}x${anchorVisNdcH} (< 0.12 required, Inviolate A3)`,
      });
    }

    for (const kf of kfs) {
      const bb = projectSpriteBox(
        kf,
        st.x,
        st.y + (berryHBase * 0.5 - 0.05) * st.scale,
        st.z,
        berryWBase * st.scale,
        berryHBase * st.scale,
      );
      if (bb.inFront && bb.viewZ >= 1.65 && bb.maxX > -1 && bb.minX < 1 && bb.maxY > -1 && bb.minY < 1) {
        const r = ((bb.maxY - bb.minY) * 0.5 * vp.height) / ASSET_METRICS.berryHeightPx;
        if (r > maxTexelRatioBerry) maxTexelRatioBerry = r;
      }
      const bc = projectCard(kf);
      if (bc.inFront && bc.viewZ >= 1.65 && bc.maxX > -1 && bc.minX < 1 && bc.maxY > -1 && bc.minY < 1) {
        const r = ((bc.maxY - bc.minY) * 0.5 * vp.height) / cardOpaquePxH;
        if (r > maxTexelRatioCardinal) maxTexelRatioCardinal = r;
      }
    }
  }

  return {
    cardinalPos: 'start',
    violations,
    maxTexelRatioBerry: Number(maxTexelRatioBerry.toFixed(2)),
    maxTexelRatioCardinal: Number(maxTexelRatioCardinal.toFixed(2)),
    perViewport,
  };
}

/**
 * Node 4 Validator 5: World-Anchoring Invariance Validator.
 * Verifies every non-cardinal forest sprite (portal, band0, band1, band2, band3, tuft)
 * remains at IDENTICAL 3D world (x, y, z, scale) across all 4 viewports (ZERO window-width sliding!).
 */
export function validateWorldAnchoringPlan(
  plan: ScenePlan,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
): WorldAnchorViolation[] {
  const violations: WorldAnchorViolation[] = [];
  const rigs = viewports.map((vp) => ({ vp, rig: solveCameraRig(plan.cameraRigSpec, vp.aspect) }));

  for (const sp of plan.sprites) {
    if (sp.band === 'cardinalCluster') continue;
    const base = solveSpriteTransform(sp, rigs[0].rig);

    const hasOverrideField =
      (sp.narrowOffsetX !== undefined && Math.abs(sp.narrowOffsetX) > 1e-4) ||
      (sp.narrowScale !== undefined && Math.abs(sp.narrowScale - 1) > 1e-4) ||
      (sp.mobileX !== undefined && Math.abs(sp.mobileX - sp.x) > 1e-4) ||
      (sp.mobileZ !== undefined && Math.abs(sp.mobileZ - sp.z) > 1e-4) ||
      (sp.mobileYOffset !== undefined && Math.abs(sp.mobileYOffset) > 1e-4) ||
      (sp.mobileScale !== undefined && Math.abs(sp.mobileScale - 1) > 1e-4);

    if (hasOverrideField) {
      violations.push({
        id: sp.id,
        key: sp.key,
        band: sp.band,
        reason: `Non-cardinal forest sprite "${sp.id}" carries window-width responsive override fields`,
      });
      continue;
    }

    for (let i = 1; i < rigs.length; i++) {
      const tr = solveSpriteTransform(sp, rigs[i].rig);
      if (
        Math.abs(tr.x - base.x) > 1e-4 ||
        Math.abs(tr.y - base.y) > 1e-4 ||
        Math.abs(tr.z - base.z) > 1e-4 ||
        Math.abs(tr.scale - base.scale) > 1e-4
      ) {
        violations.push({
          id: sp.id,
          key: sp.key,
          band: sp.band,
          reason: `Forest sprite "${sp.id}" shifted between ${rigs[0].vp.name} and ${rigs[i].vp.name}`,
        });
        break;
      }
    }
  }

  return violations;
}

/**
 * Node 4 Validator 6: Strict Zero Trail-Spline Intersection Validator.
 * Checks every grounded tree, trunk, snow-mound, groundcover shrub, hero tree, and cardinal bush
 * footprint (using exact measured ground-level baseUNorm from metrics.json) against the painted
 * snow trail spline across all 4 viewports.
 */
export function validateTrailClearancePlan(
  plan: ScenePlan,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
): TrailIntersectionViolation[] {
  const violations: TrailIntersectionViolation[] = [];
  const seen = new Set<string>();

  for (const vp of viewports) {
    const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);

    const checkFootprint = (
      id: string,
      key: string,
      band: string,
      x: number,
      z: number,
      width: number,
      flipX: boolean,
      isTreeLike: boolean,
    ) => {
      const ts = sampleTrailAtZ(plan.trailSamples, z);
      if (!ts) return;
      const [bx0, bx1] = getSpriteBaseWorldSpanX(x, width, key, flipX);
      // Visual snow ruts occupy ~±0.58 * halfWidth of the ribbon; trees stay outside ±0.70 * halfWidth
      // and low groundcover shrubs stay outside ±0.56 * halfWidth!
      const trailClearHalfW = ts.halfWidth * (isTreeLike ? 0.70 : 0.56);
      const trailMinX = ts.x - trailClearHalfW;
      const trailMaxX = ts.x + trailClearHalfW;
      if (bx1 > trailMinX && bx0 < trailMaxX) {
        const dedup = `${band === 'cardinalCluster' || band === 'cardinal' ? vp.name : 'world'}|${id}`;
        if (seen.has(dedup)) return;
        seen.add(dedup);
        violations.push({
          viewport: band === 'cardinalCluster' || band === 'cardinal' ? vp.name : 'all',
          id,
          key,
          band,
          z: Number(z.toFixed(2)),
          trailX: Number(ts.x.toFixed(2)),
          trailClearHalfW: Number(trailClearHalfW.toFixed(2)),
          baseSpanX: [Number(bx0.toFixed(2)), Number(bx1.toFixed(2))],
          reason: `Grounded base [${bx0.toFixed(2)}, ${bx1.toFixed(2)}] intersects snow trail [${trailMinX.toFixed(2)}, ${trailMaxX.toFixed(2)}] at z=${z.toFixed(2)}m`,
        });
      }
    };

    for (const sp of plan.sprites) {
      if (sp.band === 'band2' || sp.band === 'band3') continue;
      const tr = solveSpriteTransform(sp, rig);
      const isTreeLike = sp.layerRole === 'opaque-tree' || sp.key === 'portal-birch-canopy-right';
      checkFootprint(sp.id, sp.key, sp.band, tr.x, tr.z, sp.width * tr.scale, sp.flipX, isTreeLike);
    }

    // Hero Christmas tree
    const treeW = plan.hero.height * spriteAspect('hero-christmas-tree');
    checkFootprint('hero#hero-christmas-tree', 'hero-christmas-tree', 'hero', plan.hero.pos[0], plan.hero.pos[2], treeW, false, true);

    // Cardinal berry bush
    const cTr = solveCardinalTransform(plan.cardinal, rig);
    const berryW =
      plan.cardinal.berryHeight *
      cTr.scale *
      (ASSET_METRICS.berryWidthPx / Math.max(1, ASSET_METRICS.berryHeightPx));
    checkFootprint('cardinal#shrub-winterberry-perch', 'shrub-winterberry-perch', 'cardinal', cTr.x, cTr.z, berryW, false, false);
  }

  return violations;
}

/**
 * Measures maximum absolute camera yaw around -Z (deg) & maximum lateral offset from snow trail (m)
 * across 21 stops & all 4 target viewports.
 */
export function validateCameraTrajectoryMetrics(
  plan: ScenePlan,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
  steps = 21,
): { maxAbsCameraYawDeg: number; maxCamTrailOffsetM: number } {
  const beats = Array.from({ length: steps }, (_, i) => Number((i / Math.max(1, steps - 1)).toFixed(3)));
  let maxAbsYaw = 0;
  let maxTrailOff = 0;

  for (const vp of viewports) {
    const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
    const kfs = buildTrajectoryCameras(rig, beats);
    for (const kf of kfs) {
      const yaw = Math.abs(computeCameraYawDeg(kf.pos, kf.look));
      if (yaw > maxAbsYaw) maxAbsYaw = yaw;
      const ts = sampleTrailAtZ(plan.trailSamples, kf.pos.z);
      if (ts) {
        const off = Math.abs(kf.pos.x - ts.x);
        if (off > maxTrailOff) maxTrailOff = off;
      }
    }
  }

  return {
    maxAbsCameraYawDeg: Number(maxAbsYaw.toFixed(2)),
    maxCamTrailOffsetM: Number(maxTrailOff.toFixed(2)),
  };
}

/**
 * Evaluates the exact shader near-camera emergency clip multiplier at a given camera-space depth.
 * Strictly confined behind the near-clip exit [0.20..0.45m] so every visible in-frustum corridor
 * conifer exits the viewport edges at 100% solid opacity (ZERO translucent ghost fading!).
 */
export function evalSpriteNearFadeAlpha(viewZ: number, enableNearFade: boolean): number {
  if (!enableNearFade) return 1.0;
  const t = THREE.MathUtils.clamp((viewZ - 0.20) / (0.45 - 0.20), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Node 4 Validator 7: Zero Near-Camera Ghost Fade Validator (Inviolate B3/C2).
 * Asserts no visible in-frustum corridor/portal/groundcover sprite drops below alpha >= 0.99
 * anywhere across p = 0.00..1.00 on all 4 AUDIT_VIEWPORTS.
 */
export function validateGhostFadePlan(
  plan: ScenePlan,
  viewports: readonly AuditViewport[] = AUDIT_VIEWPORTS,
  steps = 21,
): GhostFadeViolation[] {
  const beats = Array.from({ length: steps }, (_, i) => Number((i / Math.max(1, steps - 1)).toFixed(3)));
  const violations: GhostFadeViolation[] = [];
  const seen = new Set<string>();

  for (const vp of viewports) {
    const rig = solveCameraRig(plan.cameraRigSpec, vp.aspect);
    const kfs = buildTrajectoryCameras(rig, beats);
    for (const sp of plan.sprites) {
      if (sp.band === 'band3') continue;
      const tr = solveSpriteTransform(sp, rig);
      const w = sp.width * tr.scale;
      const h = sp.height * tr.scale;
      const yC = tr.y + sp.y * tr.scale;
      const nearFadeOn = sp.enableNearFade ?? false;
      for (const kf of kfs) {
        const b = projectSpriteBox(kf, tr.x, yC, tr.z, w, h);
        if (!b.inFront || b.viewZ < 0.45) continue;
        if (b.maxX <= -1.0 || b.minX >= 1.0 || b.maxY <= -1.0 || b.minY >= 1.0) continue;
        const effAlpha = sp.opacity * evalSpriteNearFadeAlpha(b.viewZ, nearFadeOn);
        if (effAlpha < 0.99) {
          const dedup = `${vp.name}|${sp.id}`;
          if (!seen.has(dedup)) {
            seen.add(dedup);
            violations.push({
              viewport: vp.name,
              progress: kf.progress,
              id: sp.id,
              key: sp.key,
              band: sp.band,
              viewZ: Number(b.viewZ.toFixed(2)),
              effectiveAlpha: Number(effAlpha.toFixed(3)),
              reason: `Visible in-frustum sprite "${sp.id}" dropped to alpha=${effAlpha.toFixed(3)} (<0.99) at viewZ=${b.viewZ.toFixed(2)}m`,
            });
          }
        }
      }
    }
  }
  return violations;
}

/**
 * Runs ALL shared Node 4 invariant validators on ANY ScenePlan and populates plan.stats.
 * Accepts optional precomputed `cachedExposureViolations` from a producer's self-healing loop
 * to avoid redundant 4-viewport x 21-stop sweeps while guaranteeing 100% fresh validation.
 */
export function runAllPlanValidators(
  plan: ScenePlan,
  cachedExposureViolations?: EdgeExposureViolation[],
): void {
  const exposureViolations =
    cachedExposureViolations ?? validateEdgeExposurePlan(plan, AUDIT_VIEWPORTS, 21);
  const layerRoleDetails = validateLayerRolesPlan(plan);
  const texel = validateTexelDensityPlan(plan, 1440, 900, 21);
  const cardinalViolations = validateCardinalVisibilityPlan(plan, AUDIT_VIEWPORTS);
  const worldAnchorViolations = validateWorldAnchoringPlan(plan, AUDIT_VIEWPORTS);
  const trailIntersectionViolations = validateTrailClearancePlan(plan, AUDIT_VIEWPORTS);
  const ghostFadeViolations = validateGhostFadePlan(plan, AUDIT_VIEWPORTS, 21);
  const camMetrics = validateCameraTrajectoryMetrics(plan, AUDIT_VIEWPORTS, 21);
  const heroObscuredAtStart = isHeroTreeObscuredAtStop(plan, 0.0, AUDIT_VIEWPORTS[0]);
  const heroObscuredAtStartMobile = isHeroTreeObscuredAtStop(plan, 0.0, AUDIT_VIEWPORTS[3]);

  plan.stats.exposureViolations = exposureViolations;
  plan.stats.layerRoleViolations = layerRoleDetails.length;
  plan.stats.layerRoleViolationDetails = layerRoleDetails;
  plan.stats.maxTexelRatio = texel.maxTexelRatio;
  plan.stats.worstTexelSprite = texel.worstSprite;
  plan.stats.cardinalViolations = cardinalViolations;
  plan.stats.worldAnchorViolations = worldAnchorViolations;
  plan.stats.trailIntersectionViolations = trailIntersectionViolations;
  plan.stats.ghostFadeViolations = ghostFadeViolations;
  plan.stats.maxAbsCameraYawDeg = camMetrics.maxAbsCameraYawDeg;
  plan.stats.maxCamTrailOffsetM = camMetrics.maxCamTrailOffsetM;
  plan.stats.heroObscuredAtStart = heroObscuredAtStart;
  plan.stats.heroObscuredAtStartMobile = heroObscuredAtStartMobile;
}
