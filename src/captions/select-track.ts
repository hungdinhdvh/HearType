import type { CaptionTrack } from './types';

/** A caption track as it appears in `captions.playerCaptionsTracklistRenderer.captionTracks[]`. */
export interface RawCaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  vssId: string;
  name?: { simpleText?: string; runs?: { text: string }[] };
}

export type TrackWarning = 'notEnglishAudio';

export function toCaptionTrack(raw: RawCaptionTrack): CaptionTrack {
  return {
    baseUrl: raw.baseUrl,
    languageCode: raw.languageCode,
    kind: raw.kind === 'asr' ? 'asr' : 'manual',
    vssId: raw.vssId,
    name: raw.name?.simpleText ?? raw.name?.runs?.map((r) => r.text).join('') ?? '',
  };
}

const isEnglish = (code: string) => code === 'en' || code.toLowerCase().startsWith('en-');
const isTranslated = (t: CaptionTrack) => /[?&]tlang=/.test(t.baseUrl);
const ENGLISH_ORDER = ['en', 'en-US', 'en-GB'];

function englishRank(code: string): number {
  const i = ENGLISH_ORDER.indexOf(code);
  return i === -1 ? ENGLISH_ORDER.length : i;
}

/** Language of the video's original audio, if it can be told; see spec 5.2 rule 4. */
export function originalLanguage(tracks: CaptionTrack[], audioTrackIds: string[]): string | null {
  const original = audioTrackIds.find((id) => id.endsWith('.4'));
  if (original) return original.slice(0, original.lastIndexOf('.')) || null;
  const asr = tracks.filter((t) => t.kind === 'asr');
  return asr.length === 1 ? asr[0]!.languageCode : null;
}

export function selectTrack(
  tracks: CaptionTrack[],
  audioTrackIds: string[] = [],
): { track: CaptionTrack | null; warning: TrackWarning | null } {
  const english = tracks.filter((t) => isEnglish(t.languageCode) && !isTranslated(t));
  const manual = english
    .filter((t) => t.kind === 'manual')
    .sort((a, b) => englishRank(a.languageCode) - englishRank(b.languageCode));
  const track = manual[0] ?? english.find((t) => t.kind === 'asr') ?? null;

  const lang = originalLanguage(tracks, audioTrackIds);
  const warning = lang !== null && !isEnglish(lang) ? 'notEnglishAudio' : null;
  return { track, warning };
}
