# Thiết kế: Chrome Extension luyện nghe-chép chính tả trên YouTube

- Ngày: 2026-12-05
- Trạng thái: đã duyệt. Cập nhật mục 5.2 và 5.3 sau thử nghiệm lấy phụ đề (2026-12-05, đã duyệt)
- Thư mục dự án: `dailydictation/` (hiện trống, làm từ đầu)

Ký hiệu trong tài liệu:

- **[Chủ dự án]**: chủ dự án nói hoặc chọn trực tiếp.
- **[Đã duyệt]**: Claude đề xuất, chủ dự án đã đồng ý trong buổi trao đổi.
- **[Claude quyết định]**: Claude tự chọn lúc viết tài liệu này; chủ dự án cần xem lại.

---

## 1. Mục đích và lý do

**[Chủ dự án]** Sản phẩm thuộc mảng EdTech, là công cụ học ngôn ngữ dùng phương pháp nghe-chép chính tả (dictation) ngay trên YouTube.

Ba kỹ năng cốt lõi:

- Nghe (listening).
- Nhận ra nối âm và nuốt âm.
- Chính tả (spelling).

Người học luyện bằng nội dung thật trên YouTube, đúng sở thích của họ, thay vì audio sách giáo khoa khô khan.

Cách hoạt động: biến bất kỳ video YouTube nào có phụ đề tiếng Anh thành bài nghe-chép tương tác ngay tại chỗ:

- Tự động ngắt video theo từng câu.
- Lặp lại câu vừa nghe bằng phím tắt.
- Chấm từng từ người học gõ so với lời thoại gốc.

Giá trị so với Daily Dictation và ListenLeap:

- Không phải copy link video sang website bên thứ ba.
- Dùng được cả kho video khổng lồ trên YouTube.
- Lưu tiến độ học riêng cho từng video.

**Người dùng:** người học tiếng Anh, dùng Chrome hoặc trình duyệt nhân Chromium trên máy tính. Đây là sản phẩm cho người học nói chung, không phải công cụ cá nhân.

## 2. Mục tiêu, ngoài phạm vi, điều tuyệt đối tránh

### Mục tiêu (bản đầu)

1. Trên trang xem video `www.youtube.com/watch`, người học bấm "Luyện chép" để biến video thành bài nghe-chép theo từng câu.
2. Hỗ trợ cả phụ đề do người làm lẫn phụ đề tự động (xem mục 4).
3. Chấm từng từ, từ sai hoặc thiếu hiện dạng `***`. Có các nút Gợi ý, Xem đáp án, Bỏ qua.
4. Có phím tắt để nghe lại, kiểm tra và chuyển câu.
5. Có hai bố cục (cột phải và ngang dưới video), người học đổi qua lại được.
6. Lưu tiến độ cho từng video. Popup liệt kê các "Video đang học".
7. Giao diện có tiếng Việt và tiếng Anh.

### Ngoài phạm vi bản đầu [Đã duyệt]

- Tài khoản, đăng nhập, đồng bộ giữa các máy.
- Dùng AI để thêm dấu câu hoặc chia câu.
- Sổ từ vựng, flashcard.
- YouTube Shorts, video nhúng trên trang khác, `m.youtube.com`, livestream.
- Các trang khác ngoài YouTube.
- Cho người dùng tự đổi phím tắt.
- **[Claude quyết định]** Firefox và Safari. WXT build được cho Firefox nên có thể làm sau.
- **[Claude quyết định]** Coi chính tả Anh-Anh và Anh-Mỹ (colour/color) là tương đương.
- **[Claude quyết định]** Phần đưa lên Chrome Web Store: ảnh chụp màn hình, mô tả, chính sách quyền riêng tư và việc nộp duyệt. Bản build chỉ cần ra được file zip sẵn sàng để nộp.

### Điều tuyệt đối tránh (anti-goals) [Đã duyệt]

- **Lộ đáp án trước khi người học gõ.** Phụ đề YouTube phải bị ẩn khi đang luyện. Danh sách câu chỉ hiện chữ của những câu đã xong.
- **Làm hỏng trải nghiệm xem YouTube bình thường.** Khi chưa bấm "Luyện chép", extension không được:
  - thay đổi gì nhìn thấy được, ngoài nút "Luyện chép";
  - bật phụ đề;
  - gây lỗi hay làm chậm trang.

## 3. Ràng buộc

- Chrome Manifest V3. Chạy hoàn toàn phía client, **không có server**.
- YouTube là ứng dụng một trang (SPA): chuyển video không tải lại trang.
- YouTube hay đổi cấu trúc DOM và dữ liệu nội bộ. Mọi chỗ phụ thuộc YouTube phải gom vào một tầng riêng (adapter) để dễ sửa.
- Từ khoảng năm 2025, YouTube làm khó việc gọi thẳng API phụ đề (`/api/timedtext`): yêu cầu thiếu token do trình phát sinh ra thường nhận về rỗng.
- Quyền xin ở mức tối thiểu để dễ qua vòng duyệt của store: `storage` và host `*://www.youtube.com/*`.

## 4. Các cách đã cân nhắc

### 4.1 Xử lý video chỉ có phụ đề tự động

| | Cách | Đánh đổi |
| --- | --- | --- |
| A | Chỉ hỗ trợ phụ đề do người làm | Chính xác và nhanh, nhưng loại rất nhiều video (vlog, podcast), trái với ý "bất kỳ video nào" |
| **B (đã chọn)** | Hỗ trợ cả phụ đề tự động, chia câu dựa vào khoảng ngừng giữa các từ | Miễn phí, chạy trên máy. Câu không có dấu câu, đôi khi bị cắt chưa đẹp, đáp án có thể sai vài từ |
| C | Như B, nhưng dùng AI thêm dấu câu và chia câu | Đẹp nhất, nhưng cần server hoặc API key và tốn phí cho mỗi video |

Chủ dự án chọn B. Ưu tiên phụ đề do người làm khi video có. Với phụ đề tự động thì:

- gắn nhãn "phụ đề tự động";
- có nút "Bỏ qua từ này" để người học không bị chấm sai oan;
- có thể ghép hoặc tách câu.

C để dành cho sau này.

### 4.2 Vị trí khung luyện chép

Đã cân nhắc ba cách: (A) thay cột video đề xuất bên phải, (B) Side Panel của Chrome, (C) chế độ tập trung phủ kín trang.

**[Chủ dự án]** chọn **hai bố cục, người học đổi qua lại được**:

- **Bố cục 1:** thay cột video đề xuất bên phải.
- **Bố cục 2:** nằm ngang ngay dưới video.

Đã bỏ B (Side Panel) vì trông tách rời khỏi YouTube và làm trang hẹp lại. Đã bỏ C vì giống chuyển sang một trang khác.

### 4.3 Kiến trúc

Chỉ có một cách hợp lý: **chạy hoàn toàn trong extension, không server.** Lý do:

- Không có tài khoản và không dùng AI, nên server không có việc gì làm.
- Tải phụ đề YouTube từ server (IP của datacenter) hay bị bắt xác minh "không phải bot", nên kém ổn định hơn tải trong trình duyệt của người dùng.

### 4.4 Công cụ

| | Cách | Đánh đổi |
| --- | --- | --- |
| **A (đã chọn)** | WXT + TypeScript + Preact, giao diện trong Shadow DOM, test bằng Vitest | Tự tải lại khi sửa code, có sẵn phần đa ngôn ngữ và lưu trữ, có kiểm tra kiểu dữ liệu. Preact nhẹ khoảng 3KB nên không làm nặng YouTube. Cần một bước build |
| B | JS thuần, không build (giống extension `manual-publisher` chủ dự án từng làm) | Quen thuộc, không thêm công cụ. Nhưng hai bố cục, hai ngôn ngữ và trạng thái từng câu sẽ làm code giao diện rối nhanh, và thiếu kiểm tra kiểu dữ liệu |

Đã bỏ Plasmo vì gần đây ít được bảo trì.

## 5. Thiết kế chi tiết

### 5.1 Luồng sử dụng

1. Người học mở một video `youtube.com/watch?v=…`. Extension gắn nút **"Luyện chép"** vào khu vực ngay dưới video. **[Đã duyệt]** Vị trí chính xác do người xây dựng chọn.
2. Người học bấm "Luyện chép". Extension làm lần lượt:
   1. tìm phụ đề tiếng Anh;
   2. lấy dữ liệu phụ đề (mục 5.2);
   3. chia câu (mục 5.3);
   4. mở khung luyện chép theo bố cục đã lưu (mục 5.5);
   5. ẩn phụ đề YouTube trên video.
3. Nếu video đã có tiến độ: hỏi "Tiếp tục từ câu 12?", có hai lựa chọn Tiếp tục và Học lại từ đầu. **[Đã duyệt]**
4. Với mỗi câu:
   1. Người học bấm `Ctrl` hoặc nút ▶ để nghe. Video phát từ đầu câu đến cuối câu rồi tự dừng.
   2. Người học gõ rồi bấm `Enter` để kiểm tra.
   3. Kết quả: từ đúng hiện chữ màu xanh, từ sai hoặc thiếu hiện `***` màu đỏ (số dấu `*` bằng số chữ cái của từ gốc).
   4. Người học nghe lại, sửa và kiểm tra lại.
   5. Khi đúng hết: cả câu hiện màu xanh, bấm `Enter` lần nữa để sang câu sau, câu sau **tự phát**.
5. **[Claude quyết định]** Khi mới mở khung, video ở trạng thái dừng tại đầu câu hiện tại, chưa tự phát. Lý do: người học cần đặt tay lên bàn phím trước.
6. **[Claude quyết định]** Sau khi bấm "Xem đáp án", người học vẫn gõ lại câu để tập được. Bấm `Enter` khi ô gõ trống hoặc khi đã gõ đúng hết thì sang câu sau. *(Sửa đổi 2026-12-07: chữ trong ô đã được chấm mà chưa sửa thêm thì `Enter` lần hai cũng sang câu sau. Xem [2026-12-07-enter-check-feedback-design.md](2026-12-07-enter-check-feedback-design.md).)*
7. **[Claude quyết định]** Chế độ toàn màn hình không hỗ trợ luyện ở bản đầu. Khi vào toàn màn hình trong lúc luyện, khung học bị ẩn và video dừng ở cuối câu như bình thường. Thoát toàn màn hình thì khung hiện lại.
8. Bấm "Thoát" hoặc tắt "Luyện chép" thì:
   - đóng khung học;
   - trả lại cột video đề xuất;
   - trả trạng thái bật/tắt phụ đề về như trước khi luyện (bằng nút CC, mục 5.2).

### 5.2 Lấy dữ liệu phụ đề

**Nguồn danh sách phụ đề:** đọc player response của video hiện tại, trong đó có `captions.playerCaptionsTracklistRenderer.captionTracks[]`. Mỗi track có `languageCode`, `kind`, `baseUrl`, `vssId`. Có thể lấy qua `#movie_player.getPlayerResponse()` trong MAIN world, hoặc qua `ytInitialPlayerResponse` khi tải trang lần đầu. Người xây dựng kiểm chứng cách nào còn chạy.

**Chọn track [Claude quyết định]:**

1. Ưu tiên phụ đề do người làm (`kind` khác `asr`) có `languageCode` bắt đầu bằng `en`, theo thứ tự `en` → `en-US` → `en-GB` → `en-*` khác.
2. Nếu không có thì dùng phụ đề tự động (`kind === "asr"`, `en`) và gắn nhãn "Phụ đề tự động: đáp án có thể sai vài từ".
3. **Không dùng phụ đề dịch tự động** (tham số `tlang`), vì đó là bản dịch chứ không phải lời đang nói.
4. **[Sửa sau thử nghiệm, đã duyệt]** Cảnh báo "Video này có vẻ không nói tiếng Anh" khi ngôn ngữ gốc của video xác định được và khác tiếng Anh. Người học vẫn có thể dùng track tiếng Anh do người làm nếu có. Cách xác định ngôn ngữ gốc:
   - nếu `playerCaptionsTracklistRenderer.audioTracks` có track âm thanh với id kết thúc bằng `.4` (track gốc, ví dụ `en-US.4`), lấy phần ngôn ngữ của id đó;
   - nếu không có, mà video có **đúng một** track phụ đề tự động, lấy ngôn ngữ của track đó;
   - các trường hợp còn lại: không cảnh báo.

   Lý do: video có lồng tiếng tự động liệt kê phụ đề tự động ở hàng chục ngôn ngữ (mỗi bản lồng tiếng một track), nên "có phụ đề tự động khác tiếng Anh" không có nghĩa là video không nói tiếng Anh.
5. Không có track tiếng Anh nào: hiện thông báo "Video này không có phụ đề tiếng Anh" và không mở bài tập.

**Lấy nội dung track** (rủi ro kỹ thuật lớn nhất, **phải làm thử nghiệm trước tiên**, xem mục 7):

Kết quả thử nghiệm ngày 2026-12-05 nằm trong `tests/fixtures/captions/README.md`. Phần dưới đây đã được sửa theo kết quả đó **[đã duyệt]**.

- **Cách chính: bắt dữ liệu do chính trình phát tải.**
  - Một script chạy trong MAIN world từ `document_start` bọc `XMLHttpRequest` (trình phát dùng XHR) và cả `fetch` (phòng khi đổi). Script chỉ ghi lại các phản hồi có URL chứa `/api/timedtext`.
  - Script giữ bộ đệm ngay từ khi trang tải, vì YouTube nhớ trạng thái bật CC sang video sau. Khi CC đang bật, trình phát tải phụ đề ngay lúc mở trang.
  - Khi người học bấm "Luyện chép" mà bộ đệm chưa có track cần dùng, extension yêu cầu trình phát tải lại theo thứ tự: `unloadModule('captions')` → `loadModule('captions')` → `setOption('captions', 'track', <phần tử khớp trong getOption('captions', 'tracklist', { includeAsr: true })>)`. Phải gỡ module trước, vì `setOption` với track đã được tải không gửi request mới.
  - Định dạng là `json3`.
- **Cách dự phòng: tải lại URL đã bắt được** (đổi `fmt=json3`, giữ nguyên các tham số khác). Cách này chạy được vì `fmt` không nằm trong `sparams`. **Không gọi thẳng `baseUrl`**: thử nghiệm cho thấy nó luôn trả về rỗng.
- **Bỏ qua request của extension khác:** mọi URL có `tlang` đều bị loại (đó là bản dịch).
- **Trạng thái CC trước khi luyện:** đọc từ `.ytp-subtitles-button[aria-pressed]`, vì API của trình phát không cho biết. Khi thoát, nếu lúc đầu CC tắt thì tắt lại bằng chính nút CC, để YouTube không ghi nhớ trạng thái "bật" sang các video sau.
- **Bộ đệm:** lưu dữ liệu đã lấy theo `videoId` và track để không phải lấy lại.
- **Yêu cầu bắt buộc** (xuất phát từ điều tuyệt đối tránh):
  - Phần bọc `fetch`/XHR phải hoàn toàn thụ động: không đổi request hay response, không ném lỗi, gần như không tốn chi phí với các request khác.
  - Việc bật phụ đề trong nền chỉ xảy ra khi đang luyện. Phụ đề luôn bị ẩn bằng CSS (`.ytp-caption-window-container`) trong lúc luyện.

### 5.3 Chia câu

Kết quả là danh sách câu. Mỗi câu gồm:

- `id` = thời điểm bắt đầu tính bằng ms;
- `startMs`, `endMs`;
- `text` (lời gốc để hiển thị);
- `words[]` (đã chuẩn hóa để chấm, mục 5.4).

**Dùng thời điểm bắt đầu làm `id` (không dùng số thứ tự)** để tiến độ và các chỉnh sửa ghép/tách không bị lệch khi danh sách câu thay đổi.

**[Sửa sau thử nghiệm, đã duyệt] Cách chia câu được chọn theo dữ liệu, không theo loại phụ đề.** Thử nghiệm cho thấy định dạng phụ đề tự động thay đổi giữa các video, và cả giữa hai lần tải của cùng một video:

- lúc có mốc thời gian từng từ (`segs[].tOffsetMs`), lúc chỉ có thời gian theo dòng;
- lúc có dấu câu, lúc không.

**Đọc phụ đề** (giống nhau cho mọi loại phụ đề, xét theo từng event):

- Event có `tOffsetMs` trong các seg: mỗi seg là một từ với mốc thời gian thật.
- Event không có: nối chữ của các seg lại, tách từ theo khoảng trắng. Thời điểm của từng từ được nội suy theo độ dài ký tự trong khoảng thời gian của event. Kết quả này chỉ là ước lượng.

**Chọn cách cắt câu:**

1. **Có dấu câu** (trung bình cứ khoảng 30 từ trở xuống lại có ít nhất một từ kết thúc bằng `.` `?` `!`): cắt câu tại `.` `?` `!` (kể cả khi có dấu ngoặc kép đóng ngay sau). Không cắt sai ở chữ viết tắt (Mr., Mrs., Dr., U.S., e.g., i.e., vs., St.), số thập phân (3.5) và dấu ba chấm giữa câu.
2. **Không có dấu câu nhưng có mốc thời gian từng từ:** cắt tại khoảng ngừng giữa hai từ lớn hơn ngưỡng (khởi điểm khoảng 600ms).
3. **Không có dấu câu và chỉ có thời gian theo dòng:** cắt tại ranh giới giữa các event.

**Áp dụng cho mọi trường hợp:**

- Câu quá dài (khoảng > 25 từ hoặc > 12 giây) thì cắt tiếp. Ưu tiên tại dấu phẩy, rồi khoảng ngừng lớn nhất (nếu có mốc từng từ), rồi ranh giới event.
- Câu quá ngắn (< 3 từ) thì ghép vào câu kế bên, trừ khi cách nhau một khoảng ngừng dài hoặc câu kế bên là của người nói khác.
- **Đổi người nói luôn là ranh giới câu** (bổ sung 2026-12-05): một câu không bao giờ chứa lời của hai người. Dấu hiệu đổi người nói là `>>`, dòng bắt đầu bằng gạch thoại `- ` hoặc nhãn `JOHN:`. Câu đáp ngắn như "Great." đứng riêng thành một câu, không ghép vào câu của người kia. Lý do: phụ đề tự động của video hội thoại có `>>` ở hầu hết chỗ đổi người. Trước khi sửa, video `wqoTe3CLV_0` có 61/366 câu (17%) chứa lời của hai người.
- **Phụ đề theo dòng (thường là phụ đề người làm): không ghép câu ngắn qua ranh giới caption** (bổ sung 2026-12-05). Khi một câu kết thúc ở cuối caption và caption sau mở đầu câu mới, coi như có thể đã đổi người nói. Lý do: phụ đề người làm thường không có dấu hiệu người nói nào (ví dụ BBC `f2FlKi3GNvQ`: không có `>>`, nhãn hay màu chữ), nhưng người làm phụ đề luôn mở caption mới cho người nói mới. Trước khi sửa, cả 7 chỗ ghép như vậy trong video BBC đều là hai người ("Hi Phil. Hi Becca."). Bù lại, một câu ngắn của cùng người nói có thể đứng riêng (ví dụ "Don't you?" ở TED). Phụ đề tự động theo từng từ không áp dụng luật này, vì chúng xuống dòng ở bất kỳ đâu và đã đánh dấu người nói bằng `>>`.
- Phụ đề không có dấu câu: viết hoa chữ đầu câu khi hiển thị.
- Các ngưỡng là giá trị khởi điểm, người xây dựng tinh chỉnh dựa trên dữ liệu mẫu.

**Hệ quả cần biết:** khi chỉ có thời gian theo dòng, mốc đầu và cuối của câu là ước lượng, nên có thể hụt hoặc thừa một chút âm ở rìa câu. Điểm này được kiểm tra khi thử thủ công.

**Lọc chung:**

- Bỏ các ký hiệu không phải lời nói như `[Music]`, `[Applause]`, `[Laughter]`, `♪`. Câu chỉ toàn ký hiệu loại này thì bỏ hẳn.
- Bỏ nhãn người nói như `>>` hoặc `JOHN:` ở đầu dòng khỏi chữ, nhưng giữ lại vị trí đổi người nói để tách câu (xem trên).

**Ghép/tách câu do người học chỉnh [Đã duyệt]:** có cho cả hai loại phụ đề, nhưng chủ yếu dành cho phụ đề tự động.

- "Ghép với câu sau": dùng khi câu bị cắt giữa chừng.
- "Tách câu": chỉ dùng được khi câu đã xong hoặc đã xem đáp án, vì phải nhìn thấy chữ mới chọn được chỗ tách. Người học bấm vào khoảng giữa hai từ để tách.
- Các chỉnh sửa này được lưu cùng tiến độ của video (mục 5.8).

### 5.4 Chấm điểm

**Chuẩn hóa trước khi so** (áp dụng cho cả lời gốc lẫn phần người học gõ):

- **[Đã duyệt]** Không phân biệt hoa/thường. Bỏ dấu câu, kể cả dấu nháy đơn: `dont` = `don't`.
- **[Claude quyết định]** Dấu gạch nối coi như khoảng trắng: `well-known` = `well known`.
- **[Claude quyết định]** Số viết bằng chữ số và bằng chữ coi như nhau, trong phạm vi số nguyên 0–100 (ví dụ `10` = `ten`) và các dạng như `21` = `twenty-one`. Lý do: mỗi bộ phụ đề viết số một kiểu, đây không phải lỗi nghe.
- **[Claude quyết định]** Dạng viết tắt **không** được coi là tương đương: `I'm` ≠ `I am`, `gonna` ≠ `going to`. Lý do: nghe ra dạng rút gọn chính là kỹ năng nối âm và nuốt âm mà sản phẩm muốn luyện.

**So khớp:**

- Ghép phần người học gõ với lời gốc theo từng từ bằng thuật toán căn chỉnh chuỗi (Levenshtein hoặc LCS ở mức từ). Nhờ vậy thiếu hoặc thừa một từ không làm tất cả các từ phía sau bị chấm sai. *(Sửa đổi 2026-12-07: dùng LCS, tức thay thế tốn bằng xoá cộng chèn. Levenshtein thường có lúc ưu tiên phép thay thế và làm từ đúng bị chấm sai. Xem [2026-12-07-enter-check-feedback-design.md](2026-12-07-enter-check-feedback-design.md).)*
- Mỗi từ gốc khớp đúng thì hiện chữ gốc (giữ hoa/thường và dấu câu của bản gốc). Từ sai hoặc thiếu hiện `*` × số chữ cái.
- Từ người học gõ thừa thì không hiện trong dòng kết quả.

**Các nút [Đã duyệt]:**

- **Gợi ý 1 chữ:** hiện thêm chữ cái tiếp theo của từ sai đầu tiên.
- **Xem đáp án:** hiện cả câu. Câu được đánh dấu "đã xem đáp án" chứ không tính là "đúng".
- **Bỏ qua:** sang câu sau. Câu hiện tại được đánh dấu "bỏ qua".
- **Bỏ qua từ này** (dành cho từ phụ đề sai): bấm vào một từ đang là `***` để hiện từ đó và loại nó khỏi phần chấm điểm. Nút này có ở cả hai loại phụ đề nhưng chủ yếu dành cho phụ đề tự động.

**Chỉ số [Claude quyết định]:**

- **Tiến độ** = số câu đã xong (đúng hết, hoặc xong nhờ "Bỏ qua từ này") / tổng số câu.
- **Độ chính xác** = tổng số từ đúng ở **lần kiểm tra đầu tiên** của mỗi câu / tổng số từ của các câu đó.
- Câu "đã xem đáp án" và câu "bỏ qua" vẫn tính vào độ chính xác theo lần kiểm tra đầu tiên, nếu người học đã từng kiểm tra.

**Bộ gõ tiếng Việt [Claude quyết định]:**

- Nếu phần gõ có dấu tiếng Việt (ví dụ `wá` do bộ gõ Telex), hiện nhắc nhở "Có vẻ bạn đang bật bộ gõ tiếng Việt".
- Phím `Enter` khi đang gõ chữ có dấu (`isComposing`) không được kích hoạt nút Kiểm tra.

### 5.5 Giao diện và bố cục

Bản phác thảo đã duyệt nằm trong `.superpowers/brainstorm/*/content/layout-v2.html`.

**Bố cục 1: cột phải.**

- Khung học thay chỗ cột video đề xuất (`#secondary` trên trang xem video).
- Từ trên xuống: tiêu đề "Câu x / N" kèm nhãn loại phụ đề, các nút ▶ Nghe lại / tốc độ / ⏮, ô gõ, dòng kết quả, các nút Kiểm tra / Gợi ý / Đáp án / Bỏ qua, thanh tiến độ, danh sách câu (cuộn được).

**Bố cục 2: ngang dưới video.**

- Khung học nằm ngay dưới trình phát, trên tiêu đề video. Cột video đề xuất vẫn giữ nguyên.
- Hàng trên: "Câu x / N" và các nút điều khiển. Tiếp theo là ô gõ, rồi dòng kết quả.
- Hàng dưới: các nút hành động và thanh tiến độ. Bấm thanh tiến độ để mở rộng danh sách câu.

**Chuyển bố cục [Đã duyệt]:**

- Nút "⇄ Đổi vị trí" ở góc khung.
- Mặc định là bố cục 1. Extension nhớ lựa chọn gần nhất cho mọi video.
- Ở chế độ rạp hát (theater) hoặc khi cửa sổ hẹp đến mức YouTube chuyển sang một cột, tự dùng bố cục 2. Lựa chọn đã lưu không bị đổi, nên quay về chế độ thường thì trở lại bố cục đã chọn.

**Danh sách câu:**

- Câu đã xong: hiện chữ, màu xanh, đánh dấu ✓.
- Câu đang học: tô nổi, chữ dạng `***`.
- Câu chưa học: hiện `***` màu xám.
- Bấm vào một câu để nhảy đến câu đó.

**Hình thức [Claude quyết định]:**

- Theo phong cách của YouTube: font Roboto, bo góc và khoảng cách giống YouTube.
- **Tự theo giao diện sáng/tối của YouTube** (thuộc tính `html[dark]`).
- Đặt toàn bộ giao diện trong Shadow DOM để tách CSS hai chiều.

### 5.6 Điều khiển video

- **Phát một câu:** tua đến `startMs` rồi phát. Dừng tại `endMs + 200ms` **[Đã duyệt]**. Thời điểm dừng phải chính xác đến khoảng 50ms. `timeupdate` không đủ chính xác (khoảng 250ms một lần), nên dùng `requestAnimationFrame` hoặc hẹn giờ theo tốc độ phát.
- **[Claude quyết định]** Bắt đầu sớm hơn `startMs` 100ms, vì mốc thời gian của phụ đề tự động hay bị trễ.
- **[Sửa 2026-12-06]** Hai phần đệm (sớm 100ms, dừng muộn 200ms) không bao giờ đi vào câu bên cạnh. Lý do: phụ đề thủ công và phụ đề tự động theo dòng thường liền mạch (cue này kết thúc đúng lúc cue sau bắt đầu). Khi đó phần đệm cố định luôn phát 100ms đuôi câu trước và 200ms đầu câu sau. Đo trên các fixture phụ đề thật, video BBC `f2FlKi3GNvQ` bị ở 30/32 câu.
  - **Bắt đầu:** không sớm hơn `endMs` của câu trước, và không muộn hơn `startMs` của câu đang phát.
  - **Dừng:** khi có câu sau thì dừng ở `min(endMs + 200ms, startMs câu sau − END_GUARD_MS)` với `END_GUARD_MS = 150ms`, và không sớm hơn `endMs − 150ms`. Nút ▶ bấm sau điểm dừng thì phát lại câu từ đầu.
  - **Vì sao phải dừng trước câu sau, không phải đúng mốc:** đo trên Chrome thật, với video `f2FlKi3GNvQ` câu 1, dừng đúng mốc 840ms (thực tế 853ms) vẫn để lọt "Hi Be…". Có ba nguyên nhân: giọng câu sau bắt đầu sớm hơn mốc phụ đề khoảng 20–40ms, lệnh dừng trễ 1 khung hình, và loa máy còn phát nốt phần đã đệm (độ trễ đầu ra khoảng 22ms; Bluetooth còn lớn hơn).
  - **Kiểm chứng:** trên các fixture, mọi điểm dừng cách câu sau ít nhất 135ms. Với phụ đề có mốc từng chữ, chữ cuối của câu vẫn còn ít nhất 200ms để phát.
  - **Giới hạn còn lại:** khi hai câu nằm chung một cue, điểm cắt giữa hai câu chỉ là ước lượng theo số ký tự.
- **Tốc độ:** 0.5×, 0.75×, 1×, dùng `player.setPlaybackRate`. Tốc độ đang chọn được lưu làm thiết lập chung.
- Nếu người học tự bấm phát hoặc tua bằng nút của YouTube, extension **không** tự dừng video và không giành quyền điều khiển. Chỉ những lần phát do extension khởi động mới tự dừng cuối câu.
- **Quảng cáo:** khi trình phát đang chạy quảng cáo (`#movie_player.ad-showing`), tạm dừng mọi logic phát câu. Hết quảng cáo thì tiếp tục câu đang dở.
- **Chuyển video (SPA):** nghe sự kiện `yt-navigate-finish`. Khi đổi `videoId` thì lưu tiến độ, đóng khung học, gắn lại nút "Luyện chép" cho video mới.

### 5.7 Phím tắt

| Phím | Tác dụng | Nguồn |
| --- | --- | --- |
| `Ctrl` (nhấn rồi thả, không kèm phím nào khác) | Nghe lại câu hiện tại | [Đã duyệt] |
| `Enter` | Kiểm tra. Khi câu đã đúng hết, bấm lần nữa để sang câu sau và tự phát | [Đã duyệt] |
| `Alt + .` / `Alt + ,` | Sang câu sau / về câu trước | **[Claude quyết định: đổi so với bản đã duyệt]** |

**Lý do đổi:** bản đã duyệt dùng `Alt + →` / `Alt + ←`, nhưng tổ hợp này có hai xung đột:

- Trên Windows, đó là phím Back/Forward của trình duyệt.
- Trên macOS, trong ô gõ, `Option + ←/→` dùng để nhảy con trỏ theo từng từ.

`Alt + .` / `Alt + ,` không trùng phím của trình duyệt hay hệ điều hành. Nhận phím theo `KeyboardEvent.code` (`Period`, `Comma`) và `preventDefault()` để macOS không chèn ký tự đặc biệt.

**Chặn phím tắt YouTube:** khi ô gõ đang được focus, chặn mọi phím không cho lan ra trang (`stopPropagation` ở cả giai đoạn capture). Nhờ vậy gõ `k`, `f`, `m`, `j`, `l` hay phím cách không điều khiển video của YouTube.

**Phạm vi phím tắt [Claude quyết định]:**

- Trong lúc luyện, `Ctrl`, `Alt + .` và `Alt + ,` dùng được ở bất cứ đâu trên trang xem video, trừ khi đang gõ trong một ô nhập khác của YouTube (ô tìm kiếm, ô bình luận).
- `Enter` chỉ có tác dụng trong ô gõ của khung học.
- Khi không luyện, extension không bắt phím nào.

### 5.8 Lưu trữ

Lưu bằng `chrome.storage.local` thông qua phần lưu trữ có sẵn của WXT.

**Thiết lập chung:**

- `layout`: `"side"` hoặc `"below"`;
- `playbackRate`;
- `uiLanguage`: `"auto"`, `"vi"` hoặc `"en"`.

**Tiến độ từng video** (khóa `progress:<videoId>`):

```ts
{
  videoId: string,
  title: string,              // để hiển thị trong popup
  track: { languageCode: string, kind: "manual" | "asr", vssId: string },
  sentenceCount: number,
  currentSentenceId: number,  // = startMs
  sentences: Record<number /* startMs */, {
    status: "done" | "revealed" | "skipped",
    firstCheckCorrect: number, // số từ đúng ở lần kiểm tra đầu
    firstCheckTotal: number,
    ignoredWordIdx?: number[]  // các từ được "Bỏ qua từ này"
  }>,
  segmentationEdits: Array<{ op: "merge", sentenceId: number } | { op: "split", sentenceId: number, atWordIdx: number }>,
  updatedAt: number
}
```

- **Thứ tự áp dụng chỉnh sửa ghép/tách:** chia câu tự động trước, sau đó áp dụng `segmentationEdits` theo thứ tự đã lưu.
- **Khi lưu:** sau mỗi lần kiểm tra, sau mỗi lần chuyển câu, và khi đóng khung hoặc chuyển video.
- **Bộ đệm phụ đề (mục 5.2):** lưu riêng (khóa `captions:<videoId>:<vssId>`), có thể xóa khi dung lượng gần chạm giới hạn. Người xây dựng quyết định chính sách dọn dẹp.
- **[Claude quyết định]** Nếu track đã lưu trong tiến độ không còn (ví dụ video vừa được thêm phụ đề do người làm), dùng track mới theo quy tắc ở mục 5.2. Tiến độ cũ được giữ theo mốc thời gian: câu mới nào trùng `startMs` (sai lệch không quá 500ms) với câu cũ thì nhận trạng thái của câu cũ. `segmentationEdits` của track cũ bị bỏ, và người học được báo "Phụ đề của video đã thay đổi".
- **[Claude quyết định]** Bản đầu không thu thập số liệu sử dụng (analytics/telemetry). Dữ liệu chỉ nằm trên máy người học.

### 5.9 Popup (bấm vào icon extension)

- **Danh sách "Video đang học"** [Đã duyệt], sắp theo `updatedAt` mới nhất. **[Claude quyết định]** Video đã học xong 100% vẫn nằm trong danh sách, có dấu ✓. Mỗi dòng có:
  - ảnh thu nhỏ (`https://i.ytimg.com/vi/<id>/mqdefault.jpg`);
  - tiêu đề;
  - % tiến độ và độ chính xác;
  - ngày học gần nhất.
- Bấm vào một dòng: mở video trong tab mới và tự bật "Luyện chép" tại câu đang học (truyền qua tham số URL, ví dụ `&dd=1`).
- **[Claude quyết định]** Có nút xóa tiến độ của từng video.
- Có chỗ chọn ngôn ngữ giao diện.

### 5.10 Ngôn ngữ giao diện [Đã duyệt]

- Có tiếng Việt và tiếng Anh, mặc định theo ngôn ngữ của trình duyệt.
- Ngôn ngữ khác thì dùng tiếng Anh.
- Người học đổi được trong popup.
- Mọi chữ trên giao diện lấy từ file ngôn ngữ, không viết cứng trong code.

### 5.11 Cấu trúc kỹ thuật

```text
entrypoints/
  youtube-main.content.ts   # MAIN world, document_start: bọc fetch/XHR bắt timedtext,
                            # cầu nối tới API của #movie_player (getPlayerResponse, setOption,
                            # seekTo, playVideo, pauseVideo, setPlaybackRate)
  youtube.content/          # ISOLATED world: gắn nút "Luyện chép", mount UI Preact trong Shadow DOM,
                            # điều phối phiên luyện
  popup/                    # UI Preact của popup
src/
  youtube/                  # adapter: mọi selector DOM, sự kiện SPA, cầu nối với MAIN world
  captions/                 # chọn track, phân tích json3, chia câu, lọc ký hiệu
  scoring/                  # chuẩn hóa, căn chỉnh từ, tính điểm, gợi ý
  session/                  # máy trạng thái của một phiên luyện (câu hiện tại, trạng thái từng câu)
  player/                   # phát một câu, tự dừng, tốc độ, xử lý quảng cáo
  storage/                  # schema, đọc/ghi tiến độ và thiết lập
  ui/                       # component dùng chung cho hai bố cục
  i18n/
```

- Hai thế giới (MAIN và ISOLATED) trao đổi qua `window.postMessage`, kèm một khóa định danh riêng cho mỗi lần tải trang và kiểm tra nguồn gửi.
- Các module `captions/`, `scoring/`, `session/` là **code thuần, không đụng DOM**, để test được bằng Vitest.

### 5.12 Kiểm thử

**Kiểm thử đơn vị (Vitest):**

- Phân tích json3.
- Chia câu: dùng **dữ liệu phụ đề thật** lưu thành fixture, gồm ít nhất 2 video có phụ đề do người làm và 2 video chỉ có phụ đề tự động (TED, vlog, podcast).
- Chuẩn hóa và chấm điểm: các trường hợp thiếu từ, thừa từ, sai chính tả, số, dấu nháy, gạch nối, dạng viết tắt.
- Máy trạng thái phiên luyện.
- Áp dụng `segmentationEdits`.

**Kiểm thử thủ công trên YouTube thật** (checklist trong README):

- Các loại video: có phụ đề do người làm; chỉ có phụ đề tự động; không có phụ đề; có quảng cáo.
- Chuyển video trong SPA; chế độ rạp hát; cửa sổ hẹp; giao diện sáng và tối; bộ gõ Telex.
- Bảo đảm xem YouTube bình thường không bị ảnh hưởng khi không bấm "Luyện chép".

## 6. Thứ tự làm và rủi ro

1. **Thử nghiệm lấy phụ đề (làm đầu tiên).** Xác nhận cách bắt dữ liệu timedtext do trình phát tải còn chạy với cả phụ đề do người làm lẫn phụ đề tự động, và lấy được `json3` có mốc thời gian từng từ. Nếu không được thì dừng lại, báo chủ dự án trước khi làm tiếp.
2. Lõi thuần (chia câu, chấm điểm, phiên luyện) kèm test.
3. Điều khiển video và phím tắt.
4. Giao diện hai bố cục.
5. Lưu trữ, popup, đa ngôn ngữ.
6. Đóng gói file zip cho Chrome Web Store.

**Rủi ro:**

- YouTube đổi API hoặc DOM: đã gom vào `src/youtube/`.
- Chất lượng chia câu với phụ đề tự động: đã có ghép/tách câu và "Bỏ qua từ này"; cách C (AI) để dành cho sau.

## 7. Để lại cho người xây dựng

- Vị trí chính xác của nút "Luyện chép" và các selector DOM của YouTube.
- Ngưỡng chia câu cụ thể, tinh chỉnh theo dữ liệu mẫu.
- Chi tiết hình ảnh: khoảng cách, icon, hiệu ứng, miễn là theo phong cách YouTube và hỗ trợ sáng/tối.
- Chính sách dọn bộ đệm phụ đề.
- Có thêm kiểm thử tự động E2E (Playwright nạp extension) hay không.
- Tên hiển thị của extension. Tạm dùng tên trung tính. **Tránh dùng "Daily Dictation"** vì trùng tên một sản phẩm đối thủ đã có (dailydictation.com). Chủ dự án sẽ chốt tên trước khi đưa lên store.
