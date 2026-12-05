import type { T } from '../i18n';
import type { VideoStats } from '../session/stats';

export function ProgressBar(p: { stats: VideoStats; t: T; onClick?: () => void; expanded?: boolean }) {
  const summary = p.t('progressSummary', { done: p.stats.completed, total: p.stats.total, percent: p.stats.percent });
  const accuracy = p.stats.accuracy === null ? null : p.t('accuracy', { n: p.stats.accuracy });
  const body = (
    <>
      <span class="dp-bar" aria-hidden="true">
        <span class="dp-bar-fill" style={{ width: `${p.stats.percent}%` }} />
      </span>
      <span class="dp-bar-text">
        {summary}
        {accuracy && ` · ${accuracy}`}
      </span>
    </>
  );
  return p.onClick ? (
    <button
      type="button"
      class="dp-progress dp-progress-toggle"
      data-testid="progress-bar"
      aria-expanded={p.expanded}
      title={p.t(p.expanded ? 'hideList' : 'showList')}
      onClick={p.onClick}
    >
      {body}
    </button>
  ) : (
    <div class="dp-progress" data-testid="progress-bar">
      {body}
    </div>
  );
}
