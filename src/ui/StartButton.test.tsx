import { fireEvent, render, screen } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createT } from '../i18n';
import { StartButton } from './StartButton';

describe('StartButton', () => {
  it('toggles practice', () => {
    const onToggle = vi.fn();
    const t = createT('vi');
    const { rerender } = render(<StartButton t={t} active={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByText(t('startButton')));
    expect(onToggle).toHaveBeenCalled();
    rerender(<StartButton t={t} active={true} onToggle={onToggle} />);
    expect(screen.getByText(t('stopButton'))).toBeTruthy();
  });

  it("takes the height of YouTube's action row and overrides WXT's host reset (C11)", () => {
    const css = readFileSync(`${__dirname}/panel.css`, 'utf8');
    const host = /:host\(dictation-practice-start\)\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(host).toMatch(/display:\s*flex\s*!important/);
    expect(host).toMatch(/align-self:\s*stretch\s*!important/);
  });
});
