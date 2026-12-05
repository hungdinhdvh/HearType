import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { T } from '../i18n';
import { PLAYBACK_RATES, type PlaybackRate } from '../storage/schema';

/** What the play bar reads from the video: the playhead and whether it plays. */
export interface PlaybackClock {
  read(): { timeMs: number; playing: boolean };
  /** Calls `cb` on every animation frame until the returned function is called. */
  onFrame(cb: () => void): () => void;
}

export interface SentenceRange {
  startMs: number;
  endMs: number;
}

export const RATES: readonly PlaybackRate[] = PLAYBACK_RATES;

/** Position inside the sentence; a playhead outside it sits at the start or the end. */
export function barPosition(range: SentenceRange, timeMs: number): { elapsedMs: number; durationMs: number } {
  const durationMs = Math.max(0, range.endMs - range.startMs);
  return { elapsedMs: Math.min(Math.max(timeMs - range.startMs, 0), durationMs), durationMs };
}

/** `m:ss`, rounded to the nearest second. */
export function formatClock(ms: number): string {
  const s = Math.round(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface SentenceBarProps {
  range: SentenceRange;
  /** Must keep its identity across renders: a new clock re-subscribes. */
  clock: PlaybackClock;
  rate: PlaybackRate;
  t: T;
  onToggle(): void;
  onSeek(ms: number): void;
  /** A seek made with the mouse is over (released), so typing can go back to the answer box. */
  onSeekEnd?(): void;
  onRate(rate: PlaybackRate): void;
}

/** ▶/⏸, time and seek bar for the current sentence, plus the speed dropdown. */
export function SentenceBar(p: SentenceBarProps): JSX.Element {
  const [now, setNow] = useState(() => p.clock.read());
  const [menuOpen, setMenuOpen] = useState(false);
  const rateWrap = useRef<HTMLDivElement>(null);
  /** The seek bar is held with the mouse; keyboard seeking never sets it, so focus stays for arrow keys. */
  const seekingWithPointer = useRef(false);
  const endPointerSeek = () => {
    if (!seekingWithPointer.current) return;
    seekingWithPointer.current = false;
    p.onSeekEnd?.();
  };

  useEffect(() => {
    const update = () => {
      const next = p.clock.read();
      setNow((prev) => (prev.timeMs === next.timeMs && prev.playing === next.playing ? prev : next));
    };
    update();
    return p.clock.onFrame(update);
  }, [p.clock]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: Event) => {
      if (rateWrap.current && !e.composedPath().includes(rateWrap.current)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [menuOpen]);

  const { elapsedMs, durationMs } = barPosition(p.range, now.timeMs);
  const time = `${formatClock(elapsedMs)} / ${formatClock(durationMs)}`;
  const label = p.t(now.playing ? 'pause' : 'play');

  return (
    <div class="dp-player">
      <div class="dp-playbar">
        <button type="button" class="dp-play" aria-label={label} title={label} onClick={p.onToggle}>
          {now.playing ? '\u23F8\uFE0E' : '\u25B6\uFE0E'}
        </button>
        <span class="dp-time" data-testid="bar-time">
          {time}
        </span>
        <input
          type="range"
          class="dp-seek"
          min={0}
          max={durationMs}
          step={10}
          value={elapsedMs}
          aria-label={p.t('seek')}
          aria-valuetext={time}
          onInput={(e) => p.onSeek(p.range.startMs + Number(e.currentTarget.value))}
          onPointerDown={() => {
            seekingWithPointer.current = true;
          }}
          onPointerUp={endPointerSeek}
          onChange={endPointerSeek}
        />
      </div>
      <div class="dp-rate-wrap" ref={rateWrap}>
        <button
          type="button"
          class="dp-rate-btn"
          aria-label={p.t('speed')}
          aria-expanded={menuOpen}
          title={p.t('speed')}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span>{p.rate}x</span>
          <span class="dp-rate-caret" aria-hidden="true">
            ▾
          </span>
        </button>
        {menuOpen && (
          <div class="dp-rate-menu" data-testid="speed-menu">
            {RATES.map((r) => (
              <button
                type="button"
                key={r}
                class="dp-rate-item"
                aria-pressed={r === p.rate}
                onClick={() => {
                  setMenuOpen(false);
                  p.onRate(r);
                }}
              >
                {p.t('speedOption', { rate: r })}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
