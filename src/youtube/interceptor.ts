import type { CapturedTimedtext } from './bridge-protocol';

const BASE = 'https://www.youtube.com/';

/** A caption request of the player itself: /api/timedtext, and not a machine translation (tlang). */
export function isTimedtextUrl(url: string): boolean {
  try {
    const u = new URL(url, BASE);
    return u.pathname === '/api/timedtext' && !u.searchParams.has('tlang');
  } catch {
    return false;
  }
}

function absolute(url: string, win: Window): string {
  try {
    return new URL(url, win.location?.href || BASE).href;
  } catch {
    return url;
  }
}

function requestUrl(input: unknown): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  if (input && typeof (input as Request).url === 'string') return (input as Request).url;
  return '';
}

/**
 * Passively records timedtext responses. Never changes a request or response, never throws into the page
 * (spec 5.2, mandatory requirements). XHR is the player's path; fetch is covered in case that changes.
 * Returns an uninstaller.
 */
export function installTimedtextInterceptor(
  win: Window & typeof globalThis,
  onCapture: (c: CapturedTimedtext) => void,
): () => void {
  const safeCapture = (c: CapturedTimedtext) => {
    try {
      onCapture(c);
    } catch {
      // never surface into the page
    }
  };

  const proto = win.XMLHttpRequest.prototype;
  const origOpen = proto.open;
  const origSend = proto.send;
  const urls = new WeakMap<XMLHttpRequest, string>();

  proto.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    try {
      const url = String(args[1] ?? '');
      if (isTimedtextUrl(url)) urls.set(this, absolute(url, win));
      else urls.delete(this);
    } catch {
      // ignore
    }
    return (origOpen as (...a: unknown[]) => void).apply(this, args);
  } as typeof proto.open;

  proto.send = function (this: XMLHttpRequest, ...args: unknown[]) {
    try {
      const url = urls.get(this);
      if (url) {
        const xhr = this;
        xhr.addEventListener('load', () => {
          try {
            if (xhr.responseType === '' || xhr.responseType === 'text') safeCapture({ url, body: xhr.responseText });
          } catch {
            // ignore
          }
        });
      }
    } catch {
      // ignore
    }
    return (origSend as (...a: unknown[]) => void).apply(this, args);
  } as typeof proto.send;

  const origFetch = win.fetch;
  const wrappedFetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const promise = origFetch.call(this ?? win, input, init);
    try {
      const url = requestUrl(input);
      if (isTimedtextUrl(url)) {
        const abs = absolute(url, win);
        promise
          .then((res) => res.clone().text())
          .then((body) => safeCapture({ url: abs, body }))
          .catch(() => {});
      }
    } catch {
      // ignore
    }
    return promise;
  } as typeof fetch;
  win.fetch = wrappedFetch;

  return () => {
    if (proto.open !== origOpen) proto.open = origOpen;
    if (proto.send !== origSend) proto.send = origSend;
    if (win.fetch === wrappedFetch) win.fetch = origFetch;
  };
}
