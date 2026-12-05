import { describe, expect, it, vi } from 'vitest';
import { createSpeechPort, pickVoice, type AudioLike, type VoiceLike } from './speech';

const v = (name: string, lang: string): VoiceLike => ({ name, lang });

/** The English voices seen in the user's Chrome on macOS (first twelve, in Chrome's order). */
const MAC_VOICES = [
  v('Daniel', 'en-GB'),
  v('Albert', 'en-US'),
  v('Bad News', 'en-US'),
  v('Bahh', 'en-US'),
  v('Bells', 'en-US'),
  v('Boing', 'en-US'),
  v('Bubbles', 'en-US'),
  v('Cellos', 'en-US'),
  v('Eddy (English (United Kingdom))', 'en-GB'),
  v('Eddy (English (United States))', 'en-US'),
  v('Flo (English (United Kingdom))', 'en-GB'),
  v('Flo (English (United States))', 'en-US'),
];

const US_MP3 = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3';
const UK_MP3 = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/En-uk-hard.ogg/En-uk-hard.ogg.mp3';

describe('pickVoice', () => {
  it('picks Daniel for UK from the Mac voices', () => {
    expect(pickVoice(MAC_VOICES, 'uk')?.name).toBe('Daniel');
  });

  it('never picks a novelty voice', () => {
    const novelty = [v('Albert', 'en-US'), v('Bad News', 'en-US'), v('Bells', 'en-US'), v('Bubbles', 'en-US'), v('Zarvox', 'en-US')];
    expect(pickVoice(novelty, 'us')).toBeNull();
    expect(pickVoice(MAC_VOICES, 'us')?.name).toBe('Eddy (English (United States))');
  });

  it('prefers a known natural voice over other ones of the region', () => {
    expect(pickVoice([...MAC_VOICES, v('Samantha', 'en-US')], 'us')?.name).toBe('Samantha');
    expect(pickVoice([v('Flo (English (United Kingdom))', 'en-GB'), v('Serena (Enhanced)', 'en-GB')], 'uk')?.name).toBe('Serena (Enhanced)');
  });

  it('ranks Google, then Microsoft, above the Apple voices', () => {
    const voices = [...MAC_VOICES, v('Microsoft Libby Online (Natural) - English (United Kingdom)', 'en-GB'), v('Google UK English Female', 'en-GB')];
    expect(pickVoice(voices, 'uk')?.name).toBe('Google UK English Female');
    expect(pickVoice(voices.slice(0, -1), 'uk')?.name).toBe('Microsoft Libby Online (Natural) - English (United Kingdom)');
  });

  it('prefers a voice on the device over an online one, so it still speaks offline (review #3)', () => {
    const online = { name: 'Google UK English Female', lang: 'en-GB', localService: false };
    expect(pickVoice([...MAC_VOICES, online], 'uk')?.name).toBe('Daniel');
    expect(pickVoice([online, v('Flo (English (United Kingdom))', 'en-GB')], 'uk')?.name).toBe('Flo (English (United Kingdom))');
    expect(pickVoice([online], 'uk')).toBe(online);
  });

  it('matches en_GB written with an underscore, in any case', () => {
    expect(pickVoice([v('Daniel', 'en_GB')], 'uk')?.name).toBe('Daniel');
    expect(pickVoice([v('Kate', 'EN-gb')], 'uk')?.name).toBe('Kate');
  });

  it('is null when the region has no voice', () => {
    expect(pickVoice([v('Daniel', 'en-GB'), v('Karen', 'en-AU')], 'us')).toBeNull();
    expect(pickVoice([], 'uk')).toBeNull();
  });
});

describe('createSpeechPort', () => {
  class FakeUtterance {
    lang = '';
    voice: unknown = null;
    constructor(public text: string) {}
  }

  class FakeAudio implements AudioLike {
    currentTime = 4;
    pause = vi.fn();
    playImpl: () => Promise<void> = () => Promise.resolve();
    play = vi.fn(() => this.playImpl());
    private errorListeners: (() => void)[] = [];
    constructor(public src?: string) {}
    addEventListener(type: 'error', cb: () => void): void {
      if (type === 'error') this.errorListeners.push(cb);
    }
    emitError(): void {
      for (const cb of this.errorListeners) cb();
    }
  }

  const fakeWindow = (voices: VoiceLike[]) => {
    const speechSynthesis = { getVoices: vi.fn(() => voices), cancel: vi.fn(), speak: vi.fn() };
    const audios: FakeAudio[] = [];
    const AudioCtor = vi.fn(function (src?: string) {
      const a = new FakeAudio(src);
      audios.push(a);
      return a;
    }) as unknown as new (src?: string) => AudioLike;
    return {
      speechSynthesis,
      audios,
      AudioCtor,
      win: { speechSynthesis, SpeechSynthesisUtterance: FakeUtterance as unknown as typeof SpeechSynthesisUtterance, Audio: AudioCtor },
    };
  };

  it('cancels what is speaking, then speaks the word with the picked voice and its language when no audioUrl is given', () => {
    const { speechSynthesis, win } = fakeWindow(MAC_VOICES);
    createSpeechPort(win as never).speak('hard', 'uk');
    expect(speechSynthesis.cancel).toHaveBeenCalledTimes(1);
    expect(speechSynthesis.speak).toHaveBeenCalledTimes(1);
    expect(speechSynthesis.cancel.mock.invocationCallOrder[0]).toBeLessThan(speechSynthesis.speak.mock.invocationCallOrder[0]!);
    const utterance = speechSynthesis.speak.mock.calls[0]![0] as unknown as FakeUtterance;
    expect(utterance).toMatchObject({ text: 'hard', lang: 'en-GB', voice: MAC_VOICES[0] });
  });

  it('plays the Wikimedia audio URL instead of speechSynthesis when provided', () => {
    const { speechSynthesis, audios, win } = fakeWindow(MAC_VOICES);
    createSpeechPort(win as never).speak('hard', 'us', US_MP3);
    expect(audios).toHaveLength(1);
    expect(audios[0]!.src).toBe(US_MP3);
    expect(audios[0]!.play).toHaveBeenCalledTimes(1);
    expect(speechSynthesis.cancel).toHaveBeenCalledTimes(1);
    expect(speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('falls back to speechSynthesis when audio.play() rejects on an active audio', async () => {
    const { speechSynthesis, audios, win } = fakeWindow(MAC_VOICES);
    const port = createSpeechPort(win as never);
    let rejectPlay!: (err: Error) => void;
    const CustomAudio = vi.fn(function (src?: string) {
      const a = new FakeAudio(src);
      a.playImpl = () =>
        new Promise<void>((_, rej) => {
          rejectPlay = rej;
        });
      audios.push(a);
      return a;
    }) as unknown as new (src?: string) => AudioLike;
    const p2 = createSpeechPort({ ...win, Audio: CustomAudio } as never);
    void port;

    p2.speak('hard', 'uk', UK_MP3);
    expect(speechSynthesis.speak).not.toHaveBeenCalled();
    rejectPlay(new Error('network error'));
    await Promise.resolve();
    expect(speechSynthesis.speak).toHaveBeenCalledTimes(1);
    expect((speechSynthesis.speak.mock.calls[0]![0] as unknown as FakeUtterance).lang).toBe('en-GB');
  });

  it('falls back to speechSynthesis when the active <audio> emits an error event', () => {
    const { speechSynthesis, audios, win } = fakeWindow(MAC_VOICES);
    const port = createSpeechPort(win as never);
    port.speak('hard', 'uk', UK_MP3);
    audios[0]!.emitError();
    expect(speechSynthesis.speak).toHaveBeenCalledTimes(1);
  });

  it('pauses active audio and resets currentTime on stop(), and does not fall back to TTS when a cancelled audio play() rejects (Review Focus #1)', async () => {
    const { speechSynthesis, audios, win } = fakeWindow(MAC_VOICES);
    let rejectFirst!: (err: Error) => void;
    let firstCreated = false;
    const CustomAudio = vi.fn(function (src?: string) {
      const a = new FakeAudio(src);
      if (!firstCreated) {
        firstCreated = true;
        a.playImpl = () =>
          new Promise<void>((_, rej) => {
            rejectFirst = rej;
          });
      }
      audios.push(a);
      return a;
    }) as unknown as new (src?: string) => AudioLike;

    const port = createSpeechPort({ ...win, Audio: CustomAudio } as never);
    port.speak('hard', 'uk', UK_MP3);
    // User immediately clicks US before UK's play() settles
    port.speak('hard', 'us', US_MP3);
    expect(audios[0]!.pause).toHaveBeenCalledTimes(1);
    expect(audios[0]!.currentTime).toBe(0);

    // Cancelled UK audio rejects with AbortError and emits error — must NOT trigger TTS!
    rejectFirst(new DOMException('Interrupted by pause', 'AbortError'));
    audios[0]!.emitError();
    await Promise.resolve();
    expect(speechSynthesis.speak).not.toHaveBeenCalled();

    port.stop();
    expect(audios[1]!.pause).toHaveBeenCalledTimes(1);
  });

  it('ignores non-Wikimedia audio URLs and falls straight back to speechSynthesis', () => {
    const { speechSynthesis, audios, win } = fakeWindow(MAC_VOICES);
    createSpeechPort(win as never).speak('hard', 'uk', 'https://evil.example/hard.mp3');
    expect(audios).toHaveLength(0);
    expect(speechSynthesis.speak).toHaveBeenCalledTimes(1);
  });

  it('can speak an accent only when it has a voice for it', () => {
    const { speechSynthesis, win } = fakeWindow([v('Daniel', 'en-GB')]);
    const port = createSpeechPort(win as never);
    expect(port.canSpeak('uk')).toBe(true);
    expect(port.canSpeak('us')).toBe(false);
    port.speak('hard', 'us');
    expect(speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('stops by cancelling', () => {
    const { speechSynthesis, win } = fakeWindow(MAC_VOICES);
    createSpeechPort(win as never).stop();
    expect(speechSynthesis.cancel).toHaveBeenCalledTimes(1);
  });

  it('does nothing without speechSynthesis or Audio', () => {
    const port = createSpeechPort({});
    expect(port.canSpeak('uk')).toBe(false);
    expect(() => {
      port.speak('hard', 'uk');
      port.stop();
    }).not.toThrow();
  });
});
