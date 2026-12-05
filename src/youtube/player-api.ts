import type { RawCaptionTrack } from '../captions/select-track';
import type { TrackRef } from '../captions/types';
import type { PlayerInfo } from './bridge-protocol';

/** The subset of YouTube's #movie_player API this extension uses (verified in the 2026-12-05 spike). */
export interface YtPlayer {
  getPlayerResponse?(): any;
  loadModule?(m: string): void;
  unloadModule?(m: string): void;
  getOption?(m: string, k: string, o?: unknown): any;
  setOption?(m: string, k: string, v: unknown): void;
  setPlaybackRate?(r: number): void;
}

interface TracklistEntry {
  languageCode?: string;
  kind?: string;
  vss_id?: string;
  vssId?: string;
}

export function getPlayer(doc: Document): YtPlayer | null {
  return (doc.querySelector('#movie_player') as unknown as YtPlayer | null) ?? null;
}

export function readPlayerInfo(p: YtPlayer): PlayerInfo | null {
  try {
    const r = p.getPlayerResponse?.();
    const videoId = r?.videoDetails?.videoId;
    if (typeof videoId !== 'string' || !videoId) return null;
    const renderer = r?.captions?.playerCaptionsTracklistRenderer;
    const audio: { audioTrackId?: unknown }[] = Array.isArray(renderer?.audioTracks) ? renderer.audioTracks : [];
    return {
      videoId,
      title: typeof r.videoDetails.title === 'string' ? r.videoDetails.title : '',
      captionTracks: Array.isArray(renderer?.captionTracks) ? (renderer.captionTracks as RawCaptionTrack[]) : [],
      audioTrackIds: audio.map((a) => a.audioTrackId).filter((id): id is string => typeof id === 'string'),
    };
  } catch {
    return null;
  }
}

const ccButton = (doc: Document) => doc.querySelector<HTMLElement>('.ytp-subtitles-button');

/** CC state as the player button shows it; the player API cannot tell (spec 5.2). null when there is no button. */
export function isCcButtonOn(doc: Document): boolean | null {
  const btn = ccButton(doc);
  return btn ? btn.getAttribute('aria-pressed') === 'true' : null;
}

/** CC state before the current practice session; undefined = no session. */
let ccBefore: boolean | null | undefined;

function tracklist(p: YtPlayer): TracklistEntry[] {
  try {
    const list = p.getOption?.('captions', 'tracklist', { includeAsr: true });
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function findEntry(list: TracklistEntry[], track: TrackRef): TracklistEntry | undefined {
  const isAsr = (e: TracklistEntry) => e.kind === 'asr';
  return (
    list.find((e) => (e.vss_id ?? e.vssId) === track.vssId) ??
    list.find((e) => e.languageCode === track.languageCode && isAsr(e) === (track.kind === 'asr'))
  );
}

/**
 * Makes the player (re)request the given track: unload → load → setOption. Unloading first is required,
 * because setOption with an already-loaded track sends no request (spike finding 4).
 */
export function enableCaptionTrack(p: YtPlayer, doc: Document, track: TrackRef): boolean {
  if (ccBefore === undefined) ccBefore = isCcButtonOn(doc);
  try {
    const before = tracklist(p);
    p.unloadModule?.('captions');
    p.loadModule?.('captions');
    const entry = findEntry(tracklist(p), track) ?? findEntry(before, track);
    if (!entry) return false;
    p.setOption?.('captions', 'track', entry);
    return true;
  } catch {
    return false;
  }
}

/** Puts CC back as it was before practice, using the CC button so YouTube remembers "off" (spec 5.2). */
export function restoreCaptions(_p: YtPlayer, doc: Document): void {
  const wasOn = ccBefore;
  ccBefore = undefined;
  if (wasOn === false && isCcButtonOn(doc) === true) ccButton(doc)?.click();
}
