export type AlignOp =
  | { type: 'match' | 'sub'; ref: number; hyp: number }
  | { type: 'del'; ref: number }
  | { type: 'ins'; hyp: number };

/**
 * A substitution costs as much as a deletion plus an insertion, so the cheapest alignment keeps the most
 * words matched (word-level LCS, spec 5.4): extra words typed before a right word never cost it its match.
 */
const SUB_COST = 2;

/** Word-level edit alignment. On ties the backtrace prefers match > sub > del > ins. */
export function alignWords(ref: string[], hyp: string[]): AlignOp[] {
  const n = ref.length;
  const m = hyp.length;
  const w = m + 1;
  const d = new Uint32Array((n + 1) * w);
  for (let i = 0; i <= n; i++) d[i * w] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = d[(i - 1) * w + j - 1]! + (ref[i - 1] === hyp[j - 1] ? 0 : SUB_COST);
      d[i * w + j] = Math.min(diag, d[(i - 1) * w + j]! + 1, d[i * w + j - 1]! + 1);
    }
  }

  const ops: AlignOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const cur = d[i * w + j]!;
    if (i > 0 && j > 0) {
      const diag = d[(i - 1) * w + j - 1]!;
      if (ref[i - 1] === hyp[j - 1] && cur === diag) {
        ops.push({ type: 'match', ref: i - 1, hyp: j - 1 });
        i--, j--;
        continue;
      }
      if (cur === diag + SUB_COST) {
        ops.push({ type: 'sub', ref: i - 1, hyp: j - 1 });
        i--, j--;
        continue;
      }
    }
    if (i > 0 && cur === d[(i - 1) * w + j]! + 1) {
      ops.push({ type: 'del', ref: i - 1 });
      i--;
    } else {
      ops.push({ type: 'ins', hyp: j - 1 });
      j--;
    }
  }
  return ops.reverse();
}
