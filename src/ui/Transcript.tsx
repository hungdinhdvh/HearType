import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { Sentence } from '../captions/types';
import type { SentenceProgress } from '../session/types';

const finished = (sp: SentenceProgress | undefined) =>
  sp?.status === 'done' || sp?.status === 'revealed' ? sp.status : undefined;

/** scrollTop that centres a row (offsets relative to the scroll box) in a box `viewHeight` tall. */
export function centerScrollTop(rowTop: number, rowHeight: number, viewHeight: number): number {
  return Math.max(0, Math.round(rowTop - (viewHeight - rowHeight) / 2));
}

export interface TranscriptProps {
  sentences: Sentence[];
  index: number;
  /** Keyed by sentence id: done and revealed sentences get a ✓, drawn by CSS so the row text stays the sentence. */
  progress: Record<number, SentenceProgress>;
  onPick(index: number): void;
}

/**
 * Every sentence of the current segmentation as plain text, the one being practised highlighted.
 * All rows at once (text only, ~3000 for a 3-hour video); only rendered while its tab is open.
 */
export function Transcript(p: TranscriptProps): JSX.Element {
  const box = useRef<HTMLDivElement>(null);

  // On opening only: scroll this box, not the page (no scrollIntoView, which would move YouTube too).
  useLayoutEffect(() => {
    const el = box.current;
    const row = el?.querySelector<HTMLElement>('[aria-current="true"]');
    if (el && row) el.scrollTop = centerScrollTop(row.offsetTop, row.offsetHeight, el.clientHeight);
  }, []);

  const rows = useMemo(
    () =>
      p.sentences.map((s, i) => (
        <button
          type="button"
          key={s.id}
          class="dp-tx-row"
          data-index={i}
          data-testid="transcript-row"
          aria-current={i === p.index ? 'true' : undefined}
          data-status={finished(p.progress[s.id])}
        >
          {s.text}
        </button>
      )),
    [p.sentences, p.index, p.progress],
  );

  const onClick = (e: MouseEvent) => {
    const row = e.target instanceof Element ? e.target.closest('[data-index]') : null;
    if (row) p.onPick(Number(row.getAttribute('data-index')));
  };

  return (
    <div class="dp-transcript" ref={box} onClick={onClick}>
      {rows}
    </div>
  );
}
