import { describe, expect, it } from 'vitest';
import { createT, messages, resolveLang } from './index';

describe('messages', () => {
  it('has the same keys in English and Vietnamese', () => {
    expect(Object.keys(messages.vi).sort()).toEqual(Object.keys(messages.en).sort());
  });
  it('has no empty strings', () => {
    for (const lang of ['en', 'vi'] as const) {
      for (const [k, v] of Object.entries(messages[lang])) expect(v.trim(), `${lang}.${k}`).not.toBe('');
    }
  });
  it('uses the same {placeholders} in both languages', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of Object.keys(messages.en) as (keyof typeof messages.en)[]) {
      expect(holes(messages.vi[k]), k).toEqual(holes(messages.en[k]));
    }
  });
});

describe('createT', () => {
  it('fills in parameters', () => {
    expect(createT('vi')('progressSummary', { done: 2, total: 14, percent: 14 })).toBe('2 / 14 câu · 14%');
    expect(createT('en')('resumeQuestion', { n: 3 })).toBe('Continue from sentence 3?');
  });
  it('leaves unknown placeholders visible', () => {
    expect(createT('en')('accuracy')).toBe('{n}% accurate');
  });
});

describe('resolveLang', () => {
  it.each([
    ['auto', 'vi-VN', 'vi'],
    ['auto', 'vi', 'vi'],
    ['auto', 'fr', 'en'],
    ['auto', '', 'en'],
    ['en', 'vi', 'en'],
    ['vi', 'en-US', 'vi'],
  ] as const)('(%s, %s) → %s', (setting, nav, out) => {
    expect(resolveLang(setting, nav)).toBe(out);
  });
});
