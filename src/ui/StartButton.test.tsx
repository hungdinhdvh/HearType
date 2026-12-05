import { fireEvent, render, screen } from '@testing-library/preact';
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
});
