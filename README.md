# Dictation Practice (tên tạm)

Extension Chrome giúp luyện nghe chép chính tả (dictation) tiếng Anh ngay trên YouTube. Bấm **"Luyện chép"** dưới một video có phụ đề tiếng Anh: extension chia lời thoại thành từng câu, phát từng câu, chấm từng từ bạn gõ và lưu tiến độ theo từng video. Mọi dữ liệu chỉ nằm trên máy bạn.

Thiết kế: [docs/superpowers/specs/2026-12-05-youtube-dictation-extension-design.md](docs/superpowers/specs/2026-12-05-youtube-dictation-extension-design.md), [docs/superpowers/specs/2026-12-05-panel-tabs-design.md](docs/superpowers/specs/2026-12-05-panel-tabs-design.md) và [docs/superpowers/specs/2026-12-05-wiktionary-source-design.md](docs/superpowers/specs/2026-12-05-wiktionary-source-design.md).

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
- [ ] Video chỉ có phụ đề tự động: có nhãn "Phụ đề tự động ⓘ", rê chuột vào thấy "đáp án có thể sai vài từ"; câu có độ dài hợp lý, chữ đầu câu viết hoa.
- [ ] Video hội thoại hai người, cả phụ đề tự động (ví dụ `wqoTe3CLV_0`) lẫn phụ đề người làm không có dấu hiệu người nói (ví dụ BBC `f2FlKi3GNvQ`): không câu nào chứa lời của hai người. Câu đáp ngắn như "Great.", "Went." hay "Hi Becca." đứng riêng thành một câu, không dính vào câu của người kia.
- [ ] Câu dài có dấu phẩy (hơn 12 từ hoặc 6 giây) được chia thành đoạn ngắn ở dấu phẩy, mỗi đoạn ít nhất 3 từ; câu dài không có dấu phẩy giữ nguyên.
- [ ] Video không có phụ đề tiếng Anh: khung hiện "Video này không có phụ đề tiếng Anh", không có ô gõ.
- [ ] Video có quảng cáo: bấm "Luyện chép" khi quảng cáo đang chạy. Quảng cáo không bị tua hay dừng; hết quảng cáo thì phụ đề tải xong và video dừng ở đầu câu 1. Phát câu: câu dừng đúng cuối câu.
- [ ] Video có lồng tiếng tự động nhưng nói tiếng Anh: không có cảnh báo "không nói tiếng Anh".

### Luồng luyện

- [ ] Nút "✎ Luyện chép" nằm đầu hàng nút của YouTube (trước 👍), cao bằng và thẳng hàng với các nút đó.
- [ ] Bấm vài video đề xuất, dùng Back / Forward của trình duyệt: nút "✎ Luyện chép" vẫn ở đầu hàng nút, chỉ có một nút; 👍 / 👎 / Chia sẻ của YouTube vẫn bấm được.
- [ ] Thu hẹp cửa sổ dần: hàng nút YouTube không bị đè hay cắt mất nút "✎ Luyện chép".
- [ ] Mở khung: vào tab "Chép chính tả", video dừng ở đầu câu 1 (`1 / N`), chưa tự phát; phụ đề trên video bị ẩn.
- [ ] Thanh phát câu: bấm ▶ phát câu và tự dừng cuối câu; ⏸ tạm dừng giữa câu, bấm ▶ tiếp tục từ đó; hết câu bấm ▶ phát lại từ đầu; kéo thanh tua trong phạm vi câu vẫn tự dừng cuối câu.
- [ ] `Ctrl` nghe lại câu từ đầu. Gõ rồi `Enter`: từ đúng màu xanh, từ sai đầu tiên hiện đủ chữ (màu đỏ, kèm dấu câu), các từ sai sau nó là `***`. Sửa từ đó rồi `Enter` thì từ sai kế tiếp hiện ra.
- [ ] Điều hướng `←` / `→`, `Alt + ,` / `Alt + .` và gõ số câu rồi `Enter` ở ô `[ n ] / N`: chuyển đến đúng câu và tự phát câu mới (nút `←` mờ ở câu đầu, `→` mờ ở câu cuối; gõ số trong ô không làm YouTube tua video).
- [ ] Gợi ý 1 chữ (thêm chữ cho từ sai kế tiếp còn bị che), Xem đáp án, bấm vào từ sai để bỏ qua từ đó.
- [ ] Xem đáp án: từ đã gõ đúng vẫn xanh, các từ còn lại màu chữ thường gạch chân chấm (không xanh). Gợi ý và Xem đáp án mờ đi sau khi xem đáp án hoặc khi đã đúng hết.
- [ ] Nút ⋯ cuối hàng nút: có "Ghép với câu sau" (trừ câu cuối), có "Tách câu" sau khi xem đáp án; câu cuối chưa xem đáp án thì không có nút ⋯.
- [ ] Các nút chỉ có 3 kiểu (nút xanh, nút xám, nút biểu tượng tròn); chữ trong khung chỉ có 2 cỡ (dòng phím tắt và thống kê dễ đọc).
- [ ] Tab "Toàn bộ lời thoại": hiện đầy đủ mọi câu (đã tính ghép/tách), tô nổi câu đang học, chỉ cuộn khung lời thoại (không làm trôi trang YouTube); câu đã xong có ✓ xanh, câu đã xem đáp án có ✓ xám; bấm một dòng thì về tab "Chép chính tả" và phát câu đó.
- [ ] Menu tốc độ (`0.25x` → `2x`, gồm cả `0.6x`–`1.4x`, không lặp chữ "Tốc độ:"): nút hiện tốc độ đang chọn (`1x ▾`), mở danh sách chọn tốc độ mới làm video đổi tốc độ đúng mức đó; mở video khác vẫn giữ tốc độ đã chọn.
- [ ] Video đang chạy 1.5× (đặt bằng YouTube), mở khung luyện ở 1.3× rồi bấm ✕ "Dừng luyện": video về lại 1.5×.
- [ ] Gõ `k`, `f`, `m`, `j`, `l`, phím cách trong ô gõ: video không bị điều khiển.
- [ ] Gõ trong ô tìm kiếm của YouTube khi đang luyện: `Ctrl` và `Alt + .` không kích hoạt.

### Tra từ và dịch câu

- [ ] Trước khi xong câu (chưa đúng hết, chưa xem đáp án): không từ nào bấm được, không có dòng dịch.
- [ ] Đúng hết hoặc xem đáp án: mọi từ có chữ cái có gạch chân chấm và bấm được; số và dấu gạch (`42`, `—`) thì không. Đang ở chế độ "Tách câu", bấm khoảng giữa hai từ vẫn tách câu.
- [ ] Bấm "hard": popup ngay dưới từ, không tràn ra ngoài khung, đầu popup cố định gồm tiêu đề "hard", nút 🔊 UK / 🔊 US, nút ✕ và dòng IPA (`UK /hɑːd/ · US /hɑɹd/`); thân popup có thanh cuộn dọc hiện đầy đủ các loại từ tiếng Việt (*Tính từ, Phó từ, Danh từ*), ghi chú so sánh, các nghĩa đánh số, câu ví dụ kèm dịch (*hard as steel — rắn như thép*) và mục `Thành ngữ (N)` thu gọn sẵn (bấm vào mới mở ra). Bấm "London," thì tiêu đề là "London" và tra được danh từ riêng.
- [ ] 🔊 UK và 🔊 US ưu tiên phát file âm thanh người đọc thật trên Wikimedia Commons; vùng nào chưa có file âm thanh thật hoặc tải lỗi thì tự động rơi về đọc bằng giọng tự nhiên trên máy (trên Mac như Daniel/Samantha, không bao giờ chọn giọng "vui" Bubbles, Bells, Zarvox…). Bấm lại thì phát lại từ đầu. Vùng nào không có cả file thật lẫn giọng máy thì nút đó mờ.
- [ ] Popup đóng khi bấm Esc, bấm ra ngoài, bấm ✕, hoặc chuyển câu (đồng thời dừng ngay tiếng đang phát); bấm từ khác thì popup chuyển sang từ đó.
- [ ] Lần đầu (gói tiếng Việt chưa có): dưới câu có nút "Dịch câu"; bấm thì hiện "Đang tải gói tiếng Việt…" rồi bản dịch, kèm "Dịch bằng Chrome (trên máy)". Câu sau tự dịch, không cần bấm. Quay lại câu cũ thì bản dịch hiện ngay.
- [ ] Bấm từ phổ biến như "your": có đầy đủ mục từ trên `vi.wiktionary.org`. Bấm từ mới chưa có trên bản Việt (ví dụ "podcast"): tự động lấy định nghĩa + IPA/audio từ `en.wiktionary.org` kèm dòng "Nghĩa: …" do Chrome Translator dịch trên đầu. Từ hoàn toàn không có trên cả hai Wiktionary: hiện "Không có trong từ điển", vẫn có nút nghe và nghĩa dịch nhanh.
- [ ] Bấm một dạng chia (ví dụ "walked", "answered", "tasks"): dưới nghĩa dạng chia có khối `→ <từ gốc>` hiển thị đầy đủ IPA và các nghĩa của từ gốc, nhưng bấm 🔊 vẫn đọc đúng từ đang bấm ("walked", không đọc nhầm thành "walk").
- [ ] Cuối popup không có dòng "Nguồn: Wiktionary · CC BY-SA 3.0".
- [ ] Tắt mạng, bấm 🔊 UK / 🔊 US: khi không tải được file âm thanh Wikimedia, tự rơi về giọng có sẵn trên máy nên vẫn nghe được.
- [ ] Tắt mạng rồi bấm một từ chưa tra bao giờ: "Không tra được, kiểm tra kết nối mạng"; nút nghe vẫn dùng được. Bật mạng, bấm lại: tra được. Từ đã tra trước đó vẫn hiện khi mất mạng.
- [ ] Đổi ngôn ngữ giao diện sang English: popup lấy mục từ từ `en.wiktionary.org` (`noun`, `adjective`, `Idioms (N)`…), không gọi Chrome Translator, không có dòng dịch câu hay nút "Dịch câu".
- [ ] Tab Network: chỉ có request tới `vi.wiktionary.org` / `en.wiktionary.org` khi bấm từ (và `upload.wikimedia.org` khi bấm 🔊); không có request nào chứa cả câu phụ đề hay bản dịch câu.

### Trang YouTube

- [ ] Chuyển sang video khác bằng một link trong trang (SPA): khung cũ đóng, nút "Luyện chép" của video mới hoạt động.
- [ ] Chế độ rạp hát: khung chuyển xuống dưới video; thoát rạp hát thì về lại bố cục đã chọn.
- [ ] Cửa sổ hẹp (YouTube chuyển sang một cột): khung nằm dưới video.
- [ ] Toàn màn hình: khung ẩn; thoát toàn màn hình thì khung hiện lại.
- [ ] Nút ⇄: đổi giữa cột phải và dưới video; lựa chọn được nhớ cho video sau.
- [ ] Bố cục dưới video, chuyển sang tab "Toàn bộ lời thoại" hoặc sang vài câu: trang không tự cuộn làm video trôi khỏi màn hình.
- [ ] Bấm Kiểm tra / Gợi ý / ▶ / chọn tốc độ, hoặc kéo thanh tua bằng chuột, rồi gõ tiếp: chữ vào ô gõ. Tab tới thanh tua và bấm mũi tên: con trỏ vẫn ở thanh tua.
- [ ] Giao diện sáng và tối của YouTube: khung và nút đổi màu theo.
- [ ] Bật bộ gõ Telex và gõ: hiện nhắc "Có vẻ bạn đang bật bộ gõ tiếng Việt"; `Enter` khi đang gõ dở chữ có dấu không kiểm tra.

### Tiến độ và popup

- [ ] Luyện vài câu, tải lại trang, bấm "Luyện chép": hỏi "Tiếp tục từ câu N?"; Tiếp tục và Học lại từ đầu đều đúng. Nếu chỗ đã lưu là câu 1 thì không hỏi, vào luyện luôn.
- [ ] Thống kê dưới khung ghi "Xong n/N · Đúng lần đầu x%".
- [ ] Thoát khi CC đang tắt từ trước: nút CC trở về trạng thái tắt; mở video khác thì phụ đề không tự bật.
- [ ] CC đang tắt, bấm "Luyện chép", đợi tải xong rồi đóng tab giữa chừng. Mở video khác: phụ đề vẫn tắt.
- [ ] Popup: liệt kê video đã học (mới nhất trước), % hoàn thành, độ chính xác, ✓ khi xong.
- [ ] Bấm một video trong popup: mở tab mới và tự vào chế độ luyện, không hỏi tiếp tục. Chỉ có một khung, nằm đúng bố cục đã chọn.
- [ ] Xóa tiến độ một video trong popup. Đổi ngôn ngữ giao diện: popup và khung luyện đổi theo.

### Không ảnh hưởng YouTube khi không luyện

- [ ] Xem YouTube bình thường, không bấm "Luyện chép": cột đề xuất, phụ đề và phím tắt của YouTube hoạt động như cũ.
- [ ] Console không có lỗi từ extension.
