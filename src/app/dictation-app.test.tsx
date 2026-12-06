import { fireEvent, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentScriptContext } from 'wxt/utils/content-script-context';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { AD_POLL_MS, type PlayerPort } from '../player/video-port';
import { loadProgress, saveProgress } from '../storage/progress';
import { getSettings, updateSettings } from '../storage/settings';
import { fakeLookupService } from '../ui/test-utils';
import type { MainBridge } from '../youtube/bridge-client';
import type { CapturedTimedtext, PlayerInfo } from '../youtube/bridge-protocol';
import { DictationApp } from './dictation-app';

const VIDEO = 'https://www.youtube.com/watch?v=vid';
const TT = 'https://www.youtube.com/api/timedtext?v=vid&lang=en&fmt=json3';
const JSON3 = {
  events: [
    { tStartMs: 1000, dDurationMs: 2000, segs: [{ utf8: 'One two three.' }] },
    { tStartMs: 4000, dDurationMs: 2000, segs: [{ utf8: 'Four five six.' }] },
    { tStartMs: 7000, dDurationMs: 2000, segs: [{ utf8: 'Seven eight nine.' }] },
  ],
};
const INFO: PlayerInfo = {
  videoId: 'vid',
  title: 'A talk',
  captionTracks: [{ baseUrl: 'u', languageCode: 'en', vssId: '.en', name: { simpleText: 'English' } }],
  audioTrackIds: [],
};

function fakeBridge(info: PlayerInfo | null = INFO, captured: CapturedTimedtext[] = [{ url: TT, body: JSON.stringify(JSON3) }]) {
  return {
    getPlayerInfo: vi.fn(async () => info),
    getCaptured: vi.fn(async () => captured),
    enableCaptions: vi.fn(async () => false),
    restoreCaptions: vi.fn(async () => {}),
    setRate: vi.fn(async () => {}),
    onTimedtext: vi.fn(() => () => {}),
    dispose: vi.fn(),
  } satisfies MainBridge;
}

function fakePort() {
  return {
    currentTimeMs: () => 0,
    playbackRate: (): number => 1,
    isPaused: (): boolean => true,
    seekMs: vi.fn<(ms: number) => void>(),
    setPlaybackRate: vi.fn<(rate: number) => void>(),
    play: vi.fn<() => void>(),
    pause: vi.fn<() => void>(),
    isAdShowing: (): boolean => false,
    onFrame: (_cb: () => void) => () => {},
  } satisfies PlayerPort;
}

const PAGE = `
  <ytd-watch-flexy is-two-columns_>
    <div id="movie_player"></div>
    <div id="below"><ytd-watch-metadata><div id="top-row">
      <div id="owner"></div>
      <div id="actions"><ytd-menu-renderer>
        <div id="top-level-buttons-computed"><segmented-like-dislike-button-view-model></segmented-like-dislike-button-view-model></div>
        <yt-button-shape id="more"></yt-button-shape>
      </ytd-menu-renderer></div>
    </div></ytd-watch-metadata></div>
    <div id="secondary"><div id="secondary-inner"></div></div>
  </ytd-watch-flexy>`;

const panelHost = () => document.querySelector('dictation-practice-panel');
const panelRoot = () => panelHost()?.shadowRoot ?? null;
const panelText = () => panelRoot()?.textContent ?? '';
const navValue = () => panelRoot()?.querySelector<HTMLInputElement>('.dp-nav-input')?.value ?? '';

let ctx: ContentScriptContext;
let app: DictationApp;

beforeEach(() => {
  fakeBrowser.reset();
  document.body.innerHTML = PAGE;
  ctx = new ContentScriptContext('youtube');
});
afterEach(async () => {
  vi.restoreAllMocks();
  await app?.stop();
  ctx.abort();
});

async function startApp(bridge = fakeBridge(), port = fakePort()) {
  app = new DictationApp({ ctx, bridge, port, now: () => 1234 });
  await app.onNavigate(VIDEO);
  await app.start({ autostart: false });
  return { bridge, port };
}

describe('DictationApp', () => {
  it("mounts the start button first in YouTube's action buttons, before Like and the ⋯ menu (C11)", async () => {
    app = new DictationApp({ ctx, bridge: fakeBridge(), port: fakePort(), now: () => 0 });
    await app.mountStartButton();
    await waitFor(() =>
      expect(document.querySelector('#top-level-buttons-computed > :first-child')?.tagName).toBe('DICTATION-PRACTICE-START'),
    );
    expect(document.querySelectorAll('dictation-practice-start')).toHaveLength(1);
  });

  it('puts the start button back when YouTube re-renders its button row without replacing it (review #2)', async () => {
    app = new DictationApp({ ctx, bridge: fakeBridge(), port: fakePort(), now: () => 0 });
    await app.mountStartButton();
    const host = await waitFor(() => {
      const h = document.querySelector('dictation-practice-start');
      expect(h).not.toBeNull();
      return h!;
    });
    host.remove();
    await waitFor(() =>
      expect(document.querySelector('#top-level-buttons-computed > :first-child')?.tagName).toBe('DICTATION-PRACTICE-START'),
    );
    expect(document.querySelectorAll('dictation-practice-start')).toHaveLength(1);
    expect(document.querySelector('dictation-practice-start')!.shadowRoot!.querySelector('.dp-start')).not.toBeNull();
  });

  it('mounts one start button when two navigation events overlap', async () => {
    app = new DictationApp({ ctx, bridge: fakeBridge(), port: fakePort(), now: () => 0 });
    await Promise.all([app.mountStartButton(), app.mountStartButton()]);
    await waitFor(() => expect(document.querySelectorAll('dictation-practice-start')).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(document.querySelectorAll('dictation-practice-start')).toHaveLength(1);
  });

  it('waits for the watch page before choosing the layout (fresh tab from the popup)', async () => {
    document.body.innerHTML = '';
    app = new DictationApp({ ctx, bridge: fakeBridge(), port: fakePort(), now: () => 0 });
    await app.onNavigate(VIDEO);
    const starting = app.start({ autostart: true });
    await new Promise((r) => setTimeout(r, 20));
    document.body.innerHTML = PAGE;
    await starting;
    expect(document.querySelector('#secondary > dictation-practice-panel')).not.toBeNull();
    expect(document.querySelectorAll('dictation-practice-panel')).toHaveLength(1);
  });

  it('mounts a single panel when the layout changes while the panel is still mounting', async () => {
    document.body.innerHTML = `
      <ytd-watch-flexy>
        <div id="movie_player"></div>
        <div id="secondary"><div id="secondary-inner"></div></div>
      </ytd-watch-flexy>`;
    app = new DictationApp({ ctx, bridge: fakeBridge(), port: fakePort(), now: () => 0 });
    await app.onNavigate(VIDEO);
    const starting = app.start({ autostart: false });
    await waitFor(() => expect(document.documentElement.getAttribute('data-dp-layout')).toBe('below'));
    const flexy = document.querySelector('ytd-watch-flexy')!;
    flexy.setAttribute('is-two-columns_', '');
    await waitFor(() => expect(document.documentElement.getAttribute('data-dp-layout')).toBe('side'));
    flexy.insertAdjacentHTML('beforeend', '<div id="below"></div>');
    await starting;
    await new Promise((r) => setTimeout(r, 50));
    expect(document.querySelectorAll('dictation-practice-panel')).toHaveLength(1);
    expect(document.querySelector('#secondary > dictation-practice-panel')).not.toBeNull();
  });

  it('opens the panel in the right column, paused at the first sentence', async () => {
    const { port, bridge } = await startApp();
    expect(document.querySelector('#secondary > dictation-practice-panel')).not.toBeNull();
    expect(navValue()).toBe('1');
    expect(panelText()).toContain('/ 3');
    expect(document.documentElement.hasAttribute('data-dp-active')).toBe(true);
    expect(port.seekMs).toHaveBeenCalledWith(900);
    expect(port.pause).toHaveBeenCalled();
    expect(port.play).not.toHaveBeenCalled();
    expect(bridge.setRate).toHaveBeenCalledWith(1);
  });

  it('navigates to the next sentence with → and plays it', async () => {
    const { port } = await startApp();
    port.seekMs.mockClear();
    port.play.mockClear();
    const nextBtn = [...panelRoot()!.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Next sentence')!;
    fireEvent.click(nextBtn);
    expect(navValue()).toBe('2');
    expect(port.seekMs).toHaveBeenCalledWith(3900);
    expect(port.play).toHaveBeenCalledTimes(1);
  });

  it('plays back-to-back captions without the lead-in or tail reaching into the neighbouring sentences', async () => {
    const backToBack = {
      events: [
        { tStartMs: 1000, dDurationMs: 3000, segs: [{ utf8: 'One two three.' }] },
        { tStartMs: 4000, dDurationMs: 3000, segs: [{ utf8: 'Four five six.' }] },
        { tStartMs: 7000, dDurationMs: 3000, segs: [{ utf8: 'Seven eight nine.' }] },
      ],
    };
    const { port } = await startApp(fakeBridge(INFO, [{ url: TT, body: JSON.stringify(backToBack) }]));
    port.seekMs.mockClear();
    const nextBtn = [...panelRoot()!.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Next sentence')!;
    fireEvent.click(nextBtn);
    expect(port.seekMs).toHaveBeenCalledWith(4000);
  });

  it('jumps directly to a typed sentence number on Enter through the global hotkey guard', async () => {
    const { port } = await startApp();
    port.seekMs.mockClear();
    port.play.mockClear();
    const jump = panelRoot()!.querySelector<HTMLInputElement>('.dp-nav-input')!;
    fireEvent.input(jump, { target: { value: '3' } });
    jump.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, composed: true, cancelable: true }));
    expect(navValue()).toBe('3');
    expect(port.seekMs).toHaveBeenCalledWith(6900);
    expect(port.play).toHaveBeenCalledTimes(1);
  });

  it('plays, pauses and seeks through the sentence play bar', async () => {
    let paused = true;
    let t = 900;
    const port = {
      ...fakePort(),
      currentTimeMs: () => t,
      isPaused: () => paused,
      seekMs: vi.fn((ms: number) => {
        t = ms;
      }),
      play: vi.fn(() => {
        paused = false;
      }),
      pause: vi.fn(() => {
        paused = true;
      }),
    };
    await startApp(fakeBridge(), port);
    port.seekMs.mockClear();
    port.pause.mockClear();

    const playBtn = panelRoot()!.querySelector<HTMLButtonElement>('.dp-play')!;
    fireEvent.click(playBtn);
    expect(port.play).toHaveBeenCalledTimes(1);
    expect(port.seekMs).not.toHaveBeenCalled();

    const range = panelRoot()!.querySelector<HTMLInputElement>('input.dp-seek')!;
    fireEvent.input(range, { target: { value: '800' } });
    expect(port.seekMs).toHaveBeenCalledWith(1800);

    fireEvent.click(playBtn);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('waits for a pre-roll ad to end before cueing the first sentence (spec 5.6)', async () => {
    let ad = true;
    const frames = new Set<() => void>();
    const port = {
      ...fakePort(),
      isAdShowing: () => ad,
      onFrame: (cb: () => void) => {
        frames.add(cb);
        return () => void frames.delete(cb);
      },
    };
    await startApp(fakeBridge(), port);
    expect(navValue()).toBe('1');
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.pause).not.toHaveBeenCalled();
    ad = false;
    [...frames].forEach((cb) => cb());
    expect(port.seekMs).toHaveBeenCalledWith(900);
    expect(port.pause).toHaveBeenCalled();
  });

  it('waits for an ad to end before asking the player for captions (spike finding 3)', async () => {
    let ad = true;
    const bridge = fakeBridge(INFO, []);
    const starting = startApp(bridge, { ...fakePort(), isAdShowing: () => ad });
    await new Promise((r) => setTimeout(r, AD_POLL_MS * 2));
    expect(bridge.enableCaptions).not.toHaveBeenCalled();
    ad = false;
    await starting;
    expect(bridge.enableCaptions).toHaveBeenCalled();
  });

  it('uses the saved layout', async () => {
    await updateSettings({ layout: 'below' });
    await startApp();
    expect(document.querySelector('#below > dictation-practice-panel')).not.toBeNull();
  });

  it('saves progress after a check', async () => {
    await startApp();
    const input = panelRoot()!.querySelector('textarea')!;
    fireEvent.input(input, { target: { value: 'one two three' } });
    fireEvent.click([...panelRoot()!.querySelectorAll('button')].find((b) => b.textContent === 'Check')!);
    await waitFor(async () => expect((await loadProgress('vid'))?.sentences[1000]?.status).toBe('done'));
    const saved = await loadProgress('vid');
    expect(saved).toMatchObject({ videoId: 'vid', title: 'A talk', sentenceCount: 3, updatedAt: 1234 });
  });

  it('keeps working when saving fails (Review Focus #5)', async () => {
    await startApp();
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('QUOTA_BYTES'));
    fireEvent.input(panelRoot()!.querySelector('textarea')!, { target: { value: 'one two three' } });
    fireEvent.click([...panelRoot()!.querySelectorAll('button')].find((b) => b.textContent === 'Check')!);
    await waitFor(() => expect(panelText()).toContain("Couldn't save your progress"));
    expect(panelText()).toContain('One two three.');
  });

  it('asks to resume saved progress', async () => {
    await saveProgress({
      videoId: 'vid',
      title: 'A talk',
      track: { languageCode: 'en', kind: 'manual', vssId: '.en' },
      sentenceCount: 3,
      currentSentenceId: 4000,
      sentences: { 1000: { status: 'done', firstCheckCorrect: 3, firstCheckTotal: 3 } },
      segmentationEdits: [],
      updatedAt: 1,
    });
    await startApp();
    expect(panelText()).toContain('Continue from sentence 2?');
  });

  it('does not ask to resume when the saved position is sentence 1, and keeps the saved progress', async () => {
    await saveProgress({
      videoId: 'vid',
      title: 'A talk',
      track: { languageCode: 'en', kind: 'manual', vssId: '.en' },
      sentenceCount: 3,
      currentSentenceId: 1000,
      sentences: { 7000: { status: 'done', firstCheckCorrect: 3, firstCheckTotal: 3 } },
      segmentationEdits: [],
      updatedAt: 1,
    });
    await startApp();
    expect(panelText()).not.toContain('Continue from sentence');
    expect(panelRoot()!.querySelector('textarea')).not.toBeNull();
    expect(navValue()).toBe('1');
    expect(panelRoot()!.querySelector('[data-testid="progress-bar"]')?.textContent).toContain('Done 1/3');
  });

  it('shows a notice when the video has no English captions', async () => {
    await startApp(fakeBridge({ ...INFO, captionTracks: [{ baseUrl: 'u', languageCode: 'fr', vssId: '.fr' }] }));
    await waitFor(() => expect(panelText()).toContain('This video has no English captions'));
    expect(panelRoot()!.querySelector('textarea')).toBeNull();
  });

  it('shows a notice when captions cannot be loaded', async () => {
    await startApp(fakeBridge(INFO, []));
    await waitFor(() => expect(panelText()).toContain("Couldn't load captions"));
  }, 15000);

  it('drops a load that is still running when the video changes (Review Focus #4)', async () => {
    let release!: (v: CapturedTimedtext[]) => void;
    const bridge = fakeBridge();
    bridge.getCaptured.mockImplementation(() => new Promise((r) => (release = r)));
    app = new DictationApp({ ctx, bridge, port: fakePort(), now: () => 0 });
    await app.onNavigate(VIDEO);
    const starting = app.start({ autostart: false });
    await waitFor(() => expect(bridge.getCaptured).toHaveBeenCalled());
    await app.onNavigate('https://www.youtube.com/watch?v=other');
    release([{ url: TT, body: JSON.stringify(JSON3) }]);
    await starting;
    expect(panelHost()).toBeNull();
    expect(document.documentElement.hasAttribute('data-dp-active')).toBe(false);
  });

  it('puts CC back as soon as the captions are loaded, not only on exit (anti-goal: CC left on)', async () => {
    const { bridge } = await startApp();
    expect(bridge.restoreCaptions).toHaveBeenCalledTimes(1);
    expect(navValue()).toBe('1');
  });

  it('puts CC back when loading the captions failed', async () => {
    const { bridge } = await startApp(fakeBridge(INFO, []));
    await waitFor(() => expect(panelText()).toContain("Couldn't load captions"));
    expect(bridge.restoreCaptions).toHaveBeenCalledTimes(1);
  });

  it('restores the page and captions on stop', async () => {
    const { bridge } = await startApp();
    await app.stop();
    expect(bridge.restoreCaptions).toHaveBeenCalled();
    expect(panelHost()).toBeNull();
    expect(document.documentElement.hasAttribute('data-dp-active')).toBe(false);
  });

  it('restores the video speed it found when practice stops', async () => {
    await updateSettings({ playbackRate: 1.3 });
    const port = { ...fakePort(), playbackRate: () => 1.5 };
    const { bridge } = await startApp(fakeBridge(), port);
    expect(port.setPlaybackRate).toHaveBeenLastCalledWith(1.3);
    expect(bridge.setRate).toHaveBeenLastCalledWith(1.3);
    await app.stop();
    expect(port.setPlaybackRate).toHaveBeenLastCalledWith(1.5);
    expect(bridge.setRate).toHaveBeenLastCalledWith(1.5);
  });

  it('leaves the video speed alone when practice stops before the speed was applied (Review Focus #3)', async () => {
    const bridge = fakeBridge();
    bridge.getCaptured.mockImplementation(() => new Promise(() => {}));
    const port = fakePort();
    app = new DictationApp({ ctx, bridge, port, now: () => 0 });
    await app.onNavigate(VIDEO);
    void app.start({ autostart: false });
    await waitFor(() => expect(bridge.getCaptured).toHaveBeenCalled());
    await app.stop();
    expect(port.setPlaybackRate).not.toHaveBeenCalled();
    expect(bridge.setRate).not.toHaveBeenCalled();
  });

  it('looks up a word of a finished sentence and stops speaking on stop', async () => {
    const lookup = fakeLookupService('en');
    app = new DictationApp({ ctx, bridge: fakeBridge(), port: fakePort(), now: () => 0, lookup });
    await app.onNavigate(VIDEO);
    await app.start({ autostart: false });
    const root = panelRoot()!;
    expect(root.querySelectorAll('.dp-word-lookup')).toHaveLength(0);

    fireEvent.input(root.querySelector('textarea')!, { target: { value: 'one two three' } });
    fireEvent.click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Check')!);
    const one = [...root.querySelectorAll<HTMLButtonElement>('.dp-word-lookup')].find((b) => b.textContent === 'One')!;
    fireEvent.click(one);
    expect(root.querySelector('[data-testid=word-popup]')).not.toBeNull();
    expect(lookup.lookup).toHaveBeenCalledWith('One', expect.any(Function));
    await waitFor(() => expect(root.querySelector('[data-testid=popup-ipa]')).not.toBeNull());

    await app.stop();
    expect(lookup.speech.stop).toHaveBeenCalled();
  });

  it('builds its own lookup service when none is given', async () => {
    await startApp();
    const root = panelRoot()!;
    fireEvent.input(root.querySelector('textarea')!, { target: { value: 'one two three' } });
    fireEvent.click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Check')!);
    expect([...root.querySelectorAll('.dp-word-lookup')].map((b) => b.textContent)).toEqual(['One', 'two', 'three.']);
  });

  it('builds its own lookup service, in which a word pressed and then clicked is fetched once', async () => {
    const fetch = vi.spyOn(window, 'fetch').mockImplementation(() => new Promise<Response>(() => {}));
    await startApp();
    const root = panelRoot()!;
    fireEvent.input(root.querySelector('textarea')!, { target: { value: 'one two three' } });
    fireEvent.click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Check')!);
    const one = [...root.querySelectorAll<HTMLButtonElement>('.dp-word-lookup')].find((b) => b.textContent === 'One')!;

    fireEvent.pointerDown(one);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const asked = fetch.mock.calls.length;
    fireEvent.click(one);
    expect(root.querySelector('[data-testid=word-popup]')).not.toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(fetch).toHaveBeenCalledTimes(asked);
  });

  it('moves the panel below the video in theater mode', async () => {
    await startApp();
    document.querySelector('ytd-watch-flexy')!.setAttribute('theater', '');
    await waitFor(() => expect(document.querySelector('#below > dictation-practice-panel')).not.toBeNull());
  });

  it('drives play/pause, ±2s seek, hint, reveal, replay and speed stepping from keyboard shortcuts', async () => {
    const longJson3 = {
      events: [
        { tStartMs: 1000, dDurationMs: 5000, segs: [{ utf8: 'One two three.' }] },
        { tStartMs: 8000, dDurationMs: 2000, segs: [{ utf8: 'Four five six.' }] },
      ],
    };
    let paused = true;
    let t = 900;
    const port = {
      ...fakePort(),
      currentTimeMs: () => t,
      isPaused: () => paused,
      seekMs: vi.fn((ms: number) => {
        t = ms;
      }),
      play: vi.fn(() => {
        paused = false;
      }),
      pause: vi.fn(() => {
        paused = true;
      }),
    };
    const { bridge } = await startApp(fakeBridge(INFO, [{ url: TT, body: JSON.stringify(longJson3) }]), port);
    const textarea = panelRoot()!.querySelector('textarea')!;
    const pressAlt = (code: string, key: string) =>
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key, code, altKey: true, bubbles: true, composed: true, cancelable: true }));

    port.seekMs.mockClear();
    port.play.mockClear();
    port.pause.mockClear();

    pressAlt('KeyK', '˚');
    expect(port.play).toHaveBeenCalledTimes(1);
    pressAlt('KeyK', '˚');
    expect(port.pause).toHaveBeenCalledTimes(1);

    t = 1500;
    pressAlt('KeyL', '¬');
    expect(port.seekMs).toHaveBeenLastCalledWith(3500);
    expect(port.play).toHaveBeenCalledTimes(2);

    t = 6200;
    paused = true;
    pressAlt('KeyJ', '∆');
    expect(port.seekMs).toHaveBeenLastCalledWith(4000);
    expect(port.play).toHaveBeenCalledTimes(3);

    pressAlt('KeyR', '®');
    expect(port.seekMs).toHaveBeenLastCalledWith(900);
    expect(port.play).toHaveBeenCalledTimes(4);

    pressAlt('KeyH', '˙');
    expect(panelRoot()!.querySelector('[data-testid="result-line"]')?.textContent).toContain('O**');

    pressAlt('KeyS', 'ß');
    expect(panelRoot()!.querySelector('[data-testid="result-line"]')?.textContent).toContain('One two three.');

    port.setPlaybackRate.mockClear();
    bridge.setRate.mockClear();
    pressAlt('BracketLeft', '“');
    expect(port.setPlaybackRate).toHaveBeenLastCalledWith(0.9);
    await waitFor(async () => expect((await getSettings()).playbackRate).toBe(0.9));
    expect(bridge.setRate).toHaveBeenLastCalledWith(0.9);

    pressAlt('BracketRight', '‘');
    expect(port.setPlaybackRate).toHaveBeenLastCalledWith(1);
    await waitFor(async () => expect((await getSettings()).playbackRate).toBe(1));

    for (let i = 0; i < 20; i++) pressAlt('BracketLeft', '“');
    expect(port.setPlaybackRate).toHaveBeenLastCalledWith(0.25);
    for (let i = 0; i < 25; i++) pressAlt('BracketRight', '‘');
    expect(port.setPlaybackRate).toHaveBeenLastCalledWith(2);
  });

  it('ignores new hotkeys while the resume prompt is open', async () => {
    await saveProgress({
      videoId: 'vid',
      title: 'A talk',
      track: { languageCode: 'en', kind: 'manual', vssId: '.en' },
      sentenceCount: 3,
      currentSentenceId: 4000,
      sentences: { 1000: { status: 'done', firstCheckCorrect: 3, firstCheckTotal: 3 } },
      segmentationEdits: [],
      updatedAt: 1,
    });
    const { port, bridge } = await startApp();
    expect(panelText()).toContain('Continue from sentence 2?');
    port.play.mockClear();
    port.setPlaybackRate.mockClear();
    bridge.setRate.mockClear();

    for (const [code, key] of [
      ['KeyK', 'k'],
      ['KeyS', 's'],
      ['BracketLeft', '['],
    ] as const) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, altKey: true, bubbles: true, composed: true, cancelable: true }));
    }
    expect(port.play).not.toHaveBeenCalled();
    expect(port.setPlaybackRate).not.toHaveBeenCalled();
    expect(bridge.setRate).not.toHaveBeenCalled();
    expect(panelText()).toContain('Continue from sentence 2?');
  });
});
