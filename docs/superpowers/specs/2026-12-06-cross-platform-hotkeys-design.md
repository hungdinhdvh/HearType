# Thiết kế: Bộ phím tắt đa nền tảng (macOS, Windows, Linux)

**Ngày:** 2026-12-06
**Trạng thái:** chờ duyệt
**Sửa đổi cho:** mục 5.6 và 5.7 của [2026-12-05-youtube-dictation-extension-design.md](2026-12-05-youtube-dictation-extension-design.md), đồng thời tuân thủ quy tắc giao diện C7–C8 của [2026-12-05-ux-polish-design.md](2026-12-05-ux-polish-design.md). Phần nào không nêu ở đây thì giữ nguyên như thiết kế hiện hành.

## Mục đích

Giúp người học thực hiện trọn vẹn vòng lặp chép chính tả trên **macOS (MacBook)**, **Windows** và **Linux** mà không phải rời tay khỏi bàn phím sang chuột: nghe lại từ đầu, tạm dừng / tiếp tục giữa câu, tua lùi / tiến ngắn trong câu, gợi ý 1 chữ, xem đáp án, chỉnh tốc độ phát, kiểm tra và chuyển câu — đồng thời hiển thị đúng ký hiệu phím trên từng hệ điều hành (`⌥`, `⌃` trên Mac; `Alt`, `Ctrl` trên Windows và Linux).

## Ràng buộc đa nền tảng

Trong lúc luyện, 95% thời gian con trỏ nằm trong ô gõ `<textarea>` nên phím thường sẽ chèn ký tự. Mọi phím tắt mở rộng phải thỏa đồng thời:

1. **macOS (MacBook):**
   - Tránh 5 dead-key cấp hệ điều hành của `Option (⌥)` trên layout US/ABC (`⌥+E`, `⌥+I`, `⌥+U`, `⌥+N`, `` ⌥+` ``) vì Chromium tạo phiên `Dead` / `isComposing` dễ để lọt gạch chân vào `<textarea>`.
   - Tránh `⌘` (`metaKey`) vì trùng phím soạn thảo và trình duyệt (`⌘A/C/V/X/Z/R/L/T/W/F`, `⌘[/]`).
   - Bổ sung phím thay thế cho `Ctrl (⌃)` đơn vì phím `⌃` trên MacBook nhỏ và nằm lệch góc trái; đồng thời ngăn `⌃+Space` (đổi bộ gõ macOS) kích hoạt nhầm lệnh nghe lại khi nhả phím `⌃`.
2. **Windows:**
   - Tránh `Alt` đơn (mở menu Chrome), `Alt+Space` (menu cửa sổ hệ thống không thể chặn bằng JS), `Alt+D/E/F` (thanh địa chỉ và menu Chrome), `Alt+←/→` (Back/Forward), `Ctrl+chữ cái` (soạn thảo & trình duyệt).
   - Tránh `Alt+Z` và `Ctrl+Shift` vì trùng phím chuyển Anh/Việt mặc định của UniKey / EVKey và Windows.
3. **Linux (GNOME, KDE, IBus / Fcitx5):**
   - Tránh `Ctrl+Space` / `Shift+Space` (chuyển bộ gõ IBus-Bamboo, Fcitx5-Unikey), `Ctrl+.` / `Ctrl+;` (bộ chọn Emoji của GNOME/IBus), `Alt+Space` (menu cửa sổ WM) và `Alt+1..9` (chuyển tab trên Chrome Linux).

## Các cách đã cân nhắc

1. **Đồng nhất một phím bổ trợ `Alt` (`⌥` trên Mac / `Alt` trên Win & Linux) xoay quanh cụm `H-J-K-L` + giữ `Ctrl` đơn (đã chọn).** Chỉ cần nhớ một phím bổ trợ duy nhất, chỉ tốn 2 phím mỗi thao tác, tay phải đặt tự nhiên trên hàng phím chuẩn media `J-K-L` của YouTube, bắt theo mã vật lý `KeyboardEvent.code` nên miễn nhiễm với ký tự Unicode đặc biệt của macOS (`˚`, `∆`, `¬`, `˙`, `ß`, `“`, `‘`).
2. **Dùng hàng phím `F1–F9` hoặc `Tab`: loại.** Trên MacBook và đa số laptop, `F1–F12` mặc định là phím chỉnh độ sáng / âm lượng (phải đè thêm `Fn`); chiếm `Tab` trong `<textarea>` làm hỏng điều hướng bàn phím tiêu chuẩn (accessibility focus trap).
3. **Dùng tổ hợp 2 phím bổ trợ (`⌘+Shift+…` trên Mac, `Ctrl+Shift+…` trên Win/Linux): loại.** Phải đè 3 phím gây mỏi tay, đụng `Ctrl+Shift` đổi bộ gõ trên Windows và đụng hàng loạt phím DevTools / Bookmark / Tab của Chrome.
4. **Cho người dùng tự gán lại phím (customizable): loại.** Bộ mặc định đã tránh hết xung đột trên cả 3 hệ điều hành; giữ cố định giúp mở lên dùng ngay, không cần giao diện thu phím và lưu trữ phức tạp.

## Bảng phím tắt & quy tắc bắt phím

### 1. Nhận diện hệ điều hành (`Platform`)

Hàm thuần `detectPlatform(nav?)` trong `src/session/hotkeys.ts` kiểm tra `userAgentData?.platform`, `platform`, rồi `userAgent`:
- Khớp `/mac|iphone|ipad|ipod/i` → `'mac'`.
- Còn lại (Windows, Linux, khác) → `'other'`.

Định dạng nhãn phím theo `Platform`:
- `'mac'`: dùng `⌃` cho `Control` và `⌥+<phím>` cho `Option` (giữ dấu `+` để các dấu câu `,` `.` `[` `]` không dính sát ký hiệu `⌥`).
- `'other'`: dùng `Ctrl` và `Alt+<phím>`.

### 2. Danh sách lệnh (`HotkeyCommand`)

| Lệnh (`HotkeyCommand`) | Tác dụng | Tổ hợp bắt phím | Nhãn macOS | Nhãn Win / Linux | Giữ đè (`e.repeat`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `'enter'` | Kiểm tra / sang câu sau | `Enter` trong ô gõ (`!shift && !ctrl && !alt && !meta`, không composing) | `Enter` | `Enter` | Chặn lặp |
| `'replay'` | Nghe lại từ đầu câu | `Control` đơn (nhấn rồi thả) **hoặc** `Alt + KeyR` | `⌃` / `⌥+R` | `Ctrl` / `Alt+R` | Chặn lặp |
| `'togglePlay'` | Tạm dừng / tiếp tục giữa câu | `Alt + KeyK` | `⌥+K` | `Alt+K` | Chặn lặp |
| `'seekBack'` | Tua lùi 2 giây trong câu | `Alt + KeyJ` | `⌥+J` | `Alt+J` | Cho phép lặp |
| `'seekForward'` | Tua tiến 2 giây trong câu | `Alt + KeyL` | `⌥+L` | `Alt+L` | Cho phép lặp |
| `'prev'` | Về câu trước | `Alt + Comma` | `⌥+,` | `Alt+,` | Cho phép lặp |
| `'next'` | Sang câu sau | `Alt + Period` | `⌥+.` | `Alt+.` | Cho phép lặp |
| `'hint'` | Gợi ý thêm 1 chữ cái | `Alt + KeyH` | `⌥+H` | `Alt+H` | Cho phép lặp |
| `'reveal'` | Xem toàn bộ đáp án | `Alt + KeyS` | `⌥+S` | `Alt+S` | Chặn lặp |
| `'rateDown'` | Giảm 1 nấc tốc độ phát | `Alt + BracketLeft` | `⌥+[` | `Alt+[` | Chặn lặp |
| `'rateUp'` | Tăng 1 nấc tốc độ phát | `Alt + BracketRight` | `⌥+]` | `Alt+]` | Chặn lặp |

### 3. Quy tắc máy trạng thái phím (`createHotkeyMachine` & `installHotkeys`)

- **Phạm vi hoạt động:**
  - Đang gõ trong ô nhập khác của YouTube (`inOtherEditable === true`, ví dụ ô tìm kiếm hoặc bình luận): bỏ qua mọi lệnh, hủy `ctrlPending`, không chặn sự kiện.
  - Đang ở trong ô gõ của khung luyện (`inPanelInput === true`): luôn `stopPropagation: true` ở cả `keydown`, `keypress`, `keyup` để phím không lọt ra điều khiển trình phát YouTube.
  - Các lệnh `Control` đơn và `Alt + <code-key>` hoạt động ở bất cứ đâu trên trang xem video khi phiên luyện đang mở (trừ `inOtherEditable`). `Enter` chỉ hoạt động khi `inPanelInput === true`.
- **Điều kiện tổ hợp `Alt`:**
  - Chỉ khớp ở `keydown` khi `e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.isComposing && e.keyCode !== 229`.
  - Khi khớp một mã `e.code` trong bảng trên, **luôn trả về `preventDefault: true` kể cả khi `e.repeat === true`** (nếu lệnh thuộc nhóm "Chặn lặp" và `e.repeat === true` thì trả về `command: null, preventDefault: true`). Quy tắc này đảm bảo đè giữ `⌥+K` hay `⌥+S` trên macOS không bao giờ chèn ký tự `˚` hay `ß` vào `<textarea>`.
- **Cứng hóa `Control` đơn:**
  - Chỉ bật `ctrlPending = true` khi `keydown` có `e.key === 'Control'` và `!e.altKey && !e.metaKey && !e.shiftKey` (nếu `e.repeat === true` thì giữ nguyên giá trị `ctrlPending` hiện tại).
  - Mọi `keydown` của phím khác đều đặt `ctrlPending = false`.
  - Ngoài `mousedown` và `blur` như hiện tại, `installHotkeys` reset thêm ở `compositionstart` (capture) và `visibilitychange` (trên `document`) để thao tác đổi bộ gõ hệ thống (`⌃+Space`) hoặc chuyển cửa sổ không làm cò `Ctrl` đơn phát nhầm khi nhả phím.

## Hành vi thực thi theo lệnh

- **Khi chưa sẵn sàng luyện:** Nếu `!p.state` (đang tải / lỗi) hoặc đang hiện hộp hỏi `p.resume` ("Tiếp tục từ câu N?"), mọi `HotkeyCommand` đều không thực thi.
- **`'replay'` và `'togglePlay'`:** Gọi trực tiếp `this.replay(p)` và `this.togglePlay(p)` sẵn có của `DictationApp`.
- **`'seekBack'` và `'seekForward'` (`SentencePlayer.stepSeek(range, deltaMs)` với `SEEK_STEP_MS = 2000`):**
  - Không làm gì nếu đang phát quảng cáo (`isAdShowing()`).
  - Lấy vị trí gốc `base = Math.min(Math.max(port.currentTimeMs(), range.startMs), audibleEnd(range))`.
  - Tính đích `target = Math.min(Math.max(base + deltaMs, range.startMs), audibleEnd(range))`.
  - Nếu `target >= audibleEnd(range)` (tua tiến chạm cuối câu): tua đến `audibleEnd(range)` và `pause()`, hủy theo dõi khung hình.
  - Nếu `target <= range.startMs` khi tua lùi: gọi `this.play(range)` để phát lại từ điểm cue đầu câu.
  - Các trường hợp còn lại (`range.startMs < target < audibleEnd(range)`): tua đến `target`, đặt `playbackRate` hiện tại, gọi `play()` và theo dõi `onFrame` để tự dừng tại `stopPoint(range)`. Việc tự phát ngay sau khi tua giúp bấm `⌥+J` / `Alt+J` khi câu vừa tự dừng ở cuối sẽ nghe lại ngay 2 giây cuối mà không cần bấm thêm `⌥+K`.
- **`'rateDown'` và `'rateUp'`:**
  - Tìm vị trí tốc độ hiện tại `p.settings.playbackRate` trong `PLAYBACK_RATES` (`0.25x` → `2x`), lùi hoặc tiến 1 chỉ số (kẹp ở hai đầu mảng). Nếu tốc độ mới khác tốc độ cũ thì gọi `this.setRate(p, nextRate)` để áp dụng lên video và lưu vào `chrome.storage.local`.
- **`'hint'` và `'reveal'` trong `src/session/reducer.ts`:**
  - Nếu câu hiện tại không còn gì bị ẩn (`s.answerShown || s.lastCheck?.allCorrect === true`), cả hai action `'hint'` và `'reveal'` đều trả về `unchanged(s)` (không ghi đè `hints`, không sinh hiệu ứng `persist` thừa), đồng nhất hoàn toàn với điều kiện `disabled` của hai nút trên giao diện.

## Giao diện hiển thị

Tuân thủ quy tắc chỉ dùng hai cỡ chữ (`14px` cho giao diện, `16px` cho ô gõ & kết quả) và giữ gọn khung luyện:

1. **Truyền `platform` vào UI:**
   - `DictationPanel` nhận prop tùy chọn `platform?: Platform` (mặc định gọi `detectPlatform()`), truyền nhãn phím xuống `SentenceBar`.
   - `MenuButton` nhận thêm prop tùy chọn `title?: string` (mặc định dùng `label` như cũ) để nút tốc độ giữ `aria-label={t('speed')}` cho trình đọc màn hình nhưng hiện tooltip kèm phím tắt khi rê chuột.
2. **Tooltip (`title`) trên các nút:**
   - Nút biểu tượng / giá trị (chưa có chữ mô tả trên mặt nút): ghép `${nhãn} (${phím})`
     - `←`: `Câu trước (⌥+,)` / `Câu trước (Alt+,)`
     - `→`: `Câu sau (⌥+.)` / `Câu sau (Alt+.)`
     - `▶` / `⏸`: `Phát câu (⌥+K)` / `Tạm dừng (⌥+K)` (hoặc `Alt+K`)
     - `1x ▾`: `Tốc độ (⌥+[ / ⌥+])` / `Tốc độ (Alt+[ / Alt+])`
   - Nút đã có nhãn chữ trực tiếp trên mặt nút: hiện thẳng tổ hợp phím (đồng bộ với `title="Enter"` sẵn có của nút `Kiểm tra`)
     - `Kiểm tra` / `Câu sau →`: `Enter`
     - `Gợi ý 1 chữ`: `⌥+H` / `Alt+H`
     - `Xem đáp án`: `⌥+S` / `Alt+S`
3. **Dòng nhắc cuối khung & bảng tra cứu mở rộng tại chỗ (`dp-help`):**
   - Dưới thanh tiến độ hiện 1 dòng tóm tắt gọn (`14px`, màu `--dp-text-2`) gồm 3 phím cốt lõi nhất + nút chữ mở rộng `Phím tắt ▾` / `Phím tắt ▴` (`Shortcuts ▾` / `▴`, `aria-expanded`):
     - Tiếng Việt (macOS): `⌃ / ⌥+R: nghe lại · ⌥+K: phát/dừng · Enter: kiểm tra` · `[Phím tắt ▾]`
     - Tiếng Việt (Win/Linux): `Ctrl / Alt+R: nghe lại · Alt+K: phát/dừng · Enter: kiểm tra` · `[Phím tắt ▾]`
     - Tiếng Anh tương ứng: `{replay}: replay · {togglePlay}: play/pause · Enter: check` · `[Shortcuts ▾]`
   - Khi bấm `Phím tắt ▾`, mở danh sách 8 mục phím tắt dạng lưới 2 cột (`14px`) ngay bên dưới dòng nhắc (không mở modal đè lên bài làm). Nhờ cơ chế `refocus` sẵn có khi bấm `button` trong `DictationPanel`, con trỏ gõ chữ vẫn nằm nguyên trong `<textarea>` để người học vừa nhìn bảng vừa thử phím được ngay.

## Kiểm thử

- **`src/session/hotkeys.test.ts`:**
  - `detectPlatform` phân biệt đúng macOS (`MacIntel`, `macOS`, `iPhone`) với Windows (`Win32`) và Linux (`Linux x86_64`), định dạng đúng nhãn `⌥` / `⌃` và `Alt` / `Ctrl`.
  - Khớp đầy đủ 10 tổ hợp `Alt + code` bất kể `e.key` bị macOS đổi thành ký tự đặc biệt (`®`, `˚`, `∆`, `¬`, `≤`, `≥`, `˙`, `ß`, `“`, `‘`); từ chối khi kèm `Shift`, `Ctrl` hoặc `Meta`.
  - Xử lý `e.repeat`: chặn phát lệnh lặp cho `enter`, `replay`, `togglePlay`, `reveal`, `rateDown`, `rateUp` nhưng vẫn giữ `preventDefault: true`; cho phép phát lệnh lặp cho `hint`, `seekBack`, `seekForward`, `prev`, `next`.
  - Hủy `ctrlPending` khi có `compositionstart` hoặc `visibilitychange`.
- **`src/session/reducer.test.ts`:**
  - `hint` và `reveal` trả về state không đổi và không sinh `persist` khi câu đã `answerShown` hoặc `lastCheck.allCorrect`.
- **`src/player/sentence-player.test.ts` & `src/app/dictation-app.test.tsx`:**
  - `stepSeek` tua `±2000ms` trong biên `[startMs, audibleEnd]`, tự phát tiếp tới `stopPoint` (kể cả khi câu đang tự dừng ở cuối), dừng tại `audibleEnd` khi tua tiến chạm cuối, và phát lại từ đầu khi tua lùi chạm `startMs`.
  - `rateDown` / `rateUp` chuyển đúng từng nấc trong `PLAYBACK_RATES`, dừng ở biên `0.25x` và `2x`, cập nhật player và lưu `settings`.
- **`src/ui/DictationPanel.test.tsx`:**
  - Render đúng nhãn `⌥` / `⌃` khi `platform="mac"` và `Alt` / `Ctrl` khi `platform="other"` trên các tooltip, dòng tóm tắt và bảng mở rộng `Phím tắt ▾`, đồng thời giữ focus ở `<textarea>` sau khi bấm mở bảng.

## Ngoài phạm vi

- Giao diện cho người dùng tự đổi / gán lại phím tắt.
- Phím tắt toàn cục ngoài chế độ đang luyện (như bật/tắt nút Luyện chép khi chưa mở khung, đổi tab, nhảy ô số câu).
