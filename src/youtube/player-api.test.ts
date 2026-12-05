import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableCaptionTrack, isCcButtonOn, readPlayerInfo, restoreCaptions, type YtPlayer } from './player-api';

const TRACKLIST = [
  { languageCode: 'en', kind: 'asr', vss_id: 'a.en', languageName: 'English (auto-generated)' },
  { languageCode: 'en', kind: '', vss_id: '.en', languageName: 'English' },
];

function stubPlayer(calls: string[], tracklist: unknown[] = TRACKLIST): YtPlayer {
  return {
    unloadModule: (m) => void calls.push(`unload:${m}`),
    loadModule: (m) => void calls.push(`load:${m}`),
    getOption: vi.fn((_m: string, k: string, o?: unknown) => {
      calls.push(`get:${k}:${JSON.stringify(o ?? null)}`);
      return k === 'tracklist' ? tracklist : undefined;
    }),
    setOption: (_m, k, v) => void calls.push(`set:${k}:${(v as { vss_id: string }).vss_id}`),
  };
}

function ccButton(pressed: 'true' | 'false') {
  const btn = document.createElement('button');
  btn.className = 'ytp-subtitles-button';
  btn.setAttribute('aria-pressed', pressed);
  btn.addEventListener('click', () => btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'));
  document.body.append(btn);
  return btn;
}

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  restoreCaptions(stubPlayer([]), document);
});

describe('isCcButtonOn', () => {
  it('reads aria-pressed of the CC button', () => {
    expect(isCcButtonOn(document)).toBeNull();
    const btn = ccButton('true');
    expect(isCcButtonOn(document)).toBe(true);
    btn.setAttribute('aria-pressed', 'false');
    expect(isCcButtonOn(document)).toBe(false);
  });
});

describe('enableCaptionTrack', () => {
  it('reloads the captions module and selects the matching track', () => {
    ccButton('false');
    const calls: string[] = [];
    expect(enableCaptionTrack(stubPlayer(calls), document, { languageCode: 'en', kind: 'asr', vssId: 'a.en' })).toBe(true);
    const order = calls.filter((c) => !c.startsWith('get:'));
    expect(order).toEqual(['unload:captions', 'load:captions', 'set:track:a.en']);
    expect(calls).toContain('get:tracklist:{"includeAsr":true}');
  });
  it('matches a manual track by language and kind when vssId differs', () => {
    const calls: string[] = [];
    enableCaptionTrack(stubPlayer(calls), document, { languageCode: 'en', kind: 'manual', vssId: '.en.xyz' });
    expect(calls).toContain('set:track:.en');
  });
  it('returns false when no track matches', () => {
    const calls: string[] = [];
    expect(enableCaptionTrack(stubPlayer(calls), document, { languageCode: 'de', kind: 'manual', vssId: '.de' })).toBe(false);
    expect(calls.some((c) => c.startsWith('set:'))).toBe(false);
  });
});

describe('restoreCaptions', () => {
  it('turns CC back off with the button when it was off before', () => {
    const btn = ccButton('false');
    const click = vi.spyOn(btn, 'click');
    const p = stubPlayer([]);
    enableCaptionTrack(p, document, { languageCode: 'en', kind: 'asr', vssId: 'a.en' });
    btn.setAttribute('aria-pressed', 'true'); // the player turned CC on
    restoreCaptions(p, document);
    expect(click).toHaveBeenCalledTimes(1);
    expect(isCcButtonOn(document)).toBe(false);
  });
  it('leaves CC on when it was on before', () => {
    const btn = ccButton('true');
    const click = vi.spyOn(btn, 'click');
    const p = stubPlayer([]);
    enableCaptionTrack(p, document, { languageCode: 'en', kind: 'asr', vssId: 'a.en' });
    restoreCaptions(p, document);
    expect(click).not.toHaveBeenCalled();
  });
  it('remembers the state from the first enable of a session only', () => {
    const btn = ccButton('false');
    const click = vi.spyOn(btn, 'click');
    const p = stubPlayer([]);
    enableCaptionTrack(p, document, { languageCode: 'en', kind: 'asr', vssId: 'a.en' });
    btn.setAttribute('aria-pressed', 'true');
    enableCaptionTrack(p, document, { languageCode: 'en', kind: 'manual', vssId: '.en' });
    restoreCaptions(p, document);
    expect(click).toHaveBeenCalledTimes(1);
  });
});

describe('readPlayerInfo', () => {
  it('reads video, caption tracks and audio track ids', () => {
    const p: YtPlayer = {
      getPlayerResponse: () => ({
        videoDetails: { videoId: 'abc', title: 'Talk' },
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [{ baseUrl: 'u', languageCode: 'en', vssId: '.en' }],
            audioTracks: [{ audioTrackId: 'en-US.4' }, { audioTrackId: 'fr-FR.10' }, {}],
          },
        },
      }),
    };
    expect(readPlayerInfo(p)).toEqual({
      videoId: 'abc',
      title: 'Talk',
      captionTracks: [{ baseUrl: 'u', languageCode: 'en', vssId: '.en' }],
      audioTrackIds: ['en-US.4', 'fr-FR.10'],
    });
  });
  it('handles a video without captions or a missing response', () => {
    expect(readPlayerInfo({ getPlayerResponse: () => ({ videoDetails: { videoId: 'v', title: 't' } }) })).toEqual({
      videoId: 'v',
      title: 't',
      captionTracks: [],
      audioTrackIds: [],
    });
    expect(readPlayerInfo({ getPlayerResponse: () => null })).toBeNull();
    expect(readPlayerInfo({})).toBeNull();
  });
});
