import { Fragment } from 'preact';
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
  /** When set (answer shown), gaps between words are clickable and split before word `atWordIdx`. */
  onSplit?: (atWordIdx: number) => void;
  ignoreTitle?: string;
}

/** The checked sentence: right words in full, wrong words masked (clickable to skip), or the whole answer. */
export function ResultLine(p: ResultLineProps) {
  const hasHints = Object.keys(p.hints).length > 0;
  if (!p.check && !p.answerShown && !hasHints) return null;

  const word = (token: string, i: number) => {
    const status = p.check?.statuses[i];
    if (p.answerShown) {
      // Only what the learner typed right is green; the rest of a shown answer is plain text (C10).
      const kind =
        status === 'correct' || (status === undefined && p.done) ? 'ok' : status === 'ignored' ? 'ignored' : 'shown';
      return <span class={`dp-word dp-word-${kind}`}>{token}</span>;
    }
    if (status === 'correct' || (status === undefined && letterCount(token) === 0)) {
      return <span class="dp-word dp-word-ok">{token}</span>;
    }
    if (status === 'ignored') return <span class="dp-word dp-word-ignored">{token}</span>;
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
