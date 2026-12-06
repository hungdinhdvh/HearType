import { fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { createT } from '../i18n';
import { barPosition, formatClock, SentenceBar } from './SentenceBar';
import { FakeClock } from './test-utils';

const t = createT('en');
const RANGE = { startMs: 5000, endMs: 8000 };

function renderBar(clock = new FakeClock()) {
  const props = { range: RANGE, clock, rate: 1 as const, t, onToggle: vi.fn(), onSeek: vi.fn(), onSeekEnd: vi.fn(), onRate: vi.fn() };
  return { clock, props, ...render(<SentenceBar {...props} />) };
}

describe('barPosition', () => {
  it('measures from the sentence start', () => {
    expect(barPosition(RANGE, 6000)).toEqual({ elapsedMs: 1000, durationMs: 3000 });
  });
  it('clamps a playhead outside the sentence (Review Focus #4)', () => {
    expect(barPosition(RANGE, 0)).toEqual({ elapsedMs: 0, durationMs: 3000 });
    expect(barPosition(RANGE, 60000)).toEqual({ elapsedMs: 3000, durationMs: 3000 });
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [1400, '0:01'],
    [2600, '0:03'],
    [65000, '1:05'],
  ])('%d ms → %s', (ms, out) => expect(formatClock(ms)).toBe(out));
});

describe('SentenceBar', () => {
  it('shows the time inside the sentence and follows the video on every frame', () => {
    const { clock } = renderBar();
    clock.tick(5000 + 1200, true);
    expect(screen.getByTestId('bar-time').textContent).toBe('0:01 / 0:03');
    expect((screen.getByLabelText(t('seek')) as HTMLInputElement).value).toBe('1200');
    clock.tick(5000 + 2600);
    expect(screen.getByTestId('bar-time').textContent).toBe('0:03 / 0:03');
  });

  it('stops at the start or the end when the video is outside the sentence', () => {
    const { clock } = renderBar();
    clock.tick(90000);
    expect(screen.getByTestId('bar-time').textContent).toBe('0:03 / 0:03');
    clock.tick(100);
    expect(screen.getByTestId('bar-time').textContent).toBe('0:00 / 0:03');
  });

  it('shows ▶ when paused and ⏸ while playing, and toggles', () => {
    const { clock, props } = renderBar();
    fireEvent.click(screen.getByLabelText(t('play')));
    expect(props.onToggle).toHaveBeenCalledTimes(1);
    clock.tick(6000, true);
    fireEvent.click(screen.getByLabelText(t('pause')));
    expect(props.onToggle).toHaveBeenCalledTimes(2);
  });

  it('seeks inside the sentence', () => {
    const { props } = renderBar();
    fireEvent.input(screen.getByLabelText(t('seek')), { target: { value: '1500' } });
    expect(props.onSeek).toHaveBeenCalledWith(6500);
  });

  it('reports the end of a mouse seek once, on release or on change (B4)', () => {
    const { props } = renderBar();
    const seek = screen.getByLabelText(t('seek'));
    fireEvent.pointerDown(seek);
    fireEvent.input(seek, { target: { value: '900' } });
    fireEvent.pointerUp(seek);
    fireEvent.change(seek);
    expect(props.onSeekEnd).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(seek);
    fireEvent.change(seek);
    fireEvent.pointerUp(seek);
    expect(props.onSeekEnd).toHaveBeenCalledTimes(2);
  });

  it('keeps focus on the seek bar for keyboard seeking (Review Focus #4)', () => {
    const { props } = renderBar();
    const seek = screen.getByLabelText(t('seek'));
    fireEvent.keyDown(seek, { key: 'ArrowRight' });
    fireEvent.input(seek, { target: { value: '100' } });
    fireEvent.change(seek);
    expect(props.onSeekEnd).not.toHaveBeenCalled();
  });

  it('opens the speed menu with all 14 rates (no "Speed:" prefix, C12), marks the active one, selects a speed and closes on Escape / outside click', () => {
    const { props } = renderBar();
    const trigger = screen.getByLabelText(t('speed'));
    expect(trigger.textContent).toContain('1x');
    expect(screen.queryByTestId('speed-menu')).toBeNull();

    fireEvent.click(trigger);
    const menu = screen.getByTestId('speed-menu');
    const items = [...menu.querySelectorAll('button')];
    expect(items.map((b) => b.textContent)).toEqual([
      '0.25x',
      '0.5x',
      '0.6x',
      '0.7x',
      '0.8x',
      '0.9x',
      '1x',
      '1.1x',
      '1.2x',
      '1.3x',
      '1.4x',
      '1.5x',
      '1.75x',
      '2x',
    ]);
    expect(items.find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent).toBe('1x');
    expect(trigger.classList.contains('dp-btn')).toBe(true);

    fireEvent.click(screen.getByText('0.8x'));
    expect(props.onRate).toHaveBeenCalledWith(0.8);
    expect(screen.queryByTestId('speed-menu')).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByTestId('speed-menu')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('speed-menu')).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByTestId('speed-menu')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('speed-menu')).toBeNull();
  });

  it('stops listening to frames once unmounted', () => {
    const { clock, unmount } = renderBar();
    expect(clock.frames.size).toBe(1);
    unmount();
    expect(clock.frames.size).toBe(0);
  });

  it('includes play/pause and speed shortcuts in button titles when provided', () => {
    const clock = new FakeClock();
    render(
      <SentenceBar
        range={RANGE}
        clock={clock}
        rate={1}
        t={t}
        shortcuts={{ togglePlay: '⌥+K', rateDown: '⌥+[', rateUp: '⌥+]' }}
        onToggle={vi.fn()}
        onSeek={vi.fn()}
        onRate={vi.fn()}
      />,
    );
    expect(screen.getByLabelText(t('play')).getAttribute('title')).toBe('Play the sentence (⌥+K)');
    expect(screen.getByLabelText(t('speed')).getAttribute('title')).toBe('Speed (⌥+[ / ⌥+])');

    clock.tick(6000, true);
    expect(screen.getByLabelText(t('pause')).getAttribute('title')).toBe('Pause (⌥+K)');
  });
});
