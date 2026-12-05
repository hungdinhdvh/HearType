#!/usr/bin/env node
// Capture YouTube caption data (json3) exactly as the YouTube player loads it,
// and save it as test fixtures. Also checks the assumptions the extension
// relies on: which request type the player uses, whether it sends `pot`,
// whether a direct `baseUrl` fetch still works, and what the player API returns.
//
// Usage:
//   npm run capture -- <videoId> [<videoId> ...]       capture fixtures
//   npm run capture -- --probe <videoId> [...]           only list caption tracks
//   npm run capture -- --search "<query>" [--limit N]    list tracks of search results
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = path.resolve('tests/fixtures/captions');
const KEEP_MS = 180_000;
const SKIP_SELECTORS = ['.ytp-skip-ad-button', '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern'];

const args = process.argv.slice(2);
const mode = args[0] === '--probe' ? 'probe' : args[0] === '--search' ? 'search' : 'capture';

const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ locale: 'en-US' });

try {
  if (mode === 'capture') {
    await fs.mkdir(OUT_DIR, { recursive: true });
    for (const id of args) await captureVideo(id);
  } else if (mode === 'probe') {
    for (const id of args.slice(1)) await probeVideo(id);
  } else {
    const query = args[1];
    const limitIdx = args.indexOf('--limit');
    const limit = limitIdx > 0 ? Number(args[limitIdx + 1]) : 8;
    for (const id of await searchVideoIds(query, limit)) await probeVideo(id);
  }
} finally {
  await browser.close();
}

// ---------------------------------------------------------------------------

async function openWatchPage(videoId) {
  const page = await context.newPage();
  const captures = [];
  page.on('response', async (res) => {
    let url;
    try {
      url = new URL(res.url());
    } catch {
      return;
    }
    if (url.pathname !== '/api/timedtext') return;
    let body = '';
    try {
      body = await res.text();
    } catch {
      body = '';
    }
    captures.push({ url: res.url(), status: res.status(), resourceType: res.request().resourceType(), body });
  });
  await page.goto(`https://www.youtube.com/watch?v=${videoId}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#movie_player', { timeout: 30_000 });
  await waitForAdsToFinish(page);
  await page.evaluate(() => document.querySelector('#movie_player')?.mute?.());
  return { page, captures };
}

async function waitForAdsToFinish(page) {
  const deadline = Date.now() + 90_000;
  let clearChecks = 0;
  while (Date.now() < deadline && clearChecks < 2) {
    const adShowing = await page.evaluate(
      () => document.querySelector('#movie_player')?.classList.contains('ad-showing') ?? false,
    );
    if (!adShowing) {
      clearChecks++;
    } else {
      clearChecks = 0;
      for (const sel of SKIP_SELECTORS) {
        const btn = await page.$(sel);
        if (btn && (await btn.isVisible())) await btn.click().catch(() => {});
      }
    }
    await page.waitForTimeout(1000);
  }
}

async function readPlayerInfo(page) {
  return page.evaluate(() => {
    const p = document.querySelector('#movie_player');
    const safe = (fn) => {
      try {
        return fn();
      } catch (e) {
        return `error: ${e.message}`;
      }
    };
    const pr = p?.getPlayerResponse?.();
    const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
    return {
      title: pr?.videoDetails?.title ?? document.title,
      apiMethods: ['getPlayerResponse', 'loadModule', 'unloadModule', 'getOption', 'setOption', 'setPlaybackRate'].filter(
        (m) => typeof p?.[m] === 'function',
      ),
      captionsTrackBefore: safe(() => p?.getOption?.('captions', 'track') ?? null),
      ccButtonPressedBefore: document.querySelector('.ytp-subtitles-button')?.getAttribute('aria-pressed') ?? null,
      tracks: tracks.map((t) => ({
        languageCode: t.languageCode,
        kind: t.kind === 'asr' ? 'asr' : 'manual',
        vssId: t.vssId,
        name: t.name?.simpleText ?? (t.name?.runs ?? []).map((r) => r.text).join(''),
        baseUrl: t.baseUrl,
      })),
    };
  });
}

function matchesTrack(rawUrl, videoId, track) {
  const u = new URL(rawUrl);
  const p = u.searchParams;
  return (
    p.get('v') === videoId &&
    p.get('lang') === track.languageCode &&
    (p.get('kind') === 'asr') === (track.kind === 'asr') &&
    !p.has('tlang')
  );
}

async function waitFor(fn, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 250));
  }
  return fn();
}

function trimJson3(body) {
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!Array.isArray(data?.events)) return null;
  return { ...data, events: data.events.filter((e) => (e.tStartMs ?? 0) < KEEP_MS) };
}

function englishFirst(a, b) {
  return rank(a.languageCode) - rank(b.languageCode);
}
function rank(lang) {
  return ['en', 'en-US', 'en-GB'].indexOf(lang) === -1 ? 3 : ['en', 'en-US', 'en-GB'].indexOf(lang);
}

async function captureVideo(videoId) {
  const { page, captures } = await openWatchPage(videoId);
  const info = await readPlayerInfo(page);
  const english = info.tracks.filter((t) => t.languageCode.startsWith('en')).sort(englishFirst);
  const saved = new Set();
  const captureSummaries = [];

  for (const track of english) {
    const before = captures.length;
    const setResult = await page.evaluate((t) => {
      const p = document.querySelector('#movie_player');
      try {
        p.loadModule?.('captions');
        const list = p.getOption?.('captions', 'tracklist', { includeAsr: true }) ?? [];
        const match =
          list.find((x) => (x.vss_id ?? x.vssId) === t.vssId) ??
          list.find((x) => x.languageCode === t.languageCode && (x.kind === 'asr') === (t.kind === 'asr'));
        p.setOption?.('captions', 'track', match ?? { languageCode: t.languageCode, ...(t.kind === 'asr' ? { kind: 'asr' } : {}) });
        return { tracklistSize: list.length, used: match ? 'tracklist entry' : 'constructed object', sample: list[0] ?? null };
      } catch (e) {
        return { error: e.message };
      }
    }, track);

    const capture =
      (await waitFor(() => captures.slice(before).find((c) => matchesTrack(c.url, videoId, track)), 10_000)) ??
      captures.find((c) => matchesTrack(c.url, videoId, track));

    const u = capture ? new URL(capture.url) : null;
    captureSummaries.push({
      vssId: track.vssId,
      kind: track.kind,
      setOption: setResult,
      captured: Boolean(capture),
      fmt: u?.searchParams.get('fmt') ?? null,
      resourceType: capture?.resourceType ?? null,
      hasPot: u ? u.searchParams.has('pot') : null,
      paramNames: u ? [...u.searchParams.keys()] : [],
      status: capture?.status ?? null,
      bodyLength: capture?.body.length ?? 0,
    });

    if (capture && !saved.has(track.kind)) {
      const trimmed = trimJson3(capture.body);
      if (trimmed) {
        await fs.writeFile(path.join(OUT_DIR, `${videoId}.${track.kind}.json`), JSON.stringify(trimmed));
        saved.add(track.kind);
      }
    }
  }

  const firstEnglish = english[0];
  const directFetchBodyLength = firstEnglish
    ? await page.evaluate(async (url) => {
        try {
          const r = await fetch(`${url}&fmt=json3`);
          return (await r.text()).length;
        } catch {
          return -1;
        }
      }, firstEnglish.baseUrl)
    : null;

  const meta = {
    videoId,
    title: info.title,
    capturedAt: new Date().toISOString(),
    apiMethods: info.apiMethods,
    captionsTrackBefore: info.captionsTrackBefore,
    ccButtonPressedBefore: info.ccButtonPressedBefore,
    tracks: info.tracks.map(({ baseUrl, ...rest }) => rest),
    captures: captureSummaries,
    directFetchBodyLength,
    savedFixtures: [...saved],
  };
  await fs.writeFile(path.join(OUT_DIR, `${videoId}.meta.json`), JSON.stringify(meta, null, 2));
  await page.close();

  console.log(`\n== ${videoId}  ${info.title}`);
  console.log(`   player API: ${info.apiMethods.join(', ')}`);
  console.log(`   captions track before: ${JSON.stringify(info.captionsTrackBefore)}`);
  console.log(`   tracks: ${info.tracks.map((t) => `${t.kind}:${t.languageCode}`).join(', ') || '(none)'}`);
  for (const c of captureSummaries) {
    console.log(
      `   ${c.kind}:${c.vssId} captured=${c.captured} fmt=${c.fmt} type=${c.resourceType} pot=${c.hasPot} len=${c.bodyLength} via=${c.setOption?.used ?? c.setOption?.error}`,
    );
  }
  console.log(`   direct baseUrl fetch length: ${directFetchBodyLength}`);
  console.log(`   saved: ${[...saved].join(', ') || '(nothing)'}`);
}

async function probeVideo(videoId) {
  const { page } = await openWatchPage(videoId);
  const info = await readPlayerInfo(page);
  await page.close();
  const kinds = info.tracks.map((t) => `${t.kind}:${t.languageCode}`).join(', ') || '(none)';
  const asrOnly = info.tracks.length > 0 && info.tracks.every((t) => t.kind === 'asr');
  console.log(`${videoId}  ${asrOnly ? '[ASR-ONLY] ' : ''}${kinds}  — ${info.title}`);
}

async function searchVideoIds(query, limit) {
  const page = await context.newPage();
  await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector('a#video-title', { timeout: 30_000 });
  const ids = await page.evaluate(() =>
    [...document.querySelectorAll('a#video-title')]
      .map((a) => new URL(a.href, location.href).searchParams.get('v'))
      .filter(Boolean),
  );
  await page.close();
  return [...new Set(ids)].slice(0, limit);
}
