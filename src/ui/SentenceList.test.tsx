import { fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { createT } from '../i18n';
import { SentenceList } from './SentenceList';
import { manySentences, sessionOf } from './test-utils';

const t = createT('en');

describe('SentenceList', () => {
  it('renders only a window around the current sentence (Review Focus #3)', () => {
    render(<SentenceList state={sessionOf(manySentences(3000), { type: 'goto', index: 1500 })} onGoto={vi.fn()} t={t} />);
    const rows = screen.getAllByTestId('sentence-row');
    expect(rows.length).toBeLessThanOrEqual(120);
    expect(rows.some((r) => r.textContent?.includes('1501.'))).toBe(true);
    expect(screen.getByText(t('earlier'))).toBeTruthy();
    expect(screen.getByText(t('later'))).toBeTruthy();
  });

  it('shifts the window with the ellipsis buttons', () => {
    render(<SentenceList state={sessionOf(manySentences(3000), { type: 'goto', index: 1500 })} onGoto={vi.fn()} t={t} />);
    fireEvent.click(screen.getByText(t('later')));
    const rows = screen.getAllByTestId('sentence-row');
    expect(rows.length).toBeLessThanOrEqual(120);
    expect(rows.some((r) => r.textContent?.includes('1650.'))).toBe(true);
    expect(rows.some((r) => r.textContent?.includes('1501.'))).toBe(false);
  });

  it('shows finished sentences and masks the others', () => {
    const state = sessionOf(['One two three.', 'Four five six.', 'Seven eight.'], { type: 'input', value: 'one two three' }, { type: 'enter' }, { type: 'enter' });
    render(<SentenceList state={state} onGoto={vi.fn()} t={t} />);
    const rows = screen.getAllByTestId('sentence-row').map((r) => r.textContent);
    expect(rows[0]).toContain('One two three.');
    expect(rows[1]).toContain('**** **** ***');
    expect(rows[2]).toContain('***** *****');
  });

  it('jumps to a clicked sentence', () => {
    const onGoto = vi.fn();
    render(<SentenceList state={sessionOf(manySentences(5))} onGoto={onGoto} t={t} />);
    fireEvent.click(screen.getAllByTestId('sentence-row')[3]!);
    expect(onGoto).toHaveBeenCalledWith(3);
  });
});
