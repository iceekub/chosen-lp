import gsap from 'gsap';
import { steadyWalkEase } from './framing';
import { DEFAULT_LAYOUT_REQUEST, type SceneLayoutRequest } from './layout/index';
import type { createStudioController } from './studioController';
import {
  DEFAULT_LOOK,
  getDefaultDynamicsForMode,
  type AtmosphereDynamics,
  type AtmosphereLook,
  type WoodlandWorld,
} from './woodlandWorld';

export type PlaybackState = 'AUTOPLAYING' | 'USER_SCRUBBING' | 'SETTLED' | 'REPLAYING';
export type CardLayoutMode =
  | 'c2'
  | 'c4'
  | 'c5'
  | 'c6d1'
  | 'c6d2'
  | 'c6d3'
  | 'c6d4'
  | 'c6d5'
  | 'c6c'
  | 'c6d';

export function isC6CardLayout(card: CardLayoutMode): boolean {
  return (
    card === 'c6d1' ||
    card === 'c6d2' ||
    card === 'c6d3' ||
    card === 'c6d4' ||
    card === 'c6d5' ||
    card === 'c6c' ||
    card === 'c6d'
  );
}

export const DEFAULT_WALK_DURATION_SEC = 10;
export const DEFAULT_CARD_LAYOUT: CardLayoutMode = 'c6d5';

export interface ScrollControllerOptions {
  world: WoodlandWorld;
  reducedMotion: boolean;
  initialProgress?: number | null;
  autoplayEnabled?: boolean;
  initialWalkDurationSec?: number;
  initialCardLayout?: CardLayoutMode;
  initialStudioOpen?: string | null;
  createStudio?: typeof createStudioController;
}

export interface ScrollControllerHandle {
  setProgress: (p: number) => void;
  getProgress: () => number;
  getPlaybackState: () => PlaybackState;
  getWalkDurationSec: () => number;
  setWalkDurationSec: (sec: number, persist?: boolean) => void;
  getCardLayout: () => CardLayoutMode;
  setCardLayout: (card: CardLayoutMode, persist?: boolean) => void;
  triggerReplay: () => void;
  setDebug: (enabled: boolean, persist?: boolean) => void;
  setWireframe: (enabled: boolean, persist?: boolean) => void;
  setLayoutRequest: (next: Partial<SceneLayoutRequest>, persist?: boolean) => void;
  setDynamics: (next: Partial<AtmosphereDynamics>, persist?: boolean) => void;
  setLook: (next: Partial<AtmosphereLook>, persist?: boolean) => void;
  resetDynamics: (persist?: boolean) => AtmosphereDynamics;
  refresh: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerpRgbCss(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

const DAY_INK_RGB: readonly [number, number, number] = [74, 63, 52]; // #4A3F34
const NIGHT_INK_RGB: readonly [number, number, number] = [250, 246, 236]; // #FAF6EC
const DAY_SNOW_INK_RGB: readonly [number, number, number] = [62, 53, 44]; // #3E352C
const NIGHT_SNOW_INK_RGB: readonly [number, number, number] = [22, 36, 54]; // #162436

const SCROLL_TAKEOVER_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  ' ',
  'Home',
  'End',
]);

/**
 * Node 6 — Unified Scroll / Auto-Advance Playback Controller & Hidden-by-Default 3D Woodland Studio HUD:
 *  - Smooth Auto-Advance Glide (0.6s hold -> 9.0s cushioned walk 0 -> 1) synced 1:1 to scrollbar,
 *    with instant zero-jump user scroll takeover on wheel/touch/scrollbar/keys!
 *  - Graceful #F7F5EE watercolor cotton-paper / snow-mist veil cross-fade on Replay!
 *  - Deterministic ?p= & ?autoplay=0 overrides + full Studio URL persistence via history.replaceState.
 */
export function initScrollController(opts: ScrollControllerOptions): ScrollControllerHandle {
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  const {
    world,
    reducedMotion,
    initialProgress,
    autoplayEnabled = true,
    initialWalkDurationSec = DEFAULT_WALK_DURATION_SEC,
    initialCardLayout = DEFAULT_CARD_LAYOUT,
    initialStudioOpen = null,
    createStudio,
  } = opts;

  const viewportStage = document.getElementById('viewport-stage') as HTMLElement | null;
  const canvasFrame = document.getElementById('canvas-frame') as HTMLElement | null;
  const c2MatTop = document.getElementById('c2-mat-top') as HTMLElement | null;
  const c2MatBottom = document.getElementById('c2-mat-bottom') as HTMLElement | null;
  const c2MatLeft = document.getElementById('c2-mat-left') as HTMLElement | null;
  const c2MatRight = document.getElementById('c2-mat-right') as HTMLElement | null;
  const c2MatBevel = document.getElementById('c2-mat-bevel') as HTMLElement | null;
  const folioSvg = document.getElementById('folio-frame-svg') as SVGSVGElement | null;
  const folioPathLeft = document.getElementById('folio-path-left') as SVGPathElement | null;
  const folioPathRight = document.getElementById('folio-path-right') as SVGPathElement | null;
  const folioStop0 = document.getElementById('folio-stop-0') as SVGStopElement | null;
  const folioStop1 = document.getElementById('folio-stop-1') as SVGStopElement | null;
  const folioStop2 = document.getElementById('folio-stop-2') as SVGStopElement | null;
  const folioStop3 = document.getElementById('folio-stop-3') as SVGStopElement | null;
  let folioDashLen = 0;
  const walkCue = document.getElementById('walk-cue') as HTMLElement | null;
  const btnWalkStart = document.getElementById('btn-walk-start') as HTMLButtonElement | null;
  const btnWalkAgain = document.getElementById('btn-walk-again') as HTMLButtonElement | null;
  const btnPausedResume = document.getElementById('btn-paused-resume') as HTMLButtonElement | null;
  const replayVeil = document.getElementById('replay-veil') as HTMLElement | null;
  const loadVeil = document.getElementById('load-veil') as HTMLElement | null;
  let loadVeilFallbackTimer: number | null = null;
  let loadVeilRaf: number | null = null;

  function finishLoadVeil(): void {
    if (loadVeilFallbackTimer !== null) {
      window.clearTimeout(loadVeilFallbackTimer);
      loadVeilFallbackTimer = null;
    }
    if (loadVeilRaf !== null) {
      cancelAnimationFrame(loadVeilRaf);
      loadVeilRaf = null;
    }
    if (loadVeil) {
      loadVeil.classList.add('is-loaded');
      loadVeil.hidden = true;
    }
  }

  function dismissLoadVeil(immediate: boolean): void {
    if (!loadVeil || loadVeil.hidden) return;
    if (immediate || reducedMotion) {
      finishLoadVeil();
      return;
    }
    if (loadVeil.classList.contains('is-loaded') || loadVeilRaf !== null) return;
    // Wait one rAF so Frame 1 on #woodland-canvas is committed before dissolving the paper veil
    loadVeilRaf = requestAnimationFrame(() => {
      loadVeilRaf = null;
      if (!loadVeil || loadVeil.hidden) return;
      const durSec = parseFloat(getComputedStyle(loadVeil).transitionDuration || '0');
      if (!(durSec > 0)) {
        finishLoadVeil();
        return;
      }
      const onEnd = (e: TransitionEvent) => {
        if (e.target !== loadVeil || e.propertyName !== 'opacity') return;
        loadVeil.removeEventListener('transitionend', onEnd);
        finishLoadVeil();
      };
      loadVeil.addEventListener('transitionend', onEnd);
      loadVeil.classList.add('is-loaded');
      loadVeilFallbackTimer = window.setTimeout(() => {
        loadVeil.removeEventListener('transitionend', onEnd);
        finishLoadVeil();
      }, 1050);
    });
  }
  const greetingOverlay = document.getElementById('greeting-overlay') as HTMLElement | null;
  const greetingTitle = document.getElementById('greeting-title') as HTMLElement | null;
  const greetingRule = document.getElementById('greeting-rule') as HTMLElement | null;
  const greetingWish = document.getElementById('greeting-wish') as HTMLElement | null;
  const c5Verse = document.getElementById('c5-verse') as HTMLElement | null;
  const c5CiteRow = document.getElementById('c5-cite-row') as HTMLElement | null;
  const cardColophon = document.getElementById('card-colophon') as HTMLElement | null;
  const colophonSep = document.getElementById('colophon-sep') as HTMLElement | null;
  const c6Sheet = document.getElementById('c6-sheet') as HTMLElement | null;
  const c6TopGroup = document.getElementById('c6-top-group') as HTMLElement | null;
  const c6Headline = document.getElementById('c6-headline') as HTMLElement | null;
  const c6RuleUpper = document.getElementById('c6-rule-upper') as HTMLElement | null;
  const c6QuoteFigure = document.getElementById('c6-quote-figure') as HTMLElement | null;
  const c6RuleLower = document.getElementById('c6-rule-lower') as HTMLElement | null;
  const c6NoteGroup = document.getElementById('c6-note-group') as HTMLElement | null;
  const c6Note = document.getElementById('c6-note') as HTMLElement | null;
  const c6Signature = document.getElementById('c6-signature') as HTMLElement | null;
  const c6FooterSep = document.getElementById('c6-footer-sep') as HTMLElement | null;
  const linkC6Home = document.getElementById('link-c6-home') as HTMLAnchorElement | null;
  const btnC6Replay = document.getElementById('btn-c6-replay') as HTMLButtonElement | null;

  const clampWalkSec = (sec: number): number =>
    Math.max(0.35, Math.min(45, Number(sec.toFixed(2))));

  const state = { progress: reducedMotion ? 1 : 0 };
  let playbackState: PlaybackState = reducedMotion ? 'SETTLED' : 'USER_SCRUBBING';
  let userInterruptedWalk = false;
  let cardLayout: CardLayoutMode = initialCardLayout;
  let walkDurationSec = clampWalkSec(initialWalkDurationSec);
  let activeTweenBaseDuration = walkDurationSec;
  let activeAutoplayTween: gsap.core.Tween | null = null;
  let activeReplayTl: gsap.core.Timeline | null = null;
  interface ProgrammaticScrollTarget {
    y: number;
    maxScroll: number;
    t: number;
  }
  const PROGRAMMATIC_TARGET_WINDOW_MS = 500;
  const PROGRAMMATIC_TARGET_MIN_KEEP = 6;
  const SETTLED_ECHO_COOLDOWN_MS = 250;

  let recentTargets: ProgrammaticScrollTarget[] = [];
  let lastObservedAutoplayScrollY = 0;
  let lastSettledY: number | null = null;
  let lastSettledTs = 0;
  let inProgrammaticScroll = false;
  let lastKnownMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  let lastAppliedInkStep = -1;
  let lastAppliedInkD1 = false;
  let studio: ReturnType<typeof createStudioController> | null = null;

  const syncStudioControls = () => studio?.syncControls();
  const updateDebugHud = () => studio?.updateDebugHud();
  const scheduleStudioUrlSync = (immediate = false) => studio?.scheduleUrlSync(immediate);

  const getMaxScroll = (): number =>
    Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  function syncWindowScrollProgrammatically(p: number, resetLedger = false): void {
    const clampedP = Math.max(0, Math.min(1, p));
    const prevMaxScroll = lastKnownMaxScroll;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const safeMaxScroll = Math.max(1, maxScroll);
    const targetY = Math.round(maxScroll * clampedP);
    const now = performance.now();

    if (resetLedger) {
      recentTargets = [{ y: targetY, maxScroll: safeMaxScroll, t: now }];
    } else {
      recentTargets.push({ y: targetY, maxScroll: safeMaxScroll, t: now });
      while (
        recentTargets.length > PROGRAMMATIC_TARGET_MIN_KEEP &&
        now - recentTargets[0].t > PROGRAMMATIC_TARGET_WINDOW_MS
      ) {
        recentTargets.shift();
      }
    }

    if (playbackState === 'AUTOPLAYING' && safeMaxScroll < prevMaxScroll) {
      lastObservedAutoplayScrollY = Math.min(
        lastObservedAutoplayScrollY,
        Math.round(lastObservedAutoplayScrollY * (safeMaxScroll / prevMaxScroll)),
      );
    }
    lastKnownMaxScroll = safeMaxScroll;

    const prev = inProgrammaticScroll;
    inProgrammaticScroll = true;
    try {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    } finally {
      inProgrammaticScroll = prev;
    }
  }

  function syncPausedResumeButton(p: number): void {
    if (!btnPausedResume) return;
    const showPaused =
      !reducedMotion &&
      userInterruptedWalk &&
      playbackState === 'USER_SCRUBBING' &&
      p > 0.01 &&
      p < 0.985;
    btnPausedResume.hidden = !showPaused;
  }

  function yieldToUserScrubbing(markUserInterrupt = true): void {
    recentTargets = [];
    lastSettledY = null;
    lastSettledTs = 0;
    if (playbackState === 'AUTOPLAYING') {
      if (activeAutoplayTween) {
        activeAutoplayTween.kill();
        activeAutoplayTween = null;
      }
      playbackState = 'USER_SCRUBBING';
      if (markUserInterrupt) {
        userInterruptedWalk = true;
      }
      syncPausedResumeButton(state.progress);
    } else if (playbackState === 'SETTLED' && markUserInterrupt && state.progress < 0.985) {
      playbackState = 'USER_SCRUBBING';
      userInterruptedWalk = true;
      syncPausedResumeButton(state.progress);
    } else if (
      playbackState === 'USER_SCRUBBING' &&
      markUserInterrupt &&
      state.progress > 0.14 &&
      state.progress < 0.985
    ) {
      userInterruptedWalk = true;
      syncPausedResumeButton(state.progress);
    }
  }

  /** Smooth forward pickup -> steady cruise -> gentle clearing settle when resuming mid-walk! */
  const resumeWalkEase = (tNorm: number): number => {
    const x = Math.max(0, Math.min(1, tNorm));
    const ramp = smoothstep(0.0, 0.14, x);
    const settle = 1 - Math.pow(1 - x, 2.1);
    return x * (1 - 0.12 * (1 - ramp)) * 0.56 + settle * 0.44;
  };

  function seedAutoplayLedger(): void {
    const curMaxScroll = getMaxScroll();
    const startY = Math.round(window.scrollY);
    const stateY = Math.round(curMaxScroll * state.progress);
    lastKnownMaxScroll = curMaxScroll;
    lastObservedAutoplayScrollY = Math.min(startY, stateY);
    recentTargets = [{ y: startY, maxScroll: curMaxScroll, t: performance.now() }];
    lastSettledY = null;
    lastSettledTs = 0;
  }

  function settleAutoplay(): void {
    state.progress = 1.0;
    playbackState = 'SETTLED';
    syncWindowScrollProgrammatically(1.0, true);
    lastSettledY = recentTargets[0]?.y ?? getMaxScroll();
    lastSettledTs = recentTargets[0]?.t ?? performance.now();
    updateEditorialOverlay(1.0);
    world.update(0, 1.0);
    world.render();
  }

  function resumeAutoplay(): void {
    if (reducedMotion || playbackState === 'REPLAYING') return;
    if (state.progress >= 0.985) return;
    if (activeAutoplayTween) {
      activeAutoplayTween.kill();
      activeAutoplayTween = null;
    }
    userInterruptedWalk = false;
    playbackState = 'AUTOPLAYING';
    seedAutoplayLedger();
    if (walkCue) walkCue.hidden = true;
    syncPausedResumeButton(state.progress);

    const remaining = Math.max(0.015, 1.0 - state.progress);
    const remDuration = Math.max(0.35, remaining * walkDurationSec);
    activeTweenBaseDuration = walkDurationSec;
    activeAutoplayTween = gsap.to(state, {
      progress: 1.0,
      duration: remDuration,
      delay: 0.05,
      ease: resumeWalkEase,
      onUpdate: () => {
        if (playbackState !== 'AUTOPLAYING') return;
        syncWindowScrollProgrammatically(state.progress);
        updateEditorialOverlay(state.progress);
      },
      onComplete: () => {
        activeAutoplayTween = null;
        if (playbackState === 'AUTOPLAYING') {
          settleAutoplay();
        }
      },
    });
  }

  function startAutoplay(holdSec = 0.25, force = false): void {
    if (reducedMotion || (!autoplayEnabled && !force)) return;
    if (activeAutoplayTween) {
      activeAutoplayTween.kill();
      activeAutoplayTween = null;
    }
    userInterruptedWalk = false;
    playbackState = 'AUTOPLAYING';
    seedAutoplayLedger();
    if (walkCue) walkCue.hidden = true;
    syncPausedResumeButton(state.progress);

    activeTweenBaseDuration = walkDurationSec;
    activeAutoplayTween = gsap.to(state, {
      progress: 1.0,
      duration: walkDurationSec,
      delay: holdSec,
      ease: steadyWalkEase,
      onUpdate: () => {
        if (playbackState !== 'AUTOPLAYING') return;
        syncWindowScrollProgrammatically(state.progress);
        updateEditorialOverlay(state.progress);
      },
      onComplete: () => {
        activeAutoplayTween = null;
        if (playbackState === 'AUTOPLAYING') {
          settleAutoplay();
        }
      },
    });
  }

  function syncCardCopyForArchetype(): void {
    if (viewportStage) {
      viewportStage.dataset.card = cardLayout;
    }
    world.setCardLayoutMode(cardLayout);
    if (!greetingWish) return;
    const isPortrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.78;
    if (cardLayout === 'c2') {
      greetingWish.textContent = isPortrait
        ? 'Wishing you peace and warmth this season.'
        : 'Wishing you wonder, warmth, and peace this season.';
    } else {
      greetingWish.textContent = 'Peace and warmth to you this season.';
    }
  }

  /** Syncs 1:1 pixel-space SVG viewBox & exact measured path lengths so C4 draw-in NEVER wraps or gaps! */
  function syncFolioSvgGeometry(): void {
    if (!folioSvg || !folioPathLeft || !folioPathRight) return;
    const isPort = window.innerWidth / Math.max(1, window.innerHeight) < 0.78;
    const inset = isPort ? 14 : 22;
    const w = Math.max(20, Math.round(folioSvg.clientWidth || window.innerWidth - inset * 2));
    const h = Math.max(20, Math.round(folioSvg.clientHeight || window.innerHeight - inset * 2));
    const cx = (w * 0.5).toFixed(1);
    const rx = (w - 0.5).toFixed(1);
    const by = (h - 0.5).toFixed(1);
    folioSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    folioPathLeft.setAttribute('d', `M ${cx} 0.5 L 0.5 0.5 L 0.5 ${by} L ${cx} ${by}`);
    folioPathRight.setAttribute('d', `M ${cx} 0.5 L ${rx} 0.5 L ${rx} ${by} L ${cx} ${by}`);
    // Measure exact path length with +6px safety cushion so the gap can NEVER wrap around at 0% or leave a hole at 100%!
    const rawLen = Math.max(folioPathLeft.getTotalLength(), folioPathRight.getTotalLength(), w + h);
    folioDashLen = Math.ceil(rawLen) + 6;
    const dashAttr = `${folioDashLen} ${folioDashLen}`;
    folioPathLeft.style.strokeDasharray = dashAttr;
    folioPathRight.style.strokeDasharray = dashAttr;
  }

  function setCardLayout(nextCard: CardLayoutMode, persist = true): void {
    cardLayout = nextCard;
    syncCardCopyForArchetype();
    syncFolioSvgGeometry();
    syncStudioControls();
    world.update(0, state.progress);
    world.render();
    updateEditorialOverlay(state.progress);
    updateDebugHud();
    if (persist) scheduleStudioUrlSync(true);
  }

  function setWalkDurationSec(sec: number, persist = true, immediateUrl = true): void {
    if (!Number.isFinite(sec)) return;
    walkDurationSec = clampWalkSec(sec);
    if (activeAutoplayTween && playbackState === 'AUTOPLAYING') {
      activeAutoplayTween.timeScale(activeTweenBaseDuration / walkDurationSec);
    }
    syncStudioControls();
    if (persist) scheduleStudioUrlSync(immediateUrl);
  }

  function triggerReplay(forceAutoplay = false): void {
    if (reducedMotion || playbackState === 'REPLAYING') return;
    if (activeAutoplayTween) {
      activeAutoplayTween.kill();
      activeAutoplayTween = null;
    }
    if (activeReplayTl) {
      activeReplayTl.kill();
      activeReplayTl = null;
    }
    userInterruptedWalk = false;
    playbackState = 'REPLAYING';
    recentTargets = [];
    lastSettledY = null;
    lastSettledTs = 0;
    syncPausedResumeButton(state.progress);

    const shouldAutoplay = autoplayEnabled || forceAutoplay;

    if (!replayVeil) {
      state.progress = 0;
      lastObservedAutoplayScrollY = 0;
      syncWindowScrollProgrammatically(0, true);
      world.update(0, 0);
      world.render();
      updateEditorialOverlay(0);
      if (shouldAutoplay) {
        startAutoplay(0.35, forceAutoplay);
      } else {
        playbackState = 'USER_SCRUBBING';
        recentTargets = [];
      }
      return;
    }

    // Graceful #F7F5EE watercolor cotton-paper / snow-mist veil cross-fade!
    activeReplayTl = gsap.timeline({
      onComplete: () => {
        activeReplayTl = null;
        if (shouldAutoplay) {
          startAutoplay(0.25, forceAutoplay);
        } else {
          playbackState = 'USER_SCRUBBING';
          recentTargets = [];
        }
      },
    });
    activeReplayTl
      .to(replayVeil, { opacity: 1, duration: 0.85, ease: 'power1.inOut' })
      .add(() => {
        state.progress = 0;
        lastObservedAutoplayScrollY = 0;
        syncWindowScrollProgrammatically(0, true);
        world.update(0, 0);
        world.render();
        updateEditorialOverlay(0);
      })
      .to(replayVeil, { opacity: 0, duration: 0.80, ease: 'power1.out' });
  }

  /** Smoothly adapts sky-ink & snow-ink CSS variables from winter daylight to Golden Hour & Starlit Night! */
  function updateGreetingTwilightInk(): void {
    const tw = world.getCurrentTwilight();
    // Steeper luminance-matched sky-ink crossover (0.22..0.34) so Golden Hour (tw=0.45)
    // switches decisively to luminous warm ivory #FAF6EC instead of muddy mid-gray taupe!
    const kSky = smoothstep(0.22, 0.34, tw);
    const kSnow = smoothstep(0.20, 0.72, tw);
    const duskLift = smoothstep(0.28, 0.40, tw) * (1.0 - smoothstep(0.66, 0.88, tw));
    const step = Math.round(tw * 200);
    const isD1 = cardLayout === 'c6d1';
    if (step === lastAppliedInkStep && isD1 === lastAppliedInkD1) return;
    lastAppliedInkStep = step;
    lastAppliedInkD1 = isD1;

    if (!greetingOverlay) return;
    const skyInkCss = lerpRgbCss(DAY_INK_RGB, NIGHT_INK_RGB, kSky);
    const snowInkCss = lerpRgbCss(DAY_SNOW_INK_RGB, NIGHT_SNOW_INK_RGB, kSnow);
    const ruleCss = kSky > 0.4 ? 'rgba(244, 223, 180, 0.82)' : 'rgba(138, 114, 84, 0.56)';
    const dayHaloAlpha = (1.0 - kSky) * 0.85;
    const duskShadowAlpha = duskLift * 0.36;
    const skyShadow =
      dayHaloAlpha > 0.04
        ? `0 1px 18px rgba(247, 245, 238, ${dayHaloAlpha.toFixed(2)})`
        : duskShadowAlpha > 0.03
          ? `0 1px 10px rgba(42, 48, 72, ${duskShadowAlpha.toFixed(2)})`
          : 'none';

    greetingOverlay.style.setProperty('--sky-ink', skyInkCss);
    greetingOverlay.style.setProperty('--sky-rule', ruleCss);
    greetingOverlay.style.setProperty('--sky-shadow', skyShadow);
    greetingOverlay.style.setProperty('--snow-ink', snowInkCss);
    // C5 adaptive sky & snow typography tokens (Daylight warm ink -> Dusk/Starlit ivory & gold!)
    greetingOverlay.style.setProperty('--c5-cite-sky', kSky > 0.4 ? '#f3e2be' : '#6e563b');
    greetingOverlay.style.setProperty(
      '--c5-sky-rule',
      kSky > 0.4 ? 'rgba(244, 223, 180, 0.50)' : 'rgba(110, 86, 59, 0.42)',
    );
    greetingOverlay.style.setProperty(
      '--c5-sky-shadow',
      kSky > 0.4
        ? '0 1px 12px rgba(24, 44, 76, 0.48), 0 0 3px rgba(24, 44, 76, 0.32)'
        : '0 1px 18px rgba(247, 245, 238, 0.85)',
    );
    greetingOverlay.style.setProperty('--c5-snow-ink', kSnow > 0.4 ? '#111d18' : '#2b241d');
    greetingOverlay.style.setProperty(
      '--c5-cite-snow',
      kSnow > 0.4 ? 'rgba(18, 30, 44, 0.96)' : 'rgba(54, 45, 36, 0.90)',
    );
    greetingOverlay.style.setProperty(
      '--c5-cite-rule-snow',
      kSnow > 0.4 ? 'rgba(18, 30, 44, 0.44)' : 'rgba(62, 53, 44, 0.38)',
    );
    const c5ReplayInk = kSnow > 0.4 ? 'rgba(17, 29, 44, 0.96)' : 'rgba(54, 45, 36, 0.90)';
    greetingOverlay.style.setProperty('--c5-replay-ink', c5ReplayInk);
    if (viewportStage) {
      viewportStage.style.setProperty('--c5-replay-ink', c5ReplayInk);
    }

    // Adapt C4/C5/C6 SVG folio gradient stops cleanly across twilight ivory, daylight sepia, & D1 silver-dawn slate-sepia
    if (folioStop0 && folioStop1) {
      if (isD1) {
        folioStop0.setAttribute('stop-color', '#404e48');
        folioStop0.setAttribute('stop-opacity', '0.36');
        folioStop1.setAttribute('stop-color', '#404e48');
        folioStop1.setAttribute('stop-opacity', '0.36');
        folioStop2?.setAttribute('stop-color', '#404e48');
        folioStop2?.setAttribute('stop-opacity', '0.36');
        folioStop3?.setAttribute('stop-color', '#404e48');
        folioStop3?.setAttribute('stop-opacity', '0.36');
      } else {
        folioStop0.setAttribute('stop-color', skyInkCss);
        folioStop0.setAttribute('stop-opacity', kSky > 0.35 ? '0.44' : '0.32');
        folioStop1.setAttribute('stop-color', skyInkCss);
        folioStop1.setAttribute('stop-opacity', kSky > 0.35 ? '0.30' : '0.22');
        folioStop2?.setAttribute('stop-color', '#162436');
        folioStop2?.setAttribute('stop-opacity', '0.24');
        folioStop3?.setAttribute('stop-color', '#162436');
        folioStop3?.setAttribute('stop-opacity', '0.32');
      }
    }

    // Adapt C6 diegetic & translucent vellum tokens cleanly between Starlit Night & Winter Daylight
    const isDarkSky = kSky > 0.4;
    greetingOverlay.style.setProperty('--c6-ink', isDarkSky ? '#fcfaf4' : '#15231b');
    greetingOverlay.style.setProperty(
      '--c6-ink-muted',
      isDarkSky ? 'rgba(250, 246, 236, 0.92)' : 'rgba(28, 42, 36, 0.88)',
    );
    greetingOverlay.style.setProperty('--c6-accent', isDarkSky ? '#f4d898' : '#755939');
    greetingOverlay.style.setProperty(
      '--c6-rule',
      isDarkSky ? 'rgba(244, 216, 152, 0.52)' : 'rgba(117, 89, 57, 0.42)',
    );
    greetingOverlay.style.setProperty(
      '--c6-drop-quote',
      isDarkSky ? 'rgba(244, 216, 152, 0.72)' : 'rgba(139, 106, 68, 0.52)',
    );
    greetingOverlay.style.setProperty(
      '--c6-vellum-bg',
      isDarkSky
        ? 'linear-gradient(180deg, rgba(15, 27, 45, 0.64) 0%, rgba(16, 29, 48, 0.70) 56%, rgba(16, 29, 48, 0.80) 100%)'
        : 'linear-gradient(180deg, rgba(247, 245, 238, 0.84) 0%, rgba(247, 245, 238, 0.88) 100%)',
    );
    greetingOverlay.style.setProperty(
      '--c6-vellum-border',
      isDarkSky ? 'rgba(244, 223, 180, 0.34)' : 'rgba(128, 99, 66, 0.34)',
    );
    greetingOverlay.style.setProperty(
      '--c6-vellum-inner',
      isDarkSky ? 'rgba(244, 223, 180, 0.16)' : 'rgba(128, 99, 66, 0.18)',
    );
  }

  /** Smooth ease-out quintic curve matching cubic-bezier(0.22, 1, 0.36, 1) feel for cutscene transitions. */
  function easeOutQuint(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3.2);
  }

  let lastQuietKey = '';
  function syncCopyQuietZone(p: number): boolean {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const isPort = vw / vh < 0.78;
    const needsQuiet =
      cardLayout === 'c6d2' ||
      cardLayout === 'c6d3' ||
      cardLayout === 'c6d4' ||
      cardLayout === 'c6d5' ||
      ((cardLayout === 'c6c' || cardLayout === 'c6d') && isPort);
    if (!needsQuiet) {
      if (lastQuietKey !== 'off') {
        lastQuietKey = 'off';
        world.setCopyQuietNdc(2, 2, -2, -2, 0);
        return true;
      }
      return false;
    }
    const strength = reducedMotion ? 1.0 : smoothstep(0.72, 0.92, p);
    if (strength <= 0.001) {
      if (lastQuietKey !== 'off') {
        lastQuietKey = 'off';
        world.setCopyQuietNdc(2, 2, -2, -2, 0);
        return true;
      }
      return false;
    }
    const targetEl = isPort ? c6TopGroup : c6Sheet;
    const r = targetEl?.getBoundingClientRect();
    let minX: number;
    let minY: number;
    let maxX: number;
    let maxY: number;
    if (r && r.width > 10 && r.height > 10) {
      if (isPort) {
        let quietBottom = r.bottom;
        if (cardLayout === 'c6d5') {
          const noteR = c6Note?.getBoundingClientRect();
          const sigR = c6Signature?.getBoundingClientRect();
          if (noteR && noteR.height > 0) quietBottom = Math.max(quietBottom, noteR.bottom);
          if (sigR && sigR.height > 0) quietBottom = Math.max(quietBottom, sigR.bottom);
        }
        minX = -1.25;
        maxX = 1.25;
        maxY = 1.25;
        minY = Math.max(-1.0, 1 - (quietBottom / vh) * 2 - 0.04);
      } else {
        minX = -1.25;
        maxX = Math.min(1.0, (r.right / vw) * 2 - 1 + 0.04);
        maxY = Math.min(1.25, 1 - (r.top / vh) * 2 + 0.04);
        minY = Math.max(-1.0, 1 - (r.bottom / vh) * 2 - 0.04);
      }
    } else if (isPort) {
      minX = -1.25;
      maxX = 1.25;
      minY = 0.38;
      maxY = 1.25;
    } else {
      minX = -1.25;
      maxX = -0.18;
      minY = 0.0;
      maxY = 1.0;
    }
    const key = `${minX.toFixed(3)},${minY.toFixed(3)},${maxX.toFixed(3)},${maxY.toFixed(3)},${strength.toFixed(2)}`;
    if (key !== lastQuietKey) {
      lastQuietKey = key;
      world.setCopyQuietNdc(minX, minY, maxX, maxY, strength);
      return true;
    }
    return false;
  }

  function updateEditorialOverlay(p: number): void {
    if (walkCue && !reducedMotion) {
      if (autoplayEnabled && (playbackState === 'AUTOPLAYING' || playbackState === 'REPLAYING')) {
        walkCue.hidden = true;
      } else if (!autoplayEnabled) {
        const cueOpacity = 1 - smoothstep(0.02, 0.14, p);
        walkCue.hidden = cueOpacity <= 0.01;
        walkCue.style.opacity = cueOpacity.toFixed(3);
        walkCue.style.pointerEvents = cueOpacity > 0.1 ? 'auto' : 'none';
        walkCue.style.visibility = cueOpacity <= 0.01 ? 'hidden' : 'visible';
      } else {
        walkCue.hidden = true;
      }
    }

    // ------------------------------------------------------------------------
    // C2 Homeworld 2 Cutscene Passe-Partout Mat + Gentle GPU Canvas Inset Scale:
    //  - p <= 0.74: 100% full-bleed woodland walk (matT = 0, canvas scale = 1.0, translateY = 0)
    //  - p = 0.74..0.96: four textured cotton mat bars glide inward while the live WebGL canvas
    //    gently scales & shifts upward to nestle cleanly inside the matted aperture!
    // ------------------------------------------------------------------------
    const isMat = cardLayout === 'c2';
    const rawMat = reducedMotion ? 1 : (p - 0.74) / 0.22;
    const matT = isMat ? easeOutQuint(rawMat) : 0;

    if (canvasFrame) {
      if (isMat && matT > 0.0005) {
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        const isPort = vw / vh < 0.78;
        const topM = isPort ? 14 : 26;
        const sideM = isPort ? 14 : 26;
        const botM = isPort ? 176 : 118;
        // Scale just enough to cover the matted aperture cleanly while shifting painting upward
        const targetScale = Math.max((vw - sideM * 2) / vw, (vh - topM - botM) / vh);
        const targetShiftY = -((botM - topM) * 0.5);
        const curScale = 1 + (targetScale - 1) * matT;
        const curShiftY = targetShiftY * matT;
        canvasFrame.style.transform = `translate3d(0, ${curShiftY.toFixed(2)}px, 0) scale(${curScale.toFixed(5)})`;
      } else {
        canvasFrame.style.transform = 'translate3d(0, 0, 0) scale(1)';
      }
    }

    if (c2MatTop && c2MatBottom && c2MatLeft && c2MatRight && c2MatBevel) {
      const pctOut = ((1 - matT) * 100).toFixed(3);
      c2MatTop.style.transform = `translate3d(0, -${pctOut}%, 0)`;
      c2MatBottom.style.transform = `translate3d(0, ${pctOut}%, 0)`;
      c2MatLeft.style.transform = `translate3d(-${pctOut}%, 0, 0)`;
      c2MatRight.style.transform = `translate3d(${pctOut}%, 0, 0)`;
      c2MatBevel.style.opacity = isMat ? smoothstep(0.55, 1.0, matT).toFixed(3) : '0';
    }

    // ------------------------------------------------------------------------
    // C4 Animated Engraved SVG Folio Hairline Stroke Draw-In (p = 0.64..0.98):
    // Deliberate, unhurried fine-press engraver's smoothstep draw from top-center -> bottom-center!
    // At draw <= 0.001: hidden (opacity 0, offset = dashLen) -> ZERO stray bit!
    // At draw = 1.0: offset = 0 -> 100% closed hairline frame with ZERO missing gap!
    // ------------------------------------------------------------------------
    const isC6 = isC6CardLayout(cardLayout);
    const isFolio = cardLayout === 'c4' || cardLayout === 'c5' || isC6;
    const folioDraw = isFolio ? (reducedMotion ? 1 : smoothstep(0.64, 0.98, p)) : 0;
    if (folioSvg && folioPathLeft && folioPathRight) {
      if (folioDashLen <= 0) syncFolioSvgGeometry();
      if (!isFolio || folioDraw <= 0.001) {
        folioSvg.style.opacity = '0';
        const fullHidden = folioDashLen.toFixed(1);
        folioPathLeft.style.strokeDashoffset = fullHidden;
        folioPathRight.style.strokeDashoffset = fullHidden;
      } else {
        folioSvg.style.opacity = smoothstep(0.0, 0.06, folioDraw).toFixed(3);
        const dashOffset = folioDraw >= 0.999 ? '0' : ((1 - folioDraw) * folioDashLen).toFixed(2);
        folioPathLeft.style.strokeDashoffset = dashOffset;
        folioPathRight.style.strokeDashoffset = dashOffset;
      }
    }

    // In C2, reveal letterpress typography cleanly AFTER the bottom cotton mat arrives (p = 0.86..0.99)!
    const titleT = reducedMotion
      ? 1
      : isMat
        ? smoothstep(0.86, 0.96, p)
        : smoothstep(0.74, 0.91, p);
    const wishT = reducedMotion
      ? 1
      : isMat
        ? smoothstep(0.89, 0.98, p)
        : smoothstep(0.79, 0.95, p);
    const c5VerseT = reducedMotion ? 1 : smoothstep(0.78, 0.94, p);
    const c5CiteT = reducedMotion ? 1 : smoothstep(0.82, 0.96, p);
    const colophonT = reducedMotion
      ? 1
      : isMat
        ? smoothstep(0.90, 0.99, p)
        : smoothstep(0.84, 0.98, p);
    const replayReady = !reducedMotion && smoothstep(0.88, 0.98, p) > 0.55;

    if (greetingTitle) {
      greetingTitle.style.opacity = titleT.toFixed(3);
      greetingTitle.style.transform = `translate3d(0, ${((1 - titleT) * (isMat ? 5 : 12)).toFixed(2)}px, 0)`;
    }
    if (greetingRule) {
      greetingRule.style.opacity = wishT.toFixed(3);
      greetingRule.style.transform = `translate3d(0, ${((1 - wishT) * (isMat ? 3 : 8)).toFixed(2)}px, 0)`;
    }
    if (greetingWish) {
      greetingWish.style.opacity = wishT.toFixed(3);
      greetingWish.style.transform = `translate3d(0, ${((1 - wishT) * (isMat ? 4 : 10)).toFixed(2)}px, 0)`;
    }
    if (c5Verse) {
      c5Verse.style.opacity = c5VerseT.toFixed(3);
      c5Verse.style.transform = `translate3d(0, ${((1 - c5VerseT) * 10).toFixed(2)}px, 0)`;
    }
    if (c5CiteRow) {
      c5CiteRow.style.opacity = c5CiteT.toFixed(3);
      c5CiteRow.style.transform = `translate3d(0, ${((1 - c5CiteT) * 7).toFixed(2)}px, 0)`;
    }
    if (cardColophon) {
      cardColophon.style.opacity = colophonT.toFixed(3);
    }
    if (btnWalkAgain) {
      btnWalkAgain.hidden = reducedMotion;
      btnWalkAgain.classList.toggle('is-interactive', replayReady);
    }
    if (colophonSep) {
      colophonSep.hidden = reducedMotion;
    }

    // C6 Magazine Spread entrance choreography (p = 0.68..0.98; immediate 1.0 in reduced-motion)
    const c6SurfaceT = isC6 ? (reducedMotion ? 1 : smoothstep(0.68, 0.90, p)) : 0;
    const c6HeadT = isC6 ? (reducedMotion ? 1 : smoothstep(0.74, 0.91, p)) : 0;
    const c6QuoteT = isC6 ? (reducedMotion ? 1 : smoothstep(0.79, 0.95, p)) : 0;
    const c6NoteT = isC6 ? (reducedMotion ? 1 : smoothstep(0.84, 0.98, p)) : 0;
    if (c6Sheet) {
      c6Sheet.style.opacity = c6SurfaceT.toFixed(3);
      c6Sheet.style.transform = `translate3d(0, ${((1 - c6SurfaceT) * 8).toFixed(2)}px, 0)`;
    }
    if (c6Headline) {
      c6Headline.style.opacity = c6HeadT.toFixed(3);
      c6Headline.style.transform = `translate3d(0, ${((1 - c6HeadT) * 10).toFixed(2)}px, 0)`;
    }
    if (c6RuleUpper) {
      c6RuleUpper.style.opacity = c6QuoteT.toFixed(3);
    }
    if (c6QuoteFigure) {
      c6QuoteFigure.style.opacity = c6QuoteT.toFixed(3);
      c6QuoteFigure.style.transform = `translate3d(0, ${((1 - c6QuoteT) * 8).toFixed(2)}px, 0)`;
    }
    if (c6RuleLower) {
      c6RuleLower.style.opacity = c6NoteT.toFixed(3);
    }
    if (c6NoteGroup) {
      c6NoteGroup.style.opacity = c6NoteT.toFixed(3);
      c6NoteGroup.style.transform = `translate3d(0, ${((1 - c6NoteT) * 6).toFixed(2)}px, 0)`;
    }
    const actionFadeT = reducedMotion ? 1 : smoothstep(0.88, 0.98, p);
    const homeReady = reducedMotion || actionFadeT > 0.55;
    if (linkC6Home) {
      linkC6Home.style.opacity = actionFadeT.toFixed(3);
      linkC6Home.classList.toggle('is-interactive', cardLayout === 'c6d5' && homeReady);
    }
    if (btnC6Replay) {
      btnC6Replay.hidden = reducedMotion;
      btnC6Replay.style.opacity = cardLayout === 'c6d5' ? actionFadeT.toFixed(3) : '';
      btnC6Replay.classList.toggle('is-interactive', isC6 && replayReady);
    }
    if (c6FooterSep) {
      c6FooterSep.hidden = reducedMotion;
    }

    if (syncCopyQuietZone(p)) {
      world.render();
    }

    syncPausedResumeButton(p);
    updateGreetingTwilightInk();
  }

  function setDebug(enabled: boolean, persist = true): void {
    if (import.meta.env.VITE_CARD_DIST) return;
    world.setDebugEnabled(enabled);
    studio?.setVisible(enabled);
    syncStudioControls();
    updateDebugHud();
    world.render();
    if (persist) scheduleStudioUrlSync(true);
  }
  function setWireframe(enabled: boolean, persist = true): void {
    if (import.meta.env.VITE_CARD_DIST) return;
    world.setWireframeEnabled(enabled);
    syncStudioControls();
    world.render();
    if (persist) scheduleStudioUrlSync(true);
  }

  function applyLayoutRequest(
    next: Partial<SceneLayoutRequest>,
    persist = true,
    immediateUrl = true,
  ): void {
    world.setLayoutRequest(next);
    syncStudioControls();
    updateDebugHud();
    if (persist) scheduleStudioUrlSync(immediateUrl);
  }

  function applyDynamics(
    next: Partial<AtmosphereDynamics>,
    persist = true,
    immediateUrl = false,
  ): void {
    world.setDynamics(next);
    syncStudioControls();
    world.update(0, state.progress);
    world.render();
    updateDebugHud();
    if (persist) scheduleStudioUrlSync(immediateUrl);
  }

  function applyLook(
    next: Partial<AtmosphereLook>,
    persist = true,
    immediateUrl = true,
  ): void {
    world.setLook(next);
    if (viewportStage) {
      const look = world.getLook();
      viewportStage.dataset.endmark = look.endmark;
      viewportStage.dataset.selectText = look.selectText ? 'true' : 'false';
    }
    syncStudioControls();
    world.update(0, state.progress);
    world.render();
    updateGreetingTwilightInk();
    updateDebugHud();
    if (persist) scheduleStudioUrlSync(immediateUrl);
  }

  function resetDynamics(persist = true): AtmosphereDynamics {
    const d = world.resetDynamics();
    syncStudioControls();
    world.update(0, state.progress);
    world.render();
    updateDebugHud();
    if (persist) scheduleStudioUrlSync(true);
    return d;
  }

  // Instant zero-jump user scroll takeover listeners!
  if (!reducedMotion) {
    window.addEventListener('wheel', () => yieldToUserScrubbing(true), { passive: true });
    window.addEventListener('touchstart', () => yieldToUserScrubbing(true), { passive: true });
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return;
        const target = e.target as Element | null;
        if (
          target?.closest(
            'button, a, input, select, textarea, summary, label, #studio-corner',
          )
        ) {
          return;
        }
        if (
          viewportStage?.dataset.selectText === 'true' &&
          target?.closest('.greeting-inner, .c5-verse-block, .card-colophon, .c6-sheet')
        ) {
          return;
        }
        if (playbackState === 'AUTOPLAYING') {
          yieldToUserScrubbing(true);
        } else if (e.clientX >= window.innerWidth - 28) {
          yieldToUserScrubbing(true);
        }
      },
      { passive: true },
    );
    window.addEventListener(
      'scroll',
      () => {
        if (inProgrammaticScroll) return;
        if (playbackState === 'REPLAYING') return;

        const y = window.scrollY;
        const now = performance.now();
        const prevMaxScroll = lastKnownMaxScroll;
        const curMaxScroll = getMaxScroll();
        const toolbarShrank = curMaxScroll < prevMaxScroll;
        if (curMaxScroll !== prevMaxScroll) {
          lastKnownMaxScroll = curMaxScroll;
        }

        if (playbackState === 'AUTOPLAYING') {
          if (toolbarShrank) {
            lastObservedAutoplayScrollY = Math.min(
              lastObservedAutoplayScrollY,
              Math.round(lastObservedAutoplayScrollY * (curMaxScroll / prevMaxScroll)),
            );
          }

          if (recentTargets.length > 0) {
            let lo = Infinity;
            let hi = -Infinity;
            let latestRescaledY = 0;
            for (const entry of recentTargets) {
              const rawY = entry.y;
              const rescaledY =
                entry.maxScroll > 0 && curMaxScroll !== entry.maxScroll
                  ? Math.round(rawY * (curMaxScroll / entry.maxScroll))
                  : rawY;
              if (rawY < lo) lo = rawY;
              if (rawY > hi) hi = rawY;
              if (rescaledY < lo) lo = rescaledY;
              if (rescaledY > hi) hi = rescaledY;
              latestRescaledY = rescaledY;
            }

            const bottomClamped =
              y >= curMaxScroll - 2 && (hi >= curMaxScroll - 4 || toolbarShrank);
            const withinTargetRange = (y >= lo - 4 && y <= hi + 4) || bottomClamped;
            const nonBackward = y >= lastObservedAutoplayScrollY - 2;

            if (withinTargetRange && nonBackward) {
              lastObservedAutoplayScrollY = Math.max(
                lastObservedAutoplayScrollY,
                Math.min(y, latestRescaledY),
              );
              return;
            }
          }

          yieldToUserScrubbing(true);
          return;
        }

        if (playbackState === 'SETTLED') {
          const bottomClamped = y >= curMaxScroll - 2 && toolbarShrank;
          const isRecentSettledEcho =
            lastSettledY !== null &&
            now - lastSettledTs <= SETTLED_ECHO_COOLDOWN_MS &&
            (Math.abs(y - lastSettledY) <= 3 || y >= curMaxScroll - 2);
          if (isRecentSettledEcho || bottomClamped) {
            if (bottomClamped) {
              lastSettledY = Math.round(y);
              lastSettledTs = now;
            }
            return;
          }

          const rawP = Math.max(0, Math.min(1, y / curMaxScroll));
          const settledRefY = lastSettledY ?? curMaxScroll;
          if (rawP < 0.985 || y < settledRefY - 3) {
            playbackState = 'USER_SCRUBBING';
            userInterruptedWalk = true;
            recentTargets = [];
            lastSettledY = null;
            lastSettledTs = 0;
            syncPausedResumeButton(rawP);
          }
          return;
        }

        // USER_SCRUBBING: tick() always tracks window.scrollY; only skip setting
        // userInterruptedWalk for a direct programmatic setProgress()/onResize() echo.
        if (
          recentTargets.length === 1 &&
          now - recentTargets[0].t <= SETTLED_ECHO_COOLDOWN_MS &&
          Math.abs(y - recentTargets[0].y) <= 3
        ) {
          recentTargets = [];
          return;
        }
        recentTargets = [];
        const rawP = Math.max(0, Math.min(1, y / curMaxScroll));
        if (rawP > 0.14 && rawP < 0.985) {
          userInterruptedWalk = true;
          syncPausedResumeButton(rawP);
        }
      },
      { passive: true },
    );
  }

  btnWalkStart?.addEventListener('click', () => {
    yieldToUserScrubbing(false);
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.round(maxScroll * 0.42), behavior: 'smooth' });
  });

  btnWalkAgain?.addEventListener('click', () => {
    triggerReplay(false);
  });
  btnC6Replay?.addEventListener('click', () => {
    triggerReplay(false);
  });

  btnPausedResume?.addEventListener('click', () => {
    resumeAutoplay();
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (SCROLL_TAKEOVER_KEYS.has(e.key)) {
      yieldToUserScrubbing();
    }
    if (!import.meta.env.VITE_CARD_DIST && studio && e.shiftKey && e.key === 'D') {
      setDebug(!world.isDebugEnabled());
    }
  });

  if (!reducedMotion) {
    const onPointerMove = (clientX: number, clientY: number) => {
      const nx = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -((clientY / Math.max(1, window.innerHeight)) * 2 - 1);
      world.setPointerOffset(nx, ny);
    };
    window.addEventListener('pointermove', (e) => onPointerMove(e.clientX, e.clientY), { passive: true });
    window.addEventListener('pointerleave', () => world.setPointerOffset(0, 0), { passive: true });
  }

  const onResize = () => {
    const prevMaxScroll = lastKnownMaxScroll;
    const anchorP =
      playbackState === 'USER_SCRUBBING'
        ? Math.max(0, Math.min(1, window.scrollY / Math.max(1, prevMaxScroll)))
        : state.progress;

    syncCardCopyForArchetype();
    syncFolioSvgGeometry();
    world.resize(window.innerWidth, window.innerHeight);

    const nextMaxScroll = getMaxScroll();
    lastKnownMaxScroll = nextMaxScroll;
    if (!reducedMotion && (playbackState !== 'USER_SCRUBBING' || nextMaxScroll !== prevMaxScroll)) {
      syncWindowScrollProgrammatically(anchorP, true);
      const anchoredY = recentTargets[0]?.y ?? Math.round(nextMaxScroll * anchorP);
      if (playbackState === 'AUTOPLAYING') {
        lastObservedAutoplayScrollY = Math.min(lastObservedAutoplayScrollY, anchoredY);
      } else if (playbackState === 'SETTLED') {
        lastSettledY = anchoredY;
        lastSettledTs = recentTargets[0]?.t ?? performance.now();
      }
    }

    updateEditorialOverlay(state.progress);
    world.update(0, state.progress);
    world.render();
    updateDebugHud();
  };
  window.addEventListener('resize', onResize, { passive: true });
  syncCardCopyForArchetype();
  syncFolioSvgGeometry();
  world.resize(window.innerWidth, window.innerHeight);

  let lastTime = performance.now();
  let rafId: number | null = null;
  const tick = (now: number) => {
    rafId = null;
    if (document.hidden) return;
    const dt = Math.max(0, (now - lastTime) / 1000);
    lastTime = now;

    if (!reducedMotion && playbackState === 'USER_SCRUBBING') {
      const maxScroll = getMaxScroll();
      const targetP = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      const diff = targetP - state.progress;
      const pxError = Math.abs(window.scrollY - Math.round(maxScroll * state.progress));
      if (Math.abs(diff) > 1e-5 && (pxError > 1 || targetP === 0 || targetP === 1)) {
        const alpha = 1 - Math.exp(-Math.min(dt, 0.08) * 12);
        const nextP = Math.abs(diff) < 0.0004 ? targetP : state.progress + diff * alpha;
        state.progress = Math.max(0, Math.min(1, nextP));
        updateEditorialOverlay(state.progress);
      }
    }

    world.update(dt, state.progress);
    world.render();
    updateGreetingTwilightInk();
    updateDebugHud();
    if (!reducedMotion && !document.hidden) {
      rafId = requestAnimationFrame(tick);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (!reducedMotion && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  });

  const setProgress = (p: number) => {
    dismissLoadVeil(true);
    yieldToUserScrubbing(false);
    const clamped = Math.max(0, Math.min(1, p));
    state.progress = clamped;
    if (!reducedMotion) {
      syncWindowScrollProgrammatically(clamped, true);
    }
    world.update(0, clamped);
    world.render();
    updateEditorialOverlay(clamped);
    updateDebugHud();
  };

  studio = createStudio
    ? createStudio({
        world,
        viewportStage,
        initialStudioOpen,
        defaultCardLayout: DEFAULT_CARD_LAYOUT,
        defaultWalkDurationSec: DEFAULT_WALK_DURATION_SEC,
        isC6CardLayout,
        getCardLayout: () => cardLayout,
        getWalkDurationSec: () => walkDurationSec,
        getProgress: () => state.progress,
        setCardLayout,
        setWalkDurationSec,
        triggerReplay,
        setDebug,
        setWireframe,
        applyLayoutRequest,
        applyDynamics,
        applyLook,
        resetDynamics,
        resetAll: () => {
          cardLayout = DEFAULT_CARD_LAYOUT;
          world.setCardLayoutMode(DEFAULT_CARD_LAYOUT);
          walkDurationSec = DEFAULT_WALK_DURATION_SEC;
          if (activeAutoplayTween && playbackState === 'AUTOPLAYING') {
            activeAutoplayTween.timeScale(activeTweenBaseDuration / walkDurationSec);
          }
          setWireframe(false, false);
          world.setLayoutRequest({ ...DEFAULT_LAYOUT_REQUEST });
          world.setLook({ ...DEFAULT_LOOK });
          world.setDynamics(getDefaultDynamicsForMode(DEFAULT_LAYOUT_REQUEST.mode));
          syncCardCopyForArchetype();
          syncFolioSvgGeometry();
          syncStudioControls();
          world.update(0, state.progress);
          world.render();
          updateEditorialOverlay(state.progress);
          updateGreetingTwilightInk();
          updateDebugHud();
        },
        updateGreetingTwilightInk,
      })
    : null;

  syncStudioControls();
  studio?.applyInitialOpen();
  // Unhide greeting overlay right after card & endmark datasets are synced so getBoundingClientRect()
  // returns exact coordinates during initial D2 quiet-zone setup without any pre-init card flash!
  if (greetingOverlay) greetingOverlay.hidden = false;

  if (reducedMotion) {
    state.progress = 1;
    playbackState = 'SETTLED';
    if (walkCue) walkCue.hidden = true;
    world.update(0, 1);
    world.render();
    updateEditorialOverlay(1);
    updateDebugHud();
    dismissLoadVeil(true);
  } else {
    if (typeof initialProgress === 'number' && !Number.isNaN(initialProgress)) {
      playbackState = 'USER_SCRUBBING';
      userInterruptedWalk = initialProgress > 0.14 && initialProgress < 0.985;
      if (walkCue) walkCue.hidden = autoplayEnabled || initialProgress > 0.02;
      setProgress(initialProgress);
    } else if (autoplayEnabled) {
      if (walkCue) walkCue.hidden = true;
      world.update(0, 0);
      world.render();
      updateEditorialOverlay(0);
      startAutoplay(0);
      dismissLoadVeil(false);
    } else {
      playbackState = 'USER_SCRUBBING';
      if (walkCue) walkCue.hidden = false;
      world.update(0, 0);
      world.render();
      updateEditorialOverlay(0);
      dismissLoadVeil(true);
    }
    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }
  }

  return {
    setProgress,
    getProgress: () => state.progress,
    getPlaybackState: () => playbackState,
    getWalkDurationSec: () => walkDurationSec,
    setWalkDurationSec: (sec, persist = true) => setWalkDurationSec(sec, persist, true),
    getCardLayout: () => cardLayout,
    setCardLayout: (card, persist = true) => setCardLayout(card, persist),
    triggerReplay,
    setDebug,
    setWireframe,
    setLayoutRequest: (next, persist = true) => applyLayoutRequest(next, persist, true),
    setDynamics: (next, persist = true) => applyDynamics(next, persist, true),
    setLook: (next, persist = true) => applyLook(next, persist, true),
    resetDynamics,
    refresh: onResize,
  };
}
