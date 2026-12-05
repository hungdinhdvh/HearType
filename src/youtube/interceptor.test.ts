import { describe, expect, it, vi } from 'vitest';
import type { CapturedTimedtext } from './bridge-protocol';
import { installTimedtextInterceptor, isTimedtextUrl } from './interceptor';

const TT = 'https://www.youtube.com/api/timedtext?v=x&lang=en&fmt=json3';

describe('isTimedtextUrl', () => {
  it.each([
    ['https://www.youtube.com/api/timedtext?v=x&lang=en', true],
    ['/api/timedtext?v=x', true],
    ['/api/timedtextx', false],
    ['https://www.youtube.com/api/timedtext?v=x&lang=en&tlang=vi', false],
    ['https://www.youtube.com/youtubei/v1/player', false],
    ['not a url ::', false],
  ])('%s → %s', (url, expected) => {
    expect(isTimedtextUrl(url)).toBe(expected);
  });
});

class FakeXHR {
  static last: FakeXHR | null = null;
  responseType = '';
  responseText = '';
  private listeners: Record<string, (() => void)[]> = {};
  open(_method: string, _url: string) {
    FakeXHR.last = this;
  }
  send() {}
  addEventListener(type: string, cb: () => void) {
    (this.listeners[type] ??= []).push(cb);
  }
  fire(type: string) {
    for (const cb of this.listeners[type] ?? []) cb();
  }
}

function fakeWindow(fetchImpl: (...a: unknown[]) => Promise<Response>) {
  class XHR extends FakeXHR {}
  return {
    fetch: vi.fn(fetchImpl),
    XMLHttpRequest: XHR,
    location: { href: 'https://www.youtube.com/watch?v=x' },
  } as unknown as Window & typeof globalThis;
}

describe('installTimedtextInterceptor — XHR', () => {
  it('captures the body of a timedtext XHR on load', () => {
    const win = fakeWindow(async () => new Response(''));
    const onCapture = vi.fn();
    installTimedtextInterceptor(win, onCapture);
    const xhr = new win.XMLHttpRequest() as unknown as FakeXHR;
    xhr.open('GET', '/api/timedtext?v=x&lang=en');
    xhr.send();
    xhr.responseText = '{"events":[]}';
    xhr.fire('load');
    expect(onCapture).toHaveBeenCalledWith({ url: 'https://www.youtube.com/api/timedtext?v=x&lang=en', body: '{"events":[]}' });
  });
  it('ignores other URLs and non-text responses', () => {
    const win = fakeWindow(async () => new Response(''));
    const onCapture = vi.fn();
    installTimedtextInterceptor(win, onCapture);
    const a = new win.XMLHttpRequest() as unknown as FakeXHR;
    a.open('GET', '/youtubei/v1/next');
    a.send();
    a.fire('load');
    const b = new win.XMLHttpRequest() as unknown as FakeXHR;
    b.open('GET', TT);
    b.responseType = 'json';
    b.send();
    b.fire('load');
    expect(onCapture).not.toHaveBeenCalled();
  });
  it('swallows errors from the capture callback', () => {
    const win = fakeWindow(async () => new Response(''));
    installTimedtextInterceptor(win, () => {
      throw new Error('boom');
    });
    const xhr = new win.XMLHttpRequest() as unknown as FakeXHR;
    xhr.open('GET', TT);
    xhr.send();
    expect(() => xhr.fire('load')).not.toThrow();
  });
  it('can be uninstalled', () => {
    const win = fakeWindow(async () => new Response(''));
    const origOpen = win.XMLHttpRequest.prototype.open;
    const origFetch = win.fetch;
    const uninstall = installTimedtextInterceptor(win, vi.fn());
    uninstall();
    expect(win.XMLHttpRequest.prototype.open).toBe(origOpen);
    expect(win.fetch).toBe(origFetch);
  });
});

describe('installTimedtextInterceptor — fetch', () => {
  it('returns the very same response and captures a copy of the body', async () => {
    const res = new Response('{"events":[1]}');
    const win = fakeWindow(async () => res);
    const captured: CapturedTimedtext[] = [];
    installTimedtextInterceptor(win, (c) => captured.push(c));
    const got = await win.fetch(TT);
    expect(got).toBe(res);
    expect(await got.text()).toBe('{"events":[1]}');
    await vi.waitFor(() => expect(captured).toEqual([{ url: TT, body: '{"events":[1]}' }]));
  });
  it('does not capture other URLs', async () => {
    const win = fakeWindow(async () => new Response('x'));
    const onCapture = vi.fn();
    installTimedtextInterceptor(win, onCapture);
    await win.fetch('https://www.youtube.com/youtubei/v1/player');
    await new Promise((r) => setTimeout(r, 10));
    expect(onCapture).not.toHaveBeenCalled();
  });
  it('still resolves when the capture callback throws', async () => {
    const res = new Response('{}');
    const win = fakeWindow(async () => res);
    installTimedtextInterceptor(win, () => {
      throw new Error('boom');
    });
    await expect(win.fetch(new Request(TT))).resolves.toBe(res);
  });
  it('passes rejections through unchanged', async () => {
    const err = new TypeError('network');
    const win = fakeWindow(async () => {
      throw err;
    });
    installTimedtextInterceptor(win, vi.fn());
    await expect(win.fetch(TT)).rejects.toBe(err);
  });
});
