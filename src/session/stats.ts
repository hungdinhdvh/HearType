import type { SentenceProgress } from './types';

export interface VideoStats {
  completed: number;
  total: number;
  /** Integer 0–100. */
  percent: number;
  /** Integer 0–100 over first checks; null before any check. */
  accuracy: number | null;
}

export function computeStats(progress: Record<number, SentenceProgress>, total: number): VideoStats {
  const entries = Object.values(progress);
  const completed = entries.filter((p) => p.status === 'done').length;
  const checked = entries.reduce((n, p) => n + p.firstCheckTotal, 0);
  const correct = entries.reduce((n, p) => n + p.firstCheckCorrect, 0);
  return {
    completed,
    total,
    percent: total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0,
    accuracy: checked > 0 ? Math.round((correct / checked) * 100) : null,
  };
}
