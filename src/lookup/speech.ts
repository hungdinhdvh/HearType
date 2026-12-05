/** Hearing a word in a British or American voice, with the voices already on the machine (`speechSynthesis`). */
export type Accent = 'uk' | 'us';

export interface VoiceLike {
  name: string;
  lang: string;
  default?: boolean;
  /** false for online voices (Chrome's "Google …" voices on desktop): they need the network and send the word away. */
  localService?: boolean;
}

export interface SpeechPort {
  canSpeak(accent: Accent): boolean;
  /** Says the word again from the start, even when it is already speaking. */
  speak(text: string, accent: Accent): void;
  stop(): void;
}

const LANG: Record<Accent, string> = { uk: 'en-gb', us: 'en-us' };

/** macOS sound-effect voices: they sing, bubble or whisper the word. */
const NOVELTY = new Set(
  ['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Deranged', 'Good News', 'Hysterical', 'Jester', 'Organ', 'Pipe Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox'].map((n) => n.toLowerCase()),
);

/** Apple voices that sound natural, British and American. */
const NATURAL = new Set(
  ['Daniel', 'Kate', 'Oliver', 'Serena', 'Arthur', 'Martha', 'Samantha', 'Alex', 'Allison', 'Ava', 'Susan', 'Tom', 'Evan', 'Nathan', 'Zoe'].map((n) => n.toLowerCase()),
);

/** "Serena (Enhanced)" → "serena"; "Eddy (English (United Kingdom))" → "eddy". */
const baseName = (name: string) => name.replace(/\s*\(.*$/, '').trim().toLowerCase();

function rank(voice: VoiceLike): number {
  // A voice on the device beats any online one: 🔊 keeps working offline and the word stays on the machine.
  const online = voice.localService === false ? 10 : 0;
  if (/^google\b/i.test(voice.name)) return online + 0;
  if (/\bmicrosoft\b/i.test(voice.name)) return online + 1;
  if (NATURAL.has(baseName(voice.name))) return online + 2;
  return online + 3;
}

/** The most natural voice of the accent's region on the device (an online one only if there is none), or null; sound-effect voices are never picked. */
export function pickVoice<V extends VoiceLike>(voices: V[], accent: Accent): V | null {
  let best: V | null = null;
  for (const voice of voices) {
    if (voice.lang.replace('_', '-').toLowerCase() !== LANG[accent] || NOVELTY.has(baseName(voice.name))) continue;
    if (!best || rank(voice) < rank(best)) best = voice;
  }
  return best;
}

export function createSpeechPort(win: {
  speechSynthesis?: SpeechSynthesis;
  SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
}): SpeechPort {
  const synth = win.speechSynthesis;
  const Utterance = win.SpeechSynthesisUtterance;
  // Chrome fills the voice list asynchronously; asking once starts that early.
  synth?.getVoices();
  const voiceFor = (accent: Accent) => (synth ? pickVoice(synth.getVoices(), accent) : null);

  return {
    canSpeak: (accent) => voiceFor(accent) !== null,
    speak(text, accent) {
      const voice = voiceFor(accent);
      if (!synth || !Utterance || !voice) return;
      synth.cancel();
      const utterance = new Utterance(text);
      utterance.lang = voice.lang.replace('_', '-');
      utterance.voice = voice;
      synth.speak(utterance);
    },
    stop() {
      synth?.cancel();
    },
  };
}
