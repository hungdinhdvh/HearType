import type { T } from '../i18n';
import type { VideoStats } from '../session/stats';

export function ProgressBar(p: { stats: VideoStats; t: T }) {
  const summary = p.t('progressSummary', { done: p.stats.completed, total: p.stats.total, percent: p.stats.percent });
  const accuracy = p.stats.accuracy === null ? null : p.t('accuracy', { n: p.stats.accuracy });
  return (
    <div class="dp-progress" data-testid="progress-bar">
      <span class="dp-bar" aria-hidden="true">
        <span class="dp-bar-fill" style={{ width: `${p.stats.percent}%` }} />
      </span>
      <span class="dp-bar-text">
        {summary}
        {accuracy && ` · ${accuracy}`}
      </span>
    </div>
  );
}
