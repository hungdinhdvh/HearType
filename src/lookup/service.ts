import type { Lang } from '../i18n';
import type { WordInfo } from './dictionary';
import type { SpeechPort } from './speech';
import type { TranslatorPort } from './translator';

/** Everything the panel needs to look up a word of a finished sentence and translate the sentence. */
export interface LookupService {
  /** The UI language: 'vi' shows Vietnamese meanings and translations; 'en' shows English definitions and never translates. */
  lang: Lang;
  lookup(token: string): Promise<WordInfo | 'not-found'>;
  translator: TranslatorPort;
  speech: SpeechPort;
}
