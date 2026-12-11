import { DEFAULT_LAYOUT_REQUEST, SEED_PRESETS, type SceneLayoutRequest } from './layout/index';
import type { CardLayoutMode } from './scrollController';
import {
  CARDINAL_START_PRESETS,
  CONCEPT_WASH_PRESET,
  DEFAULT_LOOK,
  FOOTSTEP_PRESETS,
  NIGHT_GROUND_LIGHT_PRESETS,
  getDefaultDynamicsForMode,
  type AtmosphereDynamics,
  type AtmosphereLook,
  type CardinalStartPreset,
  type WoodlandWorld,
} from './woodlandWorld';

export interface StudioControllerDeps {
  world: WoodlandWorld;
  viewportStage: HTMLElement | null;
  initialStudioOpen: string | null;
  defaultCardLayout: CardLayoutMode;
  defaultWalkDurationSec: number;
  isC6CardLayout: (card: CardLayoutMode) => boolean;
  getCardLayout: () => CardLayoutMode;
  getWalkDurationSec: () => number;
  getProgress: () => number;
  setCardLayout: (card: CardLayoutMode, persist?: boolean) => void;
  setWalkDurationSec: (sec: number, persist?: boolean, immediateUrl?: boolean) => void;
  triggerReplay: (forceAutoplay?: boolean) => void;
  setDebug: (enabled: boolean, persist?: boolean) => void;
  setWireframe: (enabled: boolean, persist?: boolean) => void;
  applyLayoutRequest: (
    next: Partial<SceneLayoutRequest>,
    persist?: boolean,
    immediateUrl?: boolean,
  ) => void;
  applyDynamics: (
    next: Partial<AtmosphereDynamics>,
    persist?: boolean,
    immediateUrl?: boolean,
  ) => void;
  applyLook: (
    next: Partial<AtmosphereLook>,
    persist?: boolean,
    immediateUrl?: boolean,
  ) => void;
  resetDynamics: (persist?: boolean) => AtmosphereDynamics;
  resetAll: () => void;
  updateGreetingTwilightInk: () => void;
}

export interface StudioControllerHandle {
  syncControls: () => void;
  updateDebugHud: () => void;
  scheduleUrlSync: (immediate?: boolean) => void;
  setVisible: (visible: boolean) => void;
  applyInitialOpen: () => void;
  resetOpenOverrideToDefaults: () => void;
}

export function createStudioController(deps: StudioControllerDeps): StudioControllerHandle {
  const {
    world,
    viewportStage,
    initialStudioOpen,
    defaultCardLayout,
    defaultWalkDurationSec,
    isC6CardLayout,
    getCardLayout,
    getWalkDurationSec,
    getProgress,
    setCardLayout,
    setWalkDurationSec,
    triggerReplay,
    setDebug,
    setWireframe,
    applyLayoutRequest,
    applyDynamics,
    applyLook,
    resetDynamics,
    resetAll,
    updateGreetingTwilightInk,
  } = deps;

  const studioRoot = document.getElementById('studio-corner') as HTMLElement | null;
  const btnStudioRestart = document.getElementById('btn-studio-restart') as HTMLButtonElement | null;
  const btnStudioClose = document.getElementById('btn-studio-close') as HTMLButtonElement | null;
  const btnModeManual = document.getElementById('btn-mode-manual') as HTMLButtonElement | null;
  const btnModeProcedural = document.getElementById('btn-mode-procedural') as HTMLButtonElement | null;
  const proceduralControls = document.getElementById('studio-procedural-controls') as HTMLElement | null;
  const btnOpeningKeyhole = document.getElementById('btn-opening-keyhole') as HTMLButtonElement | null;
  const btnOpeningObscured = document.getElementById('btn-opening-obscured') as HTMLButtonElement | null;
  const btnSeedPrev = document.getElementById('btn-seed-prev') as HTMLButtonElement | null;
  const btnSeedNext = document.getElementById('btn-seed-next') as HTMLButtonElement | null;
  const studioSeedVal = document.getElementById('studio-seed-value') as HTMLElement | null;
  const studioPresetsEl = document.getElementById('studio-presets') as HTMLElement | null;
  const sliderDensity = document.getElementById('slider-density') as HTMLInputElement | null;
  const studioDensityVal = document.getElementById('studio-density-val') as HTMLElement | null;
  const sliderBend = document.getElementById('slider-bend') as HTMLInputElement | null;
  const studioBendVal = document.getElementById('studio-bend-val') as HTMLElement | null;
  const sliderCorridor = document.getElementById('slider-corridor') as HTMLInputElement | null;
  const studioCorridorVal = document.getElementById('studio-corridor-val') as HTMLElement | null;

  const btnCardC2 = document.getElementById('btn-card-c2') as HTMLButtonElement | null;
  const btnCardC4 = document.getElementById('btn-card-c4') as HTMLButtonElement | null;
  const btnCardC5 = document.getElementById('btn-card-c5') as HTMLButtonElement | null;
  const btnCardC6d1 = document.getElementById('btn-card-c6d1') as HTMLButtonElement | null;
  const btnCardC6d2 = document.getElementById('btn-card-c6d2') as HTMLButtonElement | null;
  const btnCardC6d3 = document.getElementById('btn-card-c6d3') as HTMLButtonElement | null;
  const btnCardC6d4 = document.getElementById('btn-card-c6d4') as HTMLButtonElement | null;
  const btnCardC6d5 = document.getElementById('btn-card-c6d5') as HTMLButtonElement | null;
  const btnCardC6c = document.getElementById('btn-card-c6c') as HTMLButtonElement | null;
  const btnCardC6d = document.getElementById('btn-card-c6d') as HTMLButtonElement | null;
  const btnEndmarkColored = document.getElementById('btn-endmark-colored') as HTMLButtonElement | null;
  const btnEndmarkMono = document.getElementById('btn-endmark-mono') as HTMLButtonElement | null;
  const btnEndmarkOff = document.getElementById('btn-endmark-off') as HTMLButtonElement | null;
  const btnSelectTextOff = document.getElementById('btn-selecttext-off') as HTMLButtonElement | null;
  const btnSelectTextOn = document.getElementById('btn-selecttext-on') as HTMLButtonElement | null;
  const c6ShiftRow = document.getElementById('studio-c6-shift-row') as HTMLElement | null;
  const sliderC6Shift = document.getElementById('ctrl-c6-shift') as HTMLInputElement | null;
  const valC6Shift = document.getElementById('val-c6-shift') as HTMLOutputElement | null;

  const btnTwilightDay = document.getElementById('btn-twilight-day') as HTMLButtonElement | null;
  const btnTwilightAuto = document.getElementById('btn-twilight-auto') as HTMLButtonElement | null;
  const btnTwilightNight = document.getElementById('btn-twilight-night') as HTMLButtonElement | null;
  const twilightAutoControls = document.getElementById('studio-twilight-auto-controls') as HTMLElement | null;
  const twilightDepthControls = document.getElementById('studio-twilight-depth-controls') as HTMLElement | null;
  const nightDayHint = document.getElementById('studio-night-day-hint') as HTMLElement | null;
  const sliderTwStart = document.getElementById('ctrl-tw-start') as HTMLInputElement | null;
  const valTwStart = document.getElementById('val-tw-start') as HTMLOutputElement | null;
  const sliderTwEnd = document.getElementById('ctrl-tw-end') as HTMLInputElement | null;
  const valTwEnd = document.getElementById('val-tw-end') as HTMLOutputElement | null;
  const btnSkyWash = document.getElementById('btn-sky-wash') as HTMLButtonElement | null;
  const btnSkyProcWash = document.getElementById('btn-sky-proc-wash') as HTMLButtonElement | null;
  const btnSkyProcedural = document.getElementById('btn-sky-procedural') as HTMLButtonElement | null;
  const btnOrnamentsOff = document.getElementById('btn-ornaments-off') as HTMLButtonElement | null;
  const btnOrnamentsMinimal = document.getElementById('btn-ornaments-minimal') as HTMLButtonElement | null;
  const btnOrnamentsFull = document.getElementById('btn-ornaments-full') as HTMLButtonElement | null;
  const btnLightsC7 = document.getElementById('btn-lights-c7') as HTMLButtonElement | null;
  const btnLightsWarm = document.getElementById('btn-lights-warm') as HTMLButtonElement | null;
  const btnTopperOn = document.getElementById('btn-topper-on') as HTMLButtonElement | null;
  const btnTopperOff = document.getElementById('btn-topper-off') as HTMLButtonElement | null;
  const topperControls = document.getElementById('studio-topper-controls') as HTMLElement | null;
  const sliderTopperRadius = document.getElementById('ctrl-topper-radius') as HTMLInputElement | null;
  const valTopperRadius = document.getElementById('val-topper-radius') as HTMLOutputElement | null;
  const sliderTopperGlow = document.getElementById('ctrl-topper-glow') as HTMLInputElement | null;
  const valTopperGlow = document.getElementById('val-topper-glow') as HTMLOutputElement | null;
  const btnCardinalEnd = document.getElementById('btn-cardinal-end') as HTMLButtonElement | null;
  const btnCardinalStart = document.getElementById('btn-cardinal-start') as HTMLButtonElement | null;
  const cardinalStartControls = document.getElementById('studio-cardinal-start-controls') as HTMLElement | null;
  const btnCardinalPresetRight = document.getElementById('btn-cardinal-preset-right') as HTMLButtonElement | null;
  const btnCardinalPresetLeft = document.getElementById('btn-cardinal-preset-left') as HTMLButtonElement | null;
  const btnCardinalPresetMid = document.getElementById('btn-cardinal-preset-mid') as HTMLButtonElement | null;
  const btnCardinalSideRight = document.getElementById('btn-cardinal-side-right') as HTMLButtonElement | null;
  const btnCardinalSideLeft = document.getElementById('btn-cardinal-side-left') as HTMLButtonElement | null;
  const btnCardinalStartReset = document.getElementById('btn-cardinal-start-reset') as HTMLButtonElement | null;
  const sliderCardinalZ = document.getElementById('ctrl-cardinal-z') as HTMLInputElement | null;
  const valCardinalZ = document.getElementById('val-cardinal-z') as HTMLOutputElement | null;
  const sliderCardinalX = document.getElementById('ctrl-cardinal-x') as HTMLInputElement | null;
  const valCardinalX = document.getElementById('val-cardinal-x') as HTMLOutputElement | null;
  const sliderCardinalY = document.getElementById('ctrl-cardinal-y') as HTMLInputElement | null;
  const valCardinalY = document.getElementById('val-cardinal-y') as HTMLOutputElement | null;
  const sliderCardinalScale = document.getElementById('ctrl-cardinal-scale') as HTMLInputElement | null;
  const valCardinalScale = document.getElementById('val-cardinal-scale') as HTMLOutputElement | null;
  const btnStarRight = document.getElementById('btn-star-right') as HTMLButtonElement | null;
  const btnStarLeft = document.getElementById('btn-star-left') as HTMLButtonElement | null;
  const btnStarOff = document.getElementById('btn-star-off') as HTMLButtonElement | null;
  const btnSnowClumps = document.getElementById('btn-snow-clumps') as HTMLButtonElement | null;
  const btnSnowDabs = document.getElementById('btn-snow-dabs') as HTMLButtonElement | null;
  const btnTrailClassic = document.getElementById('btn-trail-classic') as HTMLButtonElement | null;
  const btnTrailFootsteps = document.getElementById('btn-trail-footsteps') as HTMLButtonElement | null;
  const footstepControls = document.getElementById('studio-footstep-controls') as HTMLElement | null;
  const btnFsPresetDefault = document.getElementById('btn-fs-preset-default') as HTMLButtonElement | null;
  const btnFsPresetPuddles = document.getElementById('btn-fs-preset-puddles') as HTMLButtonElement | null;
  const btnFsPresetSplash = document.getElementById('btn-fs-preset-splash') as HTMLButtonElement | null;
  const sliderFsCurve = document.getElementById('ctrl-fs-curve') as HTMLInputElement | null;
  const valFsCurve = document.getElementById('val-fs-curve') as HTMLOutputElement | null;
  const sliderFsRim = document.getElementById('ctrl-fs-rim') as HTMLInputElement | null;
  const valFsRim = document.getElementById('val-fs-rim') as HTMLOutputElement | null;
  const sliderFsTint = document.getElementById('ctrl-fs-tint') as HTMLInputElement | null;
  const valFsTint = document.getElementById('val-fs-tint') as HTMLOutputElement | null;
  const sliderFsCadence = document.getElementById('ctrl-fs-cadence') as HTMLInputElement | null;
  const valFsCadence = document.getElementById('val-fs-cadence') as HTMLOutputElement | null;
  const sliderFsFade = document.getElementById('ctrl-fs-fade') as HTMLInputElement | null;
  const valFsFade = document.getElementById('val-fs-fade') as HTMLOutputElement | null;
  const btnTreeLodOff = document.getElementById('btn-treelod-off') as HTMLButtonElement | null;
  const btnTreeLodOn = document.getElementById('btn-treelod-on') as HTMLButtonElement | null;
  const sliderGiShadow = document.getElementById('ctrl-gi-shadow') as HTMLInputElement | null;
  const valGiShadow = document.getElementById('val-gi-shadow') as HTMLOutputElement | null;
  const sliderCastShadow = document.getElementById('ctrl-cast-shadow') as HTMLInputElement | null;
  const valCastShadow = document.getElementById('val-cast-shadow') as HTMLOutputElement | null;
  const sliderClutterDensity = document.getElementById('ctrl-clutter-density') as HTMLInputElement | null;
  const valClutterDensity = document.getElementById('val-clutter-density') as HTMLOutputElement | null;
  const sliderSnowdrifts = document.getElementById('ctrl-snowdrifts') as HTMLInputElement | null;
  const valSnowdrifts = document.getElementById('val-snowdrifts') as HTMLOutputElement | null;
  const btnClearingFogLinear = document.getElementById('btn-clearingfog-linear') as HTMLButtonElement | null;
  const btnClearingFogBowl = document.getElementById('btn-clearingfog-bowl') as HTMLButtonElement | null;
  const btnClearingFogValley = document.getElementById('btn-clearingfog-valley') as HTMLButtonElement | null;
  const btnClearingFogParticles = document.getElementById('btn-clearingfog-particles') as HTMLButtonElement | null;
  const btnClearingFogDissolve = document.getElementById('btn-clearingfog-dissolve') as HTMLButtonElement | null;
  const btnClearingFogDissolveRibbons = document.getElementById('btn-clearingfog-dissolve-ribbons') as HTMLButtonElement | null;
  const dissolveControls = document.getElementById('studio-dissolve-controls') as HTMLElement | null;
  const rowWispRibbons = document.getElementById('row-wisp-ribbons') as HTMLElement | null;
  const sliderMistDissolveH = document.getElementById('ctrl-mist-dissolve-h') as HTMLInputElement | null;
  const valMistDissolveH = document.getElementById('val-mist-dissolve-h') as HTMLOutputElement | null;
  const sliderMistDissolveAmt = document.getElementById('ctrl-mist-dissolve-amt') as HTMLInputElement | null;
  const valMistDissolveAmt = document.getElementById('val-mist-dissolve-amt') as HTMLOutputElement | null;
  const sliderWispRibbons = document.getElementById('ctrl-wisp-ribbons') as HTMLInputElement | null;
  const valWispRibbons = document.getElementById('val-wisp-ribbons') as HTMLOutputElement | null;
  const btnBgTreesPrerendered = document.getElementById('btn-bgtrees-prerendered') as HTMLButtonElement | null;
  const btnBgTreesLodWash = document.getElementById('btn-bgtrees-lod-wash') as HTMLButtonElement | null;
  const btnBgPresetConcept = document.getElementById('btn-bg-preset-concept') as HTMLButtonElement | null;
  const rowWashMerge = document.getElementById('row-wash-merge') as HTMLElement | null;
  const rowWashLayerStep = document.getElementById('row-wash-layer-step') as HTMLElement | null;
  const sliderWashMerge = document.getElementById('ctrl-wash-merge') as HTMLInputElement | null;
  const valWashMerge = document.getElementById('val-wash-merge') as HTMLOutputElement | null;
  const sliderWashLayerStep = document.getElementById('ctrl-wash-layer-step') as HTMLInputElement | null;
  const valWashLayerStep = document.getElementById('val-wash-layer-step') as HTMLOutputElement | null;
  const btnNightLightReset = document.getElementById('btn-night-light-reset') as HTMLButtonElement | null;
  const btnNightPresetDefault = document.getElementById('btn-night-preset-default') as HTMLButtonElement | null;
  const btnNightPresetMoonlit = document.getElementById('btn-night-preset-moonlit') as HTMLButtonElement | null;
  const inputNightFogColor = document.getElementById('ctrl-night-fog-color') as HTMLInputElement | null;
  const valNightFogColor = document.getElementById('val-night-fog-color') as HTMLOutputElement | null;
  const inputNightGroundColor = document.getElementById('ctrl-night-ground-color') as HTMLInputElement | null;
  const valNightGroundColor = document.getElementById('val-night-ground-color') as HTMLOutputElement | null;
  const inputTreeGroundColor = document.getElementById('ctrl-tree-ground-color') as HTMLInputElement | null;
  const valTreeGroundColor = document.getElementById('val-tree-ground-color') as HTMLOutputElement | null;
  const sliderNightFogValue = document.getElementById('ctrl-night-fog-value') as HTMLInputElement | null;
  const valNightFogValue = document.getElementById('val-night-fog-value') as HTMLOutputElement | null;
  const sliderNightGroundValue = document.getElementById('ctrl-night-ground-value') as HTMLInputElement | null;
  const valNightGroundValue = document.getElementById('val-night-ground-value') as HTMLOutputElement | null;
  const sliderGroundFogMatch = document.getElementById('ctrl-ground-fog-match') as HTMLInputElement | null;
  const valGroundFogMatch = document.getElementById('val-ground-fog-match') as HTMLOutputElement | null;
  const sliderTreeGroundGlow = document.getElementById('ctrl-tree-ground-glow') as HTMLInputElement | null;
  const valTreeGroundGlow = document.getElementById('val-tree-ground-glow') as HTMLOutputElement | null;
  const sliderTreeGroundRadius = document.getElementById('ctrl-tree-ground-radius') as HTMLInputElement | null;
  const valTreeGroundRadius = document.getElementById('val-tree-ground-radius') as HTMLOutputElement | null;
  const sliderTreeGroundFalloff = document.getElementById('ctrl-tree-ground-falloff') as HTMLInputElement | null;
  const valTreeGroundFalloff = document.getElementById('val-tree-ground-falloff') as HTMLOutputElement | null;
  const treeLodControls = document.getElementById('studio-treelod-controls') as HTMLElement | null;
  const btnLodKnockoutOn = document.getElementById('btn-lod-knockout-on') as HTMLButtonElement | null;
  const btnLodKnockoutOff = document.getElementById('btn-lod-knockout-off') as HTMLButtonElement | null;
  const btnTreeLodReset = document.getElementById('btn-treelod-reset') as HTMLButtonElement | null;
  const sliderLodNear = document.getElementById('ctrl-lod-near') as HTMLInputElement | null;
  const valLodNear = document.getElementById('val-lod-near') as HTMLOutputElement | null;
  const sliderLodFar = document.getElementById('ctrl-lod-far') as HTMLInputElement | null;
  const valLodFar = document.getElementById('val-lod-far') as HTMLOutputElement | null;
  const sliderLodRim = document.getElementById('ctrl-lod-rim') as HTMLInputElement | null;
  const valLodRim = document.getElementById('val-lod-rim') as HTMLOutputElement | null;
  const sliderLodMottle = document.getElementById('ctrl-lod-mottle') as HTMLInputElement | null;
  const valLodMottle = document.getElementById('val-lod-mottle') as HTMLOutputElement | null;
  const sliderLodStain = document.getElementById('ctrl-lod-stain') as HTMLInputElement | null;
  const valLodStain = document.getElementById('val-lod-stain') as HTMLOutputElement | null;
  const sliderTwilightDepth = document.getElementById('ctrl-twilight-depth') as HTMLInputElement | null;
  const valTwilightDepth = document.getElementById('val-twilight-depth') as HTMLOutputElement | null;
  const sliderHeroMist = document.getElementById('ctrl-hero-mist') as HTMLInputElement | null;
  const valHeroMist = document.getElementById('val-hero-mist') as HTMLOutputElement | null;
  const sliderHeroTwilight = document.getElementById('ctrl-hero-twilight') as HTMLInputElement | null;
  const valHeroTwilight = document.getElementById('val-hero-twilight') as HTMLOutputElement | null;
  const sliderWalkDuration = document.getElementById('ctrl-walk-duration') as HTMLInputElement | null;
  const valWalkDuration = document.getElementById('val-walk-duration') as HTMLOutputElement | null;
  const sliderPaperGrain = document.getElementById('ctrl-paper-grain') as HTMLInputElement | null;
  const valPaperGrain = document.getElementById('val-paper-grain') as HTMLOutputElement | null;
  const sliderBgStain = document.getElementById('ctrl-bg-stain') as HTMLInputElement | null;
  const valBgStain = document.getElementById('val-bg-stain') as HTMLOutputElement | null;
  const sliderDof = document.getElementById('ctrl-dof') as HTMLInputElement | null;
  const valDof = document.getElementById('val-dof') as HTMLOutputElement | null;
  const sliderSnowDof = document.getElementById('ctrl-snow-dof') as HTMLInputElement | null;
  const valSnowDof = document.getElementById('val-snow-dof') as HTMLOutputElement | null;

  const btnWireframe = document.getElementById('btn-wireframe-toggle') as HTMLButtonElement | null;
  const btnStudioCopyUrl = document.getElementById('btn-studio-copy-url') as HTMLButtonElement | null;
  const btnStudioResetAll = document.getElementById('btn-studio-reset-all') as HTMLButtonElement | null;
  const btnDynamicsReset = document.getElementById('btn-dynamics-reset') as HTMLButtonElement | null;

  const groupScene = document.getElementById('studio-group-scene') as HTMLDetailsElement | null;
  const groupTwilight = document.getElementById('studio-group-twilight') as HTMLDetailsElement | null;
  const groupHero = document.getElementById('studio-group-hero') as HTMLDetailsElement | null;
  const groupFogLod = document.getElementById('studio-group-fog-lod') as HTMLDetailsElement | null;
  const groupNight = document.getElementById('studio-group-night') as HTMLDetailsElement | null;
  const groupTrailSnow = document.getElementById('studio-group-trail-snow') as HTMLDetailsElement | null;
  const groupOptics = document.getElementById('studio-group-optics') as HTMLDetailsElement | null;

  const studioGroups: Array<{ slug: string; el: HTMLDetailsElement; defaultOpen: boolean }> = [
    { slug: 'card-scene', el: groupScene, defaultOpen: true },
    { slug: 'twilight-sky', el: groupTwilight, defaultOpen: true },
    { slug: 'hero-ground', el: groupHero, defaultOpen: false },
    { slug: 'fog-lod', el: groupFogLod, defaultOpen: false },
    { slug: 'night-ground', el: groupNight, defaultOpen: false },
    { slug: 'trail-snow', el: groupTrailSnow, defaultOpen: false },
    { slug: 'paper-dof', el: groupOptics, defaultOpen: false },
  ].filter((g): g is { slug: string; el: HTMLDetailsElement; defaultOpen: boolean } => g.el !== null);
  const validStudioGroupSlugs = new Set(studioGroups.map((g) => g.slug));
  const expectedGroupOpen = new Map<string, boolean>();
  let studioOpenOverride: Set<string> | null = (() => {
    if (initialStudioOpen === null) return null;
    const raw = initialStudioOpen.trim().toLowerCase();
    if (raw === '' || raw === 'none') return new Set<string>();
    const parsed = new Set<string>();
    for (const part of raw.split(',')) {
      const slug = part.trim();
      if (validStudioGroupSlugs.has(slug)) parsed.add(slug);
    }
    return parsed;
  })();

  function getComputedDefaultOpenSlugs(): string[] {
    return studioGroups
      .filter((g) => g.defaultOpen || g.el.dataset.modified === 'true')
      .map((g) => g.slug);
  }

  function setStudioGroupsOpenProgrammatically(openSet: ReadonlySet<string>): void {
    for (const g of studioGroups) {
      const desired = openSet.has(g.slug);
      expectedGroupOpen.set(g.slug, desired);
      if (g.el.open !== desired) {
        g.el.open = desired;
      }
    }
  }

  function applyInitialOpen(): void {
    const target = studioOpenOverride ?? new Set(getComputedDefaultOpenSlugs());
    setStudioGroupsOpenProgrammatically(target);
  }

  const debugScrollPct = document.getElementById('debug-scroll-pct') as HTMLElement | null;
  const debugSprites = document.getElementById('debug-sprites') as HTMLElement | null;
  const debugBands = document.getElementById('debug-bands') as HTMLElement | null;
  const debugOptics = document.getElementById('debug-optics') as HTMLElement | null;
  const debugCamPos = document.getElementById('debug-cam-pos') as HTMLElement | null;

  const sliderSpecs: Array<{
    key: keyof AtmosphereDynamics;
    input: HTMLInputElement | null;
    output: HTMLOutputElement | null;
    format: (v: number) => string;
  }> = [
    {
      key: 'snowSpeed',
      input: document.getElementById('ctrl-snow-speed') as HTMLInputElement | null,
      output: document.getElementById('val-snow-speed') as HTMLOutputElement | null,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      key: 'snowDensity',
      input: document.getElementById('ctrl-snow-density') as HTMLInputElement | null,
      output: document.getElementById('val-snow-density') as HTMLOutputElement | null,
      format: (v) => `${Math.round(v)}`,
    },
    {
      key: 'snowDrift',
      input: document.getElementById('ctrl-snow-drift') as HTMLInputElement | null,
      output: document.getElementById('val-snow-drift') as HTMLOutputElement | null,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      key: 'snowSize',
      input: document.getElementById('ctrl-snow-size') as HTMLInputElement | null,
      output: document.getElementById('val-snow-size') as HTMLOutputElement | null,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      key: 'windSpeed',
      input: document.getElementById('ctrl-wind-speed') as HTMLInputElement | null,
      output: document.getElementById('val-wind-speed') as HTMLOutputElement | null,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      key: 'windStrength',
      input: document.getElementById('ctrl-wind-strength') as HTMLInputElement | null,
      output: document.getElementById('val-wind-strength') as HTMLOutputElement | null,
      format: (v) => `${v.toFixed(2)}×`,
    },
  ];

  let pendingUrlSyncRaf: number | null = null;
  const formatUrlNum = (v: number): string => String(Number(v.toFixed(2)));

  function flushStudioUrlParams(): void {
    if (pendingUrlSyncRaf !== null) {
      cancelAnimationFrame(pendingUrlSyncRaf);
      pendingUrlSyncRaf = null;
    }
    const params = new URLSearchParams(window.location.search);
    const req = world.getLayoutRequest();
    const dyn = world.getDynamics();
    const look = world.getLook();
    const isDebug = world.isDebugEnabled();
    const isWire = world.isWireframeEnabled();
    const cardLayout = getCardLayout();
    const walkDurationSec = getWalkDurationSec();

    const setOrDel = (key: string, value: string | null) => {
      if (value === null) params.delete(key);
      else params.set(key, value);
    };

    setOrDel('debug', isDebug ? '1' : null);
    setOrDel('wire', isWire ? '1' : null);

    if (req.mode === 'procedural') {
      setOrDel('mode', null);
      setOrDel('opening', req.opening !== DEFAULT_LAYOUT_REQUEST.opening ? req.opening : null);
      setOrDel('seed', req.seed !== DEFAULT_LAYOUT_REQUEST.seed ? String(req.seed) : null);
      setOrDel(
        'density',
        Math.abs(req.density - DEFAULT_LAYOUT_REQUEST.density) > 1e-4 ? formatUrlNum(req.density) : null,
      );
      setOrDel(
        'bend',
        Math.abs(req.trailBend - DEFAULT_LAYOUT_REQUEST.trailBend) > 1e-4
          ? formatUrlNum(req.trailBend)
          : null,
      );
      setOrDel(
        'corridor',
        Math.abs(req.corridorWidth - DEFAULT_LAYOUT_REQUEST.corridorWidth) > 1e-4
          ? formatUrlNum(req.corridorWidth)
          : null,
      );
    } else {
      setOrDel('mode', 'manual');
      setOrDel('opening', null);
      setOrDel('seed', null);
      setOrDel('density', null);
      setOrDel('bend', null);
      setOrDel('corridor', null);
    }

    if (look.twilightMode === 'day') {
      setOrDel('twilight', '0');
      setOrDel('twilightDepth', null);
      setOrDel('twStart', null);
      setOrDel('twEnd', null);
    } else if (look.twilightMode === 'night') {
      setOrDel('twilight', formatUrlNum(look.twilightDepth));
      setOrDel('twilightDepth', null);
      setOrDel('twStart', null);
      setOrDel('twEnd', null);
    } else {
      const customAutoDepth = Math.abs(look.twilightDepth - DEFAULT_LOOK.twilightDepth) > 1e-4;
      setOrDel('twilight', customAutoDepth ? 'auto' : null);
      setOrDel('twilightDepth', customAutoDepth ? formatUrlNum(look.twilightDepth) : null);
      setOrDel(
        'twStart',
        Math.abs(look.twStart - DEFAULT_LOOK.twStart) > 1e-4 ? formatUrlNum(look.twStart) : null,
      );
      setOrDel(
        'twEnd',
        Math.abs(look.twEnd - DEFAULT_LOOK.twEnd) > 1e-4 ? formatUrlNum(look.twEnd) : null,
      );
    }
    setOrDel('ornaments', look.ornaments !== DEFAULT_LOOK.ornaments ? look.ornaments : null);
    setOrDel('lights', look.lights !== DEFAULT_LOOK.lights ? look.lights : null);
    setOrDel(
      'heroMist',
      Math.abs(look.heroMist - DEFAULT_LOOK.heroMist) > 1e-4 ? formatUrlNum(look.heroMist) : null,
    );
    setOrDel(
      'heroTwilight',
      Math.abs(look.heroTwilight - DEFAULT_LOOK.heroTwilight) > 1e-4
        ? formatUrlNum(look.heroTwilight)
        : null,
    );
    setOrDel('topper', look.topper !== DEFAULT_LOOK.topper ? look.topper : null);
    setOrDel(
      'topperRadius',
      Math.abs(look.topperRadius - DEFAULT_LOOK.topperRadius) > 1e-4
        ? formatUrlNum(look.topperRadius)
        : null,
    );
    setOrDel(
      'topperGlow',
      Math.abs(look.topperGlow - DEFAULT_LOOK.topperGlow) > 1e-4
        ? formatUrlNum(look.topperGlow)
        : null,
    );
    if (look.cardinalPos === 'start') {
      const cpDef = CARDINAL_START_PRESETS[look.cardinalPreset];
      setOrDel('cardinalPos', look.cardinalPos !== DEFAULT_LOOK.cardinalPos ? 'start' : null);
      setOrDel(
        'cardinalPreset',
        look.cardinalPreset !== DEFAULT_LOOK.cardinalPreset ? look.cardinalPreset : null,
      );
      setOrDel('cardinalSide', look.cardinalSide !== cpDef.side ? look.cardinalSide : null);
      setOrDel(
        'cardinalZ',
        Math.abs(look.cardinalZ - cpDef.z) > 1e-4 ? formatUrlNum(look.cardinalZ) : null,
      );
      setOrDel(
        'cardinalX',
        Math.abs(look.cardinalX - cpDef.x) > 1e-4 ? formatUrlNum(look.cardinalX) : null,
      );
      setOrDel(
        'cardinalY',
        Math.abs(look.cardinalY - cpDef.y) > 1e-4 ? formatUrlNum(look.cardinalY) : null,
      );
      setOrDel(
        'cardinalScale',
        Math.abs(look.cardinalScale - cpDef.scale) > 1e-4 ? formatUrlNum(look.cardinalScale) : null,
      );
    } else {
      setOrDel('cardinalPos', look.cardinalPos !== DEFAULT_LOOK.cardinalPos ? 'end' : null);
      setOrDel('cardinalPreset', null);
      setOrDel('cardinalSide', null);
      setOrDel('cardinalZ', null);
      setOrDel('cardinalX', null);
      setOrDel('cardinalY', null);
      setOrDel('cardinalScale', null);
    }
    setOrDel('star', look.star !== DEFAULT_LOOK.star ? look.star : null);
    setOrDel('snowStyle', look.snowStyle !== DEFAULT_LOOK.snowStyle ? look.snowStyle : null);
    setOrDel('sky', look.skyStyle !== DEFAULT_LOOK.skyStyle ? look.skyStyle : null);
    setOrDel('trail', look.trailStyle !== DEFAULT_LOOK.trailStyle ? look.trailStyle : null);
    if (look.trailStyle === 'footsteps') {
      setOrDel(
        'fsCurve',
        Math.abs(look.footstepResponse - DEFAULT_LOOK.footstepResponse) > 1e-4
          ? formatUrlNum(look.footstepResponse)
          : null,
      );
      setOrDel(
        'fsRim',
        Math.abs(look.footstepRim - DEFAULT_LOOK.footstepRim) > 1e-4
          ? formatUrlNum(look.footstepRim)
          : null,
      );
      setOrDel(
        'fsTint',
        Math.abs(look.footstepTint - DEFAULT_LOOK.footstepTint) > 1e-4
          ? formatUrlNum(look.footstepTint)
          : null,
      );
      setOrDel(
        'fsCadence',
        Math.abs(look.footstepCadence - DEFAULT_LOOK.footstepCadence) > 1e-4
          ? formatUrlNum(look.footstepCadence)
          : null,
      );
      setOrDel(
        'fsFade',
        Math.abs(look.footstepFade - DEFAULT_LOOK.footstepFade) > 1e-4
          ? formatUrlNum(look.footstepFade)
          : null,
      );
    } else {
      setOrDel('fsCurve', null);
      setOrDel('fsRim', null);
      setOrDel('fsTint', null);
      setOrDel('fsCadence', null);
      setOrDel('fsFade', null);
    }
    setOrDel('treeLod', look.treeLod ? 'on' : null);
    const lodParamsActive = look.treeLod || look.bgTrees === 'lod-wash';
    if (lodParamsActive) {
      setOrDel(
        'lodNear',
        Math.abs(look.lodNear - DEFAULT_LOOK.lodNear) > 1e-4 ? formatUrlNum(look.lodNear) : null,
      );
      setOrDel(
        'lodFar',
        Math.abs(look.lodFar - DEFAULT_LOOK.lodFar) > 1e-4 ? formatUrlNum(look.lodFar) : null,
      );
      setOrDel(
        'lodRim',
        Math.abs(look.lodRim - DEFAULT_LOOK.lodRim) > 1e-4 ? formatUrlNum(look.lodRim) : null,
      );
      setOrDel(
        'lodMottle',
        Math.abs(look.lodMottle - DEFAULT_LOOK.lodMottle) > 1e-4
          ? formatUrlNum(look.lodMottle)
          : null,
      );
      setOrDel(
        'lodStain',
        Math.abs(look.lodStain - DEFAULT_LOOK.lodStain) > 1e-4 ? formatUrlNum(look.lodStain) : null,
      );
      setOrDel(
        'lodKnockout',
        look.lodKnockout !== DEFAULT_LOOK.lodKnockout ? (look.lodKnockout ? 'on' : 'off') : null,
      );
    } else {
      setOrDel('lodNear', null);
      setOrDel('lodFar', null);
      setOrDel('lodRim', null);
      setOrDel('lodMottle', null);
      setOrDel('lodStain', null);
      setOrDel('lodKnockout', null);
    }
    setOrDel(
      'paperGrain',
      Math.abs(look.paperGrain - DEFAULT_LOOK.paperGrain) > 1e-4
        ? formatUrlNum(look.paperGrain)
        : null,
    );
    setOrDel(
      'bgStain',
      Math.abs(look.bgStain - DEFAULT_LOOK.bgStain) > 1e-4 ? formatUrlNum(look.bgStain) : null,
    );
    setOrDel('dof', Math.abs(look.dof - DEFAULT_LOOK.dof) > 1e-4 ? formatUrlNum(look.dof) : null);
    setOrDel(
      'snowDof',
      Math.abs(look.snowDof - DEFAULT_LOOK.snowDof) > 1e-4 ? formatUrlNum(look.snowDof) : null,
    );
    setOrDel(
      'giShadow',
      Math.abs(look.giShadow - DEFAULT_LOOK.giShadow) > 1e-4 ? formatUrlNum(look.giShadow) : null,
    );
    setOrDel(
      'castShadow',
      Math.abs(look.castShadow - DEFAULT_LOOK.castShadow) > 1e-4
        ? formatUrlNum(look.castShadow)
        : null,
    );
    setOrDel(
      'clearingFog',
      look.clearingFog !== DEFAULT_LOOK.clearingFog ? look.clearingFog : null,
    );
    const isDissolveFog =
      look.clearingFog === 'dissolve' || look.clearingFog === 'dissolve-ribbons';
    if (isDissolveFog) {
      setOrDel(
        'mistDissolveH',
        Math.abs(look.mistDissolveH - DEFAULT_LOOK.mistDissolveH) > 1e-4
          ? formatUrlNum(look.mistDissolveH)
          : null,
      );
      setOrDel(
        'mistDissolveAmt',
        Math.abs(look.mistDissolveAmt - DEFAULT_LOOK.mistDissolveAmt) > 1e-4
          ? formatUrlNum(look.mistDissolveAmt)
          : null,
      );
      setOrDel(
        'wispRibbons',
        look.clearingFog === 'dissolve-ribbons' &&
          Math.abs(look.wispRibbons - DEFAULT_LOOK.wispRibbons) > 1e-4
          ? formatUrlNum(look.wispRibbons)
          : null,
      );
    } else {
      setOrDel('mistDissolveH', null);
      setOrDel('mistDissolveAmt', null);
      setOrDel('wispRibbons', null);
    }
    setOrDel(
      'clutterDensity',
      Math.abs(look.clutterDensity - DEFAULT_LOOK.clutterDensity) > 1e-4
        ? formatUrlNum(look.clutterDensity)
        : null,
    );
    setOrDel(
      'snowdrifts',
      Math.abs(look.snowdrifts - DEFAULT_LOOK.snowdrifts) > 1e-4
        ? formatUrlNum(look.snowdrifts)
        : null,
    );
    setOrDel('bgTrees', look.bgTrees !== DEFAULT_LOOK.bgTrees ? look.bgTrees : null);
    if (look.bgTrees === 'lod-wash') {
      setOrDel(
        'washMerge',
        Math.abs(look.washMerge - DEFAULT_LOOK.washMerge) > 1e-4
          ? formatUrlNum(look.washMerge)
          : null,
      );
      setOrDel(
        'washLayerStep',
        Math.abs(look.washLayerStep - DEFAULT_LOOK.washLayerStep) > 1e-4
          ? formatUrlNum(look.washLayerStep)
          : null,
      );
    } else {
      setOrDel('washMerge', null);
      setOrDel('washLayerStep', null);
    }
    setOrDel(
      'nightFogColor',
      look.nightFogColor !== DEFAULT_LOOK.nightFogColor ? look.nightFogColor.slice(1) : null,
    );
    setOrDel(
      'nightFogValue',
      Math.abs(look.nightFogValue - DEFAULT_LOOK.nightFogValue) > 1e-4
        ? formatUrlNum(look.nightFogValue)
        : null,
    );
    setOrDel(
      'nightGroundColor',
      look.nightGroundColor !== DEFAULT_LOOK.nightGroundColor
        ? look.nightGroundColor.slice(1)
        : null,
    );
    setOrDel(
      'nightGroundValue',
      Math.abs(look.nightGroundValue - DEFAULT_LOOK.nightGroundValue) > 1e-4
        ? formatUrlNum(look.nightGroundValue)
        : null,
    );
    setOrDel(
      'groundFogMatch',
      Math.abs(look.groundFogMatch - DEFAULT_LOOK.groundFogMatch) > 1e-4
        ? formatUrlNum(look.groundFogMatch)
        : null,
    );
    setOrDel(
      'treeGroundGlow',
      Math.abs(look.treeGroundGlow - DEFAULT_LOOK.treeGroundGlow) > 1e-4
        ? formatUrlNum(look.treeGroundGlow)
        : null,
    );
    setOrDel(
      'treeGroundRadius',
      Math.abs(look.treeGroundRadius - DEFAULT_LOOK.treeGroundRadius) > 1e-4
        ? formatUrlNum(look.treeGroundRadius)
        : null,
    );
    setOrDel(
      'treeGroundFalloff',
      Math.abs(look.treeGroundFalloff - DEFAULT_LOOK.treeGroundFalloff) > 1e-4
        ? formatUrlNum(look.treeGroundFalloff)
        : null,
    );
    setOrDel(
      'treeGroundColor',
      look.treeGroundColor !== DEFAULT_LOOK.treeGroundColor ? look.treeGroundColor.slice(1) : null,
    );
    setOrDel('card', cardLayout !== defaultCardLayout ? cardLayout : null);
    setOrDel('endmark', look.endmark !== DEFAULT_LOOK.endmark ? look.endmark : null);
    setOrDel(
      'selectText',
      look.selectText !== DEFAULT_LOOK.selectText ? (look.selectText ? '1' : '0') : null,
    );
    setOrDel(
      'c6Shift',
      isC6CardLayout(cardLayout) && Math.abs(look.c6Shift - DEFAULT_LOOK.c6Shift) > 1e-4
        ? formatUrlNum(look.c6Shift)
        : null,
    );
    setOrDel(
      'walkSec',
      walkDurationSec !== defaultWalkDurationSec ? String(walkDurationSec) : null,
    );

    const dynDefaults = getDefaultDynamicsForMode(req.mode);
    setOrDel(
      'snowSpeed',
      Math.abs(dyn.snowSpeed - dynDefaults.snowSpeed) > 1e-4 ? formatUrlNum(dyn.snowSpeed) : null,
    );
    setOrDel(
      'snowDensity',
      Math.round(dyn.snowDensity) !== dynDefaults.snowDensity
        ? String(Math.round(dyn.snowDensity))
        : null,
    );
    setOrDel(
      'snowDrift',
      Math.abs(dyn.snowDrift - dynDefaults.snowDrift) > 1e-4 ? formatUrlNum(dyn.snowDrift) : null,
    );
    setOrDel(
      'snowSize',
      Math.abs(dyn.snowSize - dynDefaults.snowSize) > 1e-4 ? formatUrlNum(dyn.snowSize) : null,
    );
    setOrDel(
      'windSpeed',
      Math.abs(dyn.windSpeed - dynDefaults.windSpeed) > 1e-4 ? formatUrlNum(dyn.windSpeed) : null,
    );
    setOrDel(
      'windStrength',
      Math.abs(dyn.windStrength - dynDefaults.windStrength) > 1e-4
        ? formatUrlNum(dyn.windStrength)
        : null,
    );

    if (studioOpenOverride !== null) {
      const defaultKey = getComputedDefaultOpenSlugs().join(',');
      const currentSlugs = studioGroups.filter((g) => studioOpenOverride!.has(g.slug)).map((g) => g.slug);
      const currentKey = currentSlugs.join(',');
      if (currentKey === defaultKey) {
        studioOpenOverride = null;
        setOrDel('studioOpen', null);
      } else {
        setOrDel('studioOpen', currentSlugs.length > 0 ? currentKey : 'none');
      }
    } else {
      setOrDel('studioOpen', null);
    }

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    const currUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }

  function scheduleUrlSync(immediate = false): void {
    if (immediate) {
      flushStudioUrlParams();
      return;
    }
    if (pendingUrlSyncRaf !== null) return;
    pendingUrlSyncRaf = requestAnimationFrame(() => {
      pendingUrlSyncRaf = null;
      flushStudioUrlParams();
    });
  }

  const presetButtons: Array<{ btn: HTMLButtonElement; seed: number }> = [];
  if (studioPresetsEl) {
    studioPresetsEl.replaceChildren();
    for (const preset of SEED_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-preset-chip';
      btn.textContent = preset.label;
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => {
        applyLayoutRequest(
          {
            mode: 'procedural',
            seed: preset.seed,
            density: preset.density,
            trailBend: preset.trailBend,
            corridorWidth: preset.corridorWidth ?? DEFAULT_LAYOUT_REQUEST.corridorWidth,
          },
          true,
          true,
        );
      });
      studioPresetsEl.appendChild(btn);
      presetButtons.push({ btn, seed: preset.seed });
    }
  }

  const setSegActive = (btn: HTMLButtonElement | null, active: boolean) => {
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(active));
    btn.classList.toggle('is-active', active);
  };

  function syncControls(): void {
    const req = world.getLayoutRequest();
    const isProc = req.mode === 'procedural';
    const cardLayout = getCardLayout();
    const walkDurationSec = getWalkDurationSec();

    setSegActive(btnModeManual, !isProc);
    setSegActive(btnModeProcedural, isProc);
    if (proceduralControls) proceduralControls.hidden = !isProc;

    const isObscured = req.opening === 'obscured';
    setSegActive(btnOpeningKeyhole, !isObscured);
    setSegActive(btnOpeningObscured, isObscured);

    if (studioSeedVal) studioSeedVal.textContent = `#${req.seed}`;
    if (sliderDensity) sliderDensity.value = req.density.toFixed(2);
    if (studioDensityVal) studioDensityVal.textContent = `${req.density.toFixed(2)}×`;
    if (sliderBend) sliderBend.value = req.trailBend.toFixed(2);
    if (studioBendVal) studioBendVal.textContent = `${req.trailBend.toFixed(2)}×`;
    if (sliderCorridor) sliderCorridor.value = req.corridorWidth.toFixed(2);
    if (studioCorridorVal) studioCorridorVal.textContent = `${req.corridorWidth.toFixed(2)}×`;

    for (const item of presetButtons) {
      setSegActive(item.btn, isProc && item.seed === req.seed);
    }

    setSegActive(btnCardC2, cardLayout === 'c2');
    setSegActive(btnCardC4, cardLayout === 'c4');
    setSegActive(btnCardC5, cardLayout === 'c5');
    setSegActive(btnCardC6d1, cardLayout === 'c6d1');
    setSegActive(btnCardC6d2, cardLayout === 'c6d2');
    setSegActive(btnCardC6d3, cardLayout === 'c6d3');
    setSegActive(btnCardC6d4, cardLayout === 'c6d4');
    setSegActive(btnCardC6d5, cardLayout === 'c6d5');
    setSegActive(btnCardC6c, cardLayout === 'c6c');
    setSegActive(btnCardC6d, cardLayout === 'c6d');

    const look = world.getLook();
    if (viewportStage) {
      viewportStage.dataset.endmark = look.endmark;
      viewportStage.dataset.selectText = look.selectText ? 'true' : 'false';
    }
    setSegActive(btnEndmarkColored, look.endmark === 'colored');
    setSegActive(btnEndmarkMono, look.endmark === 'mono');
    setSegActive(btnEndmarkOff, look.endmark === 'off');
    setSegActive(btnSelectTextOff, !look.selectText);
    setSegActive(btnSelectTextOn, look.selectText);
    if (c6ShiftRow) c6ShiftRow.hidden = !isC6CardLayout(cardLayout);
    if (sliderC6Shift) sliderC6Shift.value = look.c6Shift.toFixed(2);
    if (valC6Shift) valC6Shift.textContent = `${look.c6Shift.toFixed(2)}×`;
    setSegActive(btnTwilightDay, look.twilightMode === 'day');
    setSegActive(btnTwilightAuto, look.twilightMode === 'auto');
    setSegActive(btnTwilightNight, look.twilightMode === 'night');
    if (twilightAutoControls) twilightAutoControls.hidden = look.twilightMode !== 'auto';
    if (twilightDepthControls) twilightDepthControls.hidden = look.twilightMode === 'day';
    if (nightDayHint) nightDayHint.hidden = look.twilightMode !== 'day';
    if (sliderTwStart) sliderTwStart.value = look.twStart.toFixed(2);
    if (valTwStart) valTwStart.textContent = look.twStart.toFixed(2);
    if (sliderTwEnd) sliderTwEnd.value = look.twEnd.toFixed(2);
    if (valTwEnd) valTwEnd.textContent = look.twEnd.toFixed(2);

    setSegActive(btnSkyWash, look.skyStyle === 'wash');
    setSegActive(btnSkyProcWash, look.skyStyle === 'proc-wash');
    setSegActive(btnSkyProcedural, look.skyStyle === 'procedural');

    setSegActive(btnOrnamentsOff, look.ornaments === 'off');
    setSegActive(btnOrnamentsMinimal, look.ornaments === 'minimal');
    setSegActive(btnOrnamentsFull, look.ornaments === 'full');

    setSegActive(btnLightsC7, look.lights === 'c7-multi');
    setSegActive(btnLightsWarm, look.lights === 'warm-white');

    setSegActive(btnTopperOn, look.topper === 'on');
    setSegActive(btnTopperOff, look.topper === 'off');
    if (topperControls) topperControls.hidden = look.topper !== 'on';
    if (sliderTopperRadius) sliderTopperRadius.value = look.topperRadius.toFixed(2);
    if (valTopperRadius) valTopperRadius.textContent = `${look.topperRadius.toFixed(2)}×`;
    if (sliderTopperGlow) sliderTopperGlow.value = look.topperGlow.toFixed(2);
    if (valTopperGlow) valTopperGlow.textContent = `${look.topperGlow.toFixed(2)}×`;

    const isCardStart = look.cardinalPos === 'start';
    setSegActive(btnCardinalEnd, !isCardStart);
    setSegActive(btnCardinalStart, isCardStart);
    if (cardinalStartControls) cardinalStartControls.hidden = !isCardStart;
    setSegActive(btnCardinalPresetRight, look.cardinalPreset === 'right-portal');
    setSegActive(btnCardinalPresetLeft, look.cardinalPreset === 'left-birch');
    setSegActive(btnCardinalPresetMid, look.cardinalPreset === 'mid-guide');
    setSegActive(btnCardinalSideRight, look.cardinalSide === 'right');
    setSegActive(btnCardinalSideLeft, look.cardinalSide === 'left');
    if (sliderCardinalZ) sliderCardinalZ.value = look.cardinalZ.toFixed(2);
    if (valCardinalZ) valCardinalZ.textContent = `${look.cardinalZ.toFixed(2)}m`;
    if (sliderCardinalX) sliderCardinalX.value = look.cardinalX.toFixed(2);
    if (valCardinalX) {
      valCardinalX.textContent = `${look.cardinalX >= 0 ? '+' : ''}${look.cardinalX.toFixed(2)}m`;
    }
    if (sliderCardinalY) sliderCardinalY.value = look.cardinalY.toFixed(2);
    if (valCardinalY) {
      valCardinalY.textContent = `${look.cardinalY >= 0 ? '+' : ''}${look.cardinalY.toFixed(2)}m`;
    }
    if (sliderCardinalScale) sliderCardinalScale.value = look.cardinalScale.toFixed(2);
    if (valCardinalScale) valCardinalScale.textContent = `${look.cardinalScale.toFixed(2)}×`;

    setSegActive(btnStarRight, look.star === 'upper-right');
    setSegActive(btnStarLeft, look.star === 'upper-left');
    setSegActive(btnStarOff, look.star === 'off');

    setSegActive(btnSnowClumps, look.snowStyle === 'clumps');
    setSegActive(btnSnowDabs, look.snowStyle === 'dabs');

    const isFootsteps = look.trailStyle === 'footsteps';
    setSegActive(btnTrailClassic, !isFootsteps);
    setSegActive(btnTrailFootsteps, isFootsteps);
    if (footstepControls) footstepControls.hidden = !isFootsteps;

    const matchesFsPreset = (preset: (typeof FOOTSTEP_PRESETS)[keyof typeof FOOTSTEP_PRESETS]) =>
      Math.abs(look.footstepResponse - preset.footstepResponse) < 0.025 &&
      Math.abs(look.footstepRim - preset.footstepRim) < 0.025 &&
      Math.abs(look.footstepTint - preset.footstepTint) < 0.025 &&
      Math.abs(look.footstepCadence - preset.footstepCadence) < 0.025 &&
      Math.abs(look.footstepFade - preset.footstepFade) < 0.025;
    setSegActive(btnFsPresetDefault, isFootsteps && matchesFsPreset(FOOTSTEP_PRESETS.default));
    setSegActive(btnFsPresetPuddles, isFootsteps && matchesFsPreset(FOOTSTEP_PRESETS.softPuddles));
    setSegActive(btnFsPresetSplash, isFootsteps && matchesFsPreset(FOOTSTEP_PRESETS.crispSplash));

    if (sliderFsCurve) sliderFsCurve.value = look.footstepResponse.toFixed(2);
    if (valFsCurve) valFsCurve.textContent = look.footstepResponse.toFixed(2);
    if (sliderFsRim) sliderFsRim.value = look.footstepRim.toFixed(2);
    if (valFsRim) valFsRim.textContent = look.footstepRim.toFixed(2);
    if (sliderFsTint) sliderFsTint.value = look.footstepTint.toFixed(2);
    if (valFsTint) valFsTint.textContent = look.footstepTint.toFixed(2);
    if (sliderFsCadence) sliderFsCadence.value = look.footstepCadence.toFixed(2);
    if (valFsCadence) valFsCadence.textContent = look.footstepCadence.toFixed(2);
    if (sliderFsFade) sliderFsFade.value = look.footstepFade.toFixed(2);
    if (valFsFade) valFsFade.textContent = look.footstepFade.toFixed(2);

    setSegActive(btnTreeLodOff, !look.treeLod);
    setSegActive(btnTreeLodOn, look.treeLod);
    if (sliderGiShadow) sliderGiShadow.value = look.giShadow.toFixed(2);
    if (valGiShadow) valGiShadow.textContent = look.giShadow.toFixed(2);
    if (sliderCastShadow) sliderCastShadow.value = look.castShadow.toFixed(2);
    if (valCastShadow) valCastShadow.textContent = look.castShadow.toFixed(2);
    if (sliderClutterDensity) sliderClutterDensity.value = look.clutterDensity.toFixed(2);
    if (valClutterDensity) valClutterDensity.textContent = `${look.clutterDensity.toFixed(2)}×`;
    if (sliderSnowdrifts) sliderSnowdrifts.value = look.snowdrifts.toFixed(2);
    if (valSnowdrifts) valSnowdrifts.textContent = `${look.snowdrifts.toFixed(2)}×`;
    setSegActive(btnClearingFogLinear, look.clearingFog === 'linear');
    setSegActive(btnClearingFogBowl, look.clearingFog === 'bowl');
    setSegActive(btnClearingFogValley, look.clearingFog === 'valley');
    setSegActive(btnClearingFogParticles, look.clearingFog === 'particles');
    setSegActive(btnClearingFogDissolve, look.clearingFog === 'dissolve');
    setSegActive(btnClearingFogDissolveRibbons, look.clearingFog === 'dissolve-ribbons');
    const isDissolveFog =
      look.clearingFog === 'dissolve' || look.clearingFog === 'dissolve-ribbons';
    if (dissolveControls) dissolveControls.hidden = !isDissolveFog;
    if (rowWispRibbons) rowWispRibbons.hidden = look.clearingFog !== 'dissolve-ribbons';
    if (sliderMistDissolveH) sliderMistDissolveH.value = look.mistDissolveH.toFixed(2);
    if (valMistDissolveH) valMistDissolveH.textContent = look.mistDissolveH.toFixed(2);
    if (sliderMistDissolveAmt) sliderMistDissolveAmt.value = look.mistDissolveAmt.toFixed(2);
    if (valMistDissolveAmt) valMistDissolveAmt.textContent = look.mistDissolveAmt.toFixed(2);
    if (sliderWispRibbons) sliderWispRibbons.value = look.wispRibbons.toFixed(2);
    if (valWispRibbons) valWispRibbons.textContent = look.wispRibbons.toFixed(2);

    setSegActive(btnBgTreesPrerendered, look.bgTrees === 'prerendered');
    setSegActive(btnBgTreesLodWash, look.bgTrees === 'lod-wash');
    const matchesConceptWash =
      look.bgTrees === CONCEPT_WASH_PRESET.bgTrees &&
      look.treeLod === CONCEPT_WASH_PRESET.treeLod &&
      look.clearingFog === CONCEPT_WASH_PRESET.clearingFog &&
      Math.abs(look.washMerge - CONCEPT_WASH_PRESET.washMerge) < 0.02 &&
      Math.abs(look.washLayerStep - CONCEPT_WASH_PRESET.washLayerStep) < 0.02;
    setSegActive(btnBgPresetConcept, matchesConceptWash);
    if (rowWashMerge) rowWashMerge.hidden = look.bgTrees !== 'lod-wash';
    if (rowWashLayerStep) rowWashLayerStep.hidden = look.bgTrees !== 'lod-wash';
    if (sliderWashMerge) sliderWashMerge.value = look.washMerge.toFixed(2);
    if (valWashMerge) valWashMerge.textContent = look.washMerge.toFixed(2);
    if (sliderWashLayerStep) sliderWashLayerStep.value = look.washLayerStep.toFixed(2);
    if (valWashLayerStep) valWashLayerStep.textContent = look.washLayerStep.toFixed(2);

    const matchesNightPreset = (
      preset: (typeof NIGHT_GROUND_LIGHT_PRESETS)[keyof typeof NIGHT_GROUND_LIGHT_PRESETS],
    ) =>
      look.nightFogColor === preset.nightFogColor &&
      Math.abs(look.nightFogValue - preset.nightFogValue) < 0.006 &&
      look.nightGroundColor === preset.nightGroundColor &&
      Math.abs(look.nightGroundValue - preset.nightGroundValue) < 0.006 &&
      Math.abs(look.groundFogMatch - preset.groundFogMatch) < 0.015 &&
      Math.abs(look.treeGroundGlow - preset.treeGroundGlow) < 0.015 &&
      Math.abs(look.treeGroundRadius - preset.treeGroundRadius) < 0.015 &&
      Math.abs(look.treeGroundFalloff - preset.treeGroundFalloff) < 0.015 &&
      look.treeGroundColor === preset.treeGroundColor;
    setSegActive(btnNightPresetDefault, matchesNightPreset(NIGHT_GROUND_LIGHT_PRESETS.default));
    setSegActive(btnNightPresetMoonlit, matchesNightPreset(NIGHT_GROUND_LIGHT_PRESETS.softMoonlit));
    if (inputNightFogColor) inputNightFogColor.value = look.nightFogColor;
    if (valNightFogColor) valNightFogColor.textContent = look.nightFogColor;
    if (inputNightGroundColor) inputNightGroundColor.value = look.nightGroundColor;
    if (valNightGroundColor) valNightGroundColor.textContent = look.nightGroundColor;
    if (inputTreeGroundColor) inputTreeGroundColor.value = look.treeGroundColor;
    if (valTreeGroundColor) valTreeGroundColor.textContent = look.treeGroundColor;
    if (sliderNightFogValue) sliderNightFogValue.value = look.nightFogValue.toFixed(2);
    if (valNightFogValue) valNightFogValue.textContent = look.nightFogValue.toFixed(2);
    if (sliderNightGroundValue) sliderNightGroundValue.value = look.nightGroundValue.toFixed(2);
    if (valNightGroundValue) valNightGroundValue.textContent = look.nightGroundValue.toFixed(2);
    if (sliderGroundFogMatch) sliderGroundFogMatch.value = look.groundFogMatch.toFixed(2);
    if (valGroundFogMatch) valGroundFogMatch.textContent = look.groundFogMatch.toFixed(2);
    if (sliderTreeGroundGlow) sliderTreeGroundGlow.value = look.treeGroundGlow.toFixed(2);
    if (valTreeGroundGlow) valTreeGroundGlow.textContent = look.treeGroundGlow.toFixed(2);
    if (sliderTreeGroundRadius) sliderTreeGroundRadius.value = look.treeGroundRadius.toFixed(2);
    if (valTreeGroundRadius) valTreeGroundRadius.textContent = `${look.treeGroundRadius.toFixed(2)}×`;
    if (sliderTreeGroundFalloff) sliderTreeGroundFalloff.value = look.treeGroundFalloff.toFixed(2);
    if (valTreeGroundFalloff) valTreeGroundFalloff.textContent = look.treeGroundFalloff.toFixed(2);
    if (treeLodControls) treeLodControls.hidden = !(look.treeLod || look.bgTrees === 'lod-wash');
    setSegActive(btnLodKnockoutOn, look.lodKnockout);
    setSegActive(btnLodKnockoutOff, !look.lodKnockout);
    if (sliderLodNear) sliderLodNear.value = look.lodNear.toFixed(1);
    if (valLodNear) valLodNear.textContent = `${look.lodNear.toFixed(1)}m`;
    if (sliderLodFar) sliderLodFar.value = look.lodFar.toFixed(1);
    if (valLodFar) valLodFar.textContent = `${look.lodFar.toFixed(1)}m`;
    if (sliderLodRim) sliderLodRim.value = look.lodRim.toFixed(2);
    if (valLodRim) valLodRim.textContent = look.lodRim.toFixed(2);
    if (sliderLodMottle) sliderLodMottle.value = look.lodMottle.toFixed(2);
    if (valLodMottle) valLodMottle.textContent = look.lodMottle.toFixed(2);
    if (sliderLodStain) sliderLodStain.value = look.lodStain.toFixed(2);
    if (valLodStain) valLodStain.textContent = look.lodStain.toFixed(2);

    if (sliderTwilightDepth) sliderTwilightDepth.value = look.twilightDepth.toFixed(2);
    if (valTwilightDepth) valTwilightDepth.textContent = look.twilightDepth.toFixed(2);
    if (sliderHeroMist) sliderHeroMist.value = look.heroMist.toFixed(2);
    if (valHeroMist) valHeroMist.textContent = look.heroMist.toFixed(2);
    if (sliderHeroTwilight) sliderHeroTwilight.value = look.heroTwilight.toFixed(2);
    if (valHeroTwilight) valHeroTwilight.textContent = look.heroTwilight.toFixed(2);
    if (sliderWalkDuration) sliderWalkDuration.value = String(walkDurationSec);
    if (valWalkDuration) valWalkDuration.textContent = `${walkDurationSec}s`;
    if (sliderPaperGrain) sliderPaperGrain.value = look.paperGrain.toFixed(2);
    if (valPaperGrain) valPaperGrain.textContent = look.paperGrain.toFixed(2);
    if (sliderBgStain) sliderBgStain.value = look.bgStain.toFixed(2);
    if (valBgStain) valBgStain.textContent = look.bgStain.toFixed(2);
    if (sliderDof) sliderDof.value = look.dof.toFixed(2);
    if (valDof) valDof.textContent = look.dof.toFixed(2);
    if (sliderSnowDof) sliderSnowDof.value = look.snowDof.toFixed(2);
    if (valSnowDof) valSnowDof.textContent = look.snowDof.toFixed(2);

    setSegActive(btnWireframe, world.isWireframeEnabled());

    const dyn = world.getDynamics();
    for (const s of sliderSpecs) {
      const val = dyn[s.key];
      if (s.input) s.input.value = String(val);
      if (s.output) s.output.textContent = s.format(val);
    }

    const diff = (a: number, b: number, eps = 1e-3) => Math.abs(a - b) > eps;
    const setGroupModified = (el: HTMLDetailsElement | null, modified: boolean) => {
      if (el) el.dataset.modified = modified ? 'true' : 'false';
    };
    const defDyn = getDefaultDynamicsForMode(req.mode);
    const isDefaultCardinal =
      look.cardinalPos === DEFAULT_LOOK.cardinalPos &&
      (look.cardinalPos !== 'start' ||
        (look.cardinalPreset === DEFAULT_LOOK.cardinalPreset &&
          look.cardinalSide === DEFAULT_LOOK.cardinalSide &&
          !diff(look.cardinalZ, DEFAULT_LOOK.cardinalZ) &&
          !diff(look.cardinalX, DEFAULT_LOOK.cardinalX) &&
          !diff(look.cardinalY, DEFAULT_LOOK.cardinalY) &&
          !diff(look.cardinalScale, DEFAULT_LOOK.cardinalScale)));
    setGroupModified(
      groupScene,
      cardLayout !== defaultCardLayout ||
        look.endmark !== DEFAULT_LOOK.endmark ||
        look.selectText !== DEFAULT_LOOK.selectText ||
        (isC6CardLayout(cardLayout) && diff(look.c6Shift, DEFAULT_LOOK.c6Shift)) ||
        walkDurationSec !== defaultWalkDurationSec ||
        req.mode !== DEFAULT_LAYOUT_REQUEST.mode ||
        (isProc &&
          (req.opening !== DEFAULT_LAYOUT_REQUEST.opening ||
            req.seed !== DEFAULT_LAYOUT_REQUEST.seed ||
            diff(req.density, DEFAULT_LAYOUT_REQUEST.density) ||
            diff(req.trailBend, DEFAULT_LAYOUT_REQUEST.trailBend) ||
            diff(req.corridorWidth, DEFAULT_LAYOUT_REQUEST.corridorWidth))),
    );
    setGroupModified(
      groupTwilight,
      look.twilightMode !== DEFAULT_LOOK.twilightMode ||
        diff(look.twilightDepth, DEFAULT_LOOK.twilightDepth) ||
        diff(look.twStart, DEFAULT_LOOK.twStart) ||
        diff(look.twEnd, DEFAULT_LOOK.twEnd) ||
        diff(look.heroTwilight, DEFAULT_LOOK.heroTwilight) ||
        look.skyStyle !== DEFAULT_LOOK.skyStyle ||
        look.star !== DEFAULT_LOOK.star,
    );
    setGroupModified(
      groupHero,
      look.ornaments !== DEFAULT_LOOK.ornaments ||
        look.lights !== DEFAULT_LOOK.lights ||
        look.topper !== DEFAULT_LOOK.topper ||
        diff(look.topperRadius, DEFAULT_LOOK.topperRadius) ||
        diff(look.topperGlow, DEFAULT_LOOK.topperGlow) ||
        diff(look.heroMist, DEFAULT_LOOK.heroMist) ||
        diff(look.giShadow, DEFAULT_LOOK.giShadow) ||
        diff(look.castShadow, DEFAULT_LOOK.castShadow) ||
        diff(look.clutterDensity, DEFAULT_LOOK.clutterDensity) ||
        diff(look.snowdrifts, DEFAULT_LOOK.snowdrifts) ||
        !isDefaultCardinal,
    );
    setGroupModified(
      groupFogLod,
      look.clearingFog !== DEFAULT_LOOK.clearingFog ||
        diff(look.mistDissolveH, DEFAULT_LOOK.mistDissolveH) ||
        diff(look.mistDissolveAmt, DEFAULT_LOOK.mistDissolveAmt) ||
        diff(look.wispRibbons, DEFAULT_LOOK.wispRibbons) ||
        look.treeLod !== DEFAULT_LOOK.treeLod ||
        look.bgTrees !== DEFAULT_LOOK.bgTrees ||
        look.lodKnockout !== DEFAULT_LOOK.lodKnockout ||
        diff(look.lodNear, DEFAULT_LOOK.lodNear) ||
        diff(look.lodFar, DEFAULT_LOOK.lodFar) ||
        diff(look.lodRim, DEFAULT_LOOK.lodRim) ||
        diff(look.lodMottle, DEFAULT_LOOK.lodMottle) ||
        diff(look.lodStain, DEFAULT_LOOK.lodStain) ||
        diff(look.washMerge, DEFAULT_LOOK.washMerge) ||
        diff(look.washLayerStep, DEFAULT_LOOK.washLayerStep) ||
        diff(look.bgStain, DEFAULT_LOOK.bgStain),
    );
    setGroupModified(groupNight, !matchesNightPreset(NIGHT_GROUND_LIGHT_PRESETS.default));
    setGroupModified(
      groupTrailSnow,
      look.trailStyle !== DEFAULT_LOOK.trailStyle ||
        (isFootsteps && !matchesFsPreset(FOOTSTEP_PRESETS.default)) ||
        look.snowStyle !== DEFAULT_LOOK.snowStyle ||
        diff(dyn.snowSpeed, defDyn.snowSpeed) ||
        diff(dyn.snowDensity, defDyn.snowDensity, 0.5) ||
        diff(dyn.snowDrift, defDyn.snowDrift) ||
        diff(dyn.snowSize, defDyn.snowSize) ||
        diff(dyn.windSpeed, defDyn.windSpeed) ||
        diff(dyn.windStrength, defDyn.windStrength),
    );
    setGroupModified(
      groupOptics,
      diff(look.paperGrain, DEFAULT_LOOK.paperGrain) ||
        diff(look.dof, DEFAULT_LOOK.dof) ||
        diff(look.snowDof, DEFAULT_LOOK.snowDof),
    );
  }

  function updateDebugHud(): void {
    if (!world.isDebugEnabled()) return;
    const t = world.getTelemetry();
    const s = t.planStats;
    if (debugScrollPct) debugScrollPct.textContent = `${Math.round(t.progress * 100)}%`;
    if (debugSprites) {
      debugSprites.textContent = `${s.totalSprites} total · ${s.uniqueSpecies} sp · ${s.generationMs.toFixed(1)}ms`;
    }
    if (debugBands) {
      debugBands.textContent = `P:${s.portalCount} B0:${s.band0Count} B1:${s.band1Count} B2:${s.band2Count} B3:${s.band3Count}`;
    }
    if (debugOptics) {
      const fovStr = Math.abs(t.fov - Math.round(t.fov)) < 0.05 ? t.fov.toFixed(0) : t.fov.toFixed(1);
      const hasTreeDof = t.look.dof > 0.001;
      const hasSnowDof = Math.abs(t.look.snowDof - 1.0) > 0.001;
      const dofTag =
        hasTreeDof && hasSnowDof
          ? ` · DoF ${t.look.dof.toFixed(2)}/${t.look.snowDof.toFixed(2)}`
          : hasTreeDof
            ? ` · DoF ${t.look.dof.toFixed(2)}`
            : hasSnowDof
              ? ` · SDoF ${t.look.snowDof.toFixed(2)}`
              : '';
      debugOptics.textContent = `FOV ${fovStr}° · Tex ${s.maxTexelRatio.toFixed(2)}× · Tw ${t.twilight.toFixed(2)}${dofTag}`;
    }
    if (debugCamPos) {
      debugCamPos.textContent = `${t.cameraPos[0].toFixed(2)}, ${t.cameraPos[1].toFixed(2)}, ${t.cameraPos[2].toFixed(2)}`;
    }
  }

  btnStudioRestart?.addEventListener('click', () => {
    triggerReplay(true);
  });

  btnStudioClose?.addEventListener('click', () => setDebug(false));
  btnModeManual?.addEventListener('click', () => applyLayoutRequest({ mode: 'manual' }));
  btnModeProcedural?.addEventListener('click', () => applyLayoutRequest({ mode: 'procedural' }));
  btnOpeningKeyhole?.addEventListener('click', () => applyLayoutRequest({ mode: 'procedural', opening: 'keyhole' }));
  btnOpeningObscured?.addEventListener('click', () => applyLayoutRequest({ mode: 'procedural', opening: 'obscured' }));

  btnSeedPrev?.addEventListener('click', () => {
    const cur = world.getLayoutRequest().seed;
    applyLayoutRequest({ mode: 'procedural', seed: Math.max(1, cur - 1) });
  });
  btnSeedNext?.addEventListener('click', () => {
    const cur = world.getLayoutRequest().seed;
    applyLayoutRequest({ mode: 'procedural', seed: cur + 1 });
  });

  sliderDensity?.addEventListener('input', () => {
    applyLayoutRequest({ mode: 'procedural', density: Number(sliderDensity.value) }, true, false);
  });
  sliderDensity?.addEventListener('change', () => scheduleUrlSync(true));

  sliderBend?.addEventListener('input', () => {
    applyLayoutRequest({ mode: 'procedural', trailBend: Number(sliderBend.value) }, true, false);
  });
  sliderBend?.addEventListener('change', () => scheduleUrlSync(true));

  sliderCorridor?.addEventListener('input', () => {
    applyLayoutRequest({ mode: 'procedural', corridorWidth: Number(sliderCorridor.value) }, true, false);
  });
  sliderCorridor?.addEventListener('change', () => scheduleUrlSync(true));

  btnCardC2?.addEventListener('click', () => setCardLayout('c2', true));
  btnCardC4?.addEventListener('click', () => setCardLayout('c4', true));
  btnCardC5?.addEventListener('click', () => setCardLayout('c5', true));
  btnCardC6d1?.addEventListener('click', () => setCardLayout('c6d1', true));
  btnCardC6d2?.addEventListener('click', () => setCardLayout('c6d2', true));
  btnCardC6d3?.addEventListener('click', () => setCardLayout('c6d3', true));
  btnCardC6d4?.addEventListener('click', () => setCardLayout('c6d4', true));
  btnCardC6d5?.addEventListener('click', () => setCardLayout('c6d5', true));
  btnCardC6c?.addEventListener('click', () => setCardLayout('c6c', true));
  btnCardC6d?.addEventListener('click', () => setCardLayout('c6d', true));

  btnEndmarkColored?.addEventListener('click', () => applyLook({ endmark: 'colored' }, true, true));
  btnEndmarkMono?.addEventListener('click', () => applyLook({ endmark: 'mono' }, true, true));
  btnEndmarkOff?.addEventListener('click', () => applyLook({ endmark: 'off' }, true, true));

  btnSelectTextOff?.addEventListener('click', () => applyLook({ selectText: false }, true, true));
  btnSelectTextOn?.addEventListener('click', () => applyLook({ selectText: true }, true, true));

  sliderC6Shift?.addEventListener('input', () => {
    applyLook({ c6Shift: Number(sliderC6Shift.value) }, true, false);
  });
  sliderC6Shift?.addEventListener('change', () => scheduleUrlSync(true));

  btnTwilightDay?.addEventListener('click', () => applyLook({ twilightMode: 'day' }, true, true));
  btnTwilightAuto?.addEventListener('click', () => applyLook({ twilightMode: 'auto' }, true, true));
  btnTwilightNight?.addEventListener('click', () => applyLook({ twilightMode: 'night' }, true, true));

  sliderTwStart?.addEventListener('input', () => {
    applyLook({ twilightMode: 'auto', twStart: Number(sliderTwStart.value) }, true, false);
  });
  sliderTwStart?.addEventListener('change', () => scheduleUrlSync(true));

  sliderTwEnd?.addEventListener('input', () => {
    applyLook({ twilightMode: 'auto', twEnd: Number(sliderTwEnd.value) }, true, false);
  });
  sliderTwEnd?.addEventListener('change', () => scheduleUrlSync(true));

  btnSkyWash?.addEventListener('click', () => applyLook({ skyStyle: 'wash' }, true, true));
  btnSkyProcWash?.addEventListener('click', () => applyLook({ skyStyle: 'proc-wash' }, true, true));
  btnSkyProcedural?.addEventListener('click', () => applyLook({ skyStyle: 'procedural' }, true, true));

  btnOrnamentsOff?.addEventListener('click', () => applyLook({ ornaments: 'off' }, true, true));
  btnOrnamentsMinimal?.addEventListener('click', () => applyLook({ ornaments: 'minimal' }, true, true));
  btnOrnamentsFull?.addEventListener('click', () => applyLook({ ornaments: 'full' }, true, true));

  btnLightsC7?.addEventListener('click', () => applyLook({ lights: 'c7-multi' }, true, true));
  btnLightsWarm?.addEventListener('click', () => applyLook({ lights: 'warm-white' }, true, true));

  btnTopperOn?.addEventListener('click', () => applyLook({ topper: 'on' }, true, true));
  btnTopperOff?.addEventListener('click', () => applyLook({ topper: 'off' }, true, true));

  sliderTopperRadius?.addEventListener('input', () => {
    applyLook({ topperRadius: Number(sliderTopperRadius.value) }, true, false);
  });
  sliderTopperRadius?.addEventListener('change', () => scheduleUrlSync(true));

  sliderTopperGlow?.addEventListener('input', () => {
    applyLook({ topperGlow: Number(sliderTopperGlow.value) }, true, false);
  });
  sliderTopperGlow?.addEventListener('change', () => scheduleUrlSync(true));

  const applyCardinalStartPreset = (preset: CardinalStartPreset) => {
    const cfg = CARDINAL_START_PRESETS[preset];
    applyLook(
      {
        cardinalPos: 'start',
        cardinalPreset: preset,
        cardinalSide: cfg.side,
        cardinalZ: cfg.z,
        cardinalX: cfg.x,
        cardinalY: cfg.y,
        cardinalScale: cfg.scale,
      },
      true,
      true,
    );
  };
  btnCardinalEnd?.addEventListener('click', () => applyLook({ cardinalPos: 'end' }, true, true));
  btnCardinalStart?.addEventListener('click', () => applyLook({ cardinalPos: 'start' }, true, true));
  btnCardinalPresetRight?.addEventListener('click', () => applyCardinalStartPreset('right-portal'));
  btnCardinalPresetLeft?.addEventListener('click', () => applyCardinalStartPreset('left-birch'));
  btnCardinalPresetMid?.addEventListener('click', () => applyCardinalStartPreset('mid-guide'));
  btnCardinalSideRight?.addEventListener('click', () =>
    applyLook({ cardinalPos: 'start', cardinalSide: 'right' }, true, true),
  );
  btnCardinalSideLeft?.addEventListener('click', () =>
    applyLook({ cardinalPos: 'start', cardinalSide: 'left' }, true, true),
  );
  btnCardinalStartReset?.addEventListener('click', () => {
    applyCardinalStartPreset(world.getLook().cardinalPreset);
  });
  sliderCardinalZ?.addEventListener('input', () => {
    applyLook({ cardinalPos: 'start', cardinalZ: Number(sliderCardinalZ.value) }, true, false);
  });
  sliderCardinalZ?.addEventListener('change', () => scheduleUrlSync(true));
  sliderCardinalX?.addEventListener('input', () => {
    applyLook({ cardinalPos: 'start', cardinalX: Number(sliderCardinalX.value) }, true, false);
  });
  sliderCardinalX?.addEventListener('change', () => scheduleUrlSync(true));
  sliderCardinalY?.addEventListener('input', () => {
    applyLook({ cardinalPos: 'start', cardinalY: Number(sliderCardinalY.value) }, true, false);
  });
  sliderCardinalY?.addEventListener('change', () => scheduleUrlSync(true));
  sliderCardinalScale?.addEventListener('input', () => {
    applyLook({ cardinalPos: 'start', cardinalScale: Number(sliderCardinalScale.value) }, true, false);
  });
  sliderCardinalScale?.addEventListener('change', () => scheduleUrlSync(true));

  btnStarRight?.addEventListener('click', () => applyLook({ star: 'upper-right' }, true, true));
  btnStarLeft?.addEventListener('click', () => applyLook({ star: 'upper-left' }, true, true));
  btnStarOff?.addEventListener('click', () => applyLook({ star: 'off' }, true, true));

  btnSnowClumps?.addEventListener('click', () => applyLook({ snowStyle: 'clumps' }, true, true));
  btnSnowDabs?.addEventListener('click', () => applyLook({ snowStyle: 'dabs' }, true, true));

  btnTrailClassic?.addEventListener('click', () => applyLook({ trailStyle: 'classic' }, true, true));
  btnTrailFootsteps?.addEventListener('click', () => applyLook({ trailStyle: 'footsteps' }, true, true));

  btnFsPresetDefault?.addEventListener('click', () =>
    applyLook({ trailStyle: 'footsteps', ...FOOTSTEP_PRESETS.default }, true, true),
  );
  btnFsPresetPuddles?.addEventListener('click', () =>
    applyLook({ trailStyle: 'footsteps', ...FOOTSTEP_PRESETS.softPuddles }, true, true),
  );
  btnFsPresetSplash?.addEventListener('click', () =>
    applyLook({ trailStyle: 'footsteps', ...FOOTSTEP_PRESETS.crispSplash }, true, true),
  );

  btnTreeLodOff?.addEventListener('click', () => applyLook({ treeLod: false }, true, true));
  btnTreeLodOn?.addEventListener('click', () => applyLook({ treeLod: true }, true, true));
  btnLodKnockoutOn?.addEventListener('click', () => applyLook({ lodKnockout: true }, true, true));
  btnLodKnockoutOff?.addEventListener('click', () => applyLook({ lodKnockout: false }, true, true));
  btnTreeLodReset?.addEventListener('click', () =>
    applyLook(
      {
        treeLod: DEFAULT_LOOK.treeLod,
        bgTrees: DEFAULT_LOOK.bgTrees,
        lodNear: DEFAULT_LOOK.lodNear,
        lodFar: DEFAULT_LOOK.lodFar,
        lodRim: DEFAULT_LOOK.lodRim,
        lodMottle: DEFAULT_LOOK.lodMottle,
        lodStain: DEFAULT_LOOK.lodStain,
        lodKnockout: DEFAULT_LOOK.lodKnockout,
        washMerge: DEFAULT_LOOK.washMerge,
        washLayerStep: DEFAULT_LOOK.washLayerStep,
        clearingFog: DEFAULT_LOOK.clearingFog,
        mistDissolveH: DEFAULT_LOOK.mistDissolveH,
        mistDissolveAmt: DEFAULT_LOOK.mistDissolveAmt,
        wispRibbons: DEFAULT_LOOK.wispRibbons,
      },
      true,
      true,
    ),
  );

  sliderLodNear?.addEventListener('input', () => {
    applyLook({ lodNear: Number(sliderLodNear.value) }, true, false);
  });
  sliderLodNear?.addEventListener('change', () => scheduleUrlSync(true));

  sliderLodFar?.addEventListener('input', () => {
    applyLook({ lodFar: Number(sliderLodFar.value) }, true, false);
  });
  sliderLodFar?.addEventListener('change', () => scheduleUrlSync(true));

  sliderLodRim?.addEventListener('input', () => {
    applyLook({ lodRim: Number(sliderLodRim.value) }, true, false);
  });
  sliderLodRim?.addEventListener('change', () => scheduleUrlSync(true));

  sliderLodMottle?.addEventListener('input', () => {
    applyLook({ lodMottle: Number(sliderLodMottle.value) }, true, false);
  });
  sliderLodMottle?.addEventListener('change', () => scheduleUrlSync(true));

  sliderLodStain?.addEventListener('input', () => {
    applyLook({ lodStain: Number(sliderLodStain.value) }, true, false);
  });
  sliderLodStain?.addEventListener('change', () => scheduleUrlSync(true));

  sliderFsCurve?.addEventListener('input', () => {
    applyLook({ footstepResponse: Number(sliderFsCurve.value) }, true, false);
  });
  sliderFsCurve?.addEventListener('change', () => scheduleUrlSync(true));

  sliderFsRim?.addEventListener('input', () => {
    applyLook({ footstepRim: Number(sliderFsRim.value) }, true, false);
  });
  sliderFsRim?.addEventListener('change', () => scheduleUrlSync(true));

  sliderFsTint?.addEventListener('input', () => {
    applyLook({ footstepTint: Number(sliderFsTint.value) }, true, false);
  });
  sliderFsTint?.addEventListener('change', () => scheduleUrlSync(true));

  sliderFsCadence?.addEventListener('input', () => {
    applyLook({ footstepCadence: Number(sliderFsCadence.value) }, true, false);
  });
  sliderFsCadence?.addEventListener('change', () => scheduleUrlSync(true));

  sliderFsFade?.addEventListener('input', () => {
    applyLook({ footstepFade: Number(sliderFsFade.value) }, true, false);
  });
  sliderFsFade?.addEventListener('change', () => scheduleUrlSync(true));

  sliderTwilightDepth?.addEventListener('input', () => {
    const val = Number(sliderTwilightDepth.value);
    const curMode = world.getLook().twilightMode;
    applyLook(
      { twilightDepth: val, twilightMode: curMode === 'day' ? 'night' : curMode },
      true,
      false,
    );
  });
  sliderTwilightDepth?.addEventListener('change', () => scheduleUrlSync(true));

  sliderHeroMist?.addEventListener('input', () => {
    applyLook({ heroMist: Number(sliderHeroMist.value) }, true, false);
  });
  sliderHeroMist?.addEventListener('change', () => scheduleUrlSync(true));

  sliderHeroTwilight?.addEventListener('input', () => {
    applyLook({ heroTwilight: Number(sliderHeroTwilight.value) }, true, false);
  });
  sliderHeroTwilight?.addEventListener('change', () => scheduleUrlSync(true));

  sliderWalkDuration?.addEventListener('input', () => {
    setWalkDurationSec(Number(sliderWalkDuration.value), true, false);
  });
  sliderWalkDuration?.addEventListener('change', () => scheduleUrlSync(true));

  sliderPaperGrain?.addEventListener('input', () => {
    applyLook({ paperGrain: Number(sliderPaperGrain.value) }, true, false);
  });
  sliderPaperGrain?.addEventListener('change', () => scheduleUrlSync(true));

  sliderBgStain?.addEventListener('input', () => {
    applyLook({ bgStain: Number(sliderBgStain.value) }, true, false);
  });
  sliderBgStain?.addEventListener('change', () => scheduleUrlSync(true));

  sliderDof?.addEventListener('input', () => {
    applyLook({ dof: Number(sliderDof.value) }, true, false);
  });
  sliderDof?.addEventListener('change', () => scheduleUrlSync(true));

  sliderSnowDof?.addEventListener('input', () => {
    applyLook({ snowDof: Number(sliderSnowDof.value) }, true, false);
  });
  sliderSnowDof?.addEventListener('change', () => scheduleUrlSync(true));

  sliderGiShadow?.addEventListener('input', () => {
    applyLook({ giShadow: Number(sliderGiShadow.value) }, true, false);
  });
  sliderGiShadow?.addEventListener('change', () => scheduleUrlSync(true));

  sliderCastShadow?.addEventListener('input', () => {
    applyLook({ castShadow: Number(sliderCastShadow.value) }, true, false);
  });
  sliderCastShadow?.addEventListener('change', () => scheduleUrlSync(true));

  sliderClutterDensity?.addEventListener('input', () => {
    applyLook({ clutterDensity: Number(sliderClutterDensity.value) }, true, false);
  });
  sliderClutterDensity?.addEventListener('change', () => scheduleUrlSync(true));

  sliderSnowdrifts?.addEventListener('input', () => {
    applyLook({ snowdrifts: Number(sliderSnowdrifts.value) }, true, false);
  });
  sliderSnowdrifts?.addEventListener('change', () => scheduleUrlSync(true));

  btnClearingFogLinear?.addEventListener('click', () => applyLook({ clearingFog: 'linear' }));
  btnClearingFogBowl?.addEventListener('click', () => applyLook({ clearingFog: 'bowl' }));
  btnClearingFogValley?.addEventListener('click', () => applyLook({ clearingFog: 'valley' }));
  btnClearingFogParticles?.addEventListener('click', () => applyLook({ clearingFog: 'particles' }));
  btnClearingFogDissolve?.addEventListener('click', () => applyLook({ clearingFog: 'dissolve' }));
  btnClearingFogDissolveRibbons?.addEventListener('click', () =>
    applyLook({ clearingFog: 'dissolve-ribbons' }),
  );

  sliderMistDissolveH?.addEventListener('input', () => {
    applyLook({ mistDissolveH: Number(sliderMistDissolveH.value) }, true, false);
  });
  sliderMistDissolveH?.addEventListener('change', () => scheduleUrlSync(true));

  sliderMistDissolveAmt?.addEventListener('input', () => {
    applyLook({ mistDissolveAmt: Number(sliderMistDissolveAmt.value) }, true, false);
  });
  sliderMistDissolveAmt?.addEventListener('change', () => scheduleUrlSync(true));

  sliderWispRibbons?.addEventListener('input', () => {
    applyLook({ wispRibbons: Number(sliderWispRibbons.value) }, true, false);
  });
  sliderWispRibbons?.addEventListener('change', () => scheduleUrlSync(true));

  btnBgTreesPrerendered?.addEventListener('click', () =>
    applyLook({ bgTrees: 'prerendered' }, true, true),
  );
  btnBgTreesLodWash?.addEventListener('click', () =>
    applyLook({ bgTrees: 'lod-wash' }, true, true),
  );
  btnBgPresetConcept?.addEventListener('click', () =>
    applyLook({ ...CONCEPT_WASH_PRESET }, true, true),
  );

  sliderWashMerge?.addEventListener('input', () => {
    applyLook({ washMerge: Number(sliderWashMerge.value) }, true, false);
  });
  sliderWashMerge?.addEventListener('change', () => scheduleUrlSync(true));

  sliderWashLayerStep?.addEventListener('input', () => {
    applyLook({ washLayerStep: Number(sliderWashLayerStep.value) }, true, false);
  });
  sliderWashLayerStep?.addEventListener('change', () => scheduleUrlSync(true));

  btnNightPresetDefault?.addEventListener('click', () =>
    applyLook({ ...NIGHT_GROUND_LIGHT_PRESETS.default }, true, true),
  );
  btnNightPresetMoonlit?.addEventListener('click', () =>
    applyLook({ ...NIGHT_GROUND_LIGHT_PRESETS.softMoonlit }, true, true),
  );

  inputNightFogColor?.addEventListener('input', () => {
    applyLook({ nightFogColor: inputNightFogColor.value }, true, false);
  });
  inputNightFogColor?.addEventListener('change', () => scheduleUrlSync(true));

  inputNightGroundColor?.addEventListener('input', () => {
    applyLook({ nightGroundColor: inputNightGroundColor.value }, true, false);
  });
  inputNightGroundColor?.addEventListener('change', () => scheduleUrlSync(true));

  inputTreeGroundColor?.addEventListener('input', () => {
    applyLook({ treeGroundColor: inputTreeGroundColor.value }, true, false);
  });
  inputTreeGroundColor?.addEventListener('change', () => scheduleUrlSync(true));

  sliderNightFogValue?.addEventListener('input', () => {
    applyLook({ nightFogValue: Number(sliderNightFogValue.value) }, true, false);
  });
  sliderNightFogValue?.addEventListener('change', () => scheduleUrlSync(true));

  sliderNightGroundValue?.addEventListener('input', () => {
    applyLook({ nightGroundValue: Number(sliderNightGroundValue.value) }, true, false);
  });
  sliderNightGroundValue?.addEventListener('change', () => scheduleUrlSync(true));

  sliderGroundFogMatch?.addEventListener('input', () => {
    applyLook({ groundFogMatch: Number(sliderGroundFogMatch.value) }, true, false);
  });
  sliderGroundFogMatch?.addEventListener('change', () => scheduleUrlSync(true));

  sliderTreeGroundGlow?.addEventListener('input', () => {
    applyLook({ treeGroundGlow: Number(sliderTreeGroundGlow.value) }, true, false);
  });
  sliderTreeGroundGlow?.addEventListener('change', () => scheduleUrlSync(true));

  sliderTreeGroundRadius?.addEventListener('input', () => {
    applyLook({ treeGroundRadius: Number(sliderTreeGroundRadius.value) }, true, false);
  });
  sliderTreeGroundRadius?.addEventListener('change', () => scheduleUrlSync(true));

  sliderTreeGroundFalloff?.addEventListener('input', () => {
    applyLook({ treeGroundFalloff: Number(sliderTreeGroundFalloff.value) }, true, false);
  });
  sliderTreeGroundFalloff?.addEventListener('change', () => scheduleUrlSync(true));

  btnNightLightReset?.addEventListener('click', () => {
    world.resetNightGroundLight();
    syncControls();
    world.update(0, getProgress());
    world.render();
    updateGreetingTwilightInk();
    updateDebugHud();
    scheduleUrlSync(true);
  });

  btnWireframe?.addEventListener('click', () => setWireframe(!world.isWireframeEnabled()));

  let copyResetTimer: number | null = null;
  btnStudioCopyUrl?.addEventListener('click', () => {
    flushStudioUrlParams();
    const url = window.location.href;
    const markCopied = () => {
      if (!btnStudioCopyUrl) return;
      btnStudioCopyUrl.textContent = 'Copied';
      if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
      copyResetTimer = window.setTimeout(() => {
        copyResetTimer = null;
        if (btnStudioCopyUrl) btnStudioCopyUrl.textContent = 'Copy URL';
      }, 1200);
    };
    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // Ignore clipboard errors in restricted sandboxes
      }
      markCopied();
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(markCopied, fallbackCopy);
    } else {
      fallbackCopy();
    }
  });

  for (const g of studioGroups) {
    g.el.addEventListener('toggle', () => {
      if (expectedGroupOpen.get(g.slug) === g.el.open) return;
      expectedGroupOpen.set(g.slug, g.el.open);
      const currentSlugs = studioGroups.filter((item) => item.el.open).map((item) => item.slug);
      const defaultKey = getComputedDefaultOpenSlugs().join(',');
      studioOpenOverride = currentSlugs.join(',') === defaultKey ? null : new Set(currentSlugs);
      scheduleUrlSync(true);
    });
  }

  btnStudioResetAll?.addEventListener('click', () => {
    studioOpenOverride = null;
    resetAll();
    setStudioGroupsOpenProgrammatically(new Set(getComputedDefaultOpenSlugs()));
    flushStudioUrlParams();
  });

  for (const s of sliderSpecs) {
    s.input?.addEventListener('input', () => {
      const num = Number(s.input?.value);
      if (!Number.isFinite(num)) return;
      applyDynamics({ [s.key]: num }, true, false);
    });
    s.input?.addEventListener('change', () => scheduleUrlSync(true));
  }

  btnDynamicsReset?.addEventListener('click', () => {
    resetDynamics(true);
  });

  return {
    syncControls,
    updateDebugHud,
    scheduleUrlSync,
    setVisible: (visible: boolean) => {
      if (studioRoot) studioRoot.hidden = !visible;
    },
    applyInitialOpen,
    resetOpenOverrideToDefaults: () => {
      studioOpenOverride = null;
      setStudioGroupsOpenProgrammatically(new Set(getComputedDefaultOpenSlugs()));
    },
  };
}
