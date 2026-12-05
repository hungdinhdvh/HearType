/** Chrome's built-in, on-device Translator (Chrome 138+), English → Vietnamese. */
export type TranslatorState = 'unavailable' | 'downloadable' | 'downloading' | 'available';

export interface TranslatorPort {
  availability(): Promise<TranslatorState>;
  /** Rejects when there is no Translator, when the language pack cannot be fetched (the first time needs a click), or on any failure. */
  translate(text: string): Promise<string>;
}

interface Translation {
  translate(text: string): Promise<string>;
}
interface TranslatorApi {
  availability(options: typeof PAIR): Promise<unknown>;
  create(options: typeof PAIR): Promise<Translation>;
}

const PAIR = { sourceLanguage: 'en', targetLanguage: 'vi' } as const;
const STATES: readonly TranslatorState[] = ['unavailable', 'downloadable', 'downloading', 'available'];

function api(scope: { Translator?: unknown }): TranslatorApi | null {
  const t = scope.Translator as Partial<TranslatorApi> | undefined;
  return t && typeof t.availability === 'function' && typeof t.create === 'function' ? (t as TranslatorApi) : null;
}

/** `scope` is the global object (the content script's `globalThis`); the Translator is created once and reused. */
export function createTranslatorPort(scope: { Translator?: unknown }): TranslatorPort {
  let translator: Promise<Translation> | null = null;
  const memo = new Map<string, Promise<string>>();

  const created = (t: TranslatorApi): Promise<Translation> =>
    (translator ??= t.create({ ...PAIR }).catch((error: unknown) => {
      translator = null; // the next click may succeed (a user gesture, a finished download)
      throw error;
    }));

  return {
    async availability() {
      const t = api(scope);
      if (!t) return 'unavailable';
      try {
        const state = await t.availability({ ...PAIR });
        return STATES.includes(state as TranslatorState) ? (state as TranslatorState) : 'unavailable';
      } catch {
        return 'unavailable';
      }
    },
    translate(text) {
      const t = api(scope);
      if (!t) return Promise.reject(new Error('Translator API is not available'));
      let result = memo.get(text);
      if (!result) {
        result = created(t).then((tr) => tr.translate(text));
        memo.set(text, result);
        result.catch(() => memo.delete(text));
      }
      return result;
    },
  };
}
