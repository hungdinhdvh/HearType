import type { T } from '../i18n';

export function ResumePrompt(p: { t: T; sentenceNumber: number; onResume(choice: 'continue' | 'restart'): void }) {
  return (
    <div class="dp-resume" role="dialog">
      <p>{p.t('resumeQuestion', { n: p.sentenceNumber })}</p>
      <div class="dp-row-buttons">
        <button type="button" class="dp-btn dp-btn-primary" onClick={() => p.onResume('continue')}>
          {p.t('resumeContinue')}
        </button>
        <button type="button" class="dp-btn" onClick={() => p.onResume('restart')}>
          {p.t('resumeRestart')}
        </button>
      </div>
    </div>
  );
}
