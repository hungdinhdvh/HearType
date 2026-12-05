import type { RawCaptionTrack } from '../captions/select-track';
import type { TrackRef } from '../captions/types';

/** Messages between the ISOLATED content script and the MAIN-world script, via window.postMessage. */
export const BRIDGE_CHANNEL = 'dictation-practice/v1';

export interface CapturedTimedtext {
  url: string;
  body: string;
}

export interface PlayerInfo {
  videoId: string;
  title: string;
  captionTracks: RawCaptionTrack[];
  /** captions.playerCaptionsTracklistRenderer.audioTracks[].audioTrackId, e.g. "en-US.4" (original), "fr-FR.10" (dub). */
  audioTrackIds: string[];
}

export type ToMain =
  | { kind: 'hello' }
  | { kind: 'getPlayerResponse'; reqId: string }
  | { kind: 'getCaptured'; reqId: string }
  | { kind: 'enableCaptions'; reqId: string; track: TrackRef }
  | { kind: 'restoreCaptions'; reqId: string }
  | { kind: 'setRate'; reqId: string; rate: number };

export type FromMain =
  | { kind: 'reply'; reqId: string; ok: boolean; data?: unknown; error?: string }
  | { kind: 'timedtext'; capture: CapturedTimedtext };

export interface Envelope<T> {
  channel: typeof BRIDGE_CHANNEL;
  nonce: string;
  dir: 'toMain' | 'fromMain';
  msg: T;
}

export function isEnvelope(data: unknown, dir: 'toMain' | 'fromMain'): data is Envelope<unknown> {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as Partial<Envelope<unknown>>;
  return d.channel === BRIDGE_CHANNEL && d.dir === dir && typeof d.nonce === 'string' && typeof d.msg === 'object' && d.msg !== null;
}
