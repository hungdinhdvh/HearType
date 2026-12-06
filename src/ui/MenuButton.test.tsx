import { fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import { MenuButton, type MenuItem } from './MenuButton';

function renderMenu(items: MenuItem[]) {
  return render(<MenuButton label="More" buttonClass="dp-icon-btn" content="⋯" items={items} testId="menu" />);
}

describe('MenuButton', () => {
  it('opens on click and lists its items, marking the pressed one', () => {
    renderMenu([
      { key: 'a', label: 'Alpha', onSelect: vi.fn() },
      { key: 'b', label: 'Beta', pressed: true, onSelect: vi.fn() },
    ]);
    const trigger = screen.getByLabelText('More');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('menu')).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const items = [...screen.getByTestId('menu').querySelectorAll('button')];
    expect(items.map((b) => b.textContent)).toEqual(['Alpha', 'Beta']);
    expect(items.map((b) => b.getAttribute('aria-pressed'))).toEqual([null, 'true']);
    expect(items.every((b) => b.classList.contains('dp-menu-item'))).toBe(true);
  });

  it('runs the picked item and closes', () => {
    const onSelect = vi.fn();
    renderMenu([{ key: 'a', label: 'Alpha', onSelect }]);
    fireEvent.click(screen.getByLabelText('More'));
    fireEvent.click(screen.getByText('Alpha'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('menu')).toBeNull();
  });

  it('closes on Escape and on a click outside, but not on a click inside', () => {
    renderMenu([{ key: 'a', label: 'Alpha', onSelect: vi.fn() }]);
    const trigger = screen.getByLabelText('More');

    fireEvent.click(trigger);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('menu')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByTestId('menu'));
    expect(screen.getByTestId('menu')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('menu')).toBeNull();
  });

  it('uses a custom title when given while keeping label as aria-label', () => {
    render(<MenuButton label="Speed" title="Speed (⌥+[ / ⌥+])" buttonClass="dp-btn" content="1x" items={[]} />);
    const trigger = screen.getByLabelText('Speed');
    expect(trigger.getAttribute('title')).toBe('Speed (⌥+[ / ⌥+])');
  });
});
