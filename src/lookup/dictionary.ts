import type { Lang } from '../i18n';
import type { DictionaryCache } from '../storage/dictionary-cache';
import {
  findEnPronunciationSection,
  isWordInfo,
  parseEnDefinitions,
  parseEnPronunciation,
  parseViWiktionary,
  type BaseWordInfo,
  type IpaItem,
  type PosEntry,
  type SenseExample,
  type WordAudio,
  type WordIdiom,
  type WordInfo,
  type WordSense,
} from './wiktionary';

export {
  isWordInfo,
  type BaseWordInfo,
  type IpaItem,
  type PosEntry,
  type SenseExample,
  type WordAudio,
  type WordIdiom,
  type WordInfo,
  type WordSense,
};

const EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** The token without punctuation at either end, case kept: what the popup shows as its heading. */
export function trimToken(token: string): string {
  return token.normalize('NFC').replace(/[’‘]/g, "'").replace(EDGE, '');
}

/** Primary normalized key: trimmed, lowercase (except "I"); null when there is no letter to look up. */
export function lookupKey(token: string): string | null {
  const word = trimToken(token);
  if (!/\p{L}/u.test(word)) return null;
  return word === 'I' ? word : word.toLowerCase();
}

/**
 * Candidate titles to query on Wiktionary in order: lowercase first (for sentence-initial words like "Hard"),
 * followed by the original-cased token when it differs (for proper nouns like "Monday", "London").
 */
export function lookupCandidates(token: string): string[] {
  const trimmed = trimToken(token);
  if (!/\p{L}/u.test(trimmed)) return [];
  if (trimmed === 'I') return ['I'];
  const lower = trimmed.toLowerCase();
  return lower === trimmed ? [lower] : [lower, trimmed];
}

/** Likely base forms to try when Wiktionary has no entry for an inflected word; at most 2 candidates. */
export function baseForms(word: string): string[] {
  const cut = (n: number) => word.slice(0, word.length - n);
  let forms: string[] = [];
  if (word.endsWith("'s")) forms = [cut(2)];
  else if (word.endsWith('ies')) forms = [`${cut(3)}y`];
  else if (word.endsWith('es')) forms = [cut(2), cut(1)];
  else if (word.endsWith('s') && !word.endsWith('ss')) forms = [cut(1)];
  else if (word.endsWith('ied')) forms = [`${cut(3)}y`];
  else if (word.endsWith('ed')) forms = [cut(2), cut(1)];
  else if (word.endsWith('ing')) forms = [cut(3), `${cut(3)}e`];
  return [...new Set(forms)].filter((f) => f.length >= 2).slice(0, 2);
}

const viParseUrl = (page: string) =>
  `https://vi.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&redirects=1&format=json&formatversion=2&origin=*`;
const enTocUrl = (page: string) =>
  `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=tocdata&redirects=1&format=json&formatversion=2&origin=*`;
const enSectionUrl = (page: string, section: string) =>
  `https://en.wiktionary.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&section=${encodeURIComponent(section)}&prop=text&redirects=1&format=json&formatversion=2&origin=*`;
const enDefUrl = (page: string) =>
  `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(page)}`;

const viWikiLink = (word: string) => `https://vi.wiktionary.org/wiki/${encodeURIComponent(word)}#Tiếng_Anh`;
const enWikiLink = (word: string) => `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}#English`;

export interface LookupDeps {
  lang: Lang;
  fetch: (input: string) => Promise<Response>;
  cache: DictionaryCache;
}

interface RawMediaWikiParse {
  error?: { code?: unknown };
  parse?: { title?: unknown; text?: unknown };
}

function isMissingMwError(json: unknown): boolean {
  if (typeof json !== 'object' || json === null) return false;
  const code = (json as RawMediaWikiParse).error?.code;
  return code === 'missingtitle' || code === 'invalidtitle' || code === 'nosuchsection';
}

function mergeIpa(primary: IpaItem[], secondary: IpaItem[]): IpaItem[] {
  const uk = primary.find((i) => i.label === 'uk')?.text ?? secondary.find((i) => i.label === 'uk')?.text ?? null;
  const us = primary.find((i) => i.label === 'us')?.text ?? secondary.find((i) => i.label === 'us')?.text ?? null;
  const room = Math.max(0, 2 - (uk ? 1 : 0) - (us ? 1 : 0));
  const unlabeled = [...primary, ...secondary]
    .filter((i) => i.label === null)
    .map((i) => i.text)
    .filter((t, idx, arr) => arr.indexOf(t) === idx && t !== uk && t !== us)
    .slice(0, room);

  return [
    ...(uk ? [{ label: 'uk' as const, text: uk }] : []),
    ...unlabeled.map((text) => ({ label: null, text })),
    ...(us ? [{ label: 'us' as const, text: us }] : []),
  ];
}

function mergeAudio(primary: WordAudio, secondary: WordAudio): WordAudio {
  const uk = primary.uk ?? secondary.uk;
  const us = primary.us ?? secondary.us;
  return {
    ...(uk ? { uk } : {}),
    ...(us ? { us } : {}),
  };
}

const needsPronSupplement = (ipa: IpaItem[], audio: WordAudio, includeAudio: boolean): boolean =>
  ipa.length === 0 ||
  !ipa.some((i) => i.label === 'uk') ||
  !ipa.some((i) => i.label === 'us') ||
  (includeAudio && (!audio.uk || !audio.us));

interface ResolvedPage {
  word: string;
  sourceLang: 'vi' | 'en';
  sourceUrl: string;
  ipa: IpaItem[];
  audio: WordAudio;
  entries: PosEntry[];
  inflectionOf: string | null;
}

async function fetchJsonOrNullOn404(fetchFn: LookupDeps['fetch'], url: string): Promise<unknown | null> {
  const res = await fetchFn(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Wiktionary answered ${res.status}`);
  return res.json();
}

async function fetchViPage(fetchFn: LookupDeps['fetch'], candidate: string): Promise<ResolvedPage | null> {
  const json = await fetchJsonOrNullOn404(fetchFn, viParseUrl(candidate));
  if (!json || isMissingMwError(json)) return null;
  const parse = (json as RawMediaWikiParse).parse;
  const html = typeof parse?.text === 'string' ? parse.text : null;
  if (!html) return null;
  const parsed = parseViWiktionary(html);
  if (!parsed || (parsed.entries.length === 0 && parsed.ipa.length === 0 && !parsed.audio.uk && !parsed.audio.us)) {
    return null;
  }
  const title = typeof parse?.title === 'string' && parse.title.trim() ? parse.title.trim() : candidate;
  return {
    word: title,
    sourceLang: 'vi',
    sourceUrl: viWikiLink(title),
    ipa: parsed.ipa,
    audio: parsed.audio,
    entries: parsed.entries,
    inflectionOf: parsed.inflectionOf,
  };
}

async function fetchEnPronunciation(
  fetchFn: LookupDeps['fetch'],
  candidate: string,
): Promise<{ ipa: IpaItem[]; audio: WordAudio } | null> {
  const toc = await fetchJsonOrNullOn404(fetchFn, enTocUrl(candidate));
  if (!toc || isMissingMwError(toc)) return null;
  const secIdx = findEnPronunciationSection(toc);
  if (!secIdx) return null;
  const secJson = await fetchJsonOrNullOn404(fetchFn, enSectionUrl(candidate, secIdx));
  if (!secJson || isMissingMwError(secJson)) return null;
  const html = typeof (secJson as RawMediaWikiParse).parse?.text === 'string' ? (secJson as RawMediaWikiParse).parse!.text as string : null;
  return html ? parseEnPronunciation(html) : null;
}

async function fetchEnPage(
  fetchFn: LookupDeps['fetch'],
  candidate: string,
  onPartialFailure: () => void,
): Promise<ResolvedPage | null> {
  const defJson = await fetchJsonOrNullOn404(fetchFn, enDefUrl(candidate));
  if (!defJson) return null;
  const defs = parseEnDefinitions(defJson);
  if (!defs) return null;
  let pron: { ipa: IpaItem[]; audio: WordAudio } | null = null;
  try {
    pron = await fetchEnPronunciation(fetchFn, candidate);
  } catch {
    onPartialFailure();
  }
  return {
    word: candidate,
    sourceLang: 'en',
    sourceUrl: enWikiLink(candidate),
    ipa: pron?.ipa ?? [],
    audio: pron?.audio ?? {},
    entries: defs.entries,
    inflectionOf: defs.inflectionOf,
  };
}

/**
 * Looks up a token on vi.wiktionary.org / en.wiktionary.org, expanding 1-hop inflected lemmas into `base`
 * without copying `base` audio onto the surface word. Caches under `${lang}:${key}` unless a secondary
 * supplemental fetch failed.
 */
export async function lookupWord(token: string, deps: LookupDeps): Promise<WordInfo | 'not-found'> {
  const trimmed = trimToken(token);
  const primaryKey = lookupKey(token);
  const candidates = lookupCandidates(token);
  if (!primaryKey || candidates.length === 0) return 'not-found';

  const exactCacheKey = `${deps.lang}:${trimmed === 'I' ? 'I' : trimmed}`;
  const lowerCacheKey = `${deps.lang}:${primaryKey}`;

  const exactCached = await deps.cache.get(exactCacheKey);
  if (exactCached !== undefined) return exactCached;
  if (exactCacheKey !== lowerCacheKey) {
    const lowerCached = await deps.cache.get(lowerCacheKey);
    // A lowercase WordInfo hit ("Hard" -> cached "hard") applies, whereas lowercase "not-found" ("monday") must not block "Monday".
    if (lowerCached !== undefined && lowerCached !== 'not-found') return lowerCached;
  }

  let partialFailure = false;
  const markPartialFailure = () => {
    partialFailure = true;
  };

  const supplementFromEn = async (page: ResolvedPage, includeAudio: boolean): Promise<void> => {
    if (page.sourceLang !== 'vi') return;
    const need = includeAudio ? needsPronSupplement(page.ipa, page.audio, true) : page.ipa.length === 0;
    if (!need) return;
    try {
      const pron = await fetchEnPronunciation(deps.fetch, page.word);
      if (pron) {
        page.ipa = mergeIpa(page.ipa, pron.ipa);
        if (includeAudio) page.audio = mergeAudio(page.audio, pron.audio);
      }
    } catch {
      partialFailure = true;
    }
  };

  const findAcrossCandidates = async (list: string[], includeAudio: boolean): Promise<ResolvedPage | null> => {
    if (deps.lang === 'vi') {
      for (const c of list) {
        const viPage = await fetchViPage(deps.fetch, c);
        if (viPage) {
          await supplementFromEn(viPage, includeAudio);
          return viPage;
        }
      }
    }
    for (const c of list) {
      const enPage = await fetchEnPage(deps.fetch, c, markPartialFailure);
      if (enPage) return enPage;
    }
    return null;
  };

  const resolveLemma = async (lemma: string): Promise<BaseWordInfo | undefined> => {
    const page = await findAcrossCandidates(lookupCandidates(lemma), false);
    if (!page || page.entries.length === 0) return undefined;
    return {
      word: page.word,
      sourceUrl: page.sourceUrl,
      ipa: page.ipa,
      entries: page.entries,
    };
  };

  const surfacePage = await findAcrossCandidates(candidates, true);
  if (surfacePage) {
    let base: BaseWordInfo | undefined;
    if (surfacePage.inflectionOf && surfacePage.inflectionOf.toLowerCase() !== surfacePage.word.toLowerCase()) {
      try {
        base = await resolveLemma(surfacePage.inflectionOf);
      } catch {
        partialFailure = true;
      }
    }

    const result: WordInfo = {
      word: surfacePage.word,
      sourceLang: surfacePage.sourceLang,
      sourceUrl: surfacePage.sourceUrl,
      ipa: surfacePage.ipa,
      audio: surfacePage.audio,
      entries: surfacePage.entries,
      ...(base ? { base } : {}),
    };
    const storeKey = surfacePage.word === primaryKey ? lowerCacheKey : exactCacheKey;
    if (!partialFailure) await deps.cache.put(storeKey, result);
    return result;
  }

  for (const bf of baseForms(primaryKey)) {
    const base = await resolveLemma(bf);
    if (!base) continue;
    const result: WordInfo = {
      word: primaryKey,
      sourceLang: base.sourceUrl.includes('vi.wiktionary.org') ? 'vi' : 'en',
      sourceUrl: base.sourceUrl,
      ipa: [],
      audio: {},
      entries: [],
      base,
    };
    if (!partialFailure) await deps.cache.put(lowerCacheKey, result);
    return result;
  }

  if (!partialFailure) await deps.cache.put(exactCacheKey, 'not-found');
  return 'not-found';
}
