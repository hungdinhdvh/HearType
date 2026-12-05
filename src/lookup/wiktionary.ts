/** Structured dictionary entry from vi.wiktionary.org / en.wiktionary.org (Spec §2). */
export interface IpaItem {
  label: 'uk' | 'us' | null;
  text: string;
}

export interface WordAudio {
  uk?: string;
  us?: string;
}

export interface SenseExample {
  text: string;
  translation?: string;
}

export interface WordSense {
  qualifier?: string;
  text: string;
  examples: SenseExample[];
}

export interface WordIdiom {
  phrase: string;
  meaning: string;
}

export interface PosEntry {
  partOfSpeech: string;
  headwordNote?: string;
  senses: WordSense[];
  idioms: WordIdiom[];
}

export interface BaseWordInfo {
  word: string;
  sourceUrl: string;
  ipa: IpaItem[];
  entries: PosEntry[];
}

export interface WordInfo {
  word: string;
  sourceLang: 'vi' | 'en';
  sourceUrl: string;
  ipa: IpaItem[];
  /** Audio of `word` itself only — never copied from `base`. */
  audio: WordAudio;
  entries: PosEntry[];
  base?: BaseWordInfo;
}

export interface ParsedWiktionaryPage {
  ipa: IpaItem[];
  audio: WordAudio;
  entries: PosEntry[];
  inflectionOf: string | null;
}

const WIKIMEDIA_PREFIX = 'https://upload.wikimedia.org/';
const NON_AUDIO_EXT = /\.(?:jpe?g|png|svg|gif|webp)(?:$|\?)/i;

const isText = (v: unknown): v is string => typeof v === 'string';
const isOptText = (v: unknown): v is string | undefined => v === undefined || typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWikimediaUrl = (v: unknown): v is string => isText(v) && v.startsWith(WIKIMEDIA_PREFIX) && !NON_AUDIO_EXT.test(v);

const isIpaItem = (v: unknown): v is IpaItem =>
  isObj(v) && isText(v.text) && (v.label === null || v.label === 'uk' || v.label === 'us');

const isSenseExample = (v: unknown): v is SenseExample =>
  isObj(v) && isText(v.text) && isOptText(v.translation);

const isWordSense = (v: unknown): v is WordSense =>
  isObj(v) && isOptText(v.qualifier) && isText(v.text) && Array.isArray(v.examples) && v.examples.every(isSenseExample);

const isWordIdiom = (v: unknown): v is WordIdiom =>
  isObj(v) && isText(v.phrase) && isText(v.meaning);

const isPosEntry = (v: unknown): v is PosEntry =>
  isObj(v) &&
  isText(v.partOfSpeech) &&
  isOptText(v.headwordNote) &&
  Array.isArray(v.senses) &&
  v.senses.every(isWordSense) &&
  Array.isArray(v.idioms) &&
  v.idioms.every(isWordIdiom);

const isBaseWordInfo = (v: unknown): v is BaseWordInfo =>
  isObj(v) &&
  isText(v.word) &&
  isText(v.sourceUrl) &&
  Array.isArray(v.ipa) &&
  v.ipa.every(isIpaItem) &&
  Array.isArray(v.entries) &&
  v.entries.every(isPosEntry);

const isWordAudio = (v: unknown): v is WordAudio =>
  isObj(v) &&
  (v.uk === undefined || isWikimediaUrl(v.uk)) &&
  (v.us === undefined || isWikimediaUrl(v.us));

/** Validates v2 `WordInfo` values read back from `storage.local`. */
export function isWordInfo(v: unknown): v is WordInfo {
  return (
    isObj(v) &&
    isText(v.word) &&
    (v.sourceLang === 'vi' || v.sourceLang === 'en') &&
    isText(v.sourceUrl) &&
    Array.isArray(v.ipa) &&
    v.ipa.every(isIpaItem) &&
    isWordAudio(v.audio) &&
    Array.isArray(v.entries) &&
    v.entries.every(isPosEntry) &&
    (v.base === undefined || isBaseWordInfo(v.base))
  );
}

// ---------- Detached HTML helpers ----------

interface MinimalTrustedTypes {
  createPolicy?(name: string, rules: { createHTML(s: string): string }): { createHTML(s: string): unknown };
}

let htmlPolicy: { createHTML(s: string): unknown } | null | undefined;

function parseHtmlDoc(html: string): Document {
  if (htmlPolicy === undefined) {
    const tt = (globalThis as { trustedTypes?: MinimalTrustedTypes }).trustedTypes;
    try {
      htmlPolicy = tt?.createPolicy ? tt.createPolicy('dailydictation-wiktionary-parser', { createHTML: (s) => s }) : null;
    } catch {
      htmlPolicy = null;
    }
  }
  const input = (htmlPolicy ? htmlPolicy.createHTML(html) : html) as string;
  return new DOMParser().parseFromString(input, 'text/html');
}

const cleanSpace = (s: string): string => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

function headingOf(el: Element, level: 'h2' | 'h3' | 'h4' | 'h5'): string | null {
  const h = el.matches(level) ? el : el.classList.contains(`mw-heading${level[1]}`) ? el.querySelector(level) : null;
  if (!h) return null;
  const clone = h.cloneNode(true) as Element;
  clone.querySelectorAll('.mw-editsection, style, script').forEach((n) => n.remove());
  return cleanSpace(clone.textContent ?? '');
}

function subHeadingOf(el: Element): { level: 3 | 4 | 5; title: string } | null {
  for (const [tag, num] of [
    ['h3', 3],
    ['h4', 4],
    ['h5', 5],
  ] as const) {
    const title = headingOf(el, tag);
    if (title !== null) return { level: num, title };
  }
  return null;
}

/** Normalizes protocol-relative Wikimedia URLs and drops anything outside upload.wikimedia.org or non-audio files. */
export function toWikimediaAudioUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const url = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  return isWikimediaUrl(url) ? url : null;
}

function pickAudioSource(audioEl: Element): string | null {
  const sources = [...audioEl.querySelectorAll('source')];
  const mp3 = sources.find(
    (s) => /audio\/mpeg/i.test(s.getAttribute('type') ?? '') || /\.mp3(?:$|\?)/i.test(s.getAttribute('src') ?? ''),
  );
  if (mp3) {
    const u = toWikimediaAudioUrl(mp3.getAttribute('src'));
    if (u) return u;
  }
  for (const s of sources) {
    const u = toWikimediaAudioUrl(s.getAttribute('src'));
    if (u) return u;
  }
  return toWikimediaAudioUrl(audioEl.getAttribute('src'));
}

function classifyAccent(labelText: string, fileHint = ''): 'uk' | 'us' | null {
  const text = cleanSpace(labelText);
  if (/(?<!\p{L})(?:anh\s*,\s*mỹ|mỹ\s*,\s*anh|uk\s*,\s*us|us\s*,\s*uk)(?!\p{L})/iu.test(text)) return null;
  if (
    /(?<!\p{L})(?:hoa kỳ|anh mỹ|mỹ|general american|genam|california|u\.?s\.?|american)(?!\p{L})/iu.test(text) ||
    /(?:^|[/_\-\s])en-us-/i.test(fileHint)
  ) {
    return 'us';
  }
  if (
    /(?<!\p{L})(?:vương quốc anh|giọng anh|anh|received pronunciation|rp|southern england|northern england|british|u\.?k\.?)(?!\p{L})/iu.test(text) ||
    /(?:^|[/_\-\s])en-(?:uk|gb)-/i.test(fileHint)
  ) {
    return 'uk';
  }
  return null;
}

function finalizeIpa(uk: string | null, us: string | null, unlabeled: string[]): IpaItem[] {
  const room = Math.max(0, 2 - (uk ? 1 : 0) - (us ? 1 : 0));
  const extra = [...new Set(unlabeled)].filter((t) => t !== uk && t !== us).slice(0, room);
  return [
    ...(uk ? [{ label: 'uk' as const, text: uk }] : []),
    ...extra.map((text) => ({ label: null, text })),
    ...(us ? [{ label: 'us' as const, text: us }] : []),
  ];
}

function extractPronunciationNodes(nodes: Element[]): { ipa: IpaItem[]; audio: WordAudio } {
  let ukIpa: string | null = null;
  let usIpa: string | null = null;
  const unlabeled: string[] = [];
  const audio: WordAudio = {};

  for (const node of nodes) {
    const tables = node.matches('table.audiotable') ? [node] : [...node.querySelectorAll('table.audiotable')];
    for (const table of tables) {
      const audioEl = table.querySelector('audio');
      if (!audioEl) continue;
      const url = pickAudioSource(audioEl);
      if (!url) continue;
      const label =
        cleanSpace(table.querySelector('.usage-label-accent, .audiolinkinfo')?.textContent ?? table.textContent ?? '');
      const hint = `${audioEl.getAttribute('data-mwtitle') ?? ''} ${url}`;
      const accent = classifyAccent(label, hint);
      if (accent === 'uk') audio.uk ??= url;
      else if (accent === 'us') audio.us ??= url;
    }

    const items = node.matches('li') ? [node] : [...node.querySelectorAll('li')];
    for (const li of items) {
      if (li.closest('table.audiotable')) continue;
      const fullText = cleanSpace(li.textContent ?? '');
      if (/^(?:vần|rhymes)\s*:/i.test(fullText)) continue;
      const ipaSpans = [...li.querySelectorAll('.IPA')].filter((s) => !s.closest('table.audiotable'));
      if (ipaSpans.length === 0) continue;
      const accentText = [...li.querySelectorAll('.usage-label-accent')].map((el) => el.textContent ?? '').join(' ');
      const accent = classifyAccent(accentText || fullText.split(/IPA/i)[0] || '');
      for (const span of ipaSpans) {
        const text = cleanSpace(span.textContent ?? '');
        if (!text || text.startsWith('-')) continue;
        if (accent === 'uk') ukIpa ??= text;
        else if (accent === 'us') usIpa ??= text;
        else unlabeled.push(text);
      }
    }
  }

  return { ipa: finalizeIpa(ukIpa, usIpa, unlabeled), audio };
}

// ---------- Vietnamese Wiktionary parser ----------

const VI_POS_NAMES = new Set(
  [
    'danh từ',
    'danh từ riêng',
    'động từ',
    'ngoại động từ',
    'nội động từ',
    'trợ động từ',
    'tính từ',
    'phó từ',
    'trạng từ',
    'đại từ',
    'giới từ',
    'liên từ',
    'thán từ',
    'mạo từ',
    'từ hạn định',
    'số từ',
    'cụm động từ',
    'viết tắt',
  ],
);

const isViPosHeading = (title: string): boolean => {
  const normalized = title.replace(/\s+\d+$/, '').trim().toLowerCase();
  return VI_POS_NAMES.has(normalized);
};

const isIdiomHeading = (title: string): boolean => /^(?:thành ngữ|cụm từ)(?:\s+\d+)?$/i.test(title.trim());

function parseExampleLine(dd: Element): SenseExample | null {
  const clone = dd.cloneNode(true) as Element;
  clone.querySelectorAll('style, script, .mw-editsection').forEach((n) => n.remove());
  const uxEx = clone.querySelector('.e-example');
  if (uxEx) {
    const text = cleanSpace(uxEx.textContent ?? '');
    const translation = cleanSpace(clone.querySelector('.e-translation')?.textContent ?? '');
    return text ? { text, ...(translation ? { translation } : {}) } : null;
  }
  const raw = cleanSpace(clone.textContent ?? '');
  if (!raw) return null;
  const dash = /\s+[—–\u2015]\s+/.exec(raw);
  if (dash && dash.index > 0) {
    const text = raw.slice(0, dash.index).trim();
    const translation = raw.slice(dash.index + dash[0].length).trim();
    return text ? { text, ...(translation ? { translation } : {}) } : null;
  }
  return { text: raw };
}

function extractHeadwordNote(p: Element): string | undefined {
  const clone = p.cloneNode(true) as Element;
  clone.querySelectorAll('.IPA, style, script, .mw-editsection').forEach((n) => n.remove());
  const text = cleanSpace(clone.textContent ?? '');
  const open = text.indexOf('(');
  const close = text.lastIndexOf(')');
  if (open !== -1 && close > open + 1) {
    const note = cleanSpace(text.slice(open + 1, close));
    return note || undefined;
  }
  return undefined;
}

function lemmaFromLink(a: Element | null): string | null {
  if (!a) return null;
  const title = cleanSpace(a.getAttribute('title') ?? '');
  const text = cleanSpace(a.textContent ?? '');
  const candidate = text || title;
  return candidate && !candidate.includes(':') ? candidate : null;
}

function detectSenseInflection(li: Element): string | null {
  const explicit = lemmaFromLink(li.querySelector('.form-of-definition-link a'));
  if (explicit) return explicit;
  const mentionWrap = li.querySelector('.use-with-mention');
  if (!mentionWrap) return null;
  const wrapText = cleanSpace(mentionWrap.textContent ?? '');
  if (/^xem\b/i.test(wrapText)) return null;
  if (/\bcủa\b|\bof\b/i.test(wrapText)) {
    return lemmaFromLink(mentionWrap.querySelector('.mention a'));
  }
  return null;
}

function parseSenseLi(li: Element): { sense: WordSense | null; inflectionTarget: string | null } {
  const inflectionTarget = detectSenseInflection(li);
  const clone = li.cloneNode(true) as Element;
  clone.querySelectorAll('style, script, .mw-editsection').forEach((n) => n.remove());

  const examples: SenseExample[] = [];
  for (const dd of clone.querySelectorAll(':scope > dl > dd')) {
    const ex = parseExampleLine(dd);
    if (ex) examples.push(ex);
  }
  clone.querySelectorAll('dl, ul, ol').forEach((n) => n.remove());

  let qualifier: string | undefined;
  const qualEl = clone.querySelector('.qualifier-content');
  if (qualEl && cleanSpace(clone.textContent ?? '').startsWith('(')) {
    const q = cleanSpace(qualEl.textContent ?? '');
    if (q) qualifier = q;
    qualEl.closest('.ib-content')?.remove();
    qualEl.remove();
    clone.querySelectorAll('.qualifier-brac').forEach((b) => b.remove());
  }

  const text = cleanSpace(clone.textContent ?? '');
  if (!text) return { sense: null, inflectionTarget };
  return {
    sense: {
      ...(qualifier ? { qualifier } : {}),
      text,
      examples,
    },
    inflectionTarget,
  };
}

function parseIdiomList(listEl: Element): WordIdiom[] {
  const idioms: WordIdiom[] = [];
  for (const li of listEl.querySelectorAll(':scope > li')) {
    const clone = li.cloneNode(true) as Element;
    clone.querySelectorAll('style, script, .mw-editsection').forEach((n) => n.remove());
    const bold = clone.querySelector('b, strong, i');
    const full = cleanSpace(clone.textContent ?? '');
    if (!full) continue;
    if (bold) {
      const phrase = cleanSpace(bold.textContent ?? '');
      const rest = cleanSpace(full.slice(phrase.length).replace(/^[:—–\-]\s*/, ''));
      if (phrase && rest) {
        idioms.push({ phrase, meaning: rest });
        continue;
      }
    }
    const sep = /[:—–]\s+/.exec(full);
    if (sep && sep.index > 0) {
      idioms.push({
        phrase: full.slice(0, sep.index).trim(),
        meaning: full.slice(sep.index + sep[0].length).trim(),
      });
    }
  }
  return idioms;
}

/** Parses the `Tiếng Anh` section of a `vi.wiktionary.org` parsed HTML page, or returns `null` if absent. */
export function parseViWiktionary(html: string): ParsedWiktionaryPage | null {
  const doc = parseHtmlDoc(html);
  const root = doc.querySelector('.mw-parser-output') ?? doc.body;
  const children = [...root.children];

  const startIdx = children.findIndex((el) => headingOf(el, 'h2')?.toLowerCase() === 'tiếng anh');
  if (startIdx === -1) return null;

  const sectionNodes: Element[] = [];
  for (let i = startIdx + 1; i < children.length; i++) {
    const el = children[i]!;
    if (headingOf(el, 'h2') !== null) break;
    if (el.id === 'rank' || el.id === 'toc' || el.matches('figure') || el.classList.contains('NavFrame')) continue;
    sectionNodes.push(el);
  }

  const pronNodes: Element[] = [];
  const entries: PosEntry[] = [];
  const fallbackHeadIpas: string[] = [];
  let totalSenses = 0;
  const inflectionTargets: string[] = [];

  let mode: 'none' | 'pron' | 'pos' | 'idioms' | 'skip-sub' = 'none';
  let currentEntry: PosEntry | null = null;
  let posLevel = 3;
  let seenHeadwordP = false;

  for (const el of sectionNodes) {
    const sub = subHeadingOf(el);
    if (sub !== null) {
      if (/^cách phát âm(?:\s+\d+)?$/i.test(sub.title)) {
        currentEntry = null;
        seenHeadwordP = false;
        mode = 'pron';
      } else if (currentEntry && sub.level > posLevel && isIdiomHeading(sub.title)) {
        mode = 'idioms';
      } else if (isViPosHeading(sub.title)) {
        currentEntry = { partOfSpeech: sub.title.replace(/\s+\d+$/, '').trim(), senses: [], idioms: [] };
        entries.push(currentEntry);
        posLevel = sub.level;
        seenHeadwordP = false;
        mode = 'pos';
      } else if (currentEntry && sub.level > posLevel) {
        mode = 'skip-sub';
      } else {
        currentEntry = null;
        seenHeadwordP = false;
        mode = 'none';
      }
      continue;
    }

    if (mode === 'pron') {
      pronNodes.push(el);
      continue;
    }

    if (mode === 'pos' && currentEntry) {
      if (el.matches('p') && !seenHeadwordP) {
        seenHeadwordP = true;
        const note = extractHeadwordNote(el);
        if (note) currentEntry.headwordNote = note;
        const inlineIpa = cleanSpace(el.querySelector('.IPA')?.textContent ?? '');
        if (inlineIpa && !inlineIpa.startsWith('-')) fallbackHeadIpas.push(inlineIpa);
        continue;
      }
      if (el.matches('ol')) {
        for (const li of el.querySelectorAll(':scope > li')) {
          const { sense, inflectionTarget } = parseSenseLi(li);
          if (sense) {
            currentEntry.senses.push(sense);
            totalSenses++;
            if (inflectionTarget) inflectionTargets.push(inflectionTarget);
          }
        }
      }
      continue;
    }

    if (mode === 'idioms' && currentEntry && (el.matches('ul') || el.matches('ol'))) {
      currentEntry.idioms.push(...parseIdiomList(el));
    }
  }

  const nonEmptyEntries = entries.filter((e) => e.senses.length > 0 || e.idioms.length > 0);
  const pron = extractPronunciationNodes(pronNodes);
  const ipa = pron.ipa.length > 0 ? pron.ipa : finalizeIpa(null, null, fallbackHeadIpas);
  const inflectionOf =
    totalSenses > 0 && inflectionTargets.length === totalSenses ? inflectionTargets[0]! : null;

  return {
    ipa,
    audio: pron.audio,
    entries: nonEmptyEntries,
    inflectionOf,
  };
}

// ---------- English Wiktionary parsers ----------

interface TocSection {
  tocLevel?: unknown;
  hLevel?: unknown;
  line?: unknown;
  index?: unknown;
}

/** Finds the section `index` of the first `Pronunciation` subsection inside `English` from `prop=tocdata`. */
export function findEnPronunciationSection(tocJson: unknown): string | null {
  if (!isObj(tocJson) || !isObj(tocJson.parse) || !isObj(tocJson.parse.tocdata)) return null;
  const sections = tocJson.parse.tocdata.sections;
  if (!Array.isArray(sections)) return null;

  let inEnglish = false;
  let englishLevel = 1;

  for (const raw of sections as TocSection[]) {
    if (!isObj(raw)) continue;
    const level = typeof raw.tocLevel === 'number' ? raw.tocLevel : typeof raw.hLevel === 'number' ? raw.hLevel - 1 : null;
    const line = isText(raw.line) ? cleanSpace(raw.line.replace(/<[^>]+>/g, '')) : '';
    const index = isText(raw.index) ? raw.index.trim() : null;
    if (level === null) continue;

    if (inEnglish && level <= englishLevel) break;
    if (!inEnglish && level === 1 && /^english$/i.test(line)) {
      inEnglish = true;
      englishLevel = level;
      continue;
    }
    if (inEnglish && /^pronunciation(?:\s+\d+)?$/i.test(line) && index) {
      return index;
    }
  }
  return null;
}

/** Extracts UK/US IPA and Wikimedia Commons audio URLs from an `en.wiktionary.org` `Pronunciation` section HTML. */
export function parseEnPronunciation(html: string): { ipa: IpaItem[]; audio: WordAudio } {
  const doc = parseHtmlDoc(html);
  const root = doc.querySelector('.mw-parser-output') ?? doc.body;
  return extractPronunciationNodes([...root.children]);
}

interface RawRestExample {
  example?: unknown;
  translation?: unknown;
}

interface RawRestDef {
  definition?: unknown;
  parsedExamples?: RawRestExample[];
  examples?: unknown[];
}

interface RawRestPos {
  partOfSpeech?: unknown;
  language?: unknown;
  definitions?: RawRestDef[];
}

function cleanHtmlFragment(fragment: string): {
  qualifier?: string;
  text: string;
  inflectionTarget: string | null;
} {
  const doc = parseHtmlDoc(`<div>${fragment}</div>`);
  const wrap = doc.body.firstElementChild ?? doc.body;
  const inflectionTarget = detectSenseInflection(wrap);
  wrap.querySelectorAll('ol, ul, dl, style, script').forEach((n) => n.remove());

  let qualifier: string | undefined;
  const qualEl = wrap.querySelector('.qualifier-content');
  if (qualEl && cleanSpace(wrap.textContent ?? '').startsWith('(')) {
    const q = cleanSpace(qualEl.textContent ?? '');
    if (q) qualifier = q;
    qualEl.closest('.ib-content')?.remove();
    qualEl.remove();
    wrap.querySelectorAll('.qualifier-brac').forEach((b) => b.remove());
  }

  return {
    ...(qualifier ? { qualifier } : {}),
    text: cleanSpace(wrap.textContent ?? ''),
    inflectionTarget,
  };
}

function stripTags(fragment: string): string {
  const doc = parseHtmlDoc(`<div>${fragment}</div>`);
  return cleanSpace(doc.body.textContent ?? '');
}

/** Parses `/api/rest_v1/page/definition/<word>` JSON for its `en` entries, or returns `null` when empty. */
export function parseEnDefinitions(json: unknown): { entries: PosEntry[]; inflectionOf: string | null } | null {
  if (!isObj(json) || !Array.isArray(json.en)) return null;

  const entries: PosEntry[] = [];
  let totalSenses = 0;
  const inflectionTargets: string[] = [];

  for (const rawPos of json.en as RawRestPos[]) {
    if (!isObj(rawPos) || !isText(rawPos.partOfSpeech) || !Array.isArray(rawPos.definitions)) continue;
    if (isText(rawPos.language) && rawPos.language.toLowerCase() !== 'english') continue;

    const partOfSpeech = rawPos.partOfSpeech.trim().toLowerCase();
    const senses: WordSense[] = [];

    for (const rawDef of rawPos.definitions) {
      if (!isObj(rawDef) || !isText(rawDef.definition) || !rawDef.definition.trim()) continue;
      const { qualifier, text, inflectionTarget } = cleanHtmlFragment(rawDef.definition);
      if (!text) continue;
      totalSenses++;
      if (inflectionTarget) inflectionTargets.push(inflectionTarget);

      const examples: SenseExample[] = [];
      if (Array.isArray(rawDef.parsedExamples)) {
        for (const pe of rawDef.parsedExamples) {
          if (!isObj(pe) || !isText(pe.example)) continue;
          const exText = stripTags(pe.example);
          const exTrans = isText(pe.translation) ? stripTags(pe.translation) : '';
          if (exText) examples.push({ text: exText, ...(exTrans ? { translation: exTrans } : {}) });
        }
      } else if (Array.isArray(rawDef.examples)) {
        for (const rawEx of rawDef.examples) {
          if (!isText(rawEx)) continue;
          const exText = stripTags(rawEx);
          if (exText) examples.push({ text: exText });
        }
      }

      senses.push({ ...(qualifier ? { qualifier } : {}), text, examples });
    }

    if (senses.length > 0) {
      let existing = entries.find((e) => e.partOfSpeech === partOfSpeech);
      if (!existing) {
        existing = { partOfSpeech, senses: [], idioms: [] };
        entries.push(existing);
      }
      existing.senses.push(...senses);
    }
  }

  if (entries.length === 0) return null;
  const inflectionOf =
    totalSenses > 0 && inflectionTargets.length === totalSenses ? inflectionTargets[0]! : null;
  return { entries, inflectionOf };
}
