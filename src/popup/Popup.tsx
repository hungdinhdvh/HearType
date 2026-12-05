import { useEffect, useMemo, useState } from 'preact/hooks';
import { createT, resolveLang } from '../i18n';
import { computeStats } from '../session/stats';
import { deleteProgress, listProgress } from '../storage/progress';
import type { Settings, VideoProgress } from '../storage/schema';
import { getSettings, updateSettings } from '../storage/settings';
import './popup.css';

type UiLanguage = Settings['uiLanguage'];

export function Popup(p: { openTab(url: string): void; now(): number }) {
  const [videos, setVideos] = useState<VideoProgress[] | null>(null);
  const [uiLanguage, setUiLanguage] = useState<UiLanguage | null>(null);

  const lang = resolveLang(uiLanguage ?? 'auto', navigator.language);
  const t = useMemo(() => createT(lang), [lang]);

  const refresh = () =>
    listProgress()
      .then(setVideos)
      .catch(() => setVideos([]));

  useEffect(() => {
    void refresh();
    void getSettings()
      .then((s) => setUiLanguage(s.uiLanguage))
      .catch(() => setUiLanguage('auto'));
  }, []);

  const formatDate = (ms: number) => {
    const sameDay = new Date(ms).toDateString() === new Date(p.now()).toDateString();
    return new Intl.DateTimeFormat(lang, sameDay ? { timeStyle: 'short' } : { dateStyle: 'medium' }).format(ms);
  };

  const onLanguage = (value: UiLanguage) => {
    setUiLanguage(value);
    void updateSettings({ uiLanguage: value }).catch(() => {});
  };

  const onDelete = async (videoId: string) => {
    await deleteProgress(videoId).catch(() => {});
    await refresh();
  };

  if (videos === null || uiLanguage === null) return <main class="dp-pop" aria-busy="true" />;

  return (
    <main class="dp-pop">
      <header class="dp-pop-head">
        <h1>{t('popupTitle')}</h1>
        <label class="dp-pop-lang">
          <span>{t('uiLanguage')}</span>
          <select value={uiLanguage} onChange={(e) => onLanguage(e.currentTarget.value as UiLanguage)}>
            <option value="auto">{t('langAuto')}</option>
            <option value="vi">{t('langVi')}</option>
            <option value="en">{t('langEn')}</option>
          </select>
        </label>
      </header>

      {videos.length === 0 ? (
        <p class="dp-pop-empty">{t('popupEmpty')}</p>
      ) : (
        <ul class="dp-pop-list">
          {videos.map((v) => {
            const stats = computeStats(v.sentences, v.sentenceCount);
            const finished = stats.percent === 100;
            return (
              <li key={v.videoId} class="dp-pop-row" data-testid="video-row">
                <button
                  type="button"
                  class="dp-pop-open"
                  onClick={() => p.openTab(`https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}&dictation=1`)}
                >
                  <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/mqdefault.jpg`} alt="" width={96} height={54} />
                  <span class="dp-pop-info">
                    <span class="dp-pop-title">{v.title}</span>
                    <span class="dp-pop-stats">
                      {finished && <span class="dp-pop-check">✓ </span>}
                      {t('percentDone', { n: stats.percent })}
                      {stats.accuracy !== null && ` · ${t('accuracy', { n: stats.accuracy })}`}
                    </span>
                    <span class="dp-pop-date">{t('lastPracticed', { date: formatDate(v.updatedAt) })}</span>
                  </span>
                </button>
                <button
                  type="button"
                  class="dp-pop-delete"
                  data-testid="delete"
                  title={t('deleteProgress')}
                  aria-label={`${t('deleteProgress')}: ${v.title}`}
                  onClick={() => void onDelete(v.videoId)}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
