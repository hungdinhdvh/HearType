# Thiết kế: Nguồn tra từ Wiktionary chi tiết và phát âm thanh thật

**Ngày:** 2026-12-05  
**Trạng thái:** đã thống nhất thiết kế trong hội thoại, chờ duyệt văn bản spec  
**Sửa đổi cho:** [2026-12-05-word-lookup-design.md](2026-12-05-word-lookup-design.md). Các phần không nhắc lại ở đây (thời điểm mở tra từ sau khi hoàn thành câu, dịch cả câu dưới dòng kết quả, cách đóng popup bằng Esc/bấm ra ngoài, tương tác với chế độ Tách câu) giữ nguyên như bản trước.

## Mục đích

Thay thế hoàn toàn nguồn trung gian `dictionaryapi.dev` bằng dữ liệu trực tiếp từ hệ sinh thái Wikimedia (`vi.wiktionary.org`, `en.wiktionary.org` và `upload.wikimedia.org`) để giải quyết 4 hạn chế hiện tại:

1. **Hiển thị mục từ chi tiết như từ điển Anh–Việt thực thụ:** lấy từ `vi.wiktionary.org` đầy đủ các loại từ, toàn bộ các nghĩa đánh số, câu ví dụ kèm bản dịch tiếng Việt và danh sách thành ngữ — thay vì chỉ 1 từ dịch phẳng từ Chrome Translator.
2. **Không còn khuyết từ phổ biến hay từ mới:** từ như `your` có sẵn trên `vi.wiktionary.org`; từ mới chưa có mục tiếng Việt như `podcast` tự động rơi về `en.wiktionary.org` kèm nghĩa dịch máy.
3. **Đầy đủ IPA và phát âm thanh người đọc thật (UK / US):** lấy file `.mp3` trực tiếp từ `upload.wikimedia.org` (bổ sung chéo từ `en.wiktionary.org` khi trang tiếng Việt thiếu giọng Anh hoặc Mỹ); chỉ khi vùng đó không có file thật hoặc lỗi tải mới dùng giọng đọc trên máy (`speechSynthesis`).
4. **Xử lý trọn vẹn từ chia (`walked`, `answered`, `tasks`):** hiển thị rõ mối liên hệ dạng chia và nối tiếp ngay mục nghĩa đầy đủ của từ gốc (`→ walk`) bên dưới, trong khi nút nghe vẫn chỉ phát âm đúng từ được bấm (`walked`).

## Các hướng kỹ thuật đã cân nhắc

1. **Gọi MediaWiki Action API theo mục + trích xuất ra dữ liệu JSON có cấu trúc để dựng bằng Preact (đã chọn).**
   - Trang tiếng Việt lấy qua `vi.wiktionary.org/w/api.php?action=parse&prop=text&redirects=1&format=json&formatversion=2&origin=*` (~5 KB nén).
   - Khi cần bù IPA/audio từ `en.wiktionary.org`, dùng `prop=tocdata` để xác định và chỉ tải đúng tiểu mục `Pronunciation` (vài KB), tránh tải toàn bộ trang đa ngôn ngữ và bảng dịch nặng hàng trăm KB.
   - Khi cần định nghĩa tiếng Anh (cho từ chưa có trên bản Việt hoặc khi giao diện đặt tiếng Anh), dùng `en.wiktionary.org/api/rest_v1/page/definition/<word>` (~2–7 KB).
   - Toàn bộ HTML của Wiktionary chỉ đọc qua `DOMParser` tách rời để rút ra cấu trúc dữ liệu thuần (`WordInfo`), dựng giao diện bằng Preact JSX — không chèn `innerHTML` vào trang YouTube (tránh xung đột `TrustedHTML` và an toàn XSS), dữ liệu lưu vào `storage.local` gọn nhẹ.
2. **Dùng REST `/api/rest_v1/page/html/<word>` cho mọi truy vấn: loại.** Trên `en.wiktionary.org`, endpoint này luôn trả nguyên trang của mọi ngôn ngữ và bảng dịch (~700–750 KB HTML giải nén cho các từ thông dụng như `hard`, `water`), gây tốn băng thông và thời gian phân tích không cần thiết.
3. **Lọc thẻ rồi nhúng trực tiếp HTML của Wiktionary vào Shadow DOM: loại.** Vướng ràng buộc `TrustedHTML` trên YouTube, khó trộn mượt IPA/audio từ hai nguồn và tốn dung lượng cache.

## Thiết kế chi tiết

### 1. Luồng tra từ và chuẩn hóa từ khóa (`src/lookup/`)

#### Chuẩn hóa ứng viên tra cứu
- `trimToken(token)` cắt dấu câu ở hai đầu, chuẩn hóa dấu nháy cong thành `'`, giữ nguyên chữ hoa/thường để làm tiêu đề popup.
- Khi gửi đi tra cứu:
  1. Thử dạng viết thường trước (riêng đại từ `"I"` giữ nguyên chữ hoa), vì phần lớn từ viết hoa trong phụ đề là từ đầu câu (`"Hard"`, `"Water"`).
  2. Nếu dạng viết thường không có mục tiếng Anh (ví dụ danh từ riêng `"Monday"`, `"London"`, `"English"`), và từ sau khi cắt dấu câu có chữ cái viết hoa, thử tiếp đúng dạng giữ chữ hoa đó trước khi chuyển sang đoán từ gốc.

#### Luồng khi giao diện là tiếng Việt (`lang === 'vi'`)
1. **Tra nguồn chính `vi.wiktionary.org`:** tách riêng khu vực dưới tiêu đề `<h2>` có nhãn `Tiếng Anh` (dừng ở `<h2>` kế tiếp).
   - Giữ lại: mục `Cách phát âm`, các mục loại từ (*Danh từ, Động từ, Ngoại động từ, Nội động từ, Tính từ, Phó từ, Trạng từ, Đại từ, Giới từ, Liên từ, Thán từ, Mạo từ, Từ hạn định, Số từ, Trợ động từ…*) và tiểu mục `Thành ngữ` / `Cụm từ` bên trong loại từ.
   - Bỏ qua các mục nhiễu: *Bảng tần số (Gutenberg)*, *Từ nguyên*, bảng *Chia động từ* (`NavFrame`), *Tham khảo*, *Từ đảo chữ*, *Từ liên hệ*, *Từ dẫn xuất*, *Từ đồng nghĩa / trái nghĩa*, *Xem thêm*.
2. **Mở rộng từ gốc cho từ chia (tối đa 1 bước nhảy):**
   - Nếu mục từ trên `vi.wiktionary.org` chỉ chứa nghĩa dạng chia dẫn tới từ gốc (nhận diện qua liên kết `.form-of-definition-link a`, `.use-with-mention .mention a`, ví dụ `answered` → `answer`, `walked` → `walk`), tải thêm mục tiếng Anh của từ gốc đó (ưu tiên `vi.wiktionary.org`, nếu chưa có thì lấy từ `en.wiktionary.org`) và gắn vào trường `base`.
   - Nếu từ hoàn toàn không có trên cả `vi.wiktionary.org` lẫn `en.wiktionary.org`, thử tối đa 2 ứng viên từ `baseForms(key)` (bỏ `'s`; `-ies`→`-y`; `-es`; `-s`; `-ied`→`-y`; `-ed`/`-d`; `-ing`/`-ing`→`-e`). Nếu tìm thấy từ gốc, trả về kết quả với `word` là từ đang bấm, `entries: []`, `audio: {}`, và toàn bộ nội dung từ gốc nằm trong `base`.
3. **Bổ sung phát âm từ `en.wiktionary.org`:**
   - Nếu từ đã tìm thấy trên `vi.wiktionary.org` nhưng thiếu IPA hoặc thiếu 1 trong 2 file âm thanh `uk` / `us`, truy vấn mục `Pronunciation` thuộc phần `English` trên `en.wiktionary.org` của chính từ đó để điền vào những vị trí còn trống (không ghi đè IPA/audio mà `vi.wiktionary.org` đã có nhãn rõ ràng).
   - Nếu có `base` mà `base.ipa` đang rỗng trên `vi.wiktionary.org`, bù thêm `base.ipa` từ mục `Pronunciation` của từ gốc trên `en.wiktionary.org`.
4. **Fallback toàn phần sang `en.wiktionary.org`:**
   - Nếu từ không có mục `Tiếng Anh` trên `vi.wiktionary.org` (như `podcast`), tra `en.wiktionary.org` (lấy định nghĩa từ `/api/rest_v1/page/definition/<word>` kết hợp mục `Pronunciation` cho IPA và audio; nếu là từ chia trên `en.wiktionary.org` thì cũng mở rộng tối đa 1 bước sang `base`), đánh dấu `sourceLang: 'en'`.

#### Luồng khi giao diện là tiếng Anh (`lang === 'en'`)
- Tra trực tiếp `en.wiktionary.org` (định nghĩa tiếng Anh từ REST `definition` + IPA/audio từ mục `Pronunciation`, kèm mở rộng 1 bước sang `base` cho từ chia hoặc khi rơi về `baseForms`), đánh dấu `sourceLang: 'en'`. Không gọi `vi.wiktionary.org` và không gọi Chrome Translator.

### 2. Cấu trúc dữ liệu `WordInfo` (v2)

```ts
export interface IpaItem {
  label: 'uk' | 'us' | null;
  text: string;
}

export interface WordAudio {
  uk?: string;
  us?: string;
}

export interface SenseExample {
  text: string;
  translation?: string;
}

export interface WordSense {
  qualifier?: string;
  text: string;
  examples: SenseExample[];
}

export interface WordIdiom {
  phrase: string;
  meaning: string;
}

export interface PosEntry {
  partOfSpeech: string;
  headwordNote?: string;
  senses: WordSense[];
  idioms: WordIdiom[];
}

export interface BaseWordInfo {
  word: string;
  sourceUrl: string;
  ipa: IpaItem[];
  entries: PosEntry[];
}

export interface WordInfo {
  word: string;
  sourceLang: 'vi' | 'en';
  sourceUrl: string;
  ipa: IpaItem[];
  /** Chỉ chứa file âm thanh của chính `word` được bấm, không bao giờ sao chép từ `base`. */
  audio: WordAudio;
  entries: PosEntry[];
  base?: BaseWordInfo;
}
```

#### Quy tắc nhận diện nhãn vùng IPA và Audio
- **UK (`'uk'`):** nhãn chứa `Anh` (nhưng không phải `Anh Mỹ`), `Vương quốc Anh`, `Received Pronunciation`, `RP`, `UK`, `British`, `Southern England`, hoặc tên file bắt đầu bằng `en-uk-` / `en-gb-`.
- **US (`'us'`):** nhãn chứa `Mỹ`, `Hoa Kỳ`, `Anh Mỹ`, `General American`, `GA`, `US`, `GenAm`, `California`, hoặc tên file bắt đầu bằng `en-us-`.
- Nhãn gộp cả hai (ví dụ `Anh, Mỹ` hoặc `UK, US`) ở dòng IPA được giữ dạng không nhãn riêng (`label: null`) nếu chỉ có một chuỗi phiên âm chung; với audio chỉ gán cho vùng khớp rõ ràng.
- Mọi URL âm thanh phải được chuẩn hóa từ `//upload.wikimedia.org/...` sang `https://upload.wikimedia.org/...` (ưu tiên nguồn `.mp3` transcode trong thẻ `<audio><source>`, nếu không có mới lấy `src` gốc thuộc `https://upload.wikimedia.org/`). Bỏ qua mọi URL ngoài domain `upload.wikimedia.org`.

### 3. Phát âm thanh thật và Fallback giọng máy (`src/lookup/speech.ts`)

```ts
export interface SpeechPort {
  canSpeak(accent: Accent): boolean;
  speak(word: string, accent: Accent, audioUrl?: string): void;
  stop(): void;
}
```

- Nút `🔊 UK` hoặc `🔊 US` được bật khi `Boolean(info?.audio[accent]) || speech.canSpeak(accent)`.
- Khi bấm nút nghe:
  1. Gọi `stop()` để dừng cả `HTMLAudioElement` đang phát (nếu có) lẫn `speechSynthesis.cancel()`.
  2. Nếu có `audioUrl`: tạo `Audio(audioUrl)` và gọi `play()`.
  3. Nếu không có `audioUrl`, hoặc `play()` trả Promise bị reject, hoặc phần tử `Audio` phát sinh sự kiện `error` (mất mạng, lỗi tải file): tự động rơi về đọc `word` bằng `speechSynthesis` với giọng vùng `accent` (nếu `canSpeak(accent)` là `true`).
- Khi đóng popup hoặc sang câu khác, gọi `speech.stop()` để không còn tiếng phát dở.

### 4. Giao diện Popup (`src/ui/WordPopup.tsx` & `src/ui/panel.css`)

```text
┌──────────────────────────────────────────────┐
│ hard                   [🔊 UK] [🔊 US]   [✕] │
│ IPA  UK /hɑːd/ · US /hɑɹd/                   │
├──────────────────────────────────────────────┤
│ Tính từ (so sánh hơn harder, nhất hardest)   │
│   1. Cứng, rắn.                              │
│      hard as steel — rắn như thép            │
│   2. Rắn chắc, cứng cáp.                     │
│      hard muscles — bắp thịt rắn chắc        │
│   ▸ Thành ngữ (12)                           │
│                                              │
│ Phó từ                                       │
│   1. Hết sức, cố gắng, tích cực…            │
│                                              │
│ Danh từ                                      │
│   1. Bãi để kéo thuyền lên…                  │
└──────────────────────────────────────────────┘
```

- **Đầu popup (cố định, không bị cuộn khuất):**
  - Từ đang bấm (`trimToken(token)`), cụm nút `🔊 UK` / `🔊 US`, nút đóng `✕`.
  - Dòng IPA của từ đang bấm (nếu `info.ipa.length > 0`).
- **Thân popup (cuộn dọc `overflow-y: auto`, giới hạn `max-height: min(320px, 55vh)` để nằm gọn trong khung luyện):**
  - Trạng thái `Đang tra…`, `Không có trong từ điển`, hoặc `Không tra được, kiểm tra kết nối mạng` khi chưa có mục từ.
  - **Dòng nghĩa dịch nhanh bằng Chrome Translator:** chỉ hiển thị khi `lang === 'vi'` **và** chưa có mục từ tiếng Việt (`sourceLang === 'en'`, `not-found`, hoặc `failed`). Khi đã có mục từ tiếng Việt từ `vi.wiktionary.org` (`sourceLang === 'vi'`), không gọi Chrome Translator cho từ đơn nữa để tránh lặp thừa.
  - Với mỗi `PosEntry` trong `info.entries`:
    - Tiêu đề loại từ (giữ nguyên nhãn tiếng Việt của `vi.wiktionary.org`, hoặc dịch nhãn tiếng Anh qua `posLabel` khi nguồn là `en.wiktionary.org`) kèm `headwordNote` in nghiêng nhỏ bên cạnh (nếu có).
    - Danh sách `<ol>` đánh số toàn bộ `senses`: mỗi mục gồm `(qualifier)` nếu có, nội dung nghĩa `text`, và danh sách câu ví dụ bên dưới (`<em>text</em>` kèm ` — translation` nếu có).
    - Nếu `idioms.length > 0`: thẻ `<details class="dp-popup-idioms">` đóng sẵn với `<summary>` là `Thành ngữ (N)` (hoặc `Idioms (N)` ở giao diện tiếng Anh), bên trong liệt kê cụm thành ngữ in đậm/nghiêng và giải nghĩa.
  - **Khối từ gốc `info.base` (nếu có):**
    - Ngăn cách nhẹ, tiêu đề phụ `→ {base.word}` (kèm liên kết tới `base.sourceUrl` hoặc dòng IPA của `base` nếu có), theo sau là danh sách `base.entries` hiển thị theo đúng bố cục loại từ / nghĩa / ví dụ / thành ngữ như trên.
- **Chân popup:** không có. Dòng `Nguồn: Wiktionary · CC BY-SA 3.0` đã bị bỏ theo yêu cầu ngày 2026-12-05.

### 5. Bộ nhớ đệm, Quyền riêng tư và Xử lý lỗi

- **Manifest & Quyền riêng tư:**
  - Không thêm quyền mới vào `wxt.config.ts` (`permissions` giữ nguyên `['storage']`). Cả `vi.wiktionary.org`, `en.wiktionary.org` và `upload.wikimedia.org` đều hỗ trợ CORS (`Access-Control-Allow-Origin: *`).
  - Chỉ từ được người dùng bấm, nhấn chuột xuống hoặc để con trỏ dừng trên đó (xem mục 6) mới gửi tới Wiktionary (và tới Wikimedia Commons khi người dùng bấm nút nghe); nội dung cả câu phụ đề và bản dịch câu không rời khỏi máy.
- **Bộ nhớ đệm (`src/storage/dictionary-cache.ts`):**
  - Chuyển khóa lưu trữ sang `local:dictionary:v2`, khóa từng mục bên trong là `${lang}:${lookupKey}` (ví dụ `vi:hard`, `en:hard`) để đổi ngôn ngữ giao diện không trả nhầm ngôn ngữ từ điển.
  - Khi khởi tạo bộ nhớ đệm lần đầu trong trang, xóa khóa cũ `local:dictionary:v1` (bỏ qua lỗi nếu không có) để giải phóng dữ liệu cũ.
  - Giới hạn tối đa `DICTIONARY_CACHE_MAX = 200` mục theo thứ tự dùng gần nhất (LRU) để dữ liệu nhiều nghĩa/ví dụ vẫn gọn nhẹ trong `storage.local`.
  - Hàm kiểm tra kiểu `isWordInfo` xác thực đầy đủ cấu trúc v2 khi đọc lại từ `storage.local`.
- **Xử lý lỗi:**
  - Lỗi mạng hoặc mã HTTP 5xx/429 ở nguồn chính: ném lỗi để popup báo `lookupFailed`, không ghi vào bộ nhớ đệm.
  - Lỗi mạng ở bước phụ (bổ sung mục `Pronunciation` từ `en.wiktionary.org` sau khi đã lấy thành công mục từ trên `vi.wiktionary.org`): vẫn trả ngay kết quả từ `vi.wiktionary.org` cho người dùng xem, nhưng **không ghi vào bộ nhớ đệm** để lần tra sau khi mạng ổn định vẫn lấy bù được IPA/audio.

### 6. Tốc độ tra từ (bổ sung 2026-12-06)

Đo thực tế với mạng thật: trước đây mỗi từ cần 3 request **nối tiếp nhau** (trang `vi` → mục lục `en` → mục `Pronunciation` của `en`). Mỗi lệnh `action=parse` mất 600–800 ms, và CDN không lưu sẵn kết quả. Vì vậy popup "Đang tra…" mất 1,5–2,2 s (`you` mất khoảng 2,2 s).

- **Chạy song song:** với từ đang bấm, khi gọi trang `vi.wiktionary.org` thì đồng thời gọi luôn phần phát âm của `en.wiktionary.org`, vì trang `vi` hiếm khi có đủ audio UK lẫn US. Trong một lần tra, mỗi tiêu đề `en` chỉ được gọi phát âm một lần, dù nhiều bước cần đến. Trên `en.wiktionary.org`, phần định nghĩa và phần phát âm cũng chạy song song. Từ gốc (`base`) vẫn chỉ gọi `en` khi thiếu IPA.
- **Hiện nghĩa trước:** `lookupWord(token, deps, onPartial)` gọi `onPartial` mỗi khi đã có nghĩa nhưng phát âm hoặc từ gốc còn đang tải. Popup hiện ngay các nghĩa, dòng IPA hiện `…` (`aria-busy`) cho tới khi có kết quả đầy đủ. Nếu phần còn lại lỗi, popup giữ nguyên nghĩa đang hiện và không báo `lookupFailed`. Bộ nhớ đệm chỉ lưu kết quả đầy đủ. Từ lấy từ bộ nhớ đệm thì không gọi `onPartial`.
- **Tải trước:** con trỏ dừng trên một từ 120 ms (`PREFETCH_HOVER_MS`), hoặc nhấn chuột xuống, thì gọi `LookupService.prefetch(token)`. Con trỏ chỉ lướt qua câu thì không gửi gì, để tránh Wikimedia trả 429 (khi đo, lỗi này xuất hiện sau khoảng 8 request dồn dập). Không tải trước cả câu.
- **Dùng chung lookup đang chạy (`shareLookups` trong `src/lookup/service.ts`):** trong một phiên luyện, mỗi token chỉ có một lookup đang chạy. Lần tải trước và cú bấm ngay sau đó dùng chung một bộ request. Popup mở sau vẫn nhận ngay nghĩa đã có. Khi lookup kết thúc thì bị quên đi, để lần sau tra lại được nếu lần trước lỗi.
- **Kết quả đo** (thời điểm thấy nghĩa / lúc có đủ IPA và audio): `you` từ 2,2 s / 2,2 s còn 0,85 s / 1,6 s; `question` từ 1,5 s / 1,5 s còn 0,5 s / 1,0 s. Thời gian con trỏ dừng trên từ trước khi bấm còn được trừ thêm.
- **Hướng để dành:** REST `page/html` của `vi.wiktionary.org` chỉ mất khoảng 250 ms khi CDN đã lưu sẵn, nhưng trả HTML kiểu Parsoid nên phải viết lại parser. Chỉ làm nếu cách trên vẫn chưa đủ nhanh.

## Kiểm thử

1. **Parser Wiktionary (`src/lookup/wiktionary.test.ts`):**
   - Tách đúng phần `Tiếng Anh` trên `vi.wiktionary.org` (khi trang có nhiều ngôn ngữ như `water`), lấy đủ loại từ, ghi chú so sánh, các nghĩa đánh số, câu ví dụ kèm dịch, khối `Thành ngữ`, IPA UK/US và URL `.mp3` UK/US.
   - Loại bỏ sạch các mục nhiễu (*Bảng tần số*, *Từ nguyên*, *Chia động từ*, *Tham khảo*, *Từ đảo chữ*).
   - Nhận diện đúng trang từ chia (`answered`, `walked`) để rút ra tên từ gốc.
   - Tách đúng mục `Pronunciation` và REST `definition` từ `en.wiktionary.org` (nhãn `Received Pronunciation`, `General American`, `Southern England`, file `En-uk-…`, `En-us-…`).
2. **Luồng tra từ (`src/lookup/dictionary.test.ts`):**
   - Giao diện `vi`: lấy `vi.wiktionary.org` + bù IPA/audio thiếu từ `en.wiktionary.org`; từ chia tự tải kèm `base` mà không lấy nhầm `audio` của `base`; từ mới thiếu trên bản Việt (`podcast`) tự rơi sang `en.wiktionary.org`; thử lại dạng giữ chữ hoa cho danh từ riêng (`Monday`); lỗi bước phụ vẫn trả kết quả chính và không cache.
   - Giao diện `en`: tra trực tiếp `en.wiktionary.org`.
   - Tốc độ: gọi phát âm `en` khi trang `vi` còn đang tải; `onPartial` nhận nghĩa trước phát âm (cả `vi` lẫn `en`) và trước từ gốc; bộ nhớ đệm chỉ lưu kết quả đầy đủ; từ trong bộ nhớ đệm không gọi `onPartial`.
   - Dùng chung lookup (`src/lookup/service.test.ts`): cùng một token đang chạy chỉ gọi một lần, người đến sau vẫn nhận nghĩa đã có; sau khi lỗi thì tra lại được.
3. **Phát âm (`src/lookup/speech.test.ts`):**
   - Có `audioUrl` thì phát qua `Audio` thay vì `speechSynthesis`; khi `Audio.play()` lỗi hoặc phát sự kiện `error` thì tự rơi về `speechSynthesis`; gọi `stop()` dừng cả hai.
4. **Bộ nhớ đệm (`src/storage/dictionary-cache.test.ts`):**
   - Lưu/đọc theo khóa `local:dictionary:v2`, tách biệt `vi:…` và `en:…`, giới hạn LRU 200 mục, dọn `local:dictionary:v1`, bỏ qua dữ liệu sai cấu trúc.
5. **Giao diện (`src/ui/WordPopup.test.tsx`):**
   - Hiển thị đầy đủ loại từ, nghĩa đánh số, câu ví dụ, `<details>` thành ngữ, khối từ gốc `→ walk`, nguồn Wiktionary đúng link, ẩn dòng dịch máy khi đã có mục từ tiếng Việt (`sourceLang === 'vi'`) và hiện dòng dịch máy khi fallback sang tiếng Anh (`sourceLang === 'en'`), truyền `audioUrl` vào `speech.speak` và gọi `speech.stop()` khi đóng.
