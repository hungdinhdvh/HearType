import type { T } from '../i18n';

export function StartButton(p: { t: T; active: boolean; onToggle(): void }) {
  return (
    <button type="button" class={`dp-start${p.active ? ' dp-start-active' : ''}`} aria-pressed={p.active} onClick={p.onToggle}>
      <span class="dp-start-icon" aria-hidden="true">
        ✎
      </span>
      {p.t(p.active ? 'stopButton' : 'startButton')}
    </button>
  );
}
