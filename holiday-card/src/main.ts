import './styles/tokens.css';
import './styles/main.css';
import logomarkRaw from './assets/brand/logomark-sixseeds.svg?raw';
import logotypeRaw from './assets/brand/logotype-sixseeds.svg?raw';
import {
  DEFAULT_LAYOUT_REQUEST,
  type EdgeExposureViolation,
  type LayerRoleViolation,
  type ProceduralOpeningMode,
  type SceneLayoutRequest,
  type SceneMode,
} from './scene/layout/index';
import { evalWalkU, steadyWalkEase } from './scene/framing';
import {
  DEFAULT_CARD_LAYOUT,
  DEFAULT_WALK_DURATION_SEC,
  initScrollController,
  type CardLayoutMode,
  type PlaybackState,
} from './scene/scrollController';
import {
  type TrackedSprite,
  type validateCardinalVisibilityPlan,
  type validateRuntimeEdgeExposure,
} from './scene/validators';
import {
  CARDINAL_START_PRESETS,
  DEFAULT_LOOK,
  getDefaultDynamicsForMode,
  normalizeHexColor,
  WoodlandWorld,
  type AtmosphereDynamics,
  type AtmosphereLook,
  type BgTreesMode,
  type CardinalPositionMode,
  type CardinalSide,
  type CardinalStartPreset,
  type ClearingFogMode,
  type EndmarkMode,
  type LightsMode,
  type OrnamentsMode,
  type SkyStyleMode,
  type SnowStyleMode,
  type StarMode,
  type TopperMode,
  type TrailStyleMode,
  type TwilightMode,
  type WorldTelemetry,
} from './scene/woodlandWorld';

interface WoodlandDebugApi {
  validateEdgeExposure: (viewportLabel?: string) => EdgeExposureViolation[];
  validateLayerRoles: () => LayerRoleViolation[];
  validateCardinalVisibility: () => ReturnType<typeof validateCardinalVisibilityPlan>;
  validateCardinalFraming: () => ReturnType<WoodlandWorld['validateCardinalFraming']>;
  sweepEdgeExposure: (
    steps?: number,
    viewportLabel?: string,
  ) => {
    stepsChecked: number;
    spritesTracked: number;
    exposureViolations: EdgeExposureViolation[];
  };
  getTrackedSprites: () => readonly TrackedSprite[];
  getSkyAndLightAudit: () => ReturnType<WoodlandWorld['getSkyAndLightAudit']>;
  getHeroAndStarScreenRects: () => ReturnType<WoodlandWorld['getHeroAndStarScreenRects']>;
  getRenderStats: () => ReturnType<WoodlandWorld['getRenderStats']>;
  setPointerOffset: (nx: number, ny: number) => void;
  setMistTime: (sec: number) => void;
  setStarTime: (sec: number) => void;
  computeWalkVelocityProfile: () => {
    samples: Array<{
      p: number;
      tNorm: number;
      dpdt: number;
      dudp: number;
      combinedVelocity: number;
    }>;
    peakCombinedVelocity: number;
  };
  runValidator: typeof validateRuntimeEdgeExposure;
}

interface WoodlandWalkApi {
  ready: Promise<void>;
  whenTexturesReady: () => Promise<void>;
  setProgress: (p: number) => void;
  setWalkDurationSec: (sec: number) => void;
  setCardLayout: (card: CardLayoutMode) => void;
  triggerReplay: () => void;
  setDebug: (enabled: boolean) => void;
  setWireframe: (enabled: boolean) => void;
  setLayoutRequest: (partial: Partial<SceneLayoutRequest>) => void;
  setDynamics: (partial: Partial<AtmosphereDynamics>) => void;
  setLook: (partial: Partial<AtmosphereLook>) => void;
  resetDynamics: () => AtmosphereDynamics;
  getDynamics: () => AtmosphereDynamics;
  getLook: () => AtmosphereLook;
  validateEdgeExposure: (viewportLabel?: string) => EdgeExposureViolation[];
  sweepEdgeExposure: (
    steps?: number,
    viewportLabel?: string,
  ) => {
    stepsChecked: number;
    spritesTracked: number;
    exposureViolations: EdgeExposureViolation[];
  };
  getState: () => WorldTelemetry & {
    reducedMotion: boolean;
    playbackState: PlaybackState;
    walkDurationSec: number;
    cardLayout: CardLayoutMode;
    scrollY: number;
    maxScrollY: number;
    titleOpacity: string;
    titleColor: string;
  };
}

declare global {
  interface Window {
    __WOODLAND_WALK__?: WoodlandWalkApi;
    __WOODLAND_DEBUG__?: WoodlandDebugApi;
  }
}

function mountBrandLockup(): void {
  const container = document.getElementById('brand-lockup');
  if (!container) return;

  const parser = new DOMParser();
  const markSvg = parser.parseFromString(logomarkRaw, 'image/svg+xml').documentElement;
  markSvg.classList.add('brand-mark');
  markSvg.setAttribute('aria-hidden', 'true');

  const typeSvg = parser.parseFromString(logotypeRaw, 'image/svg+xml').documentElement;
  typeSvg.classList.add('brand-type');
  typeSvg.setAttribute('role', 'img');
  typeSvg.setAttribute('aria-label', 'Six Seeds');
  typeSvg.querySelectorAll('path').forEach((p) => {
    p.setAttribute('fill', '#6e563b');
  });

  container.replaceChildren(markSvg, typeSvg);
}

function parseOptionalNumber(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === '') return undefined;
  const val = Number(raw);
  return Number.isFinite(val) ? val : undefined;
}

function parseTwilightParams(
  twilightRaw: string | null,
  depthRaw: string | null,
): { twilightMode: TwilightMode; twilightDepth: number } {
  const depthOverride = parseOptionalNumber(depthRaw);
  if (twilightRaw === null || twilightRaw.trim() === '' || twilightRaw === 'auto') {
    return {
      twilightMode: 'auto',
      twilightDepth: depthOverride ?? DEFAULT_LOOK.twilightDepth,
    };
  }
  if (twilightRaw === 'day') {
    return { twilightMode: 'day', twilightDepth: depthOverride ?? DEFAULT_LOOK.twilightDepth };
  }
  if (twilightRaw === 'night') {
    return { twilightMode: 'night', twilightDepth: depthOverride ?? DEFAULT_LOOK.twilightDepth };
  }
  const num = Number(twilightRaw);
  if (Number.isFinite(num)) {
    if (num <= 0.001) {
      return { twilightMode: 'day', twilightDepth: depthOverride ?? DEFAULT_LOOK.twilightDepth };
    }
    return { twilightMode: 'night', twilightDepth: Math.max(0, Math.min(1, num)) };
  }
  return {
    twilightMode: DEFAULT_LOOK.twilightMode,
    twilightDepth: depthOverride ?? DEFAULT_LOOK.twilightDepth,
  };
}

async function bootstrap(): Promise<void> {
  mountBrandLockup();

  const canvas = document.getElementById('woodland-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;

  const params = new URLSearchParams(window.location.search);
  const pNum = parseOptionalNumber(params.get('p'));
  const initialProgress = pNum !== undefined ? Math.max(0, Math.min(1, pNum / 100)) : null;
  const autoplayEnabled = params.get('autoplay') !== '0';
  const walkSecParam = parseOptionalNumber(params.get('walkSec'));
  const initialWalkDurationSec = walkSecParam ?? DEFAULT_WALK_DURATION_SEC;
  const cardParam = (params.get('card') ?? '').toLowerCase();
  const initialCardLayout: CardLayoutMode =
    cardParam === 'c2' ||
    cardParam === 'c4' ||
    cardParam === 'c5' ||
    cardParam === 'c6d1' ||
    cardParam === 'c6d2' ||
    cardParam === 'c6d3' ||
    cardParam === 'c6d4' ||
    cardParam === 'c6d5' ||
    cardParam === 'c6c' ||
    cardParam === 'c6d'
      ? cardParam
      : DEFAULT_CARD_LAYOUT;

  const modeParam = params.get('mode');
  const seedParam = parseOptionalNumber(params.get('seed'));
  const densityParam = parseOptionalNumber(params.get('density'));
  const bendParam = parseOptionalNumber(params.get('bend'));
  const corridorParam = parseOptionalNumber(params.get('corridor'));
  const openingParam = params.get('opening');

  const initialMode: SceneMode =
    modeParam === 'manual'
      ? 'manual'
      : modeParam === 'procedural' ||
          seedParam !== undefined ||
          corridorParam !== undefined ||
          densityParam !== undefined ||
          bendParam !== undefined ||
          openingParam === 'keyhole' ||
          openingParam === 'obscured'
        ? 'procedural'
        : DEFAULT_LAYOUT_REQUEST.mode;
  const initialOpening: ProceduralOpeningMode =
    openingParam === 'keyhole'
      ? 'keyhole'
      : openingParam === 'obscured'
        ? 'obscured'
        : DEFAULT_LAYOUT_REQUEST.opening;

  const { twilightMode, twilightDepth } = parseTwilightParams(
    params.get('twilight'),
    params.get('twilightDepth'),
  );
  const twStartParam = parseOptionalNumber(params.get('twStart'));
  const twEndParam = parseOptionalNumber(params.get('twEnd'));
  const ornParam = params.get('ornaments');
  const initialOrnaments: OrnamentsMode =
    ornParam === 'minimal' || ornParam === 'full' ? ornParam : DEFAULT_LOOK.ornaments;
  const lightsParam = params.get('lights');
  const initialLights: LightsMode =
    lightsParam === 'warm-white' ? 'warm-white' : DEFAULT_LOOK.lights;
  const heroMistParam = parseOptionalNumber(params.get('heroMist'));
  const heroTwilightParam = parseOptionalNumber(params.get('heroTwilight'));
  const topperParam = params.get('topper');
  const starParam = params.get('star');
  // Support independent ?topper=on|off & ?star=upper-right|upper-left|off (plus legacy ?star=topper!)
  const initialTopper: TopperMode = topperParam === 'off' ? 'off' : DEFAULT_LOOK.topper;
  const initialStar: StarMode =
    starParam === 'upper-right' || starParam === 'upper-left'
      ? starParam
      : starParam === 'off' || starParam === 'topper'
        ? 'off'
        : DEFAULT_LOOK.star;
  const snowStyleParam = params.get('snowStyle');
  const initialSnowStyle: SnowStyleMode =
    snowStyleParam === 'dabs' ? 'dabs' : DEFAULT_LOOK.snowStyle;
  const skyParam = (params.get('sky') ?? '').toLowerCase();
  const initialSkyStyle: SkyStyleMode =
    skyParam === 'wash' || skyParam === 'procedural' || skyParam === 'proc-wash'
      ? skyParam
      : DEFAULT_LOOK.skyStyle;
  const trailParam = (params.get('trail') ?? '').toLowerCase();
  const initialTrailStyle: TrailStyleMode =
    trailParam === 'classic' ? 'classic' : DEFAULT_LOOK.trailStyle;
  const fsCurveParam = parseOptionalNumber(params.get('fsCurve'));
  const fsRimParam = parseOptionalNumber(params.get('fsRim'));
  const fsTintParam = parseOptionalNumber(params.get('fsTint'));
  const fsCadenceParam = parseOptionalNumber(params.get('fsCadence'));
  const fsFadeParam = parseOptionalNumber(params.get('fsFade'));
  const paperGrainParam = parseOptionalNumber(params.get('paperGrain'));
  const bgStainParam = parseOptionalNumber(params.get('bgStain'));
  const dofParam = parseOptionalNumber(params.get('dof'));
  const snowDofParam = parseOptionalNumber(params.get('snowDof'));
  const topperRadiusParam = parseOptionalNumber(params.get('topperRadius'));
  const topperGlowParam = parseOptionalNumber(params.get('topperGlow'));
  const treeLodParam = (params.get('treeLod') ?? '').toLowerCase();
  const initialTreeLod = treeLodParam === 'on' || treeLodParam === '1' || treeLodParam === 'true';
  const lodNearParam = parseOptionalNumber(params.get('lodNear'));
  const lodFarParam = parseOptionalNumber(params.get('lodFar'));
  const lodRimParam = parseOptionalNumber(params.get('lodRim'));
  const lodMottleParam = parseOptionalNumber(params.get('lodMottle'));
  const lodStainParam = parseOptionalNumber(params.get('lodStain'));
  const lodKnockoutParam = (params.get('lodKnockout') ?? '').toLowerCase();
  const initialLodKnockout =
    lodKnockoutParam === 'off' || lodKnockoutParam === '0' || lodKnockoutParam === 'false'
      ? false
      : DEFAULT_LOOK.lodKnockout;
  const bgTreesParam = (params.get('bgTrees') ?? '').toLowerCase();
  const initialBgTrees: BgTreesMode =
    bgTreesParam === 'lod-wash' ? 'lod-wash' : DEFAULT_LOOK.bgTrees;
  const washMergeParam = parseOptionalNumber(params.get('washMerge'));
  const washLayerStepParam = parseOptionalNumber(params.get('washLayerStep'));
  const giShadowParam = parseOptionalNumber(params.get('giShadow'));
  const castShadowParam = parseOptionalNumber(params.get('castShadow'));
  const clearingFogParam = (params.get('clearingFog') ?? '').toLowerCase();
  const initialClearingFog: ClearingFogMode =
    clearingFogParam === 'linear' ||
    clearingFogParam === 'bowl' ||
    clearingFogParam === 'valley' ||
    clearingFogParam === 'particles' ||
    clearingFogParam === 'dissolve' ||
    clearingFogParam === 'dissolve-ribbons'
      ? clearingFogParam
      : DEFAULT_LOOK.clearingFog;
  const mistDissolveHParam = parseOptionalNumber(params.get('mistDissolveH'));
  const mistDissolveAmtParam = parseOptionalNumber(params.get('mistDissolveAmt'));
  const wispRibbonsParam = parseOptionalNumber(params.get('wispRibbons'));
  const clutterDensityParam = parseOptionalNumber(params.get('clutterDensity'));
  const snowdriftsParam = parseOptionalNumber(params.get('snowdrifts'));
  const initialNightFogColor = normalizeHexColor(
    params.get('nightFogColor'),
    DEFAULT_LOOK.nightFogColor,
  );
  const nightFogValueParam = parseOptionalNumber(params.get('nightFogValue'));
  const initialNightGroundColor = normalizeHexColor(
    params.get('nightGroundColor'),
    DEFAULT_LOOK.nightGroundColor,
  );
  const nightGroundValueParam = parseOptionalNumber(params.get('nightGroundValue'));
  const groundFogMatchParam = parseOptionalNumber(params.get('groundFogMatch'));
  const treeGroundGlowParam = parseOptionalNumber(params.get('treeGroundGlow'));
  const treeGroundRadiusParam = parseOptionalNumber(params.get('treeGroundRadius'));
  const treeGroundFalloffParam = parseOptionalNumber(params.get('treeGroundFalloff'));
  const initialTreeGroundColor = normalizeHexColor(
    params.get('treeGroundColor'),
    DEFAULT_LOOK.treeGroundColor,
  );
  const cardinalPosParam = (params.get('cardinalPos') ?? '').toLowerCase();
  const initialCardinalPos: CardinalPositionMode =
    cardinalPosParam === 'end' || cardinalPosParam === 'start'
      ? cardinalPosParam
      : DEFAULT_LOOK.cardinalPos;
  const cardinalPresetParam = (params.get('cardinalPreset') ?? '').toLowerCase();
  const initialCardinalPreset: CardinalStartPreset =
    cardinalPresetParam === 'left-birch' ||
    cardinalPresetParam === 'mid-guide' ||
    cardinalPresetParam === 'right-portal'
      ? cardinalPresetParam
      : DEFAULT_LOOK.cardinalPreset;
  const cardinalPresetDefaults = CARDINAL_START_PRESETS[initialCardinalPreset];
  const cardinalSideParam = (params.get('cardinalSide') ?? '').toLowerCase();
  const initialCardinalSide: CardinalSide =
    cardinalSideParam === 'left' || cardinalSideParam === 'right'
      ? cardinalSideParam
      : cardinalPresetDefaults.side;
  const cardinalZParam = parseOptionalNumber(params.get('cardinalZ'));
  const cardinalXParam = parseOptionalNumber(params.get('cardinalX'));
  const cardinalYParam = parseOptionalNumber(params.get('cardinalY'));
  const cardinalScaleParam = parseOptionalNumber(params.get('cardinalScale'));
  const c6ShiftParam = parseOptionalNumber(params.get('c6Shift'));
  const endmarkParam = (params.get('endmark') ?? '').toLowerCase();
  const initialEndmark: EndmarkMode =
    endmarkParam === 'colored' || endmarkParam === 'mono' || endmarkParam === 'off'
      ? endmarkParam
      : DEFAULT_LOOK.endmark;
  const selectTextParam = (params.get('selectText') ?? '').toLowerCase();
  const initialSelectText =
    selectTextParam === '1' || selectTextParam === 'true' || selectTextParam === 'on'
      ? true
      : selectTextParam === '0' || selectTextParam === 'false' || selectTextParam === 'off'
        ? false
        : DEFAULT_LOOK.selectText;

  // Stamp dataset attributes synchronously before WebGL init so non-default ?card= & reduced-motion never flash!
  const viewportStage = document.getElementById('viewport-stage');
  if (viewportStage) {
    viewportStage.dataset.card = initialCardLayout;
    viewportStage.dataset.endmark = initialEndmark;
    viewportStage.dataset.selectText = initialSelectText ? 'true' : 'false';
  }

  const initialStudioOpen =
    !import.meta.env.VITE_CARD_DIST && params.has('studioOpen')
      ? (params.get('studioOpen') ?? '')
      : null;
  const initialDebug = !import.meta.env.VITE_CARD_DIST && params.get('debug') === '1';
  const initialWire = !import.meta.env.VITE_CARD_DIST && params.get('wire') === '1';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const modeDefaultDynamics = getDefaultDynamicsForMode(initialMode);
  const world = new WoodlandWorld(
    canvas,
    reducedMotion,
    {
      mode: initialMode,
      seed: seedParam ?? DEFAULT_LAYOUT_REQUEST.seed,
      density: densityParam ?? DEFAULT_LAYOUT_REQUEST.density,
      trailBend: bendParam ?? DEFAULT_LAYOUT_REQUEST.trailBend,
      corridorWidth: corridorParam ?? DEFAULT_LAYOUT_REQUEST.corridorWidth,
      opening: initialOpening,
    },
    {
      snowSpeed: parseOptionalNumber(params.get('snowSpeed')) ?? modeDefaultDynamics.snowSpeed,
      snowDensity: parseOptionalNumber(params.get('snowDensity')) ?? modeDefaultDynamics.snowDensity,
      snowDrift: parseOptionalNumber(params.get('snowDrift')) ?? modeDefaultDynamics.snowDrift,
      snowSize: parseOptionalNumber(params.get('snowSize')) ?? modeDefaultDynamics.snowSize,
      windSpeed: parseOptionalNumber(params.get('windSpeed')) ?? modeDefaultDynamics.windSpeed,
      windStrength: parseOptionalNumber(params.get('windStrength')) ?? modeDefaultDynamics.windStrength,
    },
    {
      twilightMode,
      twilightDepth,
      twStart: twStartParam ?? DEFAULT_LOOK.twStart,
      twEnd: twEndParam ?? DEFAULT_LOOK.twEnd,
      heroTwilight: heroTwilightParam ?? DEFAULT_LOOK.heroTwilight,
      ornaments: initialOrnaments,
      lights: initialLights,
      heroMist: heroMistParam ?? DEFAULT_LOOK.heroMist,
      topper: initialTopper,
      star: initialStar,
      snowStyle: initialSnowStyle,
      skyStyle: initialSkyStyle,
      trailStyle: initialTrailStyle,
      footstepResponse: fsCurveParam ?? DEFAULT_LOOK.footstepResponse,
      footstepRim: fsRimParam ?? DEFAULT_LOOK.footstepRim,
      footstepTint: fsTintParam ?? DEFAULT_LOOK.footstepTint,
      footstepCadence: fsCadenceParam ?? DEFAULT_LOOK.footstepCadence,
      footstepFade: fsFadeParam ?? DEFAULT_LOOK.footstepFade,
      paperGrain: paperGrainParam ?? DEFAULT_LOOK.paperGrain,
      bgStain: bgStainParam ?? DEFAULT_LOOK.bgStain,
      dof: dofParam ?? DEFAULT_LOOK.dof,
      snowDof: snowDofParam ?? DEFAULT_LOOK.snowDof,
      topperRadius: topperRadiusParam ?? DEFAULT_LOOK.topperRadius,
      topperGlow: topperGlowParam ?? DEFAULT_LOOK.topperGlow,
      treeLod: initialTreeLod,
      lodNear: lodNearParam ?? DEFAULT_LOOK.lodNear,
      lodFar: lodFarParam ?? DEFAULT_LOOK.lodFar,
      lodRim: lodRimParam ?? DEFAULT_LOOK.lodRim,
      lodMottle: lodMottleParam ?? DEFAULT_LOOK.lodMottle,
      lodStain: lodStainParam ?? DEFAULT_LOOK.lodStain,
      lodKnockout: initialLodKnockout,
      bgTrees: initialBgTrees,
      washMerge: washMergeParam ?? DEFAULT_LOOK.washMerge,
      washLayerStep: washLayerStepParam ?? DEFAULT_LOOK.washLayerStep,
      giShadow: giShadowParam ?? DEFAULT_LOOK.giShadow,
      castShadow: castShadowParam ?? DEFAULT_LOOK.castShadow,
      clearingFog: initialClearingFog,
      mistDissolveH: mistDissolveHParam ?? DEFAULT_LOOK.mistDissolveH,
      mistDissolveAmt: mistDissolveAmtParam ?? DEFAULT_LOOK.mistDissolveAmt,
      wispRibbons: wispRibbonsParam ?? DEFAULT_LOOK.wispRibbons,
      clutterDensity: clutterDensityParam ?? DEFAULT_LOOK.clutterDensity,
      snowdrifts: snowdriftsParam ?? DEFAULT_LOOK.snowdrifts,
      nightFogColor: initialNightFogColor,
      nightFogValue: nightFogValueParam ?? DEFAULT_LOOK.nightFogValue,
      nightGroundColor: initialNightGroundColor,
      nightGroundValue: nightGroundValueParam ?? DEFAULT_LOOK.nightGroundValue,
      groundFogMatch: groundFogMatchParam ?? DEFAULT_LOOK.groundFogMatch,
      treeGroundGlow: treeGroundGlowParam ?? DEFAULT_LOOK.treeGroundGlow,
      treeGroundRadius: treeGroundRadiusParam ?? DEFAULT_LOOK.treeGroundRadius,
      treeGroundFalloff: treeGroundFalloffParam ?? DEFAULT_LOOK.treeGroundFalloff,
      treeGroundColor: initialTreeGroundColor,
      cardinalPos: initialCardinalPos,
      cardinalPreset: initialCardinalPreset,
      cardinalSide: initialCardinalSide,
      cardinalZ: cardinalZParam ?? cardinalPresetDefaults.z,
      cardinalX: cardinalXParam ?? cardinalPresetDefaults.x,
      cardinalY: cardinalYParam ?? cardinalPresetDefaults.y,
      cardinalScale: cardinalScaleParam ?? cardinalPresetDefaults.scale,
      c6Shift: c6ShiftParam ?? DEFAULT_LOOK.c6Shift,
      endmark: initialEndmark,
      selectText: initialSelectText,
    },
    initialDebug,
  );
  world.setCardLayoutMode(initialCardLayout);

  let resolveReady!: () => void;
  const readyPromise = new Promise<void>((res) => {
    resolveReady = res;
  });

  let setProgressImpl = (_p: number) => {};
  let setWalkDurationSecImpl = (_sec: number, _persist?: boolean) => {};
  let getWalkDurationSecImpl = (): number => initialWalkDurationSec;
  let setCardLayoutImpl = (_card: CardLayoutMode, _persist?: boolean) => {};
  let getCardLayoutImpl = (): CardLayoutMode => initialCardLayout;
  let triggerReplayImpl = () => {};
  let getPlaybackStateImpl = (): PlaybackState => (reducedMotion ? 'SETTLED' : 'USER_SCRUBBING');
  let setDebugImpl = (_enabled: boolean, _persist?: boolean) => {};
  let setWireframeImpl = (_enabled: boolean, _persist?: boolean) => {};
  let setLayoutRequestImpl = (_partial: Partial<SceneLayoutRequest>, _persist?: boolean) => {};
  let setDynamicsImpl = (_partial: Partial<AtmosphereDynamics>, _persist?: boolean) => {};
  let setLookImpl = (_partial: Partial<AtmosphereLook>, _persist?: boolean) => {};
  let resetDynamicsImpl = (): AtmosphereDynamics => world.resetDynamics();

  window.__WOODLAND_WALK__ = {
    ready: readyPromise,
    whenTexturesReady: () => world.waitForPendingTextures(),
    setProgress: (p: number) => setProgressImpl(p),
    setWalkDurationSec: (sec: number) => setWalkDurationSecImpl(sec, true),
    setCardLayout: (card: CardLayoutMode) => setCardLayoutImpl(card, true),
    triggerReplay: () => triggerReplayImpl(),
    setDebug: (enabled: boolean) => setDebugImpl(enabled, true),
    setWireframe: (enabled: boolean) => setWireframeImpl(enabled, true),
    setLayoutRequest: (partial: Partial<SceneLayoutRequest>) => setLayoutRequestImpl(partial, true),
    setDynamics: (partial: Partial<AtmosphereDynamics>) => setDynamicsImpl(partial, true),
    setLook: (partial: Partial<AtmosphereLook>) => setLookImpl(partial, true),
    resetDynamics: () => resetDynamicsImpl(),
    getDynamics: () => world.getDynamics(),
    getLook: () => world.getLook(),
    validateEdgeExposure: (viewportLabel?: string) => world.validateEdgeExposure(viewportLabel),
    sweepEdgeExposure: (steps?: number, viewportLabel?: string) =>
      world.sweepEdgeExposure(steps, viewportLabel),
    getState: () => {
      const titleEl = document.getElementById('greeting-title');
      const titleStyle = titleEl ? getComputedStyle(titleEl) : null;
      return {
        ...world.getTelemetry(),
        reducedMotion,
        playbackState: getPlaybackStateImpl(),
        walkDurationSec: getWalkDurationSecImpl(),
        cardLayout: getCardLayoutImpl(),
        scrollY: Math.round(window.scrollY),
        maxScrollY: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
        titleOpacity: titleStyle ? titleStyle.opacity : '0',
        titleColor: titleStyle ? titleStyle.color : '',
      };
    },
  };

  let createStudio: typeof import('./scene/studioController').createStudioController | undefined;
  if (!import.meta.env.VITE_CARD_DIST) {
    const [, studioMod, validatorsMod] = await Promise.all([
      import('./styles/studio.css'),
      import('./scene/studioController'),
      import('./scene/validators'),
    ]);
    createStudio = studioMod.createStudioController;
    window.__WOODLAND_DEBUG__ = {
      validateEdgeExposure: (viewportLabel?: string) => world.validateEdgeExposure(viewportLabel),
      validateLayerRoles: () => world.validateLayerRoles(),
      validateCardinalVisibility: () => validatorsMod.validateCardinalVisibilityPlan(world.getScenePlan()),
      validateCardinalFraming: () => world.validateCardinalFraming(),
      sweepEdgeExposure: (steps?: number, viewportLabel?: string) =>
        world.sweepEdgeExposure(steps, viewportLabel),
      getTrackedSprites: () => world.getTrackedSprites(),
      getSkyAndLightAudit: () => world.getSkyAndLightAudit(),
      getHeroAndStarScreenRects: () => world.getHeroAndStarScreenRects(),
      getRenderStats: () => world.getRenderStats(),
      setPointerOffset: (nx: number, ny: number) => {
        world.setPointerOffset(nx, ny);
        world.update(0.08, world.getTelemetry().progress);
        world.render();
      },
      setMistTime: (sec: number) => {
        world.setMistTime(sec);
        world.render();
      },
      setStarTime: (sec: number) => {
        world.setStarTime(sec);
        world.render();
      },
      computeWalkVelocityProfile: () => {
        const inv = (tp: number): number => {
          let lo = 0;
          let hi = 1;
          for (let i = 0; i < 40; i++) {
            const m = (lo + hi) * 0.5;
            if (steadyWalkEase(m) < tp) lo = m;
            else hi = m;
          }
          return (lo + hi) * 0.5;
        };
        const eps = 1e-4;
        const samples = [0.05, 0.25, 0.5, 0.75, 0.92].map((p) => {
          const t = inv(p);
          const dpdt =
            (steadyWalkEase(Math.min(1, t + eps)) - steadyWalkEase(Math.max(0, t - eps))) /
            (2 * eps);
          const dudp =
            (evalWalkU(Math.min(1, p + eps)) - evalWalkU(Math.max(0, p - eps))) / (2 * eps);
          return {
            p,
            tNorm: Number(t.toFixed(3)),
            dpdt: Number(dpdt.toFixed(3)),
            dudp: Number(dudp.toFixed(3)),
            combinedVelocity: Number((dpdt * dudp).toFixed(3)),
          };
        });
        const peakCombinedVelocity = Math.max(...samples.map((s) => s.combinedVelocity));
        return { samples, peakCombinedVelocity };
      },
      runValidator: validatorsMod.validateRuntimeEdgeExposure,
    };
  }

  await world.init();

  const controller = initScrollController({
    world,
    reducedMotion,
    initialProgress,
    autoplayEnabled,
    initialWalkDurationSec,
    initialCardLayout,
    initialStudioOpen,
    createStudio,
  });

  setProgressImpl = controller.setProgress;
  setWalkDurationSecImpl = controller.setWalkDurationSec;
  getWalkDurationSecImpl = controller.getWalkDurationSec;
  setCardLayoutImpl = controller.setCardLayout;
  getCardLayoutImpl = controller.getCardLayout;
  triggerReplayImpl = controller.triggerReplay;
  getPlaybackStateImpl = controller.getPlaybackState;
  setDebugImpl = controller.setDebug;
  setWireframeImpl = controller.setWireframe;
  setLayoutRequestImpl = controller.setLayoutRequest;
  setDynamicsImpl = controller.setDynamics;
  setLookImpl = controller.setLook;
  resetDynamicsImpl = controller.resetDynamics;

  // Hydrate initial URL flags without mutating window.location.search on page load!
  if (!import.meta.env.VITE_CARD_DIST) {
    if (initialWire) controller.setWireframe(true, false);
    if (initialDebug) controller.setDebug(true, false);
  }

  resolveReady();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void bootstrap();
  });
} else {
  void bootstrap();
}
