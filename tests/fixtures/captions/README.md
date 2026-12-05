# Caption fixtures

The files here hold real YouTube caption data in json3 format (the first 180 seconds only), used by the
caption parsing and sentence-splitting tests. Create them with `npm run capture -- <videoId...>`.

## Spike findings (2026-12-05, automated Chrome 158 via Playwright)

Confirmed:
- The `#movie_player` API exists: `getPlayerResponse`, `loadModule`, `unloadModule`, `getOption`,
  `setOption`, `setPlaybackRate`.
- When a caption track is selected, the player requests `/api/timedtext` via **XHR** (not `fetch`),
  with `fmt=json3` and a `pot` token. The interceptor therefore has to wrap XHR.
- `getOption('captions', 'track')` returns a track object even when captions are not shown, so it
  cannot tell whether CC was on. Use the CC button's `aria-pressed` (`.ytp-subtitles-button`) instead.
- `getOption('captions', 'tracklist')` contains only human caption tracks. Auto captions are missing
  (whether `{ includeAsr: true }` adds them is not yet verified).

Not yet confirmed:
- In the automated browser, the player's timedtext responses were **200 with an empty body**, and
  a direct `baseUrl&fmt=json3` fetch was empty too. This is most likely YouTube's bot protection
  reacting to the automated browser. Captions have to be confirmed in a normal Chrome before fixtures
  can be captured.
