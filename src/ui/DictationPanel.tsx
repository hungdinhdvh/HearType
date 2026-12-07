import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TrackKind } from '../captions/types';
import type { T } from '../i18n';
import type { LookupService } from '../lookup/service';
import { audibleEnd, rangeAmong } from '../player/sentence-player';
import { hasVietnameseDiacritics } from '../scoring/ime';
import { detectPlatform, shortcutLabels, type Platform } from '../session/hotkeys';
import { canAdvance as canAdvanceNow, canHint, currentSentence } from '../session/reducer';
import { computeStats } from '../session/stats';
import type { SessionAction, SessionState } from '../session/types';
import type { Layout, PlaybackRate } from '../storage/schema';
import './panel.css';
import { MenuButton, type MenuItem } from './MenuButton';
import { ProgressBar } from './ProgressBar';
import { ResultLine } from './ResultLine';
import { ResumePrompt } from './ResumePrompt';
import { SentenceTranslation } from './SentenceTranslation';
import { SentenceBar, type PlaybackClock } from './SentenceBar';
import { Transcript } from './Transcript';
import { WordPopup } from './WordPopup';

export type NoticeKey =
  | 'notEnglishAudio'
  | 'tracksChanged'
  | 'saveFailed'
  | 'noEnglishCaptions'
  | 'captionLoadFailed'
  | 'noSentences'
  | 'loading';

type Tab = 'dictation' | 'transcript';

export interface DictationPanelProps {
  layout: Layout;
  dark: boolean;
  t: T;
  /** null: no practice possible (yet) — only header, notices and exit are shown. */
  state: SessionState | null;
  trackKind: TrackKind;
  notices: NoticeKey[];
  clock: PlaybackClock;
  rate: PlaybackRate;
  resume: { sentenceNumber: number } | null;
  /** Word lookup and sentence translation for finished sentences; null turns both off. */
  lookup: LookupService | null;
  platform?: Platform;
  dispatch(a: SessionAction): void;
  onTogglePlay(): void;
  onSeek(ms: number): void;
  onRate(r: PlaybackRate): void;
  onSwapLayout(): void;
  onExit(): void;
  onResume(choice: 'continue' | 'restart'): void;
}

export function DictationPanel(p: DictationPanelProps): JSX.Element {
  const { t, state } = p;
  const [tab, setTab] = useState<Tab>('dictation');
  const [splitMode, setSplitMode] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  /** Scoped to the sentence index where typing began, so moving to another sentence drops any stale draft. */
  const [jumpDraft, setJumpDraft] = useState<{ index: number; value: string } | null>(null);
  /** The word whose popup is open, tagged with its sentence (`at`). */
  const [lookupOpen, setLookupOpen] = useState<{ at: string; wordIdx: number } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const navInput = useRef<HTMLInputElement>(null);
  const resultWrap = useRef<HTMLDivElement>(null);
  const popupBox = useRef<HTMLDivElement>(null);

  const index = state?.index ?? -1;
  const sentenceId = state && state.sentences.length > 0 ? currentSentence(state).id : -1;
  useEffect(() => setSplitMode(false), [index, state?.answerShown]);
  // Decided during render: on arriving at another (finished) sentence the old word index must not open
  // a popup, or look up a word of the new sentence that nobody clicked, before an effect could close it.
  const at = `${index}:${sentenceId}`;
  const lookupIdx = lookupOpen?.at === at ? lookupOpen.wordIdx : null;
  const closeLookup = () => setLookupOpen(null);
  useEffect(closeLookup, [index, sentenceId, state?.answerShown, state?.lastCheck?.allCorrect, tab]);

  // The popup closes on Escape and on a press outside it; a press on a word is left to that word's click.
  useEffect(() => {
    if (lookupIdx === null) return;
    const onPointerDown = (e: Event) => {
      const path = e.composedPath(); // inside a shadow root the target is retargeted to the host
      if (popupBox.current && path.includes(popupBox.current)) return;
      if (path.some((n) => n instanceof Element && n.classList.contains('dp-word-lookup'))) return;
      closeLookup();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLookup();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [lookupIdx]);

  // Under the clicked word, its left edge clamped so the popup stays inside the result area.
  useLayoutEffect(() => {
    const wrap = resultWrap.current;
    const box = popupBox.current;
    if (lookupIdx === null || !wrap || !box) return;
    const place = () => {
      const wordEl = wrap.querySelector<HTMLElement>(`[data-word-idx="${lookupIdx}"]`);
      if (!wordEl) return;
      const area = wrap.getBoundingClientRect();
      const at = wordEl.getBoundingClientRect();
      const maxLeft = Math.max(0, area.width - box.offsetWidth);
      box.style.left = `${Math.min(Math.max(0, at.left - area.left), maxLeft)}px`;
      box.style.top = `${at.bottom - area.top + 4}px`;
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [lookupIdx]);
  useEffect(() => {
    if (state && !p.resume && tab === 'dictation') input.current?.focus({ preventScroll: true });
  }, [index, !!p.resume, !!state, tab]);

  // Every new check result, an identical one included, replays a short pulse so Enter never looks ignored.
  // Not on mount: a panel re-mounted by a layout change has nothing new to show.
  const lastCheck = state?.lastCheck ?? null;
  // Counts check results so the status line below re-mounts its text on each one: a screen reader announces
  // an identical result again only when the live region's content is replaced, not left as it was.
  const checkSeq = useRef<{ check: typeof lastCheck; n: number }>({ check: lastCheck, n: 0 });
  if (checkSeq.current.check !== lastCheck) checkSeq.current = { check: lastCheck, n: checkSeq.current.n + 1 };
  const pulseArmed = useRef(false);
  useLayoutEffect(() => {
    const wrap = resultWrap.current;
    if (!pulseArmed.current) {
      pulseArmed.current = true;
      return;
    }
    if (!lastCheck || !wrap) return;
    wrap.classList.remove('dp-pulse');
    void wrap.offsetWidth; // restart the CSS animation
    wrap.classList.add('dp-pulse');
    const done = () => wrap.classList.remove('dp-pulse');
    wrap.addEventListener('animationend', done, { once: true });
    return () => wrap.removeEventListener('animationend', done);
  }, [lastCheck]);

  const notices = p.notices.length > 0 && (
    <ul class="dp-notices">
      {p.notices.map((n) => (
        <li key={n} class={`dp-notice dp-notice-${n}`}>
          {t(n)}
        </li>
      ))}
    </ul>
  );

  const headActions = (
    <div class="dp-head-actions">
      <button type="button" class="dp-icon-btn" aria-label={t('moveLayout')} title={t('moveLayout')} onClick={p.onSwapLayout}>
        ⇄
      </button>
      <button type="button" class="dp-icon-btn" aria-label={t('stopButton')} title={t('stopButton')} onClick={p.onExit}>
        ✕
      </button>
    </div>
  );

  /**
   * After any click in the Dictation view, typing and Enter go on in the answer box: a click on plain text
   * would otherwise leave focus on the page, where Enter does nothing and letters drive YouTube's own keys.
   * A text field keeps its focus, and so does text the learner just selected (to copy a translation).
   */
  const refocus = (e: MouseEvent) => {
    if (tab !== 'dictation' || !(e.target instanceof Element)) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    // Not `isCollapsed`: for a selection inside the panel's shadow root Chrome reports it collapsed on the host.
    // A button click selects nothing, so a leftover selection never keeps focus on the button.
    if (!e.target.closest('button') && e.target.ownerDocument.getSelection()?.toString().trim()) return;
    input.current?.focus({ preventScroll: true });
  };

  const root = (children: JSX.Element | (JSX.Element | false | null)[]) => (
    <div class={`dp-panel dp-layout-${p.layout}`} data-theme={p.dark ? 'dark' : 'light'} onClick={refocus}>
      {children}
    </div>
  );

  if (!state || state.sentences.length === 0) {
    return root([
      <header class="dp-head" key="h">
        <b class="dp-title">{t('startButton')}</b>
        {headActions}
      </header>,
      notices || null,
    ]);
  }

  const sentence = currentSentence(state);
  const tokens = sentence.words.map((w) => w.text);
  const stats = computeStats(state.progress, state.sentences.length);
  const isFirst = state.index === 0;
  const isLast = state.index === state.sentences.length - 1;
  const canAdvance = canAdvanceNow(state);
  /** Words of the last check still to get right (skipped words do not count). */
  const wrongLeft = state.lastCheck ? state.lastCheck.totalCount - state.lastCheck.correctCount : 0;
  /** Nothing left to hint at or reveal. */
  const nothingHidden = state.answerShown || state.lastCheck?.allCorrect === true;
  /** The sentence is finished: its words can be looked up and the sentence translated. */
  const lookup = nothingHidden ? p.lookup : null;
  const openToken = lookup && lookupIdx !== null ? tokens[lookupIdx] : undefined;
  const keys = shortcutLabels(p.platform ?? detectPlatform());
  const shortcutRows: [string, string][] = [
    [keys.replayCombo, t('hkReplay')],
    [keys.togglePlay, t('hkTogglePlay')],
    [`${keys.seekBack} / ${keys.seekForward}`, t('hkSeek')],
    [keys.enter, t('hkEnter')],
    [keys.hint, t('hkHint')],
    [keys.reveal, t('hkReveal')],
    [`${keys.prev} / ${keys.next}`, t('hkPrevNext')],
    [`${keys.rateDown} / ${keys.rateUp}`, t('hkRate')],
  ];

  const tabsHeader = (
    <header class="dp-tabs-bar" key="h">
      <div class="dp-tablist" role="tablist" aria-label={t('panelTabs')}>
        <button
          type="button"
          id="dp-tab-dictation"
          role="tab"
          class="dp-tab"
          aria-selected={tab === 'dictation'}
          onClick={() => setTab('dictation')}
        >
          {t('tabDictation')}
        </button>
        <button
          type="button"
          id="dp-tab-transcript"
          role="tab"
          class="dp-tab"
          aria-selected={tab === 'transcript'}
          onClick={() => setTab('transcript')}
        >
          {t('tabTranscript')}
        </button>
      </div>
      {headActions}
    </header>
  );

  const handleRate = (r: PlaybackRate) => {
    p.onRate(r);
    input.current?.focus({ preventScroll: true });
  };

  const handlePickTranscript = (pickedIndex: number) => {
    setTab('dictation');
    p.dispatch({ type: 'goto', index: pickedIndex });
  };

  const currentNumber = String(state.index + 1);
  const shownJump = jumpDraft?.index === state.index ? jumpDraft.value : currentNumber;

  const resetJumpDraft = () => {
    setJumpDraft(null);
    if (navInput.current) navInput.current.value = currentNumber;
  };

  const commitJump = () => {
    const raw = (navInput.current?.value ?? shownJump).trim();
    const num = /^\d+$/.test(raw) ? Number(raw) : NaN;
    setJumpDraft(null);
    if (Number.isInteger(num) && num >= 1 && num <= state.sentences.length) {
      if (navInput.current) navInput.current.value = String(num);
      if (num - 1 !== state.index) p.dispatch({ type: 'goto', index: num - 1 });
    } else if (navInput.current) {
      navInput.current.value = currentNumber;
    }
    input.current?.focus({ preventScroll: true });
  };

  const cancelJump = () => {
    resetJumpDraft();
    input.current?.focus({ preventScroll: true });
  };

  /** Segmentation edits, under ⋯: only those that apply to this sentence now. */
  const moreItems: MenuItem[] = [];
  if (!isLast) moreItems.push({ key: 'merge', label: t('mergeNext'), onSelect: () => p.dispatch({ type: 'merge' }) });
  if (state.answerShown) {
    moreItems.push({ key: 'split', label: t('splitHere'), pressed: splitMode, onSelect: () => setSplitMode((m) => !m) });
  }

  const jumpDigits = Math.max(String(state.sentences.length).length, shownJump.length, 1);

  const dictationBody = p.resume ? (
    <ResumePrompt t={t} sentenceNumber={p.resume.sentenceNumber} onResume={p.onResume} />
  ) : (
    <div class="dp-body">
      <div class="dp-nav">
        <button
          type="button"
          class="dp-icon-btn"
          disabled={isFirst}
          aria-label={t('previous')}
          title={`${t('previous')} (${keys.prev})`}
          onClick={() => p.dispatch({ type: 'prev' })}
        >
          ←
        </button>
        <form
          class="dp-nav-pos"
          data-testid="sentence-nav-pos"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            commitJump();
          }}
          onReset={(e) => {
            e.preventDefault();
            cancelJump();
          }}
        >
          <input
            ref={navInput}
            type="text"
            inputMode="numeric"
            autocomplete="off"
            class="dp-nav-input"
            data-nav-input=""
            aria-label={t('jumpToSentence')}
            value={shownJump}
            style={{ width: `calc(${jumpDigits}ch + 16px)` }}
            onFocus={(e) => e.currentTarget.select()}
            onInput={(e) => setJumpDraft({ index: state.index, value: e.currentTarget.value })}
            onBlur={resetJumpDraft}
            onKeyDown={(e) => {
              if (e.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.currentTarget.form?.reset();
              }
            }}
          />
          <span class="dp-nav-total">/ {state.sentences.length}</span>
        </form>
        <button
          type="button"
          class="dp-icon-btn"
          disabled={isLast}
          aria-label={t('next')}
          title={`${t('next')} (${keys.next})`}
          onClick={() => p.dispatch({ type: 'next' })}
        >
          →
        </button>
        {p.trackKind === 'asr' ? (
          <span class="dp-track dp-track-asr" title={t('trackAsrTip')}>
            {t('trackAsr')} ⓘ
          </span>
        ) : (
          <span class="dp-track dp-track-manual">{t('trackManual')}</span>
        )}
      </div>
      <SentenceBar
        // Ends where playback stops: short of the sentence end when the next sentence follows back to back.
        range={{ startMs: sentence.startMs, endMs: audibleEnd(rangeAmong(state.sentences, sentence)) }}
        clock={p.clock}
        rate={p.rate}
        t={t}
        shortcuts={{ togglePlay: keys.togglePlay, rateDown: keys.rateDown, rateUp: keys.rateUp }}
        onToggle={p.onTogglePlay}
        onSeek={p.onSeek}
        onSeekEnd={() => input.current?.focus({ preventScroll: true })}
        onRate={handleRate}
      />
      <textarea
        ref={input}
        class="dp-input"
        rows={2}
        spellcheck={false}
        autocomplete="off"
        placeholder={t('inputPlaceholder')}
        value={state.input}
        onInput={(e) => p.dispatch({ type: 'input', value: e.currentTarget.value })}
      />
      {hasVietnameseDiacritics(state.input) && <p class="dp-warning">{t('imeWarning')}</p>}
      <div class="dp-result-wrap" ref={resultWrap}>
        <ResultLine
          tokens={tokens}
          check={state.lastCheck}
          answerShown={state.answerShown}
          done={state.progress[sentence.id]?.status === 'done'}
          hints={state.hints}
          ignoreTitle={t('ignoreWordTitle')}
          onIgnore={(wordIdx) => p.dispatch({ type: 'ignoreWord', wordIdx })}
          onUnignore={nothingHidden ? undefined : (wordIdx) => p.dispatch({ type: 'unignoreWord', wordIdx })}
          unignoreTitle={t('unignoreWordTitle')}
          onSplit={splitMode ? (atWordIdx) => p.dispatch({ type: 'split', atWordIdx }) : undefined}
          onLookup={lookup ? (wordIdx) => setLookupOpen(lookupIdx === wordIdx ? null : { at, wordIdx }) : undefined}
          lookupIdx={lookupIdx}
          onPrefetch={lookup ? (wordIdx) => lookup.prefetch(tokens[wordIdx]!) : undefined}
        />
        {lookup && openToken !== undefined && (
          <div class="dp-popup-anchor" ref={popupBox}>
            <WordPopup token={openToken} t={t} service={lookup} onClose={closeLookup} />
          </div>
        )}
      </div>
      {lookup?.lang === 'vi' && <SentenceTranslation text={sentence.text} t={t} translator={lookup.translator} />}
      {/* Always mounted: a live region added together with its first message is often not announced. */}
      <p class="dp-tip dp-check-status" role="status" aria-live="polite" data-testid="check-status">
        {wrongLeft > 0 && (
          <span key={checkSeq.current.n}>
            {wrongLeft === 1 ? t('wrongLeftOne') : t('wrongLeftMany', { n: wrongLeft })}
            {!state.answerShown && ` · ${t('ignoreWordTip')}`}
          </span>
        )}
      </p>
      {splitMode && <p class="dp-tip">{t('splitTip')}</p>}
      <div class="dp-actions">
        <div class="dp-row-buttons">
          <button type="button" class="dp-btn dp-btn-primary" title="Enter" onClick={() => p.dispatch({ type: 'enter' })}>
            {canAdvance && !isLast ? `${t('next')} →` : t('check')}
          </button>
          <button
            type="button"
            class="dp-btn"
            disabled={nothingHidden || !canHint(state)}
            title={keys.hint}
            onClick={() => p.dispatch({ type: 'hint' })}
          >
            {t('hint')}
          </button>
          <button
            type="button"
            class="dp-btn"
            disabled={nothingHidden}
            title={keys.reveal}
            onClick={() => p.dispatch({ type: 'reveal' })}
          >
            {t('reveal')}
          </button>
        </div>
        {moreItems.length > 0 && (
          <MenuButton label={t('more')} buttonClass="dp-icon-btn" content="⋯" items={moreItems} testId="more-menu" />
        )}
      </div>
      {stats.total > 0 && stats.completed === stats.total && <p class="dp-complete">{t('videoComplete')}</p>}
      <ProgressBar stats={stats} t={t} />
      <div class="dp-help-row">
        <p class="dp-help">{t('hotkeySummary', { replay: keys.replayCombo, togglePlay: keys.togglePlay })}</p>
        <button
          type="button"
          class="dp-btn"
          data-testid="shortcuts-toggle"
          aria-expanded={shortcutsOpen}
          aria-controls="dp-shortcuts-list"
          onClick={() => setShortcutsOpen((o) => !o)}
        >
          {t('shortcutsButton')}
          <span class="dp-caret" aria-hidden="true">
            {shortcutsOpen ? '▴' : '▾'}
          </span>
        </button>
      </div>
      {shortcutsOpen && (
        <dl id="dp-shortcuts-list" class="dp-shortcuts" data-testid="shortcuts-list">
          {shortcutRows.map(([combo, desc]) => (
            <div key={combo} class="dp-shortcut-item">
              <dt>{combo}</dt>
              <dd>{desc}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );

  return root([
    tabsHeader,
    notices || null,
    tab === 'dictation' ? (
      <div key="dictation" role="tabpanel" aria-labelledby="dp-tab-dictation">
        {dictationBody}
      </div>
    ) : (
      <div key="transcript" role="tabpanel" aria-labelledby="dp-tab-transcript">
        <Transcript sentences={state.sentences} index={state.index} progress={state.progress} onPick={handlePickTranscript} />
      </div>
    ),
  ]);
}
