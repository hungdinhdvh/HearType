import { buildSentence } from '../captions/segment';
import type { Sentence } from '../captions/types';

/** Sentences starting at the given ms, words 300 ms apart. */
export function sentences(...specs: [number, string][]): Sentence[] {
  return specs.map(([startMs, text]) =>
    buildSentence(
      text.split(' ').map((t, i) => ({
        text: t,
        startMs: startMs + i * 300,
        endMs: startMs + i * 300 + 250,
        cueStart: i === 0,
        precise: false,
      })),
    ),
  );
}
