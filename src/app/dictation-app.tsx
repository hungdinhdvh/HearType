import { createShadowRootUi, type ContentScriptContext, type ShadowRootContentScriptUi } from '#imports';
import { render } from 'preact';
import { parseJson3 } from '../captions/json3';
import { segment } from '../captions/segment';
import { selectTrack, toCaptionTrack } from '../captions/select-track';
import { loadCaptions } from '../captions/source';
import type { CaptionTrack } from '../captions/types';
import { createT, resolveLang, type Lang, type T } from '../i18n';
import { lookupWord } from '../lookup/dictionary';
import { shareLookups, type LookupService } from '../lookup/service';
import { createSpeechPort, type SpeechPort } from '../lookup/speech';
import { createTranslatorPort, type TranslatorPort } from '../lookup/translator';
import { rangeAmong, SEEK_STEP_MS, SentencePlayer, type PlayRange } from '../player/sentence-player';
import { waitWhileAd, type PlayerPort } from '../player/video-port';
import { installHotkeys, type HotkeyCommand } from '../session/hotkeys';
import { reconcileProgress } from '../session/reconcile';
import { createSession, currentSentence, reduce, toVideoProgress } from '../session/reducer';
import type { SessionAction, SessionState } from '../session/types';
import { getCachedCaptions, putCachedCaptions } from '../storage/caption-cache';
import { createDictionaryCache, type DictionaryCache } from '../storage/dictionary-cache';
import { loadProgress, saveProgress } from '../storage/progress';
import { PLAYBACK_RATES, type Layout, type PlaybackRate, type Settings } from '../storage/schema';
import { getSettings, updateSettings } from '../storage/settings';
import { DictationPanel, type NoticeKey } from '../ui/DictationPanel';
import type { PlaybackClock } from '../ui/SentenceBar';
import { StartButton } from '../ui/StartButton';
import type { MainBridge } from '../youtube/bridge-client';
import type { PlayerInfo } from '../youtube/bridge-protocol';
import { getVideoIdFromUrl, hasAutostartParam, isDarkTheme, readPageState, SEL, waitForElement } from '../youtube/dom';
import { resolveLayout } from '../youtube/layout';
import { setPageMode } from '../youtube/page-style';

export interface DictationAppDeps {
  ctx: ContentScriptContext;
  bridge: MainBridge;
  port: PlayerPort;
  now(): number;
  /** Word lookup and sentence translation; built from the browser's own pieces when not given (tests give a fake). */
  lookup?: LookupService;
}

/** How long to wait for the watch page and the player to be ready (autostart opens a fresh tab). */
const READY_TIMEOUT_MS = 10000;
const PLAYER_POLL_MS = 250;

/** The current sentence, bounded by its neighbours so its lead-in and tail never play them. */
const currentRange = (s: SessionState): PlayRange => rangeAmong(s.sentences, currentSentence(s));

/** One practice run on one video, from "Dictation" to exit or navigation. */
interface Practice {
  videoId: string;
  abort: AbortController;
  settings: Settings;
  t: T;
  layout: Layout | 'hidden';
  notices: NoticeKey[];
  ui: ShadowRootContentScriptUi<HTMLElement> | null;
  /** The panel mount in progress, so a layout change meanwhile does not mount a second panel. */
  mounting: Promise<void> | null;
  track: CaptionTrack | null;
  title: string;
  state: SessionState | null;
  resume: { sentenceNumber: number } | null;
  hotkeys: (() => void) | null;
  cleanups: (() => void)[];
  /** The video's speed before practice changed it, put back on stop; null until the practice speed is applied. */
  restoreRate: number | null;
  lookup: LookupService;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

export class DictationApp {
  private videoId: string | null = null;
  private startUi: ShadowRootContentScriptUi<HTMLElement> | null = null;
  private startMounting: Promise<void> | null = null;
  private startT: T = createT('en');
  private practice: Practice | null = null;
  private readonly player: SentencePlayer;
  private readonly clock: PlaybackClock;

  constructor(private readonly deps: DictationAppDeps) {
    this.player = new SentencePlayer(deps.port);
    this.clock = {
      read: () => ({
        timeMs: deps.port.currentTimeMs(),
        playing: !deps.port.isAdShowing() && !deps.port.isPaused(),
      }),
      onFrame: (cb) => deps.port.onFrame(cb),
    };
  }

  // ---------- start button ----------

  /** Idempotent, also while a mount is in progress (the first navigation event can overlap the initial one). */
  mountStartButton(): Promise<void> {
    if (this.startUi) return Promise.resolve();
    this.startMounting ??= this.doMountStartButton().finally(() => {
      this.startMounting = null;
    });
    return this.startMounting;
  }

  private async doMountStartButton(): Promise<void> {
    const settings = await getSettings().catch(() => null);
    this.startT = createT(resolveLang(settings?.uiLanguage ?? 'auto', navigator.language));
    this.startUi = await createShadowRootUi<HTMLElement>(this.deps.ctx, {
      name: 'dictation-practice-start',
      position: 'inline',
      anchor: SEL.startAnchor,
      append: 'first',
      onMount: (container) => {
        this.renderStart(container);
        return container;
      },
      onRemove: (container) => {
        if (container) render(null, container);
      },
    });
    this.startUi.autoMount();
    this.healStartButton();
  }

  /**
   * WXT's autoMount only follows the anchor appearing and disappearing. YouTube can re-render its button row
   * in place and drop our button with it: put it back whenever it is gone while the row is still there.
   */
  private healStartButton(): void {
    const observer = new MutationObserver(() => {
      const ui = this.startUi;
      if (!ui?.mounted || ui.shadowHost.isConnected || !document.querySelector(SEL.startAnchor)) return;
      try {
        ui.mount();
      } catch {
        // anchor gone between the check and the mount; autoMount brings it back with the anchor
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    this.deps.ctx.onInvalidated(() => observer.disconnect());
  }

  private renderStart(container: HTMLElement | undefined = this.startUi?.mounted): void {
    if (!container) return;
    render(
      <StartButton
        t={this.startT}
        active={this.practice !== null}
        onToggle={() => void (this.practice ? this.stop() : this.start({ autostart: false }))}
      />,
      container,
    );
  }

  // ---------- navigation ----------

  async onNavigate(href: string): Promise<void> {
    const id = getVideoIdFromUrl(href);
    if (id !== this.videoId) {
      await this.stop();
      this.videoId = id;
    }
    if (!id) return;
    await this.mountStartButton();
    if (hasAutostartParam(href)) await this.start({ autostart: true });
  }

  // ---------- start / stop ----------

  async start(opts: { autostart: boolean }): Promise<void> {
    const videoId = this.videoId;
    if (this.practice || !videoId) return;
    const settings = await getSettings().catch(() => null);
    if (this.practice || this.videoId !== videoId) return;

    const s = settings ?? { layout: 'side' as const, playbackRate: 1 as const, uiLanguage: 'auto' as const };
    const lang = resolveLang(s.uiLanguage, navigator.language);
    const p: Practice = {
      videoId,
      abort: new AbortController(),
      settings: s,
      t: createT(lang),
      layout: 'side',
      notices: ['loading'],
      ui: null,
      mounting: null,
      track: null,
      title: '',
      state: null,
      resume: null,
      hotkeys: null,
      cleanups: [],
      restoreRate: null,
      lookup: this.lookupService(lang),
    };
    this.practice = p;
    const signal = p.abort.signal;
    const alive = () => this.practice === p && !signal.aborted;

    this.renderStart();
    // In a fresh tab the watch page may not be stamped yet: its attributes decide the layout.
    await waitForElement(document, SEL.flexy, READY_TIMEOUT_MS, signal);
    if (!alive()) return;
    p.layout = this.resolve(p);
    setPageMode(document, { active: true, layout: p.layout });
    this.watchPage(p);
    await this.mountPanel(p);
    if (!alive()) return;

    try {
      const info = await this.waitForPlayerInfo(videoId, signal);
      if (!alive()) return;
      if (!info) return this.fail(p, 'captionLoadFailed');
      p.title = info.title;

      const { track, warning } = selectTrack(info.captionTracks.map(toCaptionTrack), info.audioTrackIds);
      if (!track) return this.fail(p, 'noEnglishCaptions');
      p.track = track;
      if (warning) p.notices.push(warning);
      this.renderPanel(p);

      const json3 = await loadCaptions(
        videoId,
        track,
        {
          bridge: this.deps.bridge,
          fetch: (input, init) => window.fetch(input, init),
          cache: { get: getCachedCaptions, put: putCachedCaptions },
          waitForAdEnd: (sig) => waitWhileAd(this.deps.port, sig),
        },
        signal,
      ).finally(() => {
        // The captions are in hand (or not coming): CC goes back now, so a tab closed mid-practice
        // does not leave YouTube remembering "on" (anti-goal). On abort, stop() restores it.
        if (!signal.aborted) void this.deps.bridge.restoreCaptions().catch(() => {});
      });
      if (!alive()) return;
      const base = segment(parseJson3(json3));
      if (!base.length) return this.fail(p, 'noSentences');

      let saved = await loadProgress(videoId).catch(() => null);
      if (!alive()) return;
      if (saved) {
        const r = reconcileProgress(saved, base, track);
        saved = r.progress;
        if (r.trackChanged) p.notices.push('tracksChanged');
      }

      p.state = createSession(
        base,
        track.kind,
        saved ? { progress: saved.sentences, edits: saved.segmentationEdits, currentSentenceId: saved.currentSentenceId } : undefined,
      );
      // Nothing to choose at sentence 1: "continue" and "start over" would start at the same place.
      p.resume = saved && !opts.autostart && p.state.index > 0 ? { sentenceNumber: p.state.index + 1 } : null;
      p.notices = p.notices.filter((n) => n !== 'loading');
      this.renderPanel(p);
      this.ensureHotkeys(p);
      // During an ad the <video> plays at the ad's speed, not the learner's: fall back to normal speed.
      p.restoreRate = this.deps.port.isAdShowing() ? 1 : this.deps.port.playbackRate();
      this.player.setRate(s.playbackRate);
      void this.deps.bridge.setRate(s.playbackRate).catch(() => {});
      this.cueCurrentSentence(p);
    } catch (err) {
      if (!alive() || (err as { name?: string } | null)?.name === 'AbortError') return;
      this.fail(p, 'captionLoadFailed');
    }
  }

  async stop(): Promise<void> {
    const p = this.practice;
    if (!p) return;
    this.practice = null;
    p.abort.abort();
    this.player.cancel();
    p.lookup.speech.stop();
    p.hotkeys?.();
    p.cleanups.forEach((f) => f());
    p.ui?.remove();
    p.ui = null;
    setPageMode(document, { active: false, layout: 'side' });
    this.renderStart();
    const rate = p.restoreRate;
    if (rate !== null) this.player.setRate(rate);
    await Promise.allSettled([
      this.persist(p),
      this.deps.bridge.restoreCaptions(),
      rate !== null ? this.deps.bridge.setRate(rate) : null,
    ]);
  }

  /** One dictionary cache, translator and voice list per page: a sentence translated once is not translated again. */
  private lookupParts: { cache: DictionaryCache; translator: TranslatorPort; speech: SpeechPort } | null = null;

  private lookupService(lang: Lang): LookupService {
    if (this.deps.lookup) return this.deps.lookup;
    const parts = (this.lookupParts ??= {
      cache: createDictionaryCache(),
      // Chrome 138+ exposes Translator on the global object; older Chrome has none and the port says 'unavailable'.
      translator: createTranslatorPort(globalThis as { Translator?: unknown }),
      speech: createSpeechPort(window),
    });
    // Shared per practice: a word looked up ahead (hover, press) and then opened is fetched once.
    const lookup = shareLookups((token, onPartial) =>
      lookupWord(token, { lang, fetch: (url) => window.fetch(url), cache: parts.cache }, onPartial),
    );
    return {
      lang,
      lookup,
      // Ahead of a click: a failure here is shown, if at all, by the popup's own lookup.
      prefetch: (token) => void lookup(token).catch(() => {}),
      translator: parts.translator,
      speech: parts.speech,
    };
  }

  // ---------- panel ----------

  private resolve(p: Practice): Layout | 'hidden' {
    return resolveLayout(p.settings.layout, readPageState(document));
  }

  private anchorFor(layout: Layout | 'hidden'): string {
    return layout === 'below' ? SEL.below : SEL.secondary;
  }

  private mountPanel(p: Practice): Promise<void> {
    if (p.layout === 'hidden' || p.ui) return Promise.resolve();
    p.mounting ??= this.doMountPanel(p).finally(() => {
      p.mounting = null;
    });
    return p.mounting;
  }

  /** Mounts at the anchor of the layout current at mount time, which may differ from the one waited for. */
  private async doMountPanel(p: Practice): Promise<void> {
    const anchor = await waitForElement(document, this.anchorFor(p.layout), READY_TIMEOUT_MS, p.abort.signal);
    if (!anchor || this.practice !== p) return;
    const ui = await createShadowRootUi<HTMLElement>(this.deps.ctx, {
      name: 'dictation-practice-panel',
      position: 'inline',
      anchor: () => document.querySelector(this.anchorFor(p.layout)),
      append: 'first',
      onMount: (container) => {
        this.renderPanel(p, container);
        return container;
      },
      onRemove: (container) => {
        if (container) render(null, container);
      },
    });
    if (this.practice !== p) return ui.remove();
    p.ui = ui;
    if (p.layout !== 'hidden') this.tryMount(p);
    this.ensureHotkeys(p);
  }

  private tryMount(p: Practice): void {
    try {
      p.ui?.mount();
    } catch {
      // anchor gone (page re-rendering); the next page change re-mounts
    }
  }

  private relayout(p: Practice): void {
    const layout = this.resolve(p);
    if (layout === p.layout) return;
    p.layout = layout;
    setPageMode(document, { active: true, layout });
    if (!p.ui) {
      void this.mountPanel(p);
      return;
    }
    p.ui.remove();
    if (layout !== 'hidden') this.tryMount(p);
  }

  private watchPage(p: Practice): void {
    const observer = new MutationObserver(() => {
      if (this.practice !== p) return;
      this.relayout(p);
      this.renderPanel(p);
    });
    observer.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ['theater', 'is-two-columns_', 'dark'],
    });
    const onFullscreen = () => this.practice === p && this.relayout(p);
    document.addEventListener('fullscreenchange', onFullscreen);
    p.cleanups.push(
      () => observer.disconnect(),
      () => document.removeEventListener('fullscreenchange', onFullscreen),
    );
  }

  private renderPanel(p: Practice, container: HTMLElement | undefined = p.ui?.mounted): void {
    if (!container || this.practice !== p) return;
    render(
      <DictationPanel
        layout={p.layout === 'below' ? 'below' : 'side'}
        dark={isDarkTheme(document)}
        t={p.t}
        state={p.state}
        trackKind={p.track?.kind ?? 'manual'}
        notices={p.notices}
        clock={this.clock}
        rate={p.settings.playbackRate}
        resume={p.resume}
        lookup={p.lookup}
        dispatch={(a) => this.dispatch(p, a)}
        onTogglePlay={() => this.togglePlay(p)}
        onSeek={(ms) => this.seek(p, ms)}
        onRate={(r) => void this.setRate(p, r)}
        onSwapLayout={() => void this.swapLayout(p)}
        onExit={() => void this.stop()}
        onResume={(choice) => this.onResume(p, choice)}
      />,
      container,
    );
  }

  private fail(p: Practice, notice: NoticeKey): void {
    p.notices = [...p.notices.filter((n) => n !== 'loading'), notice];
    this.renderPanel(p);
  }

  // ---------- session ----------

  private dispatch(p: Practice, action: SessionAction): void {
    if (!p.state || p.resume || this.practice !== p) return;
    const { state, effects } = reduce(p.state, action);
    p.state = state;
    this.renderPanel(p);
    for (const e of effects) {
      if (e.type === 'play') this.player.play(rangeAmong(state.sentences, e.sentence));
      else void this.persist(p);
    }
  }

  private replay(p: Practice): void {
    if (p.state && !p.resume) this.player.play(currentRange(p.state));
  }

  private togglePlay(p: Practice): void {
    if (!p.state || p.resume) return;
    if (!this.deps.port.isAdShowing() && !this.deps.port.isPaused()) this.player.pause();
    else this.player.resume(currentRange(p.state));
  }

  private seek(p: Practice, ms: number): void {
    if (p.state && !p.resume) this.player.seek(currentRange(p.state), ms);
  }

  private stepRate(p: Practice, delta: -1 | 1): void {
    if (!p.state || p.resume) return;
    const idx = PLAYBACK_RATES.indexOf(p.settings.playbackRate);
    const nextIdx = Math.min(Math.max((idx === -1 ? 0 : idx) + delta, 0), PLAYBACK_RATES.length - 1);
    const next = PLAYBACK_RATES[nextIdx]!;
    if (next !== p.settings.playbackRate) void this.setRate(p, next);
  }

  private onCommand(p: Practice, c: HotkeyCommand): void {
    if (!p.state || p.resume) return;
    switch (c) {
      case 'replay':
        return this.replay(p);
      case 'togglePlay':
        return this.togglePlay(p);
      case 'seekBack':
        return this.player.stepSeek(currentRange(p.state), -SEEK_STEP_MS);
      case 'seekForward':
        return this.player.stepSeek(currentRange(p.state), SEEK_STEP_MS);
      case 'rateDown':
        return this.stepRate(p, -1);
      case 'rateUp':
        return this.stepRate(p, 1);
      default:
        return this.dispatch(p, { type: c });
    }
  }

  private ensureHotkeys(p: Practice): void {
    if (p.hotkeys || !p.ui || !p.state) return;
    p.hotkeys = installHotkeys(window, p.ui.shadowHost, (c) => this.onCommand(p, c));
  }

  private onResume(p: Practice, choice: 'continue' | 'restart'): void {
    if (!p.state) return;
    if (choice === 'restart') {
      p.state = createSession(p.state.baseSentences, p.state.kind);
      void this.persist(p);
    }
    p.resume = null;
    this.renderPanel(p);
    this.cueCurrentSentence(p);
  }

  /** Paused at the start of the current sentence (after any ad): the learner starts playback (spec 5.1 step 5). */
  private cueCurrentSentence(p: Practice): void {
    if (p.state) this.player.cue(currentRange(p.state));
  }

  private async persist(p: Practice): Promise<void> {
    if (!p.state || !p.track) return;
    const progress = toVideoProgress(p.state, { videoId: p.videoId, title: p.title, track: p.track }, this.deps.now());
    try {
      await saveProgress(progress);
      if (p.notices.includes('saveFailed')) {
        p.notices = p.notices.filter((n) => n !== 'saveFailed');
        this.renderPanel(p);
      }
    } catch {
      if (!p.notices.includes('saveFailed')) {
        p.notices = [...p.notices, 'saveFailed'];
        this.renderPanel(p);
      }
    }
  }

  // ---------- settings ----------

  private async setRate(p: Practice, rate: PlaybackRate): Promise<void> {
    p.settings = { ...p.settings, playbackRate: rate };
    this.player.setRate(rate);
    this.renderPanel(p);
    await Promise.allSettled([updateSettings({ playbackRate: rate }), this.deps.bridge.setRate(rate)]);
  }

  private async swapLayout(p: Practice): Promise<void> {
    const layout: Layout = p.settings.layout === 'side' ? 'below' : 'side';
    p.settings = { ...p.settings, layout };
    this.relayout(p);
    await updateSettings({ layout }).catch(() => {});
  }

  // ---------- player ----------

  private async waitForPlayerInfo(videoId: string, signal: AbortSignal): Promise<PlayerInfo | null> {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (!signal.aborted) {
      const info = await this.deps.bridge.getPlayerInfo().catch(() => null);
      if (info?.videoId === videoId) return info;
      if (Date.now() >= deadline) return null;
      await sleep(PLAYER_POLL_MS, signal);
    }
    return null;
  }
}
