import { Window as HappyWindow } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectMainBridge, BRIDGE_TIMEOUT_MS, type MainBridge } from './bridge-client';
import { startMainBridge } from './bridge-main';
import { BRIDGE_CHANNEL } from './bridge-protocol';
import type { YtPlayer } from './player-api';

const TT = 'https://www.youtube.com/api/timedtext?v=abc&lang=en&fmt=json3';

const player: YtPlayer = {
  getPlayerResponse: () => ({
    videoDetails: { videoId: 'abc', title: 'Talk' },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: [{ baseUrl: 'u', languageCode: 'en', kind: 'asr', vssId: 'a.en' }],
        audioTracks: [{ audioTrackId: 'en-US.4' }],
      },
    },
  }),
  setPlaybackRate: vi.fn(),
};

// A real happy-dom Window: its postMessage sets event.source to itself, as a browser does.
// (vitest's global `window` is the Node global, and event.source would be a different object.)
let window: Window & typeof globalThis;
let happy: HappyWindow;
let stopMain: () => void;
let clients: MainBridge[] = [];

beforeEach(() => {
  happy = new HappyWindow({ url: 'https://www.youtube.com/watch?v=abc' });
  window = happy as unknown as Window & typeof globalThis;
  window.fetch = vi.fn(async () => new Response('{"events":[]}')) as typeof fetch;
  stopMain = startMainBridge(window, { getPlayer: () => player });
});
afterEach(async () => {
  clients.forEach((c) => c.dispose());
  clients = [];
  stopMain();
  vi.useRealTimers();
  await happy.happyDOM.close();
});

const connect = (nonce?: string) => {
  const c = connectMainBridge(window, nonce);
  clients.push(c);
  return c;
};
const post = (dir: 'toMain' | 'fromMain', nonce: string, msg: unknown) =>
  window.postMessage({ channel: BRIDGE_CHANNEL, nonce, dir, msg }, '*');

describe('main bridge', () => {
  it('returns player info, including audio track ids', async () => {
    const bridge = connect();
    expect(await bridge.getPlayerInfo()).toEqual({
      videoId: 'abc',
      title: 'Talk',
      captionTracks: [{ baseUrl: 'u', languageCode: 'en', kind: 'asr', vssId: 'a.en' }],
      audioTrackIds: ['en-US.4'],
    });
  });

  it('keeps captures made before the client connected', async () => {
    await window.fetch(TT);
    await new Promise((r) => setTimeout(r, 10));
    const bridge = connect();
    expect(await bridge.getCaptured()).toEqual([{ url: TT, body: '{"events":[]}' }]);
  });

  it('pushes new captures to the connected client', async () => {
    const bridge = connect();
    await bridge.getCaptured(); // handshake done
    const seen = vi.fn();
    bridge.onTimedtext(seen);
    await window.fetch(TT);
    await vi.waitFor(() => expect(seen).toHaveBeenCalledWith({ url: TT, body: '{"events":[]}' }));
  });

  it('forwards setRate to the player and sets video.playbackRate unless an ad is showing', async () => {
    window.document.body.innerHTML = '<div id="movie_player"><video class="html5-main-video"></video></div>';
    const video = window.document.querySelector('video')!;
    const bridge = connect();
    await bridge.setRate(0.6);
    expect(player.setPlaybackRate).toHaveBeenCalledWith(0.6);
    expect(video.playbackRate).toBeCloseTo(0.6);

    window.document.querySelector('#movie_player')!.classList.add('ad-showing');
    await bridge.setRate(1.4);
    expect(video.playbackRate).toBeCloseTo(0.6);
  });

  it('does not let a second hello take over the channel', async () => {
    const bridge = connect('good');
    await bridge.getCaptured();
    post('toMain', 'evil', { kind: 'hello' });
    const replies: unknown[] = [];
    const spy = (e: MessageEvent) => {
      if (e.data?.dir === 'fromMain' && e.data?.nonce === 'evil') replies.push(e.data);
    };
    window.addEventListener('message', spy);
    post('toMain', 'evil', { kind: 'getCaptured', reqId: 'r1' });
    await new Promise((r) => setTimeout(r, 30));
    window.removeEventListener('message', spy);
    expect(replies).toEqual([]);
    expect(await bridge.getPlayerInfo()).not.toBeNull();
  });

  it('times out requests from a client whose nonce was not accepted', async () => {
    const first = connect('first');
    await first.getCaptured();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const late = connect('late');
    const pending = late.getPlayerInfo();
    const check = expect(pending).rejects.toThrow(/timeout/i);
    await vi.advanceTimersByTimeAsync(BRIDGE_TIMEOUT_MS + 10);
    await check;
  });

  it('ignores forged timedtext events with a wrong nonce', async () => {
    const bridge = connect('mine');
    await bridge.getCaptured();
    const seen = vi.fn();
    bridge.onTimedtext(seen);
    post('fromMain', 'forged', { kind: 'timedtext', capture: { url: TT, body: 'x' } });
    await new Promise((r) => setTimeout(r, 30));
    expect(seen).not.toHaveBeenCalled();
  });
});
