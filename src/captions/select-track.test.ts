import { describe, expect, it } from 'vitest';
import { originalLanguage, selectTrack, toCaptionTrack } from './select-track';
import type { CaptionTrack, TrackKind } from './types';

function t(languageCode: string, kind: TrackKind = 'manual', extra = ''): CaptionTrack {
  return {
    languageCode,
    kind,
    vssId: `${kind === 'asr' ? 'a' : ''}.${languageCode}`,
    baseUrl: `https://www.youtube.com/api/timedtext?v=x&lang=${languageCode}${kind === 'asr' ? '&kind=asr' : ''}${extra}`,
    name: languageCode,
  };
}

describe('selectTrack', () => {
  it('prefers a human-made plain en track', () => {
    expect(selectTrack([t('en', 'asr'), t('en-GB'), t('en')]).track).toEqual(t('en'));
  });
  it('prefers en-US over en-GB', () => {
    expect(selectTrack([t('en-GB'), t('en-US')]).track?.languageCode).toBe('en-US');
  });
  it('accepts any other English variant', () => {
    expect(selectTrack([t('en-AU')]).track?.languageCode).toBe('en-AU');
  });
  it('falls back to English auto captions without a warning', () => {
    expect(selectTrack([t('en', 'asr')])).toEqual({ track: t('en', 'asr'), warning: null });
  });
  it('warns when the single auto-caption track is not English', () => {
    expect(selectTrack([t('ko', 'asr'), t('en')])).toEqual({ track: t('en'), warning: 'notEnglishAudio' });
  });
  it('does not warn for an English video with auto-dubbed audio tracks', () => {
    const tracks = [t('ar', 'asr'), t('en', 'asr'), t('fr', 'asr')];
    expect(selectTrack(tracks, ['ar.10', 'en-US.4', 'fr-FR.10'])).toEqual({ track: t('en', 'asr'), warning: null });
  });
  it('does not warn when several auto-caption tracks leave the language unknown', () => {
    expect(selectTrack([t('ar', 'asr'), t('en', 'asr'), t('fr', 'asr')]).warning).toBeNull();
  });
  it('warns when the original audio track is not English', () => {
    expect(selectTrack([t('en')], ['ko.4']).warning).toBe('notEnglishAudio');
  });
  it('returns no track when there is no English', () => {
    expect(selectTrack([t('fr')]).track).toBeNull();
    expect(selectTrack([]).track).toBeNull();
  });
  it('never picks a machine-translated track', () => {
    expect(selectTrack([t('en', 'manual', '&tlang=en'), t('en-GB')]).track?.languageCode).toBe('en-GB');
    expect(selectTrack([t('en', 'manual', '&tlang=en')]).track).toBeNull();
  });
});

describe('originalLanguage', () => {
  it('reads the original audio track id', () => {
    expect(originalLanguage([], ['de-DE.10', 'en-US.4'])).toBe('en-US');
  });
  it('falls back to the single auto-caption track', () => {
    expect(originalLanguage([t('ja', 'asr'), t('en')], [])).toBe('ja');
  });
  it('is unknown otherwise', () => {
    expect(originalLanguage([t('en')], [])).toBeNull();
    expect(originalLanguage([t('en', 'asr'), t('ja', 'asr')], ['en.10'])).toBeNull();
  });
});

describe('toCaptionTrack', () => {
  const raw = { baseUrl: 'u', languageCode: 'en', vssId: '.en' };
  it('maps kind', () => {
    expect(toCaptionTrack({ ...raw, kind: 'asr' }).kind).toBe('asr');
    expect(toCaptionTrack(raw).kind).toBe('manual');
    expect(toCaptionTrack({ ...raw, kind: 'standard' }).kind).toBe('manual');
  });
  it('reads the name from simpleText or runs', () => {
    expect(toCaptionTrack({ ...raw, name: { simpleText: 'English' } }).name).toBe('English');
    expect(toCaptionTrack({ ...raw, name: { runs: [{ text: 'English ' }, { text: '(auto)' }] } }).name).toBe(
      'English (auto)',
    );
    expect(toCaptionTrack(raw).name).toBe('');
  });
});
