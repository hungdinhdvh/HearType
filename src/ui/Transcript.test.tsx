import { fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { centerScrollTop, Transcript } from './Transcript';
import { manySentences, sessionOf } from './test-utils';

describe('Transcript', () => {
  it('shows the text of every sentence, finished or not, and marks the current one', () => {
    const s = sessionOf(['One two three.', 'Four five six.', 'Seven eight.'], { type: 'goto', index: 1 });
    render(<Transcript sentences={s.sentences} index={s.index} progress={s.progress} onPick={vi.fn()} />);
    const rows = screen.getAllByTestId('transcript-row');
    expect(rows.map((r) => r.textContent)).toEqual(['One two three.', 'Four five six.', 'Seven eight.']);
    expect(rows.map((r) => r.getAttribute('aria-current'))).toEqual([null, 'true', null]);
  });

  it('marks done and revealed sentences without changing their text (D13)', () => {
    const s = sessionOf(
      ['One two three.', 'Four five six.', 'Seven eight nine.'],
      { type: 'input', value: 'one two three' },
      { type: 'enter' },
      { type: 'next' },
      { type: 'reveal' },
      { type: 'next' },
      { type: 'input', value: 'seven' },
      { type: 'enter' },
    );
    render(<Transcript sentences={s.sentences} index={s.index} progress={s.progress} onPick={vi.fn()} />);
    const rows = screen.getAllByTestId('transcript-row');
    expect(rows.map((r) => r.getAttribute('data-status'))).toEqual(['done', 'revealed', null]);
    expect(rows.map((r) => r.textContent)).toEqual(['One two three.', 'Four five six.', 'Seven eight nine.']);
  });

  it('renders all rows of a 3-hour video (Review Focus #1)', () => {
    const s = sessionOf(manySentences(3000), { type: 'goto', index: 1500 });
    render(<Transcript sentences={s.sentences} index={s.index} progress={s.progress} onPick={vi.fn()} />);
    expect(screen.getAllByTestId('transcript-row')).toHaveLength(3000);
  });

  it('reports the clicked sentence', () => {
    const onPick = vi.fn();
    const s = sessionOf(manySentences(5));
    render(<Transcript sentences={s.sentences} index={0} progress={s.progress} onPick={onPick} />);
    fireEvent.click(screen.getAllByTestId('transcript-row')[3]!);
    expect(onPick).toHaveBeenCalledWith(3);
  });

  it('scrolls only its own box, never the page', () => {
    const original = Element.prototype.scrollIntoView;
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    try {
      const s = sessionOf(manySentences(50), { type: 'goto', index: 40 });
      render(<Transcript sentences={s.sentences} index={s.index} progress={s.progress} onPick={vi.fn()} />);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

describe('centerScrollTop', () => {
  it('puts the row in the middle of the box', () => {
    expect(centerScrollTop(1000, 20, 300)).toBe(860);
  });
  it('never scrolls above the top', () => {
    expect(centerScrollTop(40, 20, 300)).toBe(0);
  });
});
