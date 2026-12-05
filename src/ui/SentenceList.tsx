import { useEffect, useRef, useState } from 'preact/hooks';
import type { T } from '../i18n';
import { maskToken } from '../scoring/mask';
import type { SessionState } from '../session/types';

/** Rows shown at once: from 30 before the current sentence to 70 after it (Review Focus #3). */
export const LIST_WINDOW = 100;
const BEFORE = 30;

const MARK = { done: '✓', revealed: '◇', skipped: '↷', attempted: '○' } as const;

export function SentenceList(p: { state: SessionState; onGoto(i: number): void; t: T }) {
  const { sentences, index, progress } = p.state;
  const [offset, setOffset] = useState(0);
  const current = useRef<HTMLButtonElement>(null);

  useEffect(() => setOffset(0), [index]);
  useEffect(() => {
    current.current?.scrollIntoView?.({ block: 'nearest' });
  }, [index]);

  const start = Math.max(0, Math.min(index - BEFORE + offset, sentences.length - 1));
  const end = Math.min(sentences.length, start + LIST_WINDOW + 1);

  const rows = [];
  for (let i = start; i < end; i++) {
    const s = sentences[i]!;
    const status = progress[s.id]?.status;
    const shown = status === 'done' || status === 'revealed';
    const text = shown ? s.text : s.words.map((w) => maskToken(w.text, 0)).filter(Boolean).join(' ');
    const mark = i === index ? '●' : status ? MARK[status] : '○';
    rows.push(
      <button
        type="button"
        key={s.id}
        ref={i === index ? current : undefined}
        class={`dp-row dp-row-${i === index ? 'current' : (status ?? 'todo')}`}
        data-testid="sentence-row"
        onClick={() => p.onGoto(i)}
      >
        <span class="dp-row-mark">{mark}</span>
        <span class="dp-row-num">{i + 1}.</span>
        <span class="dp-row-text">{text}</span>
      </button>,
    );
  }

  return (
    <div class="dp-list" data-testid="sentence-list">
      {start > 0 && (
        <button type="button" class="dp-more" onClick={() => setOffset((o) => o - LIST_WINDOW)}>
          {p.t('earlier')}
        </button>
      )}
      {rows}
      {end < sentences.length && (
        <button type="button" class="dp-more" onClick={() => setOffset((o) => o + LIST_WINDOW)}>
          {p.t('later')}
        </button>
      )}
    </div>
  );
}
