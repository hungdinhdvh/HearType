import type { getCachedCaptions, putCachedCaptions } from '../storage/caption-cache';
import type { MainBridge } from '../youtube/bridge-client';
import type { CapturedTimedtext } from '../youtube/bridge-protocol';
import type { CaptionTrack, Json3, TrackRef } from './types';

export class CaptionFetchError extends Error {
  override name = 'CaptionFetchError';
}

/** How long to wait for the player's own caption request after asking it to load the track. */
export const CAPTION_WAIT_MS = 8000;

export interface CaptionSourceDeps {
  bridge: MainBridge;
  fetch: typeof fetch;
  cache: { get: typeof getCachedCaptions; put: typeof putCachedCaptions };
  waitMs?: number;
  /** Resolves when no ad is playing: during an ad the player's tracklist lacks auto captions (spike finding 3). */
  waitForAdEnd?(signal?: AbortSignal): Promise<void>;
}

export function matchesTrack(url: string, videoId: string, track: TrackRef): boolean {
  try {
    const q = new URL(url, 'https://www.youtube.com/').searchParams;
    return (
      q.get('v') === videoId &&
      q.get('lang') === track.languageCode &&
      (q.get('kind') === 'asr') === (track.kind === 'asr') &&
      !q.has('tlang')
    );
  } catch {
    return false;
  }
}

/** Same request with fmt=json3. Works because fmt is not covered by the URL signature (spike finding 2). */
export function toJson3Url(url: string): string {
  const u = new URL(url, 'https://www.youtube.com/');
  u.searchParams.set('fmt', 'json3');
  return u.href;
}

export function parseJson3Body(body: string): Json3 | null {
  try {
    const data: unknown = JSON.parse(body);
    if (typeof data === 'object' && data !== null && Array.isArray((data as Json3).events)) return data as Json3;
  } catch {
    // not JSON
  }
  return null;
}

const abortError = () => new DOMException('Caption loading aborted', 'AbortError');

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

/** Resolves with the first matching capture, or null after `ms`; rejects on abort. */
function waitForCapture(
  bridge: MainBridge,
  accept: (c: CapturedTimedtext) => boolean,
  start: () => Promise<boolean>,
  ms: number,
  signal?: AbortSignal,
): Promise<CapturedTimedtext | null> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      signal?.removeEventListener('abort', onAbort);
      fn();
    };
    const onAbort = () => finish(() => reject(abortError()));
    const unsubscribe = bridge.onTimedtext((c) => {
      if (accept(c)) finish(() => resolve(c));
    });
    const timer = setTimeout(() => finish(() => resolve(null)), ms);
    signal?.addEventListener('abort', onAbort);
    start().then(
      (ok) => {
        if (!ok) finish(() => resolve(null));
      },
      () => finish(() => resolve(null)),
    );
  });
}

async function bodyToJson3(capture: CapturedTimedtext, deps: CaptionSourceDeps, signal?: AbortSignal): Promise<Json3 | null> {
  const direct = parseJson3Body(capture.body);
  if (direct) return direct;
  try {
    const res = await deps.fetch(toJson3Url(capture.url), { credentials: 'include', signal });
    return parseJson3Body(await res.text());
  } catch {
    if (signal?.aborted) throw abortError();
    return null;
  }
}

/**
 * Captions for a track, in order: cache → a capture already buffered by the MAIN script → ask the player to
 * load the track and wait for its request → re-fetch the captured URL as json3. Never calls `baseUrl`
 * (spec 5.2: it always returns empty). Caches on success; on abort rejects with AbortError and caches nothing.
 */
export async function loadCaptions(
  videoId: string,
  track: CaptionTrack,
  deps: CaptionSourceDeps,
  signal?: AbortSignal,
): Promise<Json3> {
  throwIfAborted(signal);
  const cached = await deps.cache.get(videoId, track.vssId);
  throwIfAborted(signal);
  if (cached) return cached;

  const accept = (c: CapturedTimedtext) => matchesTrack(c.url, videoId, track);
  const buffered = (await deps.bridge.getCaptured()).filter(accept);
  throwIfAborted(signal);

  let capture: CapturedTimedtext | null = buffered[buffered.length - 1] ?? null;
  if (!capture) {
    await deps.waitForAdEnd?.(signal);
    throwIfAborted(signal);
    capture = await waitForCapture(
      deps.bridge,
      accept,
      () => deps.bridge.enableCaptions(track),
      deps.waitMs ?? CAPTION_WAIT_MS,
      signal,
    );
  }
  if (!capture) throw new CaptionFetchError(`No caption request captured for ${videoId} ${track.vssId}`);

  const json3 = await bodyToJson3(capture, deps, signal);
  throwIfAborted(signal);
  if (!json3) throw new CaptionFetchError(`Caption response for ${videoId} ${track.vssId} was not usable`);

  await deps.cache.put(videoId, track.vssId, json3);
  return json3;
}
