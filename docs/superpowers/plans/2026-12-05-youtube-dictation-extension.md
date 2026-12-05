# Kế hoạch thực hiện: Extension luyện nghe-chép trên YouTube

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng Chrome Extension (MV3) biến video YouTube có phụ đề tiếng Anh thành bài nghe-chép theo từng câu: chấm từng từ, có phím tắt, hai bố cục và lưu tiến độ theo video.

**Architecture:**

- Chạy hoàn toàn phía client, không có server.
- **Script MAIN world** (`document_start`) làm hai việc: bắt các phản hồi `/api/timedtext` mà trình phát tải, và gọi API của `#movie_player`. Nó trao đổi với script ISOLATED qua `postMessage`, có nonce.
- **Script ISOLATED** điều phối phiên luyện và gắn giao diện Preact trong Shadow DOM.
- **Lõi thuần, không đụng DOM, test bằng Vitest:** phân tích phụ đề, chia câu, chấm điểm, máy trạng thái phiên luyện.

**Tech Stack:** WXT 0.21, TypeScript 5.9, Preact 10 (`@preact/preset-vite`), Vite 7, Vitest 4 + happy-dom + `@testing-library/preact`, `@wxt-dev/storage` (qua `#imports`), Playwright (chỉ dùng cho script lấy fixture).

**Spec:** `docs/superpowers/specs/2026-12-05-youtube-dictation-extension-design.md`. Người thực hiện đọc cả spec lẫn kế hoạch này.

## Global Constraints

- **Manifest V3:**
  - `permissions: ["storage"]`.
  - Content script `matches: ["*://www.youtube.com/*"]`.
  - Không xin thêm quyền nào khác.
- **Tên tạm `Dictation Practice`**, khai báo qua `_locales` với key `extName`. Không dùng chữ "Daily Dictation" ở bất cứ đâu. Mọi tiền tố trong code dùng `dictation-practice` hoặc `dp`.
- **Phiên bản đã ghim:**
  - `wxt@^0.21.5`, `preact@^10.29.8` (không dùng Preact 11), `@preact/preset-vite@^2.10.6`, `vite@^7.3.8`;
  - `vitest@^4.1.12`, `happy-dom@^20.14.6`, `@testing-library/preact@^3.2.6`;
  - `typescript@~5.9.3` (không dùng TS 7), `playwright@^1.65.2`.
- **Khi chưa bấm "Luyện chép":** extension không bật phụ đề, không bắt phím, không ẩn hay sửa gì trên trang ngoài nút "Luyện chép". Phần bọc `fetch`/XHR không được đổi request/response hay ném lỗi.
- **Không lộ đáp án:** phụ đề YouTube bị ẩn trong lúc luyện. Chữ của câu chỉ hiện khi câu đã `done` hoặc `revealed`, hoặc khi đang xem đáp án.
- **Giá trị cố định từ spec:**
  - Dừng tại `endMs + 200ms`, bắt đầu tại `startMs − 100ms`.
  - Tốc độ phát: `0.5 | 0.75 | 1`.
  - Chia câu: `maxWords 25`, `maxDurationMs 12000`, `minWords 3`, khoảng ngừng giữa hai từ (khi có mốc từng từ) `600ms`. Cách chia được chọn theo dữ liệu (dấu câu, mốc từng từ), **không theo `kind` của track** (spec mục 5.3).
  - Ngưỡng khớp câu khi đổi track: `500ms`.
  - Ảnh thu nhỏ: `https://i.ytimg.com/vi/<id>/mqdefault.jpg`.
- **Phím tắt:**
  - `Ctrl` nhấn rồi thả, không kèm phím nào: nghe lại.
  - `Enter`: kiểm tra hoặc sang câu sau.
  - `Alt + .` / `Alt + ,`: câu sau / câu trước, nhận theo `KeyboardEvent.code`.
- **Lời trên giao diện** lấy từ `src/i18n`, không viết cứng trong code. Ngôn ngữ `vi` và `en`, ngôn ngữ khác thì dùng `en`.
- **Không thu thập số liệu sử dụng.** Không gọi mạng ngoài `www.youtube.com` và `i.ytimg.com`.
- **Lấy phụ đề:** chỉ từ request của trình phát hoặc tải lại đúng URL đã bắt được (đổi `fmt=json3`). Không gọi `baseUrl`. URL có `tlang` luôn bị loại. Không thêm cờ hay kỹ thuật nào để né cơ chế chống bot của YouTube.
- **Test đặt cạnh code** (`*.test.ts(x)`). Chạy bằng `npm test`. Kiểm tra kiểu bằng `npm run typecheck`.

## Review Focus

1. **Dấu nháy cong, khoảng trắng thừa, xuống dòng, chữ hoa, phần gõ rỗng hoặc chỉ có dấu câu:** `don’t` = `dont` = `don't`. Phần gõ rỗng không được ghi nhận là lần kiểm tra đầu. Test ở Task 5 và Task 6.
2. **Phụ đề hỏng hoặc lạ:** event thiếu `dDurationMs` hay `segs`, `utf8` rỗng, event chỉ có `[Music]`, thứ tự thời gian lộn xộn, event theo dòng và theo từng từ trộn trong cùng một track. Không được crash, và mọi từ phải có `startMs ≤ endMs`. Test ở Task 2.
3. **Video dài 1–3 giờ (hơn 2000 câu):** danh sách câu chỉ render một cửa sổ, tối đa 120 dòng. Chia câu 3 giờ phụ đề tự động mất dưới 1 giây. Test ở Task 3 và Task 13.
4. **Chuyển video khi phụ đề đang tải:** kết quả của video cũ phải bị bỏ qua (dùng AbortSignal). Test ở Task 9.
5. **Bộ nhớ đầy hoặc ghi lỗi:** bộ đệm phụ đề giữ tối đa 50 mục (bỏ mục lâu không dùng nhất). Lỗi khi lưu tiến độ không làm hỏng phiên luyện mà hiện thông báo `saveFailed`. Test ở Task 7 và Task 14.

---

## Cấu trúc file

```text
package.json  wxt.config.ts  tsconfig.json  vitest.config.ts  .gitignore  README.md
public/_locales/{en,vi}/messages.json      # extName, extDescription
scripts/capture-captions.mjs               # Playwright: lấy fixture + kiểm chứng giả thuyết
tests/fixtures/captions/                   # <videoId>.<manual|asr>.json, <videoId>.meta.json, README.md
entrypoints/
  youtube-main.content.ts                  # MAIN world: interceptor + bridge phía MAIN
  youtube.content/index.tsx                # ISOLATED: khởi động DictationApp
  popup/index.html  popup/main.tsx
src/
  captions/  types.ts json3.ts segment.ts edits.ts select-track.ts source.ts
  scoring/   numbers.ts normalize.ts align.ts check.ts mask.ts ime.ts
  session/   types.ts reducer.ts stats.ts reconcile.ts hotkeys.ts
  player/    video-port.ts sentence-player.ts
  youtube/   bridge-protocol.ts interceptor.ts player-api.ts bridge-main.ts bridge-client.ts dom.ts layout.ts page-style.ts
  storage/   schema.ts settings.ts progress.ts caption-cache.ts
  i18n/      messages.ts index.ts
  ui/        DictationPanel.tsx ResultLine.tsx SentenceList.tsx ProgressBar.tsx ResumePrompt.tsx StartButton.tsx panel.css
  popup/     Popup.tsx popup.css
  app/       dictation-app.tsx
```

---

### Task 1: Khởi tạo dự án và thử nghiệm lấy phụ đề (CHECKPOINT)

**Files:**

- Create: `package.json`, `wxt.config.ts`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `public/_locales/en/messages.json`, `public/_locales/vi/messages.json`, `entrypoints/youtube.content/index.tsx` (tạm thời chỉ `console.debug`), `src/smoke.test.ts`
- Create: `scripts/capture-captions.mjs`, `tests/fixtures/captions/README.md`, các file fixture

**Interfaces:**

- Produces:
  - Lệnh `npm run dev | build | zip | test | typecheck | capture -- <videoId...>`.
  - Fixture `tests/fixtures/captions/<videoId>.<manual|asr>.json` (định dạng json3, chỉ giữ các event có `tStartMs < 180000`).
  - `<videoId>.meta.json` gồm `{ videoId, title, capturedAt, tracks, captures:[{vssId, kind, fmt, resourceType, hasPot, bodyLength}], directFetchBodyLength, captionsTrackBefore }`.

- [ ] **Step 1: `git init`, tạo `.gitignore`** với các dòng `node_modules/`, `.output/`, `.wxt/`, `.superpowers/`, `*.log`, `test-results/`.

- [ ] **Step 2: Tạo `package.json`**
  - `"type": "module"`.
  - Scripts:
    - `dev: wxt`, `build: wxt build`, `zip: wxt zip`, `postinstall: wxt prepare`;
    - `test: vitest run`, `typecheck: tsc --noEmit`;
    - `capture: node scripts/capture-captions.mjs`.
  - Dev dependencies theo các phiên bản đã ghim ở Global Constraints.
  - Chạy `npm install`. Nếu xảy ra xung đột peer, sửa phiên bản trong phạm vi minor của mục đã ghim; không lên major.

- [ ] **Step 3: Tạo `wxt.config.ts`**
  - `manifest: { name: '__MSG_extName__', description: '__MSG_extDescription__', default_locale: 'en', permissions: ['storage'] }`.
  - `vite: () => ({ plugins: [preact()] })`.

  `tsconfig.json`:

  - `extends: "./.wxt/tsconfig.json"`;
  - `compilerOptions.jsx = "react-jsx"`, `jsxImportSource = "preact"`, `strict: true`.

  `vitest.config.ts`: `plugins: [WxtVitest()]` (từ `wxt/testing/vitest-plugin`), `test.environment = 'happy-dom'`.

  File `_locales`:

  - `en`: `extName` = `Dictation Practice`, `extDescription` = `Practice English dictation sentence by sentence on YouTube videos.`
  - `vi`: `extName` = `Dictation Practice`, `extDescription` = `Luyện nghe-chép chính tả tiếng Anh từng câu ngay trên video YouTube.`

- [ ] **Step 4: Test khói.** `src/smoke.test.ts` chứa `expect(1 + 1).toBe(2)`. Chạy `npm test && npm run typecheck && npm run build`. Kỳ vọng cả ba thành công và có `.output/chrome-mv3/manifest.json`.

- [ ] **Step 5: Viết `scripts/capture-captions.mjs`** (Playwright, `chromium.launch({ channel: 'chrome', headless: false })`). Với mỗi `videoId` trong tham số:
  1. Ghi lại mọi response có `pathname === '/api/timedtext'`: `url`, `status`, `request().resourceType()` và `body`.
  2. Mở `https://www.youtube.com/watch?v=<id>` và chờ `#movie_player`. Chờ hết quảng cáo (trong vòng 90 giây, khi `#movie_player.ad-showing` biến mất), bấm nút Skip nếu có. Sau đó gọi `player.mute()`.
  3. Trong trang:
     - đọc `player.getPlayerResponse().captions.playerCaptionsTracklistRenderer.captionTracks`;
     - đọc `player.getOption('captions','tracklist')`;
     - ghi `captionsTrackBefore = player.getOption('captions','track')`.
  4. Với mỗi track có `languageCode` bắt đầu bằng `en`:
     - gọi `player.loadModule('captions')`;
     - gọi `player.setOption('captions','track', <phần tử khớp trong tracklist>)`;
     - chờ tối đa 10 giây để có response timedtext mới khớp `lang` (và `kind=asr` nếu là track tự động);
     - lưu body (cắt bớt event, chỉ giữ `tStartMs < 180000`).
  5. Thử gọi thẳng `fetch(baseUrl + '&fmt=json3')` trong trang và ghi lại độ dài body.
  6. Ghi file `meta.json` và in bảng tóm tắt.

- [ ] **Step 6: Chạy với 4 video.** Chạy `npm run capture -- iG9CE55wbtY UF8uR6Z6KLc <asrOnly1> <asrOnly2>`:
  - Hai video đầu là TED và Stanford, có phụ đề do người làm.
  - Hai video sau là vlog/podcast **chỉ có phụ đề tự động**. Tìm bằng cách chạy script, rồi chọn những video mà `tracks` chỉ có `kind: 'asr'`.
  - Ghi danh sách video và ngày lấy vào `tests/fixtures/captions/README.md`.

- [ ] **Step 7: CHECKPOINT.** Đọc các file meta. Tiếp tục chỉ khi **cả 4 video** đều có ít nhất một capture có body parse được thành JSON có `events[]`, và các track tự động có `segs[].tOffsetMs`.
  - Ghi vào README của fixtures: `resourceType` (`fetch` hay `xhr`), `fmt`, `hasPot`, `directFetchBodyLength` và giá trị `captionsTrackBefore` khi phụ đề đang tắt.
  - **Nếu không đạt: DỪNG và báo chủ dự án** kèm nội dung meta. Không làm các task sau.
  - Nếu tên API của player khác với kế hoạch: cập nhật mục Interfaces của Task 8 trước khi làm tiếp.

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "chore: scaffold WXT project, caption capture spike and fixtures"
```

---

### Task 2: Kiểu dữ liệu và phân tích json3

**Files:**

- Create: `src/captions/types.ts`, `src/captions/json3.ts`
- Test: `src/captions/json3.test.ts`

**Interfaces:**

- Produces (`types.ts`):

```ts
export type TrackKind = 'manual' | 'asr';
export interface TrackRef { languageCode: string; kind: TrackKind; vssId: string }
export interface CaptionTrack extends TrackRef { baseUrl: string; name: string }
export interface TimedWord { text: string; startMs: number; endMs: number; cueStart: boolean; precise: boolean } // precise: mốc lấy từ tOffsetMs
export interface Sentence { id: number; startMs: number; endMs: number; text: string; words: TimedWord[] }
export interface Json3Seg { utf8?: string; tOffsetMs?: number }
export interface Json3Event { tStartMs?: number; dDurationMs?: number; aAppend?: number; segs?: Json3Seg[] }
export interface Json3 { events?: Json3Event[] }
```

- Produces (`json3.ts`):
  - `cleanCaptionLine(line: string): string`
  - `isNonSpeechToken(token: string): boolean`
  - `parseJson3(data: Json3): TimedWord[]`. Mỗi event được xử lý theo dữ liệu của chính nó, không theo loại phụ đề (xem spec mục 5.3, bản sửa sau thử nghiệm).
  - `ASR_WORD_MS_BASE = 150`, `ASR_WORD_MS_PER_CHAR = 60`

- [ ] **Step 1: Viết test hỏng**
  - `cleanCaptionLine`:
    - `'>> JOHN: Hello [Music] there (laughs) ♪'` → `'Hello there'`;
    - `'- I said no.'` → `'I said no.'`;
    - `'>> from'` → `'from'`;
    - `'(Audience) Good.'` → `'Good.'`.
  - `isNonSpeechToken`: `'[Music]'` → `true`, `'[music]'` → `true`, `'♪♪'` → `true`, `'music'` → `false`.
  - **Event theo dòng** (không có `tOffsetMs`), ví dụ `{tStartMs:1000,dDurationMs:2000,segs:[{utf8:'Hi there\nfriend.'}]}`:
    - kết quả là 3 từ `['Hi','there','friend.']`, tất cả có `precise === false`;
    - `words[0].startMs === 1000`, `words[0].cueStart === true`, `words[1].cueStart === false`;
    - `words[2].endMs === 3000`;
    - thời gian tăng dần, chia theo độ dài ký tự.
  - **Event theo dòng chồng lên event sau** (`{tStartMs:0,dDurationMs:5000,…}` rồi `{tStartMs:3000,…}`): từ cuối của event đầu có `endMs ≤ 3000`. Thời gian của event được cắt tại `tStartMs` của event có chữ kế tiếp.
  - **Event theo từng từ:** `{tStartMs:500,dDurationMs:3000,segs:[{utf8:'so'},{utf8:' today',tOffsetMs:300},{utf8:' [music]',tOffsetMs:900}]}` cộng một event `aAppend:1` có seg `'\n'`:
    - kết quả là 2 từ, cả hai có `precise === true`;
    - `words[1].startMs === 800`;
    - `words[0].endMs === Math.min(800, 500 + 150 + 60*2)`.
  - Seg theo từng từ có tiền tố người nói (`{utf8:'>> and'}`) cho ra từ `'and'`.
  - Fixture:
    - `iG9CE55wbtY.asr.json` và `68w4SCbKwLo.asr.json`: ≥ 90% số từ có `precise === true`;
    - `M_RcV4WSc3k.asr.json` và hai fixture `manual`: không có từ nào `precise`.
  - **Review Focus #2:**
    - các event thiếu `dDurationMs`, thiếu `segs`, có `utf8:''`, hoặc có `tStartMs` lộn xộn không làm crash;
    - một track trộn event theo dòng và event theo từng từ: `precise` đúng theo từng event;
    - kết quả được sắp xếp theo `startMs`;
    - mọi từ có `startMs <= endMs`.
  - Với mỗi fixture trong `tests/fixtures/captions`: `parseJson3` trả về hơn 50 từ và không có từ nào khớp `isNonSpeechToken`.

- [ ] **Step 2: Chạy test và xác nhận hỏng.** `npx vitest run src/captions/json3.test.ts`, kỳ vọng FAIL vì chưa có module.

- [ ] **Step 3: Cài đặt.**
  - **Chung:**
    - bỏ các event có `aAppend` hoặc không có `segs`;
    - thời điểm kết thúc hiệu lực của một event là `min(tStartMs + (dDurationMs ?? 0), tStartMs của event có chữ kế tiếp)`.
  - **Event có ít nhất một seg mang `tOffsetMs`:** mỗi seg là một từ, sau khi chạy `cleanCaptionLine` và bỏ phần rỗng.
    - `startMs = tStartMs + (tOffsetMs ?? 0)`;
    - `endMs = min(start của từ kế tiếp, kết thúc hiệu lực của event, startMs + ASR_WORD_MS_BASE + ASR_WORD_MS_PER_CHAR × số chữ cái)`;
    - `precise = true`, `cueStart` là `true` với từ đầu tiên của event.
  - **Event còn lại:** nối `utf8` của các seg, tách theo `\n`, chạy `cleanCaptionLine`, tách từ theo khoảng trắng.
    - chia khoảng `[tStartMs, kết thúc hiệu lực]` theo `(độ dài từ + 1)`;
    - `precise = false`.

- [ ] **Step 4: Chạy test và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(captions): parse json3 into timed words"`

---

### Task 3: Chia câu và chỉnh sửa ghép/tách

**Files:**

- Create: `src/captions/segment.ts`, `src/captions/edits.ts`
- Test: `src/captions/segment.test.ts`, `src/captions/edits.test.ts`

**Interfaces:**

- Consumes: `TimedWord`, `Sentence` (Task 2).
- Produces:

```ts
export interface SegmentOptions { maxWords: number; maxDurationMs: number; minWords: number; longPauseMs: number; pauseMs: number; punctuatedEveryWords: number }
export const DEFAULT_SEGMENT_OPTIONS: SegmentOptions = { maxWords: 25, maxDurationMs: 12000, minWords: 3, longPauseMs: 1500, pauseMs: 600, punctuatedEveryWords: 30 };
export type SegmentStrategy = 'punctuation' | 'pause' | 'cue';
export function isSentenceEnd(token: string): boolean;
export function chooseStrategy(words: TimedWord[], opts?: Partial<SegmentOptions>): SegmentStrategy;
export function buildSentence(words: TimedWord[]): Sentence; // id = startMs, text = nối các từ bằng khoảng trắng
export function segment(words: TimedWord[], opts?: Partial<SegmentOptions>): Sentence[];
// edits.ts
export type SegEdit = { op: 'merge'; sentenceId: number } | { op: 'split'; sentenceId: number; atWordIdx: number };
export function applyEdits(sentences: Sentence[], edits: SegEdit[]): Sentence[];
```

**`chooseStrategy`:**

- `'punctuation'` khi `số từ thỏa isSentenceEnd × punctuatedEveryWords ≥ tổng số từ`;
- nếu không, `'pause'` khi ≥ 80% số từ có `precise`;
- còn lại là `'cue'`.

**Thuật toán `segment`** (đúng thứ tự):

1. **Cắt chính** theo chiến lược:
   - `punctuation`: cắt sau từ thỏa `isSentenceEnd`;
   - `pause`: cắt khi `next.startMs − cur.endMs > pauseMs`;
   - `cue`: cắt trước mỗi từ có `cueStart`.
2. **Ép độ dài tối đa (đệ quy).** Câu vượt `maxWords` hoặc `maxDurationMs` thì cắt tiếp tại điểm cắt tốt nhất. Chỉ xét điểm cắt để lại ít nhất `minWords` từ ở mỗi bên, nếu có điểm như vậy. Thứ tự ưu tiên:
   1. từ kết thúc bằng `,` gần giữa câu nhất;
   2. nếu các từ có `precise`, khoảng ngừng lớn nhất;
   3. `cueStart` gần giữa câu nhất;
   4. chính giữa câu.
3. **Ghép câu ngắn.** Câu có ít hơn `minWords` từ được ghép vào câu kề có khoảng ngừng nhỏ hơn. Không ghép nếu cả hai khoảng ngừng đều lớn hơn `longPauseMs`.
4. **Viết hoa chữ đầu câu** khi chiến lược khác `punctuation`: sửa `text` của từ đầu tiên (trên bản sao) trước khi gọi `buildSentence`.
5. **Bảo đảm `id` tăng nghiêm ngặt.** Nếu trùng thì cộng 1ms.

- [ ] **Step 1: Viết test hỏng**
  - `isSentenceEnd`:
    - `true` với `'life.'`, `'why?'`, `'no!"'`, `'end.)'`;
    - `false` với `'Mr.'`, `'Dr.'`, `'U.S.'`, `'e.g.'`, `'i.e.'`, `'vs.'`, `'St.'`, `'3.5'`, `'well...'`, `'so…'`, `'word'`.
  - `chooseStrategy` trên fixture:
    - hai fixture `manual`, `M_RcV4WSc3k.asr.json` và `68w4SCbKwLo.asr.json` → `'punctuation'`;
    - `iG9CE55wbtY.asr.json` → `'pause'`.
  - `chooseStrategy` trên 40 từ không dấu câu, `precise=false` → `'cue'`.
  - Chiến lược `punctuation`: các từ `"Hello Mr. Smith. How are you? I am fine."`, mỗi từ cách nhau 300ms:
    - kết quả là 3 câu `["Hello Mr. Smith.", "How are you?", "I am fine."]`;
    - `id` bằng `startMs` của từ đầu câu.
  - Câu dài 40 từ, có dấu phẩy ở từ thứ 18: tách thành hai câu tại từ đó.
  - Chiến lược `pause`: các từ `precise` `"so today i want"` và `"to talk about it"`, cách nhau 900ms: ra 2 câu, câu đầu có `text === 'So today i want'`.
  - Chiến lược `cue`: 3 cue, mỗi cue 5 từ không dấu câu, `precise=false`, liền nhau: ra 3 câu, mỗi câu viết hoa chữ đầu.
  - Câu 2 từ cách câu trước 200ms và cách câu sau 2000ms: được ghép vào câu trước.
  - **Review Focus #3:** 3 giờ phụ đề tổng hợp có `precise` (khoảng 30.000 từ, cứ 12 từ có một khoảng ngừng 700ms):
    - `segment` chạy dưới 1000ms;
    - mọi câu có ≤ 25 từ và kéo dài ≤ 12000ms.
  - Với các fixture:
    - không có câu rỗng, `id` tăng nghiêm ngặt;
    - với các fixture thuộc chiến lược `punctuation`, ≥ 80% câu thỏa `isSentenceEnd(từ cuối)`;
    - mọi câu kéo dài ≤ 12000ms.
  - `applyEdits`:
    - `merge` câu `id=A` với câu sau: số câu giảm 1, `text` là hai câu nối lại, `id` vẫn là `A`;
    - `split` tại `atWordIdx=2`: ra 2 câu, câu sau có `id = words[2].startMs`;
    - các edit không hợp lệ (`id` không tồn tại, `merge` câu cuối, `atWordIdx` là 0 hoặc ≥ số từ) bị bỏ qua.

- [ ] **Step 2: Chạy và xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** `segment.ts` và `edits.ts` theo thuật toán trên. Sau khi chạy với fixture, được phép tinh chỉnh `pauseMs`, `punctuatedEveryWords` và hai hằng `ASR_WORD_MS_*`. Ghi lý do tinh chỉnh vào README của fixtures.

- [ ] **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(captions): sentence segmentation and merge/split edits"`

---

### Task 4: Chọn track phụ đề

**Files:**

- Create: `src/captions/select-track.ts`
- Test: `src/captions/select-track.test.ts`

**Interfaces:**

- Produces:

```ts
export interface RawCaptionTrack { baseUrl: string; languageCode: string; kind?: string; vssId: string; name?: { simpleText?: string; runs?: { text: string }[] } }
export function toCaptionTrack(raw: RawCaptionTrack): CaptionTrack; // kind: raw.kind === 'asr' ? 'asr' : 'manual'
export type TrackWarning = 'notEnglishAudio';
export function originalLanguage(tracks: CaptionTrack[], audioTrackIds: string[]): string | null;
// id kết thúc '.4' → phần ngôn ngữ trước dấu '.'; nếu không có, đúng một track asr → languageCode của nó; còn lại null
export function selectTrack(tracks: CaptionTrack[], audioTrackIds?: string[]): { track: CaptionTrack | null; warning: TrackWarning | null };
// warning khi originalLanguage(...) khác null và không bắt đầu bằng 'en'
```

- [ ] **Step 1: Viết test hỏng**
  - Có `[asr en, manual en-GB, manual en]`: chọn `manual en`.
  - Có `[manual en-GB, manual en-US]`: chọn `en-US`.
  - Có `[manual en-AU]`: chọn `en-AU`.
  - Chỉ có `[asr en]`: chọn track đó, `warning` là `null`.
  - Có `[asr ko, manual en]`, không có audio track: chọn `manual en`, `warning` là `'notEnglishAudio'`.
  - Video lồng tiếng tự động `[asr ar, asr en, asr fr]` với audio `['ar.10','en-US.4','fr-FR.10']`: chọn `asr en`, `warning` là `null`.
  - Cùng các track đó nhưng không có audio track: `warning` là `null` (có nhiều track asr nên không xác định được).
  - Có `[manual en]` với audio `['ko.4']`: `warning` là `'notEnglishAudio'`.
  - Có `[manual fr]`: `track` là `null`.
  - Track có `baseUrl` chứa `tlang=` thì luôn bị loại.
  - `toCaptionTrack` lấy `name` từ `simpleText`, nếu không có thì nối `runs`.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(captions): english track selection"`

---

### Task 5: Chấm điểm

**Files:**

- Create: `src/scoring/numbers.ts`, `normalize.ts`, `align.ts`, `check.ts`, `mask.ts`, `ime.ts`
- Test: `src/scoring/*.test.ts` tương ứng

**Interfaces:**

- Produces:

```ts
// numbers.ts — số nguyên 0–100 viết bằng chữ
export function parseNumberWords(parts: string[], start: number): { value: number; length: number } | null;
// normalize.ts
export interface CanonToken { value: string; displayIdx: number[] }
export function canonicalize(tokens: string[]): CanonToken[];
// align.ts — Levenshtein mức từ; khi hòa ưu tiên match > sub > del > ins
export type AlignOp = { type: 'match' | 'sub'; ref: number; hyp: number } | { type: 'del'; ref: number } | { type: 'ins'; hyp: number };
export function alignWords(ref: string[], hyp: string[]): AlignOp[];
// check.ts
export type WordStatus = 'correct' | 'wrong' | 'ignored';
export interface CheckResult { statuses: WordStatus[]; allCorrect: boolean; correctCount: number; totalCount: number }
export function checkAnswer(displayTokens: string[], input: string, ignoredIdx: readonly number[]): CheckResult;
// mask.ts
export function letterCount(token: string): number;               // \p{L}|\p{N}
export function maskToken(token: string, revealedLetters: number): string;
// ime.ts
export function hasVietnameseDiacritics(s: string): boolean;
```

**Quy tắc `canonicalize`** (áp dụng cho từng display token, theo thứ tự):

1. Chuyển về chữ thường.
2. Bỏ các dấu nháy `' ’ ‘ \``.
3. Thay các dấu gạch `- – —` bằng khoảng trắng.
4. Bỏ mọi ký tự không thuộc `\p{L}\p{N}`, rồi bỏ các phần rỗng.
5. Gộp các chuỗi số viết bằng chữ thành chữ số: `twenty one` → `21`. `displayIdx` của kết quả là hợp các `displayIdx` của những phần được gộp.

**Quy tắc `checkAnswer`:**

- Một display token là đúng khi **mọi** canon token phủ lên nó đều khớp (`match`).
- Token không có canon token nào (ví dụ `—`) không được tính và không bao giờ bị che.
- Các từ được bỏ qua có trạng thái `'ignored'` và không được tính vào tổng.

- [ ] **Step 1: Viết test hỏng**
  - `canonicalize(['Don’t','well-known','Twenty-one','10.'])`:
    - `value` lần lượt là `['dont','well','known','21','10']`;
    - `displayIdx` lần lượt là `[[0],[1],[1],[2],[3]]`.
  - `canonicalize(['twenty','one','ten'])`:
    - `value` là `['21','10']`;
    - `displayIdx` là `[[0,1],[2]]`.
  - `alignWords(['a','b','c','d'], ['a','c','d'])` trả về `[match 0/0, del 1, match 2/1, match 3/2]`.
  - `checkAnswer(['So','today','I','want','to','talk','to','you','about','something','that','changed','my','life.'], 'so today i want to talk to you about some thing that change my life', [])`:
    - `statuses[9] === 'wrong'` và `statuses[11] === 'wrong'`, các từ còn lại `'correct'`;
    - `correctCount === 12`, `totalCount === 14`, `allCorrect === false`.
  - Tương đương:
    - `checkAnswer(['I','have','10','apples.'], 'I have ten apples', []).allCorrect === true`;
    - `checkAnswer(["I'm",'here.'], 'I am here', []).allCorrect === false`.
  - **Review Focus #1:**
    - `'  DON’T\n stop. '` khớp `["Don't", 'stop.']`;
    - `checkAnswer(['Hi.'], '', [])` cho `correctCount === 0`;
    - phần gõ `'!!!'` cho kết quả giống phần gõ rỗng.
  - Bỏ qua từ: `checkAnswer(['a','b'], 'a', [1])` cho `statuses[1] === 'ignored'`, `totalCount === 1`, `allCorrect === true`.
  - `maskToken`:
    - `maskToken('changed', 0) === '*******'`;
    - `maskToken('changed', 2) === 'ch*****'`;
    - `maskToken("don't", 0) === '****'`;
    - `maskToken('life.', 0) === '****'`.
  - `hasVietnameseDiacritics`:
    - `'wá'` → `true`;
    - `'đi'` → `true`;
    - `'want'` → `false`.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(scoring): word-level alignment scoring, masking, IME detection"`

---

### Task 6: Máy trạng thái phiên luyện, thống kê, khớp lại tiến độ

**Files:**

- Create: `src/session/types.ts`, `reducer.ts`, `stats.ts`, `reconcile.ts`, `src/storage/schema.ts` (chỉ chứa kiểu dữ liệu và `DEFAULT_SETTINGS`, nội dung đúng như khối `schema.ts` ở mục Interfaces của Task 7)
- Test: `src/session/reducer.test.ts`, `stats.test.ts`, `reconcile.test.ts`

**Interfaces:**

- Consumes:
  - `Sentence`, `TrackKind`, `TrackRef`, `CaptionTrack` (Task 2);
  - `SegEdit`, `applyEdits` (Task 3);
  - `checkAnswer`, `CheckResult`, `letterCount` (Task 5).
- Produces:

```ts
export type SentenceStatus = 'attempted' | 'done' | 'revealed' | 'skipped';
export interface SentenceProgress { status: SentenceStatus; firstCheckCorrect: number; firstCheckTotal: number; ignoredWordIdx?: number[] }
export interface SessionState {
  kind: TrackKind; baseSentences: Sentence[]; edits: SegEdit[]; sentences: Sentence[];
  index: number; input: string; lastCheck: CheckResult | null; checkedInput: string | null;
  answerShown: boolean; hints: Record<number, number>; progress: Record<number, SentenceProgress>;
}
export type SessionAction =
  | { type: 'input'; value: string } | { type: 'enter' } | { type: 'hint' } | { type: 'reveal' }
  | { type: 'skip' } | { type: 'prev' } | { type: 'goto'; index: number }
  | { type: 'ignoreWord'; wordIdx: number } | { type: 'merge' } | { type: 'split'; atWordIdx: number };
export type SessionEffect = { type: 'play'; sentence: Sentence } | { type: 'persist' };
export function createSession(base: Sentence[], kind: TrackKind, saved?: { progress: Record<number, SentenceProgress>; edits: SegEdit[]; currentSentenceId: number | null }): SessionState;
export function reduce(s: SessionState, a: SessionAction): { state: SessionState; effects: SessionEffect[] };
export function currentSentence(s: SessionState): Sentence;
export function toVideoProgress(s: SessionState, meta: { videoId: string; title: string; track: TrackRef }, now: number): VideoProgress;
// stats.ts
export interface VideoStats { completed: number; total: number; percent: number; accuracy: number | null } // percent, accuracy: số nguyên 0–100
export function computeStats(progress: Record<number, SentenceProgress>, total: number): VideoStats;
// reconcile.ts
export const RECONCILE_TOLERANCE_MS = 500;
export function reconcileProgress(saved: VideoProgress, base: Sentence[], track: CaptionTrack): { progress: VideoProgress; trackChanged: boolean };
```

**Quy tắc reducer:**

- **Vào một câu** (qua `goto`, `prev`, `skip`, chuyển câu bằng `enter`, `merge` hay `split`):
  - đặt `input=''`, `lastCheck=null`, `checkedInput=null`, `hints={}`;
  - đặt `answerShown = status ∈ {done, revealed}`.
- **`enter`:**
  - Được sang câu sau khi `(lastCheck?.allCorrect && checkedInput === input)` hoặc `(answerShown && input.trim() === '')`. Khi đó, nếu không phải câu cuối thì `index+1` và phát hiệu ứng `[play, persist]`; nếu là câu cuối thì không làm gì.
  - Nếu không sang câu: phần gõ rỗng (sau khi `trim`) thì không làm gì.
  - Trường hợp còn lại thì chấm câu:
    - lần kiểm tra đầu (`firstCheckTotal` bằng 0 hoặc chưa có) thì ghi `firstCheck*` và `status 'attempted'` (nếu câu chưa có status);
    - nếu `allCorrect` thì `status = (status === 'revealed') ? 'revealed' : 'done'`;
    - phát hiệu ứng `[persist]`.
- **`hint`:**
  - đích là từ đầu tiên có trạng thái `wrong` trong `lastCheck`; nếu chưa kiểm tra lần nào thì là từ đầu tiên có chữ cái;
  - tăng `hints[idx]`, tối đa bằng `letterCount`;
  - không phát `persist`.
- **`reveal`:** `answerShown=true`. Nếu status khác `done` thì đổi thành `'revealed'`. Phát `[persist]`.
- **`skip`:** nếu status không phải `done` hay `revealed` thì đổi thành `'skipped'`, giữ nguyên `firstCheck*`. Sau đó sang câu kế (câu cuối thì đứng yên). Phát `[play, persist]`.
- **`prev`:** về câu trước (nếu `index > 0`) và phát `[play, persist]`.
- **`goto`:** sang câu chỉ định và phát `[play, persist]`.
- **`toVideoProgress`:**
  - `currentSentenceId = currentSentence(s).id`;
  - `sentences = s.progress`, `segmentationEdits = s.edits`;
  - `sentenceCount = s.sentences.length`, `updatedAt = now`.
- **`ignoreWord`:**
  - chỉ có tác dụng khi `lastCheck.statuses[wordIdx] === 'wrong'`;
  - thêm từ đó vào `ignoredWordIdx` rồi chấm lại `checkedInput`;
  - nếu `allCorrect` thì status chuyển sang `done` (trừ khi đang là `revealed`);
  - phát `[persist]`.
- **`merge`:**
  - không có tác dụng ở câu cuối;
  - thêm edit, tính lại `sentences`, xóa tiến độ của cả hai câu cũ;
  - phát `[persist]`.
- **`split`:**
  - chỉ có tác dụng khi status ∈ {done, revealed} và `1 ≤ atWordIdx < số từ`;
  - hai nửa nhận status của câu cũ, với `firstCheck*` = 0 và bỏ `ignoredWordIdx`;
  - phát `[persist]`.
- **`createSession`** đặt `index` vào câu có `id === currentSentenceId`; nếu không tìm thấy thì về 0.

- [ ] **Step 1: Viết test hỏng**, mỗi quy tắc ở trên một test. Bắt buộc có các test sau:
  - Gõ sai rồi `enter`: `status 'attempted'`, `firstCheckCorrect < firstCheckTotal`.
  - Gõ đúng rồi `enter`: `done`. `Enter` lần nữa: `index+1` và hiệu ứng `play` của câu mới.
  - Gõ sai, sửa đúng, `enter`: `firstCheck*` vẫn là kết quả của lần đầu.
  - Phần gõ rỗng rồi `enter`: state không đổi, không có hiệu ứng (Review Focus #1).
  - `reveal` rồi `enter` với ô trống: sang câu sau, status vẫn `'revealed'`.
  - `skip` trên câu `done`: status vẫn `done`.
  - `hint` hai lần trên từ `changed`: `hints[idx] === 2`.
  - `merge`, sau đó `split` trên câu `done`: cả hai nửa có `status 'done'` và `firstCheckTotal === 0`.
  - `computeStats({1:{done,8,10},2:{revealed,0,5},3:{skipped,0,0}}, 4)`:
    - `completed 1`, `percent 25`;
    - `accuracy = round(8/15*100) = 53`.
  - `computeStats({}, 0)`: `percent 0`, `accuracy null`.
  - `toVideoProgress` sau một lần `goto` đến câu thứ 3: `currentSentenceId` bằng `id` của câu thứ 3, và `sentenceCount` bằng số câu sau khi áp dụng edit.
  - `reconcileProgress`:
    - cùng `vssId`: không đổi, `trackChanged false`;
    - khác `vssId`: câu mới có `id` lệch ≤ 500ms so với câu cũ thì nhận status cũ, lệch 600ms thì không nhận;
    - `segmentationEdits` thành `[]`, `trackChanged true`;
    - `currentSentenceId` chuyển sang `id` mới gần nhất.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(session): dictation session reducer, stats and progress reconciliation"`

---

### Task 7: Lưu trữ

**Files:**

- Create: `src/storage/settings.ts`, `progress.ts`, `caption-cache.ts` (dùng `schema.ts` đã tạo ở Task 6)
- Test: `src/storage/*.test.ts` (dùng `fakeBrowser` từ `wxt/testing/fake-browser`, gọi `fakeBrowser.reset()` trong `beforeEach`)

**Interfaces:**

- Produces:

```ts
// schema.ts
export type Layout = 'side' | 'below';
export type PlaybackRate = 0.5 | 0.75 | 1;
export interface Settings { layout: Layout; playbackRate: PlaybackRate; uiLanguage: 'auto' | 'vi' | 'en' }
export const DEFAULT_SETTINGS: Settings = { layout: 'side', playbackRate: 1, uiLanguage: 'auto' };
export interface VideoProgress {
  videoId: string; title: string; track: TrackRef; sentenceCount: number; currentSentenceId: number | null;
  sentences: Record<number, SentenceProgress>; segmentationEdits: SegEdit[]; updatedAt: number;
}
// settings.ts  — key 'local:settings'
export function getSettings(): Promise<Settings>;
export function updateSettings(patch: Partial<Settings>): Promise<Settings>;
export function watchSettings(cb: (s: Settings) => void): () => void;
// progress.ts — key `local:progress:${videoId}`
export function loadProgress(videoId: string): Promise<VideoProgress | null>;
export function saveProgress(p: VideoProgress): Promise<void>;
export function listProgress(): Promise<VideoProgress[]>; // updatedAt giảm dần
export function deleteProgress(videoId: string): Promise<void>;
// caption-cache.ts — key `local:captions:${videoId}:${vssId}`, value { json3, lastUsedAt }
export const CAPTION_CACHE_MAX = 50;
export function getCachedCaptions(videoId: string, vssId: string): Promise<Json3 | null>; // cập nhật lastUsedAt
export function putCachedCaptions(videoId: string, vssId: string, json3: Json3): Promise<void>; // giữ tối đa 50 mục, bỏ mục có lastUsedAt cũ nhất
```

- [ ] **Step 1: Viết test hỏng**
  - `getSettings()` khi chưa có gì trả về `DEFAULT_SETTINGS`.
  - `updateSettings({layout:'below'})` giữ nguyên các trường khác.
  - `watchSettings` được gọi khi có `update`.
  - Lưu rồi tải lại tiến độ cho ra dữ liệu giống hệt.
  - `listProgress` trả về các video theo `updatedAt` giảm dần và không lẫn key của settings hay captions.
  - `deleteProgress` xóa đúng một video.
  - **Review Focus #5:**
    - `put` 51 mục với `lastUsedAt` tăng dần (dùng fake timer): mục đầu tiên bị xóa, còn 50 mục;
    - `get` một mục cũ sẽ làm mới nó, nên mục đó không bị xóa ở lần dọn tiếp theo.

- [ ] **Step 2: Chạy và xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** bằng `storage` từ `#imports`. `listProgress` và việc dọn bộ đệm dùng `storage.snapshot('local')` để lọc theo tiền tố key; test xác nhận dạng key trả về.

- [ ] **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(storage): settings, per-video progress and caption cache"`

---

### Task 8: Phía MAIN world — bắt timedtext, API player, bridge

**Files:**

- Create: `src/youtube/bridge-protocol.ts`, `interceptor.ts`, `player-api.ts`, `bridge-main.ts`, `bridge-client.ts`, `entrypoints/youtube-main.content.ts`
- Test: `src/youtube/interceptor.test.ts`, `src/youtube/bridge.test.ts`

**Interfaces:**

- Consumes: `TrackRef` (Task 2), `RawCaptionTrack` (Task 4).
- Produces:

```ts
// bridge-protocol.ts
export const BRIDGE_CHANNEL = 'dictation-practice/v1';
export interface CapturedTimedtext { url: string; body: string }
export interface PlayerInfo { videoId: string; title: string; captionTracks: RawCaptionTrack[]; audioTrackIds: string[] } // audioTracks[].audioTrackId
export type ToMain =
  | { kind: 'hello' }
  | { kind: 'getPlayerResponse'; reqId: string } | { kind: 'getCaptured'; reqId: string }
  | { kind: 'enableCaptions'; reqId: string; track: TrackRef } | { kind: 'restoreCaptions'; reqId: string }
  | { kind: 'setRate'; reqId: string; rate: number };
export type FromMain = { kind: 'reply'; reqId: string; ok: boolean; data?: unknown; error?: string } | { kind: 'timedtext'; capture: CapturedTimedtext };
export interface Envelope<T> { channel: typeof BRIDGE_CHANNEL; nonce: string; dir: 'toMain' | 'fromMain'; msg: T }
// interceptor.ts
export function isTimedtextUrl(url: string): boolean; // path /api/timedtext và không có tham số tlang
export function installTimedtextInterceptor(win: Window & typeof globalThis, onCapture: (c: CapturedTimedtext) => void): () => void;
// player-api.ts
export interface YtPlayer { getPlayerResponse?(): any; loadModule?(m: string): void; unloadModule?(m: string): void; getOption?(m: string, k: string, o?: unknown): any; setOption?(m: string, k: string, v: unknown): void; setPlaybackRate?(r: number): void }
export function getPlayer(doc: Document): YtPlayer | null;            // #movie_player
export function readPlayerInfo(p: YtPlayer): PlayerInfo | null;
export function isCcButtonOn(doc: Document): boolean | null;          // .ytp-subtitles-button[aria-pressed]; null nếu không có nút
export function enableCaptionTrack(p: YtPlayer, doc: Document, track: TrackRef): boolean;
// lần gọi đầu mỗi phiên ghi nhớ isCcButtonOn(doc); rồi unloadModule → loadModule → setOption('captions','track', phần tử khớp
// languageCode + kind trong getOption('captions','tracklist',{includeAsr:true})); false nếu không có phần tử khớp
export function restoreCaptions(p: YtPlayer, doc: Document): void;
// lúc đầu CC tắt và nút đang bật → click nút CC; lúc đầu CC bật → không làm gì. Xóa trạng thái đã ghi nhớ
// bridge-main.ts
export function startMainBridge(win: Window & typeof globalThis): () => void; // gắn interceptor + bộ đệm vòng 10 capture gần nhất
// bridge-client.ts
export interface MainBridge {
  getPlayerInfo(): Promise<PlayerInfo | null>; getCaptured(): Promise<CapturedTimedtext[]>;
  enableCaptions(track: TrackRef): Promise<boolean>; restoreCaptions(): Promise<void>; setRate(rate: number): Promise<void>;
  onTimedtext(cb: (c: CapturedTimedtext) => void): () => void; dispose(): void;
}
export const BRIDGE_TIMEOUT_MS = 3000;
export function connectMainBridge(win: Window, nonce?: string): MainBridge; // gửi hello kèm nonce = crypto.randomUUID()
```

**Quy tắc bridge:**

- Phía MAIN chỉ chấp nhận gói `hello` **đầu tiên** và lưu nonce của gói đó. Từ đó trở đi, MAIN chỉ xử lý những gói có `event.source === win`, đúng `channel`, `dir` và `nonce`. Phía client kiểm tra theo cách tương tự.
- Interceptor ghi vào bộ đệm ngay từ `document_start`, nhưng chỉ đẩy sự kiện `timedtext` sang ISOLATED sau khi đã nhận `hello`.
- Trong interceptor:
  - XHR là đường chính (trình phát dùng XHR): ghi URL ở `open` (lưu bằng WeakMap) và đọc `responseText` khi có sự kiện `load`, chỉ với `responseType` là `''` hoặc `'text'`;
  - `fetch` (phòng khi YouTube đổi) lấy body bằng `response.clone().text()`;
  - mọi đoạn đều nằm trong `try/catch` và không bao giờ ném lỗi ra ngoài.

- [ ] **Step 1: Viết test hỏng**
  - `isTimedtextUrl`:
    - `'https://www.youtube.com/api/timedtext?v=x&lang=en'` → `true`;
    - `'/api/timedtextx'` → `false`;
    - `'https://www.youtube.com/api/timedtext?v=x&lang=en&tlang=vi'` → `false`.
  - Interceptor với `fetch` giả:
    - response gốc trả về cho trang **là cùng một object** (`toBe`);
    - `onCapture` nhận đúng `url` và `body`;
    - URL khác thì không gọi `onCapture`;
    - nếu `onCapture` ném lỗi, `fetch` của trang vẫn resolve bình thường.
  - Interceptor với XHR (`XMLHttpRequest` giả): khi `load` xảy ra, `onCapture` được gọi với URL đã ghi ở `open` và `responseText`; `responseType = 'json'` thì không gọi.
  - `player-api` với player và DOM giả:
    - `isCcButtonOn`: `aria-pressed="true"` → `true`, `"false"` → `false`, không có nút → `null`;
    - `enableCaptionTrack` gọi theo đúng thứ tự `unloadModule`, `loadModule`, `setOption` với phần tử tracklist khớp; `getOption` được gọi với `{ includeAsr: true }`;
    - không có phần tử khớp → trả về `false`;
    - CC tắt lúc đầu, nút đang bật → `restoreCaptions` click nút đúng một lần; CC bật lúc đầu → không click.
  - Bridge (cả hai phía chạy trên cùng một `window` của happy-dom, `getPlayer` dùng stub):
    - `getPlayerInfo()` trả về dữ liệu của stub;
    - gói mang nonce sai bị bỏ qua: request không có trả lời và bị reject sau `BRIDGE_TIMEOUT_MS` (dùng fake timer);
    - một `hello` thứ hai từ "trang" không thay được nonce;
    - capture xảy ra trước `hello` được trả về qua `getCaptured()`;
    - `getPlayerInfo()` trả về `audioTrackIds` đọc từ `captions.playerCaptionsTracklistRenderer.audioTracks`.

- [ ] **Step 2: Chạy và xác nhận FAIL.**

- [ ] **Step 3: Cài đặt.** `entrypoints/youtube-main.content.ts` = `defineContentScript({ matches: ['*://www.youtube.com/*'], world: 'MAIN', runAt: 'document_start', main() { startMainBridge(window) } })`. Tên API của player lấy theo kết quả Task 1.

- [ ] **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Kiểm tra thủ công.**
  1. Sửa tạm `entrypoints/youtube.content/index.tsx`: khi `localStorage.dpDebug === '1'`, gọi `connectMainBridge(window)` và đăng ký `onTimedtext(c => console.debug('[dp] timedtext', c.url.length, c.body.length))`.
  2. `npm run build`, rồi Load unpacked `.output/chrome-mv3` tại `chrome://extensions`.
  3. Mở video TED và chạy `localStorage.dpDebug = '1'` trong console. Tải lại trang, rồi bật CC bằng tay. Kỳ vọng thấy dòng log `[dp] timedtext` với body dài hơn 0.
  4. Để CC bật và tải lại trang: dòng log xuất hiện ngay khi trang tải, không cần thao tác (bộ đệm từ `document_start`).
  5. Xóa `dpDebug` và xem video bình thường: không có lỗi nào trong console.

- [ ] **Step 6: Commit.** `git commit -m "feat(youtube): MAIN-world timedtext interceptor and nonce-guarded bridge"`

---

### Task 9: Nguồn phụ đề (ISOLATED)

**Files:**

- Create: `src/captions/source.ts`
- Test: `src/captions/source.test.ts`

**Interfaces:**

- Consumes: `MainBridge`, `CapturedTimedtext` (Task 8); `getCachedCaptions`, `putCachedCaptions` (Task 7); `CaptionTrack`, `Json3` (Task 2).
- Produces:

```ts
export class CaptionFetchError extends Error {}
export const CAPTION_WAIT_MS = 8000;
export function matchesTrack(url: string, videoId: string, track: TrackRef): boolean; // v, lang khớp; kind=asr khi và chỉ khi asr; không có tlang
export function toJson3Url(url: string): string;                                      // đặt fmt=json3, giữ các tham số khác
export function parseJson3Body(body: string): Json3 | null;                            // null nếu không phải JSON hoặc không có events[]
export interface CaptionSourceDeps { bridge: MainBridge; fetch: typeof fetch; cache: { get: typeof getCachedCaptions; put: typeof putCachedCaptions }; waitMs?: number }
export function loadCaptions(videoId: string, track: CaptionTrack, deps: CaptionSourceDeps, signal?: AbortSignal): Promise<Json3>;
```

**Thứ tự lấy phụ đề:**

1. Bộ đệm phụ đề.
2. `bridge.getCaptured()` tìm capture khớp với track.
3. `bridge.enableCaptions(track)`, rồi chờ `onTimedtext` khớp, tối đa `waitMs`.
4. Với capture tìm được: dùng `parseJson3Body(body)`; nếu ra `null` (ví dụ body là XML hoặc rỗng) thì gọi `fetch(toJson3Url(capture.url))` với `credentials: 'include'`.
5. Nếu vẫn không có: ném `CaptionFetchError`. **Không gọi `track.baseUrl`**: thử nghiệm cho thấy nó luôn trả về rỗng (spec mục 5.2).

Khi thành công thì ghi vào bộ đệm. Khi bị hủy thì reject với `DOMException` tên `'AbortError'`, đồng thời không ghi bộ đệm.

- [ ] **Step 1: Viết test hỏng**, dùng bridge, fetch và cache giả.
  - Có trong bộ đệm: không gọi bridge.
  - Bộ đệm của bridge có capture khớp với body json3: dùng body đó và ghi bộ đệm.
  - Body là XML: gọi `fetch` với URL đã bắt được, đổi thành `fmt=json3`, các tham số khác giữ nguyên (kể cả `pot`).
  - `toJson3Url('…/api/timedtext?v=x&fmt=srv3&pot=abc')` chứa `fmt=json3` và `pot=abc`, không còn `srv3`.
  - Capture không có `events` và fetch lại cũng rỗng: reject với `CaptionFetchError`.
  - Hết `waitMs` mà không có capture: reject với `CaptionFetchError`, và `fetch` không được gọi lần nào (không thử `baseUrl`).
  - Capture có `tlang=vi` nằm trong bộ đệm của bridge: bị bỏ qua.
  - `matchesTrack`: không khớp khi URL thiếu `kind=asr` mà track là `asr`, và khi URL có `tlang=vi`.
  - **Review Focus #4:** gọi `abort()` trong lúc đang chờ thì reject với `AbortError`, và `cache.put` không được gọi.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(captions): caption loading via player capture with fallbacks"`

---

### Task 10: Điều khiển video

**Files:**

- Create: `src/player/video-port.ts`, `src/player/sentence-player.ts`
- Test: `src/player/sentence-player.test.ts`

**Interfaces:**

- Produces:

```ts
export interface PlayerPort { currentTimeMs(): number; seekMs(ms: number): void; play(): void; pause(): void; isAdShowing(): boolean; onFrame(cb: () => void): () => void }
export function createVideoPort(doc: Document, win: Window): PlayerPort; // #movie_player video.html5-main-video; ad: #movie_player.ad-showing; requestAnimationFrame
export const LEAD_IN_MS = 100, TAIL_MS = 200, USER_JUMP_TOLERANCE_MS = 1000;
export class SentencePlayer {
  constructor(port: PlayerPort);
  play(range: { startMs: number; endMs: number }): void;
  cancel(): void;
  readonly active: boolean;
  dispose(): void;
}
```

**Quy tắc cho mỗi khung hình (frame) khi đang có câu được phát:**

- Đang chạy quảng cáo: không làm gì.
- `t ≥ endMs + TAIL_MS`: gọi `pause()` và kết thúc câu đang phát.
- `t < startMs − LEAD_IN_MS − TOL` hoặc `t > endMs + TAIL_MS + TOL`: coi như người học tự tua. Kết thúc câu đang phát **mà không gọi pause**.

Tốc độ phát được đặt qua `bridge.setRate` (Task 8), không đặt trong module này.

- [ ] **Step 1: Viết test hỏng** (dùng `PlayerPort` giả, tự gọi từng frame bằng tay).
  - `play({startMs:5000,endMs:8000})` gọi `seekMs(4900)` rồi `play()`.
  - Frame tại `t=8199`: chưa gọi `pause`.
  - Frame tại `t=8200`: gọi `pause`, `active === false`.
  - Đang có quảng cáo tại `t=9000`: không gọi `pause`. Hết quảng cáo, frame tại `t=8300`: gọi `pause`.
  - Người học tua tới `t=60000`: không gọi `pause`, `active === false`.
  - Gọi `play` khi đang phát một câu khác: câu mới thay câu cũ.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(player): sentence playback with auto-stop and ad/user-seek handling"`

---

### Task 11: Phím tắt

**Files:**

- Create: `src/session/hotkeys.ts`
- Test: `src/session/hotkeys.test.ts`

**Interfaces:**

- Produces:

```ts
export type HotkeyCommand = 'replay' | 'next' | 'prev' | 'enter';
export interface KeyEventLike { type: 'keydown' | 'keyup' | 'keypress'; key: string; code: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey: boolean; isComposing: boolean; keyCode?: number; repeat?: boolean }
export interface KeyContext { inPanelInput: boolean; inOtherEditable: boolean }
export interface KeyDecision { command: HotkeyCommand | null; preventDefault: boolean; stopPropagation: boolean }
export function createHotkeyMachine(): { handle(e: KeyEventLike, ctx: KeyContext): KeyDecision };
export function installHotkeys(win: Window, host: HTMLElement, onCommand: (c: HotkeyCommand) => void): () => void;
// listener ở capture phase trên window cho keydown/keyup/keypress; ctx lấy từ e.composedPath()
```

**Quy tắc:**

- Khi `inOtherEditable`: không có lệnh nào, không chặn sự kiện, và xóa trạng thái chờ của `Ctrl`.
- `keydown` của `Control` (không phải `repeat`) bật trạng thái chờ. `keydown` của bất kỳ phím nào khác thì xóa trạng thái chờ. `keyup` của `Control` khi đang chờ thì cho ra `'replay'`.
- `keydown` có `altKey && !ctrlKey && !metaKey`:
  - `code 'Period'` cho ra `'next'`;
  - `code 'Comma'` cho ra `'prev'`;
  - cả hai đều kèm `preventDefault`.
- `keydown` của `'Enter'` khi `inPanelInput && !isComposing && keyCode !== 229 && !shiftKey` cho ra `'enter'`, kèm `preventDefault`.
- Khi `inPanelInput`: mọi sự kiện phím đều có `stopPropagation: true`, để phím tắt của YouTube không nhận được.

- [ ] **Step 1: Viết test hỏng**
  - Nhấn rồi thả `Ctrl`: ra `'replay'`.
  - `Ctrl+V` (keydown Control, keydown v, keyup Control): không có lệnh.
  - `Alt+.` với `code 'Period'`: ra `'next'`, kèm `preventDefault`.
  - Trên Mac, `key` là `'≥'` nhưng `code` vẫn là `'Period'`: vẫn ra `'next'`.
  - `Enter` khi `isComposing`: không có lệnh.
  - Gõ `k` trong ô của panel: `stopPropagation` và không có lệnh.
  - Gõ `k` trong ô tìm kiếm của YouTube: không chặn.
  - `installHotkeys` (happy-dom, ô input nằm trong shadow root của host): một listener `keydown` ở bubble phase trên `document` **không** nhận được phím `k` gõ trong ô.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(session): hotkeys with YouTube shortcut isolation"`

---

### Task 12: Đa ngôn ngữ

**Files:**

- Create: `src/i18n/messages.ts`, `src/i18n/index.ts`
- Test: `src/i18n/i18n.test.ts`

**Interfaces:**

- Produces:

```ts
export type Lang = 'vi' | 'en';
export type MessageKey = keyof typeof messages.en;
export const messages: { en: Record<string, string>; vi: Record<string, string> };
export function resolveLang(setting: 'auto' | Lang, navigatorLang: string): Lang; // auto: bắt đầu bằng 'vi' → vi, còn lại → en
export type T = (key: MessageKey, params?: Record<string, string | number>) => string; // thay {name}
export function createT(lang: Lang): T;
```

**Bộ chữ** (key: vi / en). Các key khác thì người thực hiện tự thêm theo cùng phong cách.

| key | vi | en |
| --- | --- | --- |
| startButton | Luyện chép | Dictation |
| sentenceCounter | Câu {n} / {total} | Sentence {n} / {total} |
| trackManual | Phụ đề do người làm | Human captions |
| trackAsr | Phụ đề tự động: đáp án có thể sai vài từ | Auto captions: the answer may have a few wrong words |
| noEnglishCaptions | Video này không có phụ đề tiếng Anh | This video has no English captions |
| notEnglishAudio | Video này có vẻ không nói tiếng Anh | This video doesn't seem to be in English |
| captionLoadFailed | Không tải được phụ đề. Hãy thử lại. | Couldn't load captions. Please try again. |
| resumeQuestion | Tiếp tục từ câu {n}? | Continue from sentence {n}? |
| resumeContinue / resumeRestart | Tiếp tục / Học lại từ đầu | Continue / Start over |
| replay / check / hint / reveal / skip | Nghe lại / Kiểm tra / Gợi ý 1 chữ / Xem đáp án / Bỏ qua | Replay / Check / Hint / Show answer / Skip |
| swapLayout / exit | ⇄ Đổi vị trí / Thoát | ⇄ Move panel / Exit |
| mergeNext / splitHere | Ghép với câu sau / Tách câu | Merge with next / Split sentence |
| ignoreWordTip | Bấm vào từ bị che để bỏ qua từ này | Click a hidden word to skip it |
| imeWarning | Có vẻ bạn đang bật bộ gõ tiếng Việt | It looks like a Vietnamese input method is on |
| tracksChanged | Phụ đề của video đã thay đổi | This video's captions have changed |
| saveFailed | Không lưu được tiến độ | Couldn't save your progress |
| videoComplete | Hoàn thành video! | Video complete! |
| popupTitle / popupEmpty | Video đang học / Chưa có video nào | Videos in progress / No videos yet |
| deleteProgress / uiLanguage | Xóa tiến độ / Ngôn ngữ giao diện | Delete progress / Interface language |
| accuracy | Chính xác {n}% | {n}% accurate |

- [ ] **Step 1: Viết test hỏng**
  - `en` và `vi` có cùng tập key.
  - `createT('vi')('sentenceCounter', {n:12,total:148}) === 'Câu 12 / 148'`.
  - `resolveLang`:
    - `('auto','vi-VN')` → `'vi'`;
    - `('auto','fr')` → `'en'`;
    - `('en','vi')` → `'en'`.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(i18n): vi/en messages"`

---

### Task 13: Các thành phần giao diện

**Files:**

- Create: `src/ui/DictationPanel.tsx`, `ResultLine.tsx`, `SentenceList.tsx`, `ProgressBar.tsx`, `ResumePrompt.tsx`, `StartButton.tsx`, `panel.css`
- Test: `src/ui/*.test.tsx` (dùng `@testing-library/preact`)

**Interfaces:**

- Consumes: `SessionState`, `SessionAction`, `currentSentence`, `computeStats` (Task 6); `maskToken`, `hasVietnameseDiacritics`, `CheckResult` (Task 5); `T` (Task 12); `Layout`, `PlaybackRate` (`schema.ts`); `TrackKind` (Task 2).
- Produces:

```ts
export type NoticeKey = 'notEnglishAudio' | 'tracksChanged' | 'saveFailed';
export interface DictationPanelProps {
  layout: Layout; dark: boolean; t: T; state: SessionState; trackKind: TrackKind; notices: NoticeKey[];
  rate: PlaybackRate; resume: { sentenceNumber: number } | null;
  dispatch(a: SessionAction): void; onReplay(): void; onRate(r: PlaybackRate): void;
  onSwapLayout(): void; onExit(): void; onResume(choice: 'continue' | 'restart'): void;
}
export function DictationPanel(p: DictationPanelProps): JSX.Element;
export function ResultLine(p: { tokens: string[]; check: CheckResult | null; answerShown: boolean; hints: Record<number, number>; onIgnore(idx: number): void }): JSX.Element | null;
export const LIST_WINDOW = 100;
export function SentenceList(p: { state: SessionState; onGoto(i: number): void; t: T }): JSX.Element;
export function StartButton(p: { t: T; active: boolean; onToggle(): void }): JSX.Element;
```

**Hành vi:**

- **Bố cục `side`:** tiêu đề "Câu x / N" kèm nhãn loại phụ đề; nút ▶ Nghe lại, tốc độ (0.5/0.75/1), ⏮; ô gõ; `ResultLine`; các nút Kiểm tra / Gợi ý / Xem đáp án / Bỏ qua; thanh tiến độ; `SentenceList` luôn mở.
- **Bố cục `below`:**
  - hàng trên: bộ đếm và các nút điều khiển, góc phải là ⇄;
  - tiếp theo là ô gõ và `ResultLine`;
  - hàng dưới: các nút hành động và `ProgressBar`. `SentenceList` ẩn cho đến khi bấm `ProgressBar`.
- **`ResultLine`:**
  - chỉ render khi `check !== null` hoặc `answerShown`;
  - `answerShown` thì hiện toàn bộ chữ gốc;
  - từ `correct` và `ignored` hiện chữ gốc;
  - từ `wrong` hiện `maskToken(token, hints[i] ?? 0)` dưới dạng một nút bấm, bấm vào thì gọi `onIgnore(i)`.
- **`SentenceList`:**
  - chỉ render các câu trong cửa sổ `[index − 30, index + 70]`, cộng nút "…" ở hai đầu để dịch cửa sổ;
  - câu `done`/`revealed` hiện chữ;
  - câu đang học và câu chưa học hiện `maskToken` của từng từ.
- **Nút "Ghép với câu sau"** luôn hiện, trừ ở câu cuối. **Nút "Tách câu"** chỉ hiện khi `answerShown`; khi đó bấm vào khoảng giữa hai từ trong `ResultLine` sẽ gửi `split`.
- **`imeWarning`** hiện khi `hasVietnameseDiacritics(state.input)`.
- **`videoComplete`** hiện khi `computeStats(...).completed === total`.
- **Gốc của panel** có `data-theme="dark"` khi `dark`. `panel.css` dùng font Roboto và các biến màu cho chế độ sáng/tối, theo bản phác `layout-v2.html`.
- **Ô gõ chỉ gửi `{type:'input'}`.** Mọi phím đều do Task 11 xử lý.

- [ ] **Step 1: Viết test hỏng**
  - Hiện `Câu 12 / 148`.
  - Sau khi chấm câu ví dụ ở Task 5:
    - `ResultLine` có 12 từ hiện chữ;
    - có nút với chữ `*********` (9 dấu) và `*******`;
    - bấm vào nút đầu tiên gọi `dispatch({type:'ignoreWord', wordIdx:9})`.
  - Chưa kiểm tra lần nào: không có `ResultLine`.
  - `answerShown`: hiện nguyên câu.
  - **Review Focus #3:** 3000 câu với `index = 1500`: số dòng trong `SentenceList` ≤ 120.
  - Bố cục `below`: danh sách bị ẩn cho đến khi bấm thanh tiến độ.
  - `input = 'wá'`: hiện chữ `imeWarning`.
  - `ResumePrompt`: bấm "Tiếp tục" gọi `onResume('continue')`.
  - `dark=true`: gốc của panel có `data-theme="dark"`.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(ui): dictation panel, result line, windowed sentence list"`

---

### Task 14: Ghép nối trên trang YouTube (content script ISOLATED)

**Files:**

- Create: `src/youtube/dom.ts`, `src/youtube/layout.ts`, `src/youtube/page-style.ts`, `src/app/dictation-app.tsx`
- Modify: `entrypoints/youtube.content/index.tsx` (thay phần tạm của Task 1)
- Test: `src/youtube/layout.test.ts`, `src/youtube/dom.test.ts`, `src/app/dictation-app.test.tsx`

**Interfaces:**

- Consumes: mọi thứ đã có từ Task 2–13.
- Produces:

```ts
// dom.ts
export const SEL = { flexy: 'ytd-watch-flexy', secondary: '#secondary', below: '#below', player: '#movie_player', startAnchor: '#below ytd-watch-metadata #top-row' } as const;
export function getVideoIdFromUrl(href: string): string | null;   // chỉ trang /watch, tham số v
export function hasAutostartParam(href: string): boolean;          // dictation=1
export function readPageState(doc: Document): { theater: boolean; twoColumns: boolean; fullscreen: boolean }; // ytd-watch-flexy[theater], [is-two-columns_], document.fullscreenElement
export function isDarkTheme(doc: Document): boolean;               // html[dark]
// layout.ts
export function resolveLayout(saved: Layout, page: { theater: boolean; twoColumns: boolean; fullscreen: boolean }): Layout | 'hidden';
// page-style.ts — một thẻ <style id="dictation-practice-page-style"> gắn vào <head> của trang
export function setPageMode(doc: Document, mode: { active: boolean; layout: Layout | 'hidden' }): void;
// html[data-dp-active] .ytp-caption-window-container {display:none!important}
// html[data-dp-layout="side"] #secondary > :not(dictation-practice-panel) {display:none!important}
// dictation-app.tsx
export interface DictationAppDeps { ctx: ContentScriptContext; bridge: MainBridge; port: PlayerPort; now(): number }
export class DictationApp {
  constructor(deps: DictationAppDeps);
  mountStartButton(): Promise<void>;                     // createShadowRootUi name 'dictation-practice-start', anchor SEL.startAnchor, append 'last', autoMount
  start(opts: { autostart: boolean }): Promise<void>;
  stop(): Promise<void>;                                 // persist, restoreCaptions, gỡ panel và hotkeys, setPageMode inactive
  onNavigate(href: string): Promise<void>;               // videoId đổi → stop() + hủy việc tải phụ đề đang chạy
}
```

**Luồng `start`** (theo spec mục 5.1):

1. `bridge.getPlayerInfo()`, rồi `selectTrack(captionTracks.map(toCaptionTrack), audioTrackIds)`.
   - Không có track: hiện panel chỉ với thông báo `noEnglishCaptions`.
   - `warning === 'notEnglishAudio'`: thêm thông báo `notEnglishAudio`.
   - `loadCaptions` ném `CaptionFetchError`: hiện panel chỉ với thông báo `captionLoadFailed`.
2. `loadCaptions` (có `AbortController` riêng cho phiên), rồi `parseJson3` và `segment` (chiến lược chia câu do `segment` tự chọn theo dữ liệu).
3. `loadProgress`, rồi `reconcileProgress`. Nếu `trackChanged` thì thêm thông báo `tracksChanged`.
4. `createSession`.
5. Nếu có tiến độ và `!autostart`: hiện `ResumePrompt`. Chọn `restart` thì gọi `createSession` không truyền `saved`.
6. Mount panel: `createShadowRootUi` với name `'dictation-practice-panel'`, anchor là `#secondary` (bố cục `side`) hoặc `#below` (bố cục `below`), `append 'first'`, `autoMount`. Đổi bố cục thì gỡ panel rồi tạo lại; state nằm trong app, không nằm trong component.
7. `setPageMode(active)`, `installHotkeys`, `bridge.setRate(settings.playbackRate)`.
   - Tua tới `startMs − LEAD_IN_MS` của câu hiện tại rồi `pause()`. **Không tự phát** (spec mục 5.1, bước 5).
8. Xử lý hiệu ứng từ reducer và lệnh từ phím tắt:
   - Hiệu ứng `play`: gọi `SentencePlayer.play`.
   - Hiệu ứng `persist`: gọi `saveProgress(toVideoProgress(...))`. Lỗi thì thêm thông báo `saveFailed`, không ném.
   - Lệnh phím tắt: `replay` phát lại câu hiện tại; `next` gửi action `skip`; `prev` gửi `prev`; `enter` gửi `enter`.
   - `onSwapLayout`: gọi `updateSettings({layout})` rồi mount lại panel.
   - `onRate`: gọi `updateSettings({playbackRate})` và `bridge.setRate`.
9. Theo dõi thay đổi trên trang:
   - `ytd-watch-flexy` (MutationObserver trên các thuộc tính `theater` và `is-two-columns_`) và sự kiện `fullscreenchange`, rồi áp dụng `resolveLayout`. Kết quả `hidden` thì gỡ panel nhưng giữ phiên luyện.
   - Thuộc tính `dark` trên `<html>`, để cập nhật prop `dark` của panel.

**Entrypoint:** `defineContentScript({ matches: ['*://www.youtube.com/*'], cssInjectionMode: 'ui', async main(ctx) {...} })`:

- tạo bridge, port và app;
- lắng nghe `yt-navigate-finish` trên `document` (qua `ctx.addEventListener`) để gọi `app.onNavigate(location.href)`;
- trên trang `/watch` thì gọi `mountStartButton()`; nếu `hasAutostartParam` thì gọi `start({autostart:true})`.

- [ ] **Step 1: Viết test hỏng**
  - `resolveLayout`:
    - `('side', {theater:false,twoColumns:true,fullscreen:false})` → `'side'`;
    - `('side', {theater:true,…})` → `'below'`;
    - `('side', {twoColumns:false,…})` → `'below'`;
    - `('below', …)` → `'below'`;
    - `(…, {fullscreen:true})` → `'hidden'`.
  - `getVideoIdFromUrl`:
    - `'https://www.youtube.com/watch?v=abc&t=10'` → `'abc'`;
    - `'/shorts/abc'` → `null`.
  - `hasAutostartParam('…?v=a&dictation=1') === true`.
  - `setPageMode`: bật thì gắn đúng các thuộc tính `data-dp-*`; tắt thì gỡ hết, và `<style>` không bị nhân đôi khi gọi nhiều lần.
  - `DictationApp` (bridge, port và storage giả, DOM happy-dom tối giản có `#secondary`, `#below`, `#movie_player`):
    - `start` → panel được mount trong `#secondary`;
    - chấm đúng một câu → `saveProgress` được gọi;
    - **Review Focus #5:** `saveProgress` reject → panel hiện `saveFailed` và vẫn dùng được;
    - **Review Focus #4:** gọi `onNavigate` sang video khác khi `loadCaptions` chưa xong → không có panel nào của video cũ được mount;
    - `stop` → `bridge.restoreCaptions` được gọi, thuộc tính `data-dp-active` bị gỡ.

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Kiểm tra thủ công** (build, Load unpacked):
  - Video TED: bấm "Luyện chép" → panel ở cột phải, phụ đề trên video bị ẩn. `Ctrl` phát câu 1 và dừng ở cuối câu. Gõ rồi `Enter` → kết quả đúng như bản phác.
  - Bấm ⇄ → panel chuyển xuống dưới video.
  - Chế độ rạp hát → panel tự chuyển xuống dưới.
  - CC đang tắt trước khi luyện → bấm "Luyện chép" rồi đóng panel → nút CC trở về trạng thái tắt; mở video khác thì phụ đề không tự bật.
  - Video có lồng tiếng tự động (nhiều track asr) nói tiếng Anh → không có cảnh báo `notEnglishAudio`.
  - Gõ `k` và `f` trong ô → video không bị dừng, không vào toàn màn hình.
  - Chuyển sang video khác bằng một link trong trang → panel cũ đóng, nút "Luyện chép" xuất hiện lại.

- [ ] **Step 6: Commit.** `git commit -m "feat(app): wire dictation session into YouTube watch page"`

---

### Task 15: Popup

**Files:**

- Create: `entrypoints/popup/index.html`, `entrypoints/popup/main.tsx`, `src/popup/Popup.tsx`, `src/popup/popup.css`
- Test: `src/popup/Popup.test.tsx` (dùng `fakeBrowser`)

**Interfaces:**

- Consumes: `listProgress`, `deleteProgress`, `getSettings`, `updateSettings` (Task 7); `computeStats` (Task 6); `createT`, `resolveLang` (Task 12).
- Produces: `export function Popup(p: { openTab(url: string): void; now(): number }): JSX.Element`. `main.tsx` truyền vào `url => browser.tabs.create({ url })`.

**Hành vi:**

- Liệt kê từ `listProgress()`. Mỗi dòng có:
  - ảnh `https://i.ytimg.com/vi/<id>/mqdefault.jpg`;
  - tiêu đề;
  - `percent%` và `accuracy`;
  - ngày học gần nhất (`Intl.DateTimeFormat` theo ngôn ngữ đang dùng);
  - dấu ✓ khi `percent === 100`.
- Bấm vào dòng: gọi `openTab('https://www.youtube.com/watch?v=<id>&dictation=1')`.
- Nút xóa: gọi `deleteProgress` rồi cập nhật lại danh sách.
- Ô chọn ngôn ngữ (`auto` / `vi` / `en`): gọi `updateSettings`, rồi giao diện đổi ngôn ngữ ngay.
- Danh sách rỗng: hiện `popupEmpty`.

- [ ] **Step 1: Viết test hỏng**
  - Có 2 video với `updatedAt` khác nhau: video mới hơn đứng trước.
  - Video có 4/4 câu `done`: có dấu ✓.
  - Bấm vào dòng: `openTab` được gọi với URL có `&dictation=1`.
  - Xóa: còn 1 dòng.
  - Chọn `en`: tiêu đề thành `Videos in progress`.
  - Không có video: hiện `Chưa có video nào` (khi trình duyệt dùng tiếng Việt).

- [ ] **Step 2: Chạy và xác nhận FAIL.** **Step 3: Cài đặt.** **Step 4: Chạy và xác nhận PASS.**

- [ ] **Step 5: Commit.** `git commit -m "feat(popup): in-progress video list, delete, language switch"`

---

### Task 16: README, đóng gói, kiểm thử thủ công toàn bộ

**Files:**

- Modify: `README.md`
- Delete: `src/smoke.test.ts`

- [ ] **Step 1: Viết `README.md`** (tiếng Việt):
  - mô tả ngắn;
  - các lệnh `npm run dev/build/zip/test/typecheck/capture`;
  - cách Load unpacked `.output/chrome-mv3`;
  - cách lấy lại fixture khi YouTube thay đổi;
  - **checklist kiểm thử thủ công** theo spec mục 5.12:
    - video có phụ đề do người làm; video chỉ có phụ đề tự động; video không có phụ đề; video có quảng cáo;
    - chuyển video trong SPA; chế độ rạp hát; cửa sổ hẹp; toàn màn hình; giao diện sáng và tối; bộ gõ Telex;
    - mở lại video để kiểm tra lời nhắc tiếp tục; mở từ popup;
    - xem YouTube bình thường khi không bấm "Luyện chép": không có gì thay đổi, không có lỗi trong console.

- [ ] **Step 2: Chạy toàn bộ kiểm tra.** `npm test && npm run typecheck && npm run zip`. Kỳ vọng tất cả PASS và có file `.output/*-chrome.zip`.

- [ ] **Step 3: Đi hết checklist thủ công** trên Chrome thật. Ghi kết quả từng mục (đạt hoặc lỗi) vào phần mô tả của commit hoặc báo lại cho chủ dự án. Mục nào lỗi thì sửa theo quy trình debug trước khi commit.

- [ ] **Step 4: Commit.** `git commit -m "docs: README with manual test checklist; package zip"`
