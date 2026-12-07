import { Fragment } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { lookupKey } from '../lookup/dictionary';
import type { CheckResult } from '../scoring/check';
import { letterCount, maskToken } from '../scoring/mask';

export interface ResultLineProps {
  tokens: string[];
  check: CheckResult | null;
  answerShown: boolean;
  /** The sentence was typed right before: coming back to it shows it green, not as a shown answer. */
  done?: boolean;
  hints: Record<number, number>;
  onIgnore(idx: number): void;
  /** When set (the sentence is unfinished), a skipped word is a button that puts it back into scoring. */
  onUnignore?: (idx: number) => void;
  unignoreTitle?: string;
  /** When set (answer shown), gaps between words are clickable and split before word `atWordIdx`. */
  onSplit?: (atWordIdx: number) => void;
  ignoreTitle?: string;
  /** When set (the sentence is finished), words with letters are buttons that open the word popup. */
  onLookup?: (wordIdx: number) => void;
  /** The word whose popup is open. */
  lookupIdx?: number | null;
  /** Called when the learner is about to open a word (pointer resting on it, or pressed), to look it up ahead. */
  onPrefetch?: (wordIdx: number) => void;
}

/** How long the pointer rests on a word before it is looked up ahead: passing over a sentence looks nothing up. */
const PREFETCH_HOVER_MS = 120;

/** The checked sentence: right words in full, wrong words masked (clickable to skip), or the whole answer. */
export function ResultLine(p: ResultLineProps) {
  const hover = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(hover.current), []);
  const hasHints = Object.keys(p.hints).length > 0;
  if (!p.check && !p.answerShown && !hasHints) return null;

  /** A word shown in full: a lookup button once the sentence is finished, plain text otherwise. */
  const full = (kind: 'ok' | 'ignored' | 'shown', token: string, i: number) =>
    p.onLookup && lookupKey(token) !== null ? (
      <button
        type="button"
        class={`dp-word dp-word-${kind} dp-word-lookup`}
        data-word-idx={i}
        aria-expanded={p.lookupIdx === i}
        onClick={() => p.onLookup?.(i)}
        onPointerEnter={() => {
          clearTimeout(hover.current);
          hover.current = setTimeout(() => p.onPrefetch?.(i), PREFETCH_HOVER_MS);
        }}
        onPointerLeave={() => clearTimeout(hover.current)}
        onPointerDown={() => {
          clearTimeout(hover.current);
          p.onPrefetch?.(i);
        }}
      >
        {token}
      </button>
    ) : (
      <span class={`dp-word dp-word-${kind}`}>{token}</span>
    );

  const word = (token: string, i: number) => {
    const status = p.check?.statuses[i];
    if (p.answerShown) {
      // Only what the learner typed right is green; the rest of a shown answer is plain text (C10).
      const kind =
        status === 'correct' || (status === undefined && p.done) ? 'ok' : status === 'ignored' ? 'ignored' : 'shown';
      return full(kind, token, i);
    }
    if (status === 'correct' || (status === undefined && letterCount(token) === 0)) return full('ok', token, i);
    if (status === 'ignored') {
      if (p.onLookup || !p.onUnignore) return full('ignored', token, i);
      return (
        <button type="button" class="dp-word dp-word-ignored" title={p.unignoreTitle} onClick={() => p.onUnignore?.(i)}>
          {token}
        </button>
      );
    }
    const shown = p.hints[i] ?? 0;
    const masked = shown >= letterCount(token) ? token : maskToken(token, shown);
    if (status === 'wrong') {
      return (
        <button type="button" class="dp-word dp-word-bad" title={p.ignoreTitle} onClick={() => p.onIgnore(i)}>
          {masked}
        </button>
      );
    }
    return <span class="dp-word dp-word-masked">{masked}</span>;
  };

  return (
    <div class="dp-result" data-testid="result-line">
      {p.tokens.map((token, i) => (
        <Fragment key={i}>
          {i > 0 &&
            (p.onSplit && p.answerShown ? (
              <button type="button" class="dp-gap" data-testid="split-gap" aria-label={`split ${i}`} onClick={() => p.onSplit?.(i)}>
                {' '}
              </button>
            ) : (
              ' '
            ))}
          {word(token, i)}
        </Fragment>
      ))}
    </div>
  );
}
