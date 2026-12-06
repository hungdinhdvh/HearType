import { describe, expect, it, vi } from 'vitest';
import {
  baseForms,
  lookupCandidates,
  lookupKey,
  lookupWord,
  trimToken,
  type WordInfo,
} from './dictionary';

const viHtml = (body: string) => `<div class="mw-parser-output"><div class="mw-heading mw-heading2"><h2>Tiếng Anh</h2></div>${body}</div>`;

const VI_HARD = viHtml(`
  <div class="mw-heading mw-heading3"><h3>Cách phát âm</h3></div>
  <ul><li>IPA: <span class="IPA">/ˈhɑːrd/</span></li></ul>
  <table class="audiotable"><tr>
    <td class="audiolinkinfo">Hoa Kỳ</td>
    <td><audio><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3" type="audio/mpeg" /></audio></td>
  </tr></table>
  <div class="mw-heading mw-heading3"><h3>Tính từ</h3></div>
  <ol><li>Cứng, rắn.</li></ol>
`);

const VI_WALKED = viHtml(`
  <div class="mw-heading mw-heading3"><h3>Động từ</h3></div>
  <ol><li><span class="use-with-mention">Quá khứ của <span class="mention"><a href="/wiki/walk" title="walk">walk</a></span></span></li></ol>
`);

const VI_WALK = viHtml(`
  <div class="mw-heading mw-heading3"><h3>Cách phát âm</h3></div>
  <ul><li>(<span class="usage-label-accent">phát âm giọng Anh chuẩn</span>) IPA: <span class="IPA">/wɔːk/</span></li></ul>
  <table class="audiotable"><tr>
    <td class="audiolinkinfo">Hoa Kỳ</td>
    <td><audio><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/1/11/En-us-walk.ogg/En-us-walk.ogg.mp3" type="audio/mpeg" /></audio></td>
  </tr></table>
  <div class="mw-heading mw-heading3"><h3>Động từ</h3></div>
  <ol><li>Đi bộ.</li></ol>
`);

const VI_MONDAY = viHtml(`
  <div class="mw-heading mw-heading3"><h3>Danh từ</h3></div>
  <ol><li>Thứ Hai.</li></ol>
`);

const EN_TOC_WITH_PRON = {
  parse: {
    tocdata: {
      sections: [
        { tocLevel: 1, hLevel: 2, line: 'English', number: '1', index: '1' },
        { tocLevel: 2, hLevel: 3, line: 'Pronunciation', number: '1.1', index: '2' },
      ],
    },
  },
};

const EN_HARD_PRON = `
<div class="mw-parser-output">
  <ul>
    <li>(<span class="usage-label-accent">Received Pronunciation</span>) IPA: <span class="IPA">/hɑːd/</span></li>
    <li><table class="audiotable"><tr>
      <td>Audio (UK):</td>
      <td><audio><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/En-uk-hard.ogg/En-uk-hard.ogg.mp3" type="audio/mpeg" /></audio></td>
    </tr></table></li>
    <li>(<span class="usage-label-accent">General American</span>) IPA: <span class="IPA">/hɑɹd/</span></li>
    <li><table class="audiotable"><tr>
      <td>Audio (US):</td>
      <td><audio><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/9/99/Other-us-hard.ogg/Other-us-hard.ogg.mp3" type="audio/mpeg" /></audio></td>
    </tr></table></li>
  </ul>
</div>
`;

const EN_PODCAST_DEFS = {
  en: [
    {
      partOfSpeech: 'Noun',
      language: 'English',
      definitions: [{ definition: 'An audio program delivered over the Internet.' }],
    },
  ],
};

describe('trimToken, lookupKey and lookupCandidates', () => {
  it.each([
    ['everyday,', 'everyday'],
    ["don't", "don't"],
    ['don’t', "don't"],
    ['well-known', 'well-known'],
    ['I', 'I'],
    ['Hello', 'hello'],
    ['"Hello', 'hello'],
    ['(tasks?)', 'tasks'],
    ['1990s', '1990s'],
  ])('%s → %s', (token, key) => {
    expect(lookupKey(token)).toBe(key);
  });

  it.each(['—', '42', '...', ''])('%j has no lookup key or candidates', (token) => {
    expect(lookupKey(token)).toBeNull();
    expect(lookupCandidates(token)).toEqual([]);
  });

  it('trims edge punctuation and returns lowercase then original case when uppercase letters exist', () => {
    expect(trimToken('London,')).toBe('London');
    expect(lookupCandidates('Hard,')).toEqual(['hard', 'Hard']);
    expect(lookupCandidates('Monday')).toEqual(['monday', 'Monday']);
    expect(lookupCandidates('I')).toEqual(['I']);
    expect(lookupCandidates('water')).toEqual(['water']);
  });
});

describe('baseForms', () => {
  it.each([
    ['tasks', ['task']],
    ['studies', ['study']],
    ['boxes', ['box', 'boxe']],
    ['answered', ['answer', 'answere']],
    ['carried', ['carry']],
    ['making', ['mak', 'make']],
    ["john's", ['john']],
    ['class', []],
    ['is', []],
    ['go', []],
  ])('%s → %j', (word, forms) => {
    expect(baseForms(word)).toEqual(forms);
  });
});

describe('lookupWord', () => {
  const memoryCache = () => {
    const map = new Map<string, WordInfo | 'not-found'>();
    return {
      map,
      get: vi.fn(async (k: string) => map.get(k)),
      put: vi.fn(async (k: string, v: WordInfo | 'not-found') => void map.set(k, v)),
    };
  };

  const jsonRes = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const missingMw = () => jsonRes(200, { error: { code: 'missingtitle' } });

  interface RouteConfig {
    vi?: Record<string, string>;
    enToc?: Record<string, unknown>;
    enPron?: Record<string, string>;
    enDef?: Record<string, unknown>;
  }

  function createRouter(cfg: RouteConfig) {
    return vi.fn(async (urlStr: string): Promise<Response> => {
      const u = new URL(urlStr);
      if (u.hostname === 'vi.wiktionary.org') {
        const page = u.searchParams.get('page') ?? '';
        return page in (cfg.vi ?? {}) ? jsonRes(200, { parse: { title: page, text: cfg.vi![page] } }) : missingMw();
      }
      if (u.hostname === 'en.wiktionary.org' && u.pathname === '/w/api.php') {
        const page = u.searchParams.get('page') ?? '';
        const prop = u.searchParams.get('prop') ?? '';
        if (prop === 'tocdata') {
          return page in (cfg.enToc ?? {}) ? jsonRes(200, cfg.enToc![page]) : missingMw();
        }
        const section = u.searchParams.get('section') ?? '';
        const key = `${page}#${section}`;
        return key in (cfg.enPron ?? {}) ? jsonRes(200, { parse: { title: page, text: cfg.enPron![key] } }) : missingMw();
      }
      if (u.hostname === 'en.wiktionary.org' && u.pathname.startsWith('/api/rest_v1/page/definition/')) {
        const page = decodeURIComponent(u.pathname.slice('/api/rest_v1/page/definition/'.length));
        return page in (cfg.enDef ?? {}) ? jsonRes(200, cfg.enDef![page]) : jsonRes(404, { type: 'not_found' });
      }
      return jsonRes(404, {});
    });
  }

  it('combines vi.wiktionary.org entry with missing UK pronunciation from en.wiktionary.org without overwriting vi audio, and caches under vi:<key>', async () => {
    const cache = memoryCache();
    const fetch = createRouter({
      vi: { hard: VI_HARD },
      enToc: { hard: EN_TOC_WITH_PRON },
      enPron: { 'hard#2': EN_HARD_PRON },
    });

    const res = await lookupWord('hard,', { lang: 'vi', fetch, cache });
    expect(res).not.toBe('not-found');
    const info = res as WordInfo;
    expect(info.word).toBe('hard');
    expect(info.sourceLang).toBe('vi');
    expect(info.sourceUrl).toBe('https://vi.wiktionary.org/wiki/hard#Tiếng_Anh');
    expect(info.entries[0]!.partOfSpeech).toBe('Tính từ');
    // UK audio & UK/US labeled IPA supplemented from en, while vi's own US audio is kept
    expect(info.audio).toEqual({
      uk: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/En-uk-hard.ogg/En-uk-hard.ogg.mp3',
      us: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3',
    });
    expect(info.ipa).toEqual([
      { label: 'uk', text: '/hɑːd/' },
      { label: 'us', text: '/hɑɹd/' },
    ]);
    expect(cache.map.get('vi:hard')).toEqual(info);

    const callsBefore = fetch.mock.calls.length;
    expect(await lookupWord('hard', { lang: 'vi', fetch, cache })).toEqual(info);
    expect(fetch).toHaveBeenCalledTimes(callsBefore);
  });

  it('expands 1-hop base entry for inflected words while never copying base audio onto surface word (Review Focus #2)', async () => {
    const cache = memoryCache();
    const fetch = createRouter({
      vi: { walked: VI_WALKED, walk: VI_WALK },
    });

    const res = (await lookupWord('walked', { lang: 'vi', fetch, cache })) as WordInfo;
    expect(res.word).toBe('walked');
    expect(res.audio).toEqual({});
    expect(res.base).toEqual({
      word: 'walk',
      sourceUrl: 'https://vi.wiktionary.org/wiki/walk#Tiếng_Anh',
      ipa: [{ label: 'uk', text: '/wɔːk/' }],
      entries: [{ partOfSpeech: 'Động từ', senses: [{ text: 'Đi bộ.', examples: [] }], idioms: [] }],
    });
  });

  it('falls back to en.wiktionary.org when a modern word is missing on vi.wiktionary.org', async () => {
    const cache = memoryCache();
    const fetch = createRouter({
      enDef: { podcast: EN_PODCAST_DEFS },
      enToc: { podcast: EN_TOC_WITH_PRON },
      enPron: { 'podcast#2': EN_HARD_PRON },
    });

    const res = (await lookupWord('podcast', { lang: 'vi', fetch, cache })) as WordInfo;
    expect(res.sourceLang).toBe('en');
    expect(res.sourceUrl).toBe('https://en.wiktionary.org/wiki/podcast#English');
    expect(res.entries[0]!.partOfSpeech).toBe('noun');
    expect(res.audio.uk).toContain('En-uk-hard.ogg.mp3');
  });

  it('retries the original capitalized spelling for proper nouns like Monday when lowercase is missing', async () => {
    const cache = memoryCache();
    const fetch = createRouter({ vi: { Monday: VI_MONDAY } });

    const res = (await lookupWord('Monday.', { lang: 'vi', fetch, cache })) as WordInfo;
    expect(res.word).toBe('Monday');
    expect(res.entries[0]!.senses[0]!.text).toBe('Thứ Hai.');
  });

  it('checks vi.wiktionary.org for capitalized candidate before falling back to en.wiktionary.org, and does not let lowercase not-found block capitalized proper nouns', async () => {
    const cache = memoryCache();
    const fetch = createRouter({
      vi: { English: viHtml('<div class="mw-heading mw-heading3"><h3>Danh từ</h3></div><ol><li>Tiếng Anh.</li></ol>'), Monday: VI_MONDAY },
      enDef: {
        english: {
          en: [{ partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'Spinning motion given to a billiard ball.' }] }],
        },
      },
    });

    const enWord = (await lookupWord('English,', { lang: 'vi', fetch, cache })) as WordInfo;
    expect(enWord.sourceLang).toBe('vi');
    expect(enWord.word).toBe('English');
    expect(enWord.entries[0]!.senses[0]!.text).toBe('Tiếng Anh.');

    // ASR auto-captions might first look up lowercase 'monday' -> 'not-found'
    expect(await lookupWord('monday', { lang: 'vi', fetch, cache })).toBe('not-found');
    // Later looking up capitalized 'Monday' must still succeed!
    const monday = (await lookupWord('Monday', { lang: 'vi', fetch, cache })) as WordInfo;
    expect(monday.word).toBe('Monday');
    expect(monday.entries[0]!.senses[0]!.text).toBe('Thứ Hai.');
  });

  it('does not fetch en pronunciation for base lemma when base already has IPA, and degrades gracefully if en pronunciation fails during en lookup', async () => {
    const cache = memoryCache();
    const fetch = createRouter({
      vi: { walked: VI_WALKED, walk: VI_WALK },
      enToc: { walk: EN_TOC_WITH_PRON },
      enPron: { 'walk#2': EN_HARD_PRON },
    });

    await lookupWord('walked', { lang: 'vi', fetch, cache });
    const calledUrls = fetch.mock.calls.map((c) => String(c[0]));
    expect(calledUrls.some((u) => u.includes('en.wiktionary.org') && u.includes('page=walk&'))).toBe(false);

    const cache2 = memoryCache();
    const failingPronFetch = vi.fn(async (urlStr: string) => {
      const u = new URL(urlStr);
      if (u.pathname.startsWith('/api/rest_v1/page/definition/')) return jsonRes(200, EN_PODCAST_DEFS);
      throw new TypeError('en api.php 503');
    });
    const pod = (await lookupWord('podcast', { lang: 'en', fetch: failingPronFetch, cache: cache2 })) as WordInfo;
    expect(pod.entries[0]!.partOfSpeech).toBe('noun');
    expect(cache2.put).not.toHaveBeenCalled();
  });

  it('falls back to baseForms on 404 across both wikis, placing lemma under base with empty surface audio', async () => {
    const cache = memoryCache();
    const fetch = createRouter({ vi: { walk: VI_WALK } });

    const res = (await lookupWord('walked', { lang: 'vi', fetch, cache })) as WordInfo;
    expect(res.word).toBe('walked');
    expect(res.entries).toEqual([]);
    expect(res.audio).toEqual({});
    expect(res.base?.word).toBe('walk');
    expect(res.base?.entries[0]!.senses[0]!.text).toBe('Đi bộ.');
  });

  it('isolates cache keys by UI language so en UI queries en.wiktionary.org directly (Review Focus #3)', async () => {
    const cache = memoryCache();
    const fetch = createRouter({
      vi: { hard: VI_HARD },
      enDef: { hard: EN_PODCAST_DEFS },
      enToc: { hard: EN_TOC_WITH_PRON },
      enPron: { 'hard#2': EN_HARD_PRON },
    });

    const viRes = (await lookupWord('hard', { lang: 'vi', fetch, cache })) as WordInfo;
    const enRes = (await lookupWord('hard', { lang: 'en', fetch, cache })) as WordInfo;
    expect(viRes.sourceLang).toBe('vi');
    expect(enRes.sourceLang).toBe('en');
    expect(cache.map.has('vi:hard')).toBe(true);
    expect(cache.map.has('en:hard')).toBe(true);
  });

  it('returns the vi entry without caching when supplemental en pronunciation fetch fails, and rejects on primary server/network errors', async () => {
    const cache = memoryCache();
    const partialFetch = vi.fn(async (urlStr: string) => {
      const u = new URL(urlStr);
      if (u.hostname === 'vi.wiktionary.org') return jsonRes(200, { parse: { title: 'hard', text: VI_HARD } });
      throw new TypeError('en offline');
    });

    const partial = (await lookupWord('hard', { lang: 'vi', fetch: partialFetch, cache })) as WordInfo;
    expect(partial.sourceLang).toBe('vi');
    expect(partial.entries[0]!.partOfSpeech).toBe('Tính từ');
    expect(cache.put).not.toHaveBeenCalled();

    await expect(
      lookupWord('hard', { lang: 'vi', fetch: vi.fn(async () => jsonRes(500, {})), cache }),
    ).rejects.toThrow();
    expect(cache.map.size).toBe(0);
  });

  describe('speed', () => {
    const flush = () => new Promise((r) => setTimeout(r, 0));
    /** The router, except that answers from `host` wait until `open()` is called. */
    function gatedRouter(cfg: RouteConfig, host: 'vi.wiktionary.org' | 'en.wiktionary.org') {
      const route = createRouter(cfg);
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const fetch = vi.fn(async (url: string) => {
        if (new URL(url).hostname === host) await gate;
        return route(url);
      });
      const asked = (part: string) => fetch.mock.calls.some(([u]) => decodeURIComponent(String(u)).includes(part));
      return { fetch, open, asked };
    }
    const HARD_CFG: RouteConfig = {
      vi: { hard: VI_HARD },
      enToc: { hard: EN_TOC_WITH_PRON },
      enPron: { 'hard#2': EN_HARD_PRON },
    };

    it('asks en.wiktionary.org for the pronunciation while the vi page is still loading', async () => {
      const { fetch, open, asked } = gatedRouter(HARD_CFG, 'vi.wiktionary.org');
      const done = lookupWord('hard', { lang: 'vi', fetch, cache: memoryCache() });
      await flush();
      expect(asked('en.wiktionary.org/w/api.php?action=parse&page=hard&prop=tocdata')).toBe(true);

      open();
      expect(((await done) as WordInfo).audio.uk).toContain('En-uk-hard.ogg.mp3');
    });

    it('hands over the vi meaning before the en pronunciation arrives, and caches only the full entry', async () => {
      const { fetch, open } = gatedRouter(HARD_CFG, 'en.wiktionary.org');
      const cache = memoryCache();
      const onPartial = vi.fn();
      let finished = false;
      const done = lookupWord('hard', { lang: 'vi', fetch, cache }, onPartial).then((r) => ((finished = true), r));
      await flush();
      expect(finished).toBe(false);
      expect(onPartial).toHaveBeenCalledTimes(1);
      const partial = onPartial.mock.calls[0]![0] as WordInfo;
      expect(partial.entries[0]!.senses[0]!.text).toBe('Cứng, rắn.');
      expect(partial.ipa).toEqual([{ label: null, text: '/ˈhɑːrd/' }]);
      expect(partial.audio).toEqual({ us: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3' });

      open();
      const full = (await done) as WordInfo;
      expect(full.audio.uk).toContain('En-uk-hard.ogg.mp3');
      expect(cache.map.get('vi:hard')).toEqual(full);
    });

    it('hands over en definitions before the en pronunciation arrives in an English UI', async () => {
      const route = createRouter({ enDef: { podcast: EN_PODCAST_DEFS }, enToc: { podcast: EN_TOC_WITH_PRON }, enPron: { 'podcast#2': EN_HARD_PRON } });
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const fetch = vi.fn(async (url: string) => {
        if (new URL(url).pathname === '/w/api.php') await gate;
        return route(url);
      });
      const onPartial = vi.fn();
      const done = lookupWord('podcast', { lang: 'en', fetch, cache: memoryCache() }, onPartial);
      await flush();
      expect(onPartial).toHaveBeenCalledTimes(1);
      expect((onPartial.mock.calls[0]![0] as WordInfo).entries[0]!.senses[0]!.text).toBe('An audio program delivered over the Internet.');

      open();
      expect(((await done) as WordInfo).audio.uk).toContain('En-uk-hard.ogg.mp3');
    });

    it('hands over an inflected word before its base form arrives', async () => {
      const route = createRouter({ vi: { walked: VI_WALKED, walk: VI_WALK } });
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const fetch = vi.fn(async (url: string) => {
        if (new URL(url).searchParams.get('page') === 'walk') await gate;
        return route(url);
      });
      const onPartial = vi.fn();
      const done = lookupWord('walked', { lang: 'vi', fetch, cache: memoryCache() }, onPartial);
      await flush();
      const latest = onPartial.mock.lastCall?.[0] as WordInfo | undefined;
      expect(latest?.entries[0]!.partOfSpeech).toBe('Động từ');
      expect(latest?.base).toBeUndefined();

      open();
      expect(((await done) as WordInfo).base?.word).toBe('walk');
    });

    it('asks for no pronunciation of a guessed base form that has no English entry', async () => {
      const fetch = createRouter({});
      expect(await lookupWord('walked', { lang: 'en', fetch, cache: memoryCache() })).toBe('not-found');
      const tocPages = fetch.mock.calls
        .map(([u]) => new URL(String(u)))
        .filter((u) => u.searchParams.get('prop') === 'tocdata')
        .map((u) => u.searchParams.get('page'));
      expect(tocPages).toEqual(['walked']);
    });

    it('hands over nothing for a word served from the cache', async () => {
      const cache = memoryCache();
      const fetch = createRouter(HARD_CFG);
      await lookupWord('hard', { lang: 'vi', fetch, cache });
      const onPartial = vi.fn();
      await lookupWord('hard', { lang: 'vi', fetch, cache }, onPartial);
      expect(onPartial).not.toHaveBeenCalled();
    });
  });

  it('returns not-found without fetching when token has no letters, and caches not-found when nothing matches', async () => {
    const cache = memoryCache();
    const fetch = createRouter({});
    expect(await lookupWord('42', { lang: 'vi', fetch, cache })).toBe('not-found');
    expect(fetch).not.toHaveBeenCalled();

    expect(await lookupWord('zzzz', { lang: 'vi', fetch, cache })).toBe('not-found');
    expect(cache.map.get('vi:zzzz')).toBe('not-found');
  });
});
