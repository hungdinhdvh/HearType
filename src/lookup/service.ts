import type { Lang } from '../i18n';
import type { WordInfo } from './dictionary';
import type { SpeechPort } from './speech';
import type { TranslatorPort } from './translator';

/** Looks up a token; `onPartial` gets the entry early when its meaning is known before its pronunciation. */
export type LookupFn = (token: string, onPartial?: (info: WordInfo) => void) => Promise<WordInfo | 'not-found'>;

/** Everything the panel needs to look up a word of a finished sentence and translate the sentence. */
export interface LookupService {
  /** The UI language: 'vi' shows Vietnamese meanings and translations; 'en' shows English definitions and never translates. */
  lang: Lang;
  lookup: LookupFn;
  /** Starts looking up a word the learner is about to open, so the popup finds it loaded or on its way. */
  prefetch(token: string): void;
  translator: TranslatorPort;
  speech: SpeechPort;
}

interface Running {
  result: Promise<WordInfo | 'not-found'>;
  readonly latest: WordInfo | null;
  listeners: Set<(info: WordInfo) => void>;
}

/**
 * Shares one running lookup per token: a prefetch and the click that follows it make one set of requests,
 * and a caller that joins late is handed the latest partial entry at once. A finished lookup is forgotten,
 * so asking again after a failure tries again.
 */
export function shareLookups(run: LookupFn): LookupFn {
  const running = new Map<string, Running>();
  return (token, onPartial) => {
    let job = running.get(token);
    if (!job) {
      const listeners = new Set<(info: WordInfo) => void>();
      let latest: WordInfo | null = null;
      const result = run(token, (info) => {
        latest = info;
        for (const l of listeners) l(info);
      }).finally(() => running.delete(token));
      job = {
        result,
        listeners,
        get latest() {
          return latest;
        },
      };
      running.set(token, job);
    }
    if (onPartial) {
      if (job.latest) onPartial(job.latest);
      job.listeners.add(onPartial);
    }
    return job.result;
  };
}
