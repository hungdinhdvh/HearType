import { describe, expect, it, vi } from 'vitest';
import type { MainBridge } from '../youtube/bridge-client';
import type { CapturedTimedtext } from '../youtube/bridge-protocol';
import { CaptionFetchError, loadCaptions, matchesTrack, parseJson3Body, toJson3Url, type CaptionSourceDeps } from './source';
import type { CaptionTrack } from './types';

const ASR: CaptionTrack = { languageCode: 'en', kind: 'asr', vssId: 'a.en', baseUrl: 'https://www.youtube.com/api/timedtext?v=vid&lang=en&kind=asr&base=1', name: '' };
const URL_ASR = 'https://www.youtube.com/api/timedtext?v=vid&lang=en&kind=asr&fmt=json3&pot=abc&cplayer=UNIPLAYER';
const JSON3 = { events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: 'hello' }] }] };
const BODY = JSON.stringify(JSON3);

function fakeBridge(captured: CapturedTimedtext[] = []) {
  const listeners = new Set<(c: CapturedTimedtext) => void>();
  const bridge = {
    getPlayerInfo: vi.fn(),
    getCaptured: vi.fn(async () => captured),
    enableCaptions: vi.fn(async () => true),
    restoreCaptions: vi.fn(async () => {}),
    setRate: vi.fn(async () => {}),
    onTimedtext: vi.fn((cb: (c: CapturedTimedtext) => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }),
    dispose: vi.fn(),
  } satisfies MainBridge;
  const emit = (c: CapturedTimedtext) => listeners.forEach((cb) => cb(c));
  return { bridge, emit, listeners };
}

function deps(over: Partial<CaptionSourceDeps> & { bridge: MainBridge }): CaptionSourceDeps & {
  cache: { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
  fetch: ReturnType<typeof vi.fn>;
} {
  return {
    fetch: vi.fn(async () => new Response('')),
    cache: { get: vi.fn(async () => null), put: vi.fn(async () => {}) },
    waitMs: 50,
    ...over,
  } as never;
}

describe('matchesTrack', () => {
  it('matches video, language and kind', () => {
    expect(matchesTrack(URL_ASR, 'vid', ASR)).toBe(true);
    expect(matchesTrack(URL_ASR, 'other', ASR)).toBe(false);
    expect(matchesTrack(URL_ASR.replace('lang=en', 'lang=fr'), 'vid', ASR)).toBe(false);
  });
  it('requires kind=asr exactly for auto captions', () => {
    expect(matchesTrack(URL_ASR.replace('&kind=asr', ''), 'vid', ASR)).toBe(false);
    expect(matchesTrack(URL_ASR, 'vid', { ...ASR, kind: 'manual' })).toBe(false);
  });
  it('rejects machine translations', () => {
    expect(matchesTrack(`${URL_ASR}&tlang=vi`, 'vid', ASR)).toBe(false);
  });
});

describe('toJson3Url', () => {
  it('sets fmt=json3 and keeps every other parameter', () => {
    const out = new URL(toJson3Url('https://www.youtube.com/api/timedtext?v=x&fmt=srv3&pot=abc'));
    expect(out.searchParams.get('fmt')).toBe('json3');
    expect(out.searchParams.get('pot')).toBe('abc');
    expect(out.searchParams.get('v')).toBe('x');
    expect(out.href).not.toContain('srv3');
  });
});

describe('parseJson3Body', () => {
  it('accepts json3 and rejects anything else', () => {
    expect(parseJson3Body(BODY)).toEqual(JSON3);
    expect(parseJson3Body('<timedtext/>')).toBeNull();
    expect(parseJson3Body('')).toBeNull();
    expect(parseJson3Body('{"foo":1}')).toBeNull();
  });
});

describe('loadCaptions', () => {
  it('waits for an ad to end before asking the player to load the track (spike finding 3)', async () => {
    const { bridge, emit } = fakeBridge();
    let adOver!: () => void;
    const waitForAdEnd = vi.fn(() => new Promise<void>((r) => (adOver = r)));
    const d = deps({ bridge, waitForAdEnd });
    const p = loadCaptions('vid', ASR, d);
    await vi.waitFor(() => expect(waitForAdEnd).toHaveBeenCalled());
    expect(bridge.enableCaptions).not.toHaveBeenCalled();
    adOver();
    await vi.waitFor(() => expect(bridge.enableCaptions).toHaveBeenCalled());
    emit({ url: URL_ASR, body: BODY });
    await expect(p).resolves.toEqual(JSON3);
  });
  it('does not wait for ads when the captions are already buffered', async () => {
    const { bridge } = fakeBridge([{ url: URL_ASR, body: BODY }]);
    const waitForAdEnd = vi.fn(() => new Promise<void>(() => {}));
    await expect(loadCaptions('vid', ASR, deps({ bridge, waitForAdEnd }))).resolves.toEqual(JSON3);
    expect(waitForAdEnd).not.toHaveBeenCalled();
  });
  it('uses the cache first', async () => {
    const { bridge } = fakeBridge();
    const d = deps({ bridge, cache: { get: vi.fn(async () => JSON3), put: vi.fn() } });
    expect(await loadCaptions('vid', ASR, d)).toEqual(JSON3);
    expect(bridge.getCaptured).not.toHaveBeenCalled();
    expect(d.cache.put).not.toHaveBeenCalled();
  });

  it('uses a matching capture from the bridge buffer and caches it', async () => {
    const { bridge } = fakeBridge([{ url: URL_ASR, body: BODY }]);
    const d = deps({ bridge });
    expect(await loadCaptions('vid', ASR, d)).toEqual(JSON3);
    expect(bridge.enableCaptions).not.toHaveBeenCalled();
    expect(d.cache.put).toHaveBeenCalledWith('vid', 'a.en', JSON3);
  });

  it('skips buffered machine translations and other videos', async () => {
    const { bridge, emit } = fakeBridge([
      { url: `${URL_ASR}&tlang=vi`, body: BODY },
      { url: URL_ASR.replace('v=vid', 'v=old'), body: BODY },
    ]);
    bridge.enableCaptions.mockImplementation(async () => {
      queueMicrotask(() => emit({ url: URL_ASR, body: BODY }));
      return true;
    });
    const d = deps({ bridge });
    expect(await loadCaptions('vid', ASR, d)).toEqual(JSON3);
    expect(bridge.enableCaptions).toHaveBeenCalledWith(ASR);
  });

  it('asks the player for the track and waits for its request', async () => {
    const { bridge, emit } = fakeBridge();
    bridge.enableCaptions.mockImplementation(async () => {
      setTimeout(() => emit({ url: URL_ASR, body: BODY }), 10);
      return true;
    });
    expect(await loadCaptions('vid', ASR, deps({ bridge }))).toEqual(JSON3);
  });

  it('re-fetches the captured URL as json3 when the body is not json3', async () => {
    const { bridge } = fakeBridge([{ url: URL_ASR.replace('fmt=json3', 'fmt=srv3'), body: '<timedtext/>' }]);
    const d = deps({ bridge, fetch: vi.fn(async () => new Response(BODY)) });
    expect(await loadCaptions('vid', ASR, d)).toEqual(JSON3);
    const [url, init] = d.fetch.mock.calls[0]!;
    expect(new URL(url as string).searchParams.get('fmt')).toBe('json3');
    expect(new URL(url as string).searchParams.get('pot')).toBe('abc');
    expect(init).toMatchObject({ credentials: 'include' });
  });

  it('fails when the capture and its re-fetch are both unusable', async () => {
    const { bridge } = fakeBridge([{ url: URL_ASR, body: '' }]);
    await expect(loadCaptions('vid', ASR, deps({ bridge }))).rejects.toBeInstanceOf(CaptionFetchError);
  });

  it('fails without ever fetching baseUrl when nothing is captured in time', async () => {
    const { bridge } = fakeBridge();
    const d = deps({ bridge });
    await expect(loadCaptions('vid', ASR, d)).rejects.toBeInstanceOf(CaptionFetchError);
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it('fails when the player has no such track', async () => {
    const { bridge } = fakeBridge();
    bridge.enableCaptions.mockResolvedValue(false);
    await expect(loadCaptions('vid', ASR, deps({ bridge, waitMs: 5000 }))).rejects.toBeInstanceOf(CaptionFetchError);
  });

  it('rejects with AbortError and caches nothing when aborted while waiting (Review Focus #4)', async () => {
    const { bridge, emit, listeners } = fakeBridge();
    const d = deps({ bridge, waitMs: 5000 });
    const ctrl = new AbortController();
    const p = loadCaptions('vid', ASR, d, ctrl.signal);
    await vi.waitFor(() => expect(bridge.enableCaptions).toHaveBeenCalled());
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    emit({ url: URL_ASR, body: BODY });
    await new Promise((r) => setTimeout(r, 10));
    expect(d.cache.put).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it('rejects immediately for an already aborted signal', async () => {
    const { bridge } = fakeBridge([{ url: URL_ASR, body: BODY }]);
    const d = deps({ bridge });
    await expect(loadCaptions('vid', ASR, d, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(d.cache.put).not.toHaveBeenCalled();
  });
});
