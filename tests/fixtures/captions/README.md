# Caption fixtures

Real YouTube caption data in json3 format, captured on 2026-12-05 in a normal Chrome 158 through the
player's own `/api/timedtext` request. To keep the files small, only `tStartMs`, `dDurationMs`, `aAppend`
and `segs[].{utf8,tOffsetMs}` are kept, and each file covers only the start of the video.

| File | Video | Type | Duration kept | Shape |
| --- | --- | --- | --- | --- |
| `iG9CE55wbtY.manual.json` | TED, Ken Robinson (2006) | human captions | 120 s | one line per event, punctuated, `(Laughter)` |
| `UF8uR6Z6KLc.manual.json` | Steve Jobs, Stanford (2005) | human captions | 120 s | one line per event, punctuated, quotes |
| `iG9CE55wbtY.asr.json` | TED, Ken Robinson | auto captions | 60 s | **word-level** (`tOffsetMs`), **unpunctuated**, lowercase |
| `68w4SCbKwLo.asr.json` | English podcast (2026) | auto captions | 60 s | **word-level**, **punctuated**, `>>` speaker change |
| `M_RcV4WSc3k.asr.json` | vlog (2025) | auto captions | 120 s | **line-level** (no `tOffsetMs`), **punctuated**, `[music]` |
| `wqoTe3CLV_0.asr.json` | two-host English podcast (2026), captured 2026-12-05 | auto captions | 120 s | **word-level**, **punctuated**, `>>` at most speaker changes, many 1–2 word replies |
| `f2FlKi3GNvQ.manual.json` | BBC 6 Minute English, two presenters (2026), captured 2026-12-05 | human captions (`en-GB`) | 120 s | one caption per event, punctuated, **no speaker marks** (no `>>`, labels or colours): a new speaker only starts a new caption |

The capture script `scripts/capture-captions.mjs` runs Playwright, but YouTube returns empty responses to an
automated browser (see below). To capture again, use a normal Chrome: hook `XMLHttpRequest` in the page
console, turn on CC, and copy the response.

## Spike findings (2026-12-05)

**Confirmed in a normal Chrome:**

1. The player requests `/api/timedtext` through **XHR** (not `fetch`), with `fmt=json3`, `pot`,
   `cplayer=UNIPLAYER`. Hooking XHR in the MAIN world captures the full body.
2. **Fetching `baseUrl` (+`&fmt=json3`) directly returns an empty body.** Re-fetching the **captured URL** with
   `fmt` changed works, because `fmt` is not in `sparams`. The fallback is to re-fetch the captured URL; `baseUrl` is useless.
3. Player API: `getPlayerResponse`, `loadModule('captions')`, `unloadModule('captions')`,
   `getOption('captions','tracklist', { includeAsr: true })` (auto-caption tracks appear only with
   `includeAsr`, and only after the ad has finished), `setOption('captions','track', <tracklist entry>)`.
4. `setOption` with a track that is already loaded **does not request it again**. Force a reload with `unloadModule` → `loadModule` → `setOption`.
5. YouTube **remembers CC on/off across videos**. If CC is on, the player fetches captions as soon as the page loads,
   so the MAIN script has to keep a buffer from `document_start`. To know whether CC was on, read
   `.ytp-subtitles-button[aria-pressed]`: `getOption('captions','track')` still returns an object when CC is off.
6. **The format of auto captions varies between videos, and even between two loads of the same video:**
   word-level (`tOffsetMs` + `aAppend` events) or one line per event. Both kinds can be punctuated or unpunctuated.
7. Videos with **auto-dubbed audio** list `kind: 'asr'` tracks in many languages (`a.ar`, `a.fr`…, variant
   `timing-optimized`). The original language is in `captions.playerCaptionsTracklistRenderer.audioTracks`,
   where the original audio track has an id ending in `.4` (e.g. `en-US.4`) and dubbed tracks end in `.10`.
8. **Other extensions also request timedtext** (with `tlang=vi` and other languages). The interceptor captures those too,
   so it has to drop `tlang`.

**Automated Chrome (Playwright):** timedtext responses are 200 with an empty body, most likely because of bot protection.
