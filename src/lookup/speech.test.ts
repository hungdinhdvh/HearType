import { describe, expect, it, vi } from 'vitest';
import { createSpeechPort, pickVoice, type VoiceLike } from './speech';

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
  const fakeWindow = (voices: VoiceLike[]) => {
    const speechSynthesis = { getVoices: vi.fn(() => voices), cancel: vi.fn(), speak: vi.fn() };
    return { speechSynthesis, win: { speechSynthesis, SpeechSynthesisUtterance: FakeUtterance } as never };
  };

  it('cancels what is speaking, then speaks the word with the picked voice and its language', () => {
    const { speechSynthesis, win } = fakeWindow(MAC_VOICES);
    createSpeechPort(win).speak('hard', 'uk');
    expect(speechSynthesis.cancel).toHaveBeenCalledTimes(1);
    expect(speechSynthesis.speak).toHaveBeenCalledTimes(1);
    expect(speechSynthesis.cancel.mock.invocationCallOrder[0]).toBeLessThan(speechSynthesis.speak.mock.invocationCallOrder[0]!);
    const utterance = speechSynthesis.speak.mock.calls[0]![0] as unknown as FakeUtterance;
    expect(utterance).toMatchObject({ text: 'hard', lang: 'en-GB', voice: MAC_VOICES[0] });
  });

  it('can speak an accent only when it has a voice for it', () => {
    const { speechSynthesis, win } = fakeWindow([v('Daniel', 'en-GB')]);
    const port = createSpeechPort(win);
    expect(port.canSpeak('uk')).toBe(true);
    expect(port.canSpeak('us')).toBe(false);
    port.speak('hard', 'us');
    expect(speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('stops by cancelling', () => {
    const { speechSynthesis, win } = fakeWindow(MAC_VOICES);
    createSpeechPort(win).stop();
    expect(speechSynthesis.cancel).toHaveBeenCalledTimes(1);
  });

  it('does nothing without speechSynthesis', () => {
    const port = createSpeechPort({});
    expect(port.canSpeak('uk')).toBe(false);
    expect(() => {
      port.speak('hard', 'uk');
      port.stop();
    }).not.toThrow();
  });
});
