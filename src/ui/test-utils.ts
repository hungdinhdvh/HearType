import { act } from '@testing-library/preact';
import { vi } from 'vitest';
import type { Lang } from '../i18n';
import type { WordInfo } from '../lookup/dictionary';
import type { LookupService } from '../lookup/service';
import type { TranslatorState } from '../lookup/translator';
import { createSession, reduce } from '../session/reducer';
import { sentences } from '../session/test-helpers';
import type { SessionAction, SessionState } from '../session/types';
import type { PlaybackClock } from './SentenceBar';

export const EXAMPLE = 'So today I want to talk to you about something that changed my life.';

export function sessionOf(texts: string[], ...actions: SessionAction[]): SessionState {
  let s = createSession(sentences(...texts.map((t, i): [number, string] => [i * 10000 + 1000, t])), 'manual');
  for (const a of actions) s = reduce(s, a).state;
  return s;
}

export function manySentences(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `Sentence number ${i} here.`);
}

/** A video clock driven by hand: `tick` moves the playhead and runs one animation frame. */
export class FakeClock implements PlaybackClock {
  timeMs = 0;
  playing = false;
  frames = new Set<() => void>();
  read = () => ({ timeMs: this.timeMs, playing: this.playing });
  onFrame(cb: () => void) {
    this.frames.add(cb);
    return () => void this.frames.delete(cb);
  }
  tick(timeMs: number, playing = this.playing) {
    this.timeMs = timeMs;
    this.playing = playing;
    act(() => [...this.frames].forEach((cb) => cb()));
  }
}

/** A LookupService whose dictionary knows every word and whose translator is ready, recording calls. */
export function fakeLookupService(lang: Lang = 'vi') {
  return {
    lang,
    lookup: vi.fn(async (token: string): Promise<WordInfo | 'not-found'> => {
      const word = token.toLowerCase().replace(/[^a-z']/g, '');
      return {
        word,
        sourceLang: lang,
        sourceUrl: `https://${lang}.wiktionary.org/wiki/${word}`,
        ipa: [{ label: 'uk' as const, text: '/x/' }],
        audio: {},
        entries: [{ partOfSpeech: lang === 'vi' ? 'Danh từ' : 'noun', senses: [{ text: 'A thing.', examples: [] }], idioms: [] }],
      };
    }),
    prefetch: vi.fn(),
    translator: {
      availability: vi.fn(async (): Promise<TranslatorState> => 'available'),
      translate: vi.fn(async (text: string) => `vi:${text}`),
    },
    speech: { canSpeak: vi.fn(() => true), speak: vi.fn(), stop: vi.fn() },
  } satisfies LookupService;
}
