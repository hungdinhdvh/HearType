import { createSession, reduce } from '../session/reducer';
import { sentences } from '../session/test-helpers';
import type { SessionAction, SessionState } from '../session/types';

export const EXAMPLE = 'So today I want to talk to you about something that changed my life.';

export function sessionOf(texts: string[], ...actions: SessionAction[]): SessionState {
  let s = createSession(sentences(...texts.map((t, i): [number, string] => [i * 10000 + 1000, t])), 'manual');
  for (const a of actions) s = reduce(s, a).state;
  return s;
}

export function manySentences(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `Sentence number ${i} here.`);
}
