import { beforeEach, describe, expect, it } from 'vitest';
import { getVideoIdFromUrl, hasAutostartParam, isDarkTheme, readPageState, waitForElement } from './dom';
import { setPageMode } from './page-style';

describe('url helpers', () => {
  it('reads the video id of a watch page only', () => {
    expect(getVideoIdFromUrl('https://www.youtube.com/watch?v=abc&t=10')).toBe('abc');
    expect(getVideoIdFromUrl('https://www.youtube.com/shorts/abc')).toBeNull();
    expect(getVideoIdFromUrl('/shorts/abc')).toBeNull();
    expect(getVideoIdFromUrl('https://www.youtube.com/watch')).toBeNull();
    expect(getVideoIdFromUrl('https://www.youtube.com/')).toBeNull();
  });
  it('detects the autostart parameter', () => {
    expect(hasAutostartParam('https://www.youtube.com/watch?v=a&dictation=1')).toBe(true);
    expect(hasAutostartParam('https://www.youtube.com/watch?v=a')).toBe(false);
  });
});

describe('page state', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('dark');
  });
  it('reads theater and column mode from ytd-watch-flexy', () => {
    document.body.innerHTML = '<ytd-watch-flexy theater is-two-columns_></ytd-watch-flexy>';
    expect(readPageState(document)).toEqual({ theater: true, twoColumns: true, fullscreen: false });
    document.body.innerHTML = '<ytd-watch-flexy></ytd-watch-flexy>';
    expect(readPageState(document)).toEqual({ theater: false, twoColumns: false, fullscreen: false });
  });
  it('reads the dark theme', () => {
    expect(isDarkTheme(document)).toBe(false);
    document.documentElement.setAttribute('dark', '');
    expect(isDarkTheme(document)).toBe(true);
  });
  it('waits for an element to appear', async () => {
    const found = waitForElement(document, '#late', 1000);
    setTimeout(() => {
      const el = document.createElement('div');
      el.id = 'late';
      document.body.append(el);
    }, 10);
    expect((await found)?.id).toBe('late');
  });
  it('gives up waiting after the timeout', async () => {
    expect(await waitForElement(document, '#never', 20)).toBeNull();
  });
});

describe('setPageMode', () => {
  const style = () => document.querySelectorAll('#dictation-practice-page-style');
  const html = document.documentElement;

  it('marks the page while practising', () => {
    setPageMode(document, { active: true, layout: 'side' });
    setPageMode(document, { active: true, layout: 'below' });
    expect(html.hasAttribute('data-dp-active')).toBe(true);
    expect(html.getAttribute('data-dp-layout')).toBe('below');
    expect(style()).toHaveLength(1);
    expect(style()[0]!.textContent).toContain('.ytp-caption-window-container');
  });
  it('removes every trace when practice ends', () => {
    setPageMode(document, { active: true, layout: 'side' });
    setPageMode(document, { active: false, layout: 'side' });
    expect(html.hasAttribute('data-dp-active')).toBe(false);
    expect(html.hasAttribute('data-dp-layout')).toBe(false);
    expect(style()).toHaveLength(0);
  });
});
