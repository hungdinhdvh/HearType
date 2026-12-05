import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TrackKind } from '../captions/types';
import type { T } from '../i18n';
import { hasVietnameseDiacritics } from '../scoring/ime';
import { canAdvance as canAdvanceNow, currentSentence } from '../session/reducer';
import { computeStats } from '../session/stats';
import type { SessionAction, SessionState } from '../session/types';
import type { Layout, PlaybackRate } from '../storage/schema';
import './panel.css';
import { ProgressBar } from './ProgressBar';
import { ResultLine } from './ResultLine';
import { ResumePrompt } from './ResumePrompt';
import { SentenceList } from './SentenceList';

export type NoticeKey =
  | 'notEnglishAudio'
  | 'tracksChanged'
  | 'saveFailed'
  | 'noEnglishCaptions'
  | 'captionLoadFailed'
  | 'noSentences'
  | 'loading';

export interface DictationPanelProps {
  layout: Layout;
  dark: boolean;
  t: T;
  /** null: no practice possible (yet) — only header, notices and exit are shown. */
  state: SessionState | null;
  trackKind: TrackKind;
  notices: NoticeKey[];
  rate: PlaybackRate;
  resume: { sentenceNumber: number } | null;
  dispatch(a: SessionAction): void;
  onReplay(): void;
  onRate(r: PlaybackRate): void;
  onSwapLayout(): void;
  onExit(): void;
  onResume(choice: 'continue' | 'restart'): void;
}

const RATES: PlaybackRate[] = [0.5, 0.75, 1];

export function DictationPanel(p: DictationPanelProps): JSX.Element {
  const { t, state } = p;
  const [listOpen, setListOpen] = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  const index = state?.index ?? -1;
  useEffect(() => setSplitMode(false), [index, state?.answerShown]);
  useEffect(() => {
    if (state && !p.resume) input.current?.focus({ preventScroll: true });
  }, [index, !!p.resume, !!state]);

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
      <button type="button" class="dp-chip" onClick={p.onSwapLayout}>
        {t('swapLayout')}
      </button>
      <button type="button" class="dp-chip" onClick={p.onExit}>
        {t('exit')}
      </button>
    </div>
  );

  /** After any button click, typing goes on in the answer box (otherwise keys hit the button). */
  const refocus = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest('button')) input.current?.focus({ preventScroll: true });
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
  const isLast = state.index === state.sentences.length - 1;
  const canAdvance = canAdvanceNow(state);
  const hasWrong = state.lastCheck?.statuses.includes('wrong') ?? false;
  const listVisible = p.layout === 'side' || listOpen;

  const controls = (
    <div class="dp-controls">
      <button type="button" class="dp-btn" onClick={p.onReplay} title="Ctrl">
        ▶ {t('replay')}
      </button>
      <span class="dp-rates" role="group" aria-label={t('speed')}>
        {RATES.map((r) => (
          <button type="button" key={r} class="dp-rate" aria-pressed={p.rate === r} onClick={() => p.onRate(r)}>
            {r}×
          </button>
        ))}
      </span>
      <button type="button" class="dp-btn dp-icon" title={`${t('previous')} (Alt+,)`} onClick={() => p.dispatch({ type: 'prev' })}>
        ⏮
      </button>
    </div>
  );

  const counter = (
    <div class="dp-head-main">
      <b class="dp-counter">{t('sentenceCounter', { n: state.index + 1, total: state.sentences.length })}</b>
      <span class={`dp-track dp-track-${p.trackKind}`}>{t(p.trackKind === 'asr' ? 'trackAsr' : 'trackManual')}</span>
    </div>
  );

  const body = p.resume ? (
    <ResumePrompt t={t} sentenceNumber={p.resume.sentenceNumber} onResume={p.onResume} />
  ) : (
    <div class="dp-body">
      {p.layout === 'side' && controls}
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
      <ResultLine
        tokens={tokens}
        check={state.lastCheck}
        answerShown={state.answerShown}
        hints={state.hints}
        ignoreTitle={t('ignoreWordTitle')}
        onIgnore={(wordIdx) => p.dispatch({ type: 'ignoreWord', wordIdx })}
        onSplit={splitMode ? (atWordIdx) => p.dispatch({ type: 'split', atWordIdx }) : undefined}
      />
      {hasWrong && !state.answerShown && <p class="dp-tip">{t('ignoreWordTip')}</p>}
      {splitMode && <p class="dp-tip">{t('splitTip')}</p>}
      <div class="dp-actions">
        <div class="dp-row-buttons">
          <button type="button" class="dp-btn dp-btn-primary" title="Enter" onClick={() => p.dispatch({ type: 'enter' })}>
            {canAdvance && !isLast ? `${t('next')} →` : t('check')}
          </button>
          <button type="button" class="dp-btn" onClick={() => p.dispatch({ type: 'hint' })}>
            {t('hint')}
          </button>
          <button type="button" class="dp-btn" onClick={() => p.dispatch({ type: 'reveal' })}>
            {t('reveal')}
          </button>
          <button type="button" class="dp-btn" title="Alt+." onClick={() => p.dispatch({ type: 'skip' })}>
            {t('skip')} →
          </button>
        </div>
        {p.layout === 'below' && (
          <ProgressBar stats={stats} t={t} expanded={listOpen} onClick={() => setListOpen((o) => !o)} />
        )}
      </div>
      <div class="dp-row-buttons dp-edit-buttons">
        {!isLast && (
          <button type="button" class="dp-link" onClick={() => p.dispatch({ type: 'merge' })}>
            {t('mergeNext')}
          </button>
        )}
        {state.answerShown && (
          <button type="button" class="dp-link" aria-pressed={splitMode} onClick={() => setSplitMode((m) => !m)}>
            {t('splitHere')}
          </button>
        )}
      </div>
      {stats.total > 0 && stats.completed === stats.total && <p class="dp-complete">{t('videoComplete')}</p>}
      {p.layout === 'side' && <ProgressBar stats={stats} t={t} />}
      {listVisible && <SentenceList state={state} t={t} onGoto={(index) => p.dispatch({ type: 'goto', index })} />}
      <p class="dp-help">{t('hotkeyHelp')}</p>
    </div>
  );

  return root([
    <header class="dp-head" key="h">
      {p.layout === 'below' ? (
        <div class="dp-head-main">
          {counter}
          {!p.resume && controls}
        </div>
      ) : (
        counter
      )}
      {headActions}
    </header>,
    notices || null,
    <div key="b">{body}</div>,
  ]);
}
