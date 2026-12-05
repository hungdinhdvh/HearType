# Dictation Practice (tên tạm)

Extension Chrome giúp luyện nghe chép chính tả (dictation) tiếng Anh ngay trên YouTube. Bấm **"Luyện chép"** dưới một video có phụ đề tiếng Anh: extension chia lời thoại thành từng câu, phát từng câu, chấm từng từ bạn gõ và lưu tiến độ theo từng video. Mọi dữ liệu chỉ nằm trên máy bạn.

Thiết kế: [docs/superpowers/specs/2026-12-05-youtube-dictation-extension-design.md](docs/superpowers/specs/2026-12-05-youtube-dictation-extension-design.md) và [docs/superpowers/specs/2026-12-05-panel-tabs-design.md](docs/superpowers/specs/2026-12-05-panel-tabs-design.md).

## Phím tắt khi đang luyện

| Phím | Tác dụng |
| --- | --- |
| `Ctrl` (nhấn rồi thả) | Nghe lại câu hiện tại |
| `Enter` | Kiểm tra; khi câu đã đúng hết thì sang câu sau |
| `Alt + .` / `Alt + ,` | Câu sau / câu trước |

## Lệnh

| Lệnh | Việc làm |
| --- | --- |
| `npm install` | Cài thư viện (tự chạy `wxt prepare`) |
| `npm run dev` | Mở Chrome có sẵn extension, tự nạp lại khi sửa code |
| `npm run build` | Build ra `.output/chrome-mv3` |
| `npm run zip` | Build và đóng gói file zip để nộp Chrome Web Store (`.output/*-chrome.zip`) |
| `npm test` | Chạy toàn bộ test (Vitest) |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |
| `npm run capture` | Script Playwright lấy phụ đề mẫu (xem mục "Fixture phụ đề") |

## Cài thử trên Chrome (Load unpacked)

1. `npm run build`.
2. Mở `chrome://extensions`, bật **Developer mode** (góc phải trên).
3. Bấm **Load unpacked**, chọn thư mục `.output/chrome-mv3`.
4. Mở một video YouTube có phụ đề tiếng Anh. Nút **"Luyện chép"** nằm cạnh các nút Thích / Chia sẻ dưới video.

Sau mỗi lần build lại: bấm nút tải lại của extension ở `chrome://extensions`, rồi tải lại tab YouTube.

Gỡ lỗi việc bắt phụ đề: phần bọc request chạy âm thầm. Nếu cần xem nó có bắt được không, mở DevTools ở tab YouTube và xem tab Network với bộ lọc `timedtext`.

## Fixture phụ đề

Test chia câu dùng dữ liệu phụ đề thật trong `tests/fixtures/captions/`. README trong thư mục đó ghi lại nguồn và kết quả thử nghiệm.

Khi YouTube đổi định dạng và cần lấy lại fixture:

1. Mở video trong Chrome thường (không phải Chrome do Playwright điều khiển, vì YouTube trả về rỗng cho trình duyệt tự động).
2. Mở DevTools, tab **Network**, lọc `timedtext`, rồi bật CC trên trình phát.
3. Mở request có `fmt=json3` (bỏ qua request có `tlang=`), copy phần Response và lưu thành `tests/fixtures/captions/<videoId>.<manual|asr>.json`.
4. Chỉ giữ `tStartMs`, `dDurationMs`, `aAppend`, `segs[].utf8`, `segs[].tOffsetMs` cho file gọn, rồi thêm tên file vào `tests/fixtures/captions/index.ts`.
5. Chạy `npm test`.

## Checklist kiểm thử thủ công

Đánh dấu khi đã thử trên Chrome thật với bản build mới nhất.

### Các loại video

- [ ] Video có phụ đề do người làm (ví dụ một bài TED): chia câu đúng ở dấu chấm, có nhãn "Phụ đề do người làm".
- [ ] Video chỉ có phụ đề tự động: có nhãn "Phụ đề tự động…", câu có độ dài hợp lý, chữ đầu câu viết hoa.
- [ ] Video không có phụ đề tiếng Anh: khung hiện "Video này không có phụ đề tiếng Anh", không có ô gõ.
- [ ] Video có quảng cáo: bấm "Luyện chép" khi quảng cáo đang chạy. Quảng cáo không bị tua hay dừng; hết quảng cáo thì phụ đề tải xong và video dừng ở đầu câu 1. Phát câu: câu dừng đúng cuối câu.
- [ ] Video có lồng tiếng tự động nhưng nói tiếng Anh: không có cảnh báo "không nói tiếng Anh".

### Luồng luyện

- [ ] Mở khung: vào tab "Luyện chép", video dừng ở đầu câu 1 (`1 / N`), chưa tự phát; phụ đề trên video bị ẩn.
- [ ] Thanh phát câu: bấm ▶ phát câu và tự dừng cuối câu; ⏸ tạm dừng giữa câu, bấm ▶ tiếp tục từ đó; hết câu bấm ▶ phát lại từ đầu; kéo thanh tua trong phạm vi câu vẫn tự dừng cuối câu.
- [ ] `Ctrl` nghe lại câu từ đầu. Gõ rồi `Enter`: từ đúng màu xanh, từ sai là `***`.
- [ ] Điều hướng `←` / `→`, `Alt + ,` / `Alt + .` và gõ số câu rồi `Enter` ở ô `[ n ] / N`: chuyển đến đúng câu và tự phát câu mới (nút `←` mờ ở câu đầu, `→` mờ ở câu cuối; gõ số trong ô không làm YouTube tua video).
- [ ] Gợi ý 1 chữ, Xem đáp án, bấm vào từ `***` để bỏ qua từ đó.
- [ ] Ghép với câu sau; sau khi xem đáp án thì tách câu.
- [ ] Tab "Toàn bộ lời thoại": hiện đầy đủ mọi câu (đã tính ghép/tách), tô nổi câu đang học, chỉ cuộn khung lời thoại (không làm trôi trang YouTube); bấm một dòng thì về tab "Luyện chép" và phát câu đó.
- [ ] Menu tốc độ (`0.25x` → `2x`, gồm cả `0.6x`–`1.4x`): nút hiện tốc độ đang chọn (`1x ▾`), mở danh sách chọn tốc độ mới làm video đổi tốc độ đúng mức đó; mở video khác vẫn giữ tốc độ đã chọn.
- [ ] Gõ `k`, `f`, `m`, `j`, `l`, phím cách trong ô gõ: video không bị điều khiển.
- [ ] Gõ trong ô tìm kiếm của YouTube khi đang luyện: `Ctrl` và `Alt + .` không kích hoạt.

### Trang YouTube

- [ ] Chuyển sang video khác bằng một link trong trang (SPA): khung cũ đóng, nút "Luyện chép" của video mới hoạt động.
- [ ] Chế độ rạp hát: khung chuyển xuống dưới video; thoát rạp hát thì về lại bố cục đã chọn.
- [ ] Cửa sổ hẹp (YouTube chuyển sang một cột): khung nằm dưới video.
- [ ] Toàn màn hình: khung ẩn; thoát toàn màn hình thì khung hiện lại.
- [ ] Nút ⇄: đổi giữa cột phải và dưới video; lựa chọn được nhớ cho video sau.
- [ ] Bố cục dưới video, chuyển sang tab "Toàn bộ lời thoại" hoặc sang vài câu: trang không tự cuộn làm video trôi khỏi màn hình.
- [ ] Bấm Kiểm tra / Gợi ý / ▶ / chọn tốc độ bằng chuột rồi gõ tiếp: chữ vào ô gõ.
- [ ] Giao diện sáng và tối của YouTube: khung và nút đổi màu theo.
- [ ] Bật bộ gõ Telex và gõ: hiện nhắc "Có vẻ bạn đang bật bộ gõ tiếng Việt"; `Enter` khi đang gõ dở chữ có dấu không kiểm tra.

### Tiến độ và popup

- [ ] Luyện vài câu, tải lại trang, bấm "Luyện chép": hỏi "Tiếp tục từ câu N?"; Tiếp tục và Học lại từ đầu đều đúng.
- [ ] Thoát khi CC đang tắt từ trước: nút CC trở về trạng thái tắt; mở video khác thì phụ đề không tự bật.
- [ ] CC đang tắt, bấm "Luyện chép", đợi tải xong rồi đóng tab giữa chừng. Mở video khác: phụ đề vẫn tắt.
- [ ] Popup: liệt kê video đã học (mới nhất trước), % hoàn thành, độ chính xác, ✓ khi xong.
- [ ] Bấm một video trong popup: mở tab mới và tự vào chế độ luyện, không hỏi tiếp tục. Chỉ có một khung, nằm đúng bố cục đã chọn.
- [ ] Xóa tiến độ một video trong popup. Đổi ngôn ngữ giao diện: popup và khung luyện đổi theo.

### Không ảnh hưởng YouTube khi không luyện

- [ ] Xem YouTube bình thường, không bấm "Luyện chép": cột đề xuất, phụ đề và phím tắt của YouTube hoạt động như cũ.
- [ ] Console không có lỗi từ extension.
