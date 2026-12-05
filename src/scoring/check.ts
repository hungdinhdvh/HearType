import { alignWords } from './align';
import { canonicalize } from './normalize';

export type WordStatus = 'correct' | 'wrong' | 'ignored';

export interface CheckResult {
  statuses: WordStatus[];
  allCorrect: boolean;
  correctCount: number;
  totalCount: number;
}

/**
 * Scores the learner's input against the sentence's display tokens (spec 5.4). A display token is correct
 * when every canonical word covering it is matched. Tokens with no canonical word (e.g. "—") are shown but
 * not counted; ignored tokens are excluded from scoring.
 */
export function checkAnswer(displayTokens: string[], input: string, ignoredIdx: readonly number[]): CheckResult {
  const ignored = new Set(ignoredIdx);
  const ref = canonicalize(displayTokens).filter((c) => !c.displayIdx.every((i) => ignored.has(i)));
  const hyp = canonicalize(input.trim().split(/\s+/));

  const matched = new Set<number>();
  for (const op of alignWords(
    ref.map((c) => c.value),
    hyp.map((c) => c.value),
  )) {
    if (op.type === 'match') matched.add(op.ref);
  }

  const covering = displayTokens.map(() => [] as number[]);
  ref.forEach((c, k) => c.displayIdx.forEach((i) => covering[i]!.push(k)));

  let correctCount = 0;
  let totalCount = 0;
  const statuses = displayTokens.map((_, i): WordStatus => {
    if (ignored.has(i)) return 'ignored';
    const ks = covering[i]!;
    if (ks.length === 0) return 'correct';
    totalCount++;
    const ok = ks.every((k) => matched.has(k));
    if (ok) correctCount++;
    return ok ? 'correct' : 'wrong';
  });
  return { statuses, allCorrect: correctCount === totalCount, correctCount, totalCount };
}
