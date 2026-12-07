# Thiết kế: Phản hồi khi Enter, từ bỏ qua và Enter sau "Xem đáp án"

**Ngày:** 2026-12-07
**Trạng thái:** đã duyệt
**Sửa đổi cho:**
- [2026-12-05-youtube-dictation-extension-design.md](2026-12-05-youtube-dictation-extension-design.md): mục 5.1 bước 6 và mục 5.4.
- [2026-12-05-panel-tabs-design.md](2026-12-05-panel-tabs-design.md): phần "Hiện từ sai đầu tiên".

Phần nào không nêu ở đây thì giữ nguyên.

## Mục đích

Người dùng báo: gõ xong bấm Enter nhiều lần mà khung học "đứng im".

Mình điều tra trên Chrome thật, với bộ gõ Vietnamese Simple Telex của macOS và một bộ ghi log sự kiện phím. Kết quả:

- **Phím Enter luôn được nhận.** Khi đang gõ dở một từ, Chrome gửi `keydown` 229, bị bỏ qua đúng thiết kế. Ngay sau đó Chrome gửi `keydown` 13, và extension chấm ở sự kiện này.
- **Khung học "đứng im" có bốn nguyên nhân:**
  1. Bộ chấm tính sai cả từ đúng.
  2. Ô gõ mất focus.
  3. Chấm lại ra kết quả y hệt lần trước, nên màn hình không đổi gì.
  4. Luật Enter làm người học kẹt sau khi bỏ qua từ hoặc xem đáp án.

## Đã sửa trong cùng đợt (trước bản thiết kế này)

- **Căn chỉnh từ (mục 5.4) chuyển sang LCS.** Trong `alignWords`, phép thay thế giờ tốn 2, bằng xoá cộng chèn. Nhờ vậy cách căn chỉnh rẻ nhất cũng là cách giữ được nhiều từ khớp nhất.
  - Trước đây, gõ thừa vài từ trước một từ đúng, cộng với thiếu từ phía sau, khiến từ đúng bị chấm sai.
  - Đo trên 94 câu thật của video f2FlKi3GNvQ, với 27.900 lượt gõ mô phỏng: bản cũ chấm sai 8,2% số lượt, bản mới 0%.
- **`canAdvance` so sánh theo từ được chấm.** Câu đã chấm đúng mà người học chỉ thêm dấu cách, dấu câu hoặc đổi hoa thường, thì Enter vẫn sang câu ngay, không chấm lại.
- **Focus quay về ô gõ.** Click vào bất kỳ đâu trong tab Chép chính tả thì focus về ô gõ, trừ hai trường hợp:
  - click vào ô nhập liệu (`input`, `textarea`, `select`, `[contenteditable]`);
  - có chữ đang được bôi đen.

  Không có quy tắc này, phím gõ sẽ rơi vào phím tắt của YouTube (ví dụ `c` bật phụ đề).

  Lưu ý: khi vùng chọn nằm trong shadow root, Chrome báo `document.getSelection().isCollapsed === true`. Vì vậy phải kiểm tra bằng `toString()`.

## Thay đổi mới

### 1. Phản hồi mỗi lần chấm

- Mỗi khi kết quả chấm được tạo mới, dòng kết quả nháy nền nhẹ khoảng 0,4 giây.
  - Kết quả mới được tạo khi Enter chấm, khi bỏ qua một từ và khi huỷ bỏ qua.
  - Kết quả y hệt lần trước vẫn nháy.
  - Khi `prefers-reduced-motion: reduce` thì không nháy.
- Khi đã chấm mà còn từ chưa đúng, hiện một dòng thông báo, dùng `aria-live="polite"` để trình đọc màn hình đọc lên:
  - **Chưa xem đáp án:** "Còn N từ chưa đúng · Bấm vào từ bị che để bỏ qua". Dòng này thay cho dòng gợi ý bỏ qua đang có.
  - **Đã xem đáp án:** chỉ hiện "Còn N từ chưa đúng" (quyết định của Claude), vì không còn từ nào bị che.
  - `N = totalCount − correctCount` của lần chấm gần nhất. Từ bỏ qua không tính.
- Tiếng Anh: "1 word still wrong" / "N words still wrong", kèm "Click a hidden word to skip it".

### 2. Từ đã bỏ qua

- **Gõ đúng thì hiện xanh.** Một từ đang bị bỏ qua mà người học gõ đúng, ở đúng chỗ, thì hiện xanh như từ đúng. Từ đó vẫn không bắt buộc và không tính vào `correctCount`/`totalCount`. Cách nhận ra từ đã được gõ:
  - Gom các từ bỏ qua liền nhau thành một cụm.
  - Lấy các từ trong phần gõ nằm giữa vị trí khớp của từ bắt buộc gần nhất phía trước cụm và từ bắt buộc gần nhất phía sau cụm. Chỉ lấy các từ chưa khớp với từ bắt buộc nào.
  - Căn chỉnh (LCS) cụm với các từ đó. Từ bỏ qua nào khớp thì hiện xanh.
- **Bấm lại để huỷ bỏ qua.** Khi câu chưa xong, từ đang bị bỏ qua là một nút, title "Bấm để chấm lại từ này".
  - Bấm vào thì bỏ từ đó khỏi `ignoredWordIdx`, chấm lại phần đã gõ lần trước (`checkedInput`) và lưu tiến độ.
  - Đây là action mới `unignoreWord`.
- **Giới hạn (quyết định của Claude).** Nếu việc bỏ qua làm câu đúng hết, câu tính là "đã xong" như hiện nay. Lúc đó các từ thành nút tra từ, nên không huỷ bỏ qua được nữa.

### 3. Enter sau "Xem đáp án"

- Sau khi xem đáp án, Enter sang câu tiếp theo trong hai trường hợp:
  - ô gõ trống;
  - chữ trong ô đã được chấm, và từ lúc đó các từ được chấm chưa thay đổi. Tức là bấm Enter lần hai, cùng cách so sánh với `canAdvance`.
- Lúc đó nút hiện "Câu sau →".
- Thay cho bước 6, mục 5.1 của spec gốc. Luật cũ chỉ cho sang câu khi ô trống hoặc đã gõ đúng hết.

## Các cách đã cân nhắc (cho mục 2)

1. **Chỉ tìm từ bỏ qua trong phần gõ thừa nằm giữa hai từ bắt buộc đứng cạnh (đã chọn).** Cách này không bao giờ lấy mất điểm của từ bắt buộc, và không đụng vào bộ căn chỉnh vừa sửa.
2. **Chấm thêm một lượt với cả câu, không bỏ qua từ nào, rồi lấy trạng thái của từ bỏ qua: loại.** Đơn giản hơn, nhưng câu có từ lặp (ví dụ "the … the") thì gõ một lần có thể làm cả hai cùng xanh.
3. **Viết lại `alignWords` với trọng số (từ bắt buộc nặng hơn từ bỏ qua): loại.** Nặng hơn, và phải đổi bộ căn chỉnh vừa được kiểm chứng.

## Mục tiêu, không làm và điều cần tránh

- **Mục tiêu:** mỗi lần Enter, người học thấy rõ máy đã chấm và còn bao nhiêu từ. Thao tác nhầm có cách quay lại. Người học không bị kẹt ở một câu.
- **Không làm:**
  - Không đổi cách tính điểm: từ bỏ qua vẫn không tính, và lần chấm đầu tiên vẫn ghi như cũ.
  - Không đổi luật hiện từ sai đầu tiên.
  - Không thêm âm thanh.
- **Cần tránh:**
  - Hiệu ứng gây rối mắt.
  - Tự sang câu khi người học chưa bấm Enter.
  - Từ bắt buộc mất điểm vì một từ bỏ qua.

## Để người làm quyết

- Màu và thời gian của hiệu ứng nháy, tên class.
- Cách kích hoạt lại hiệu ứng, ví dụ theo việc đối tượng `lastCheck` đổi.
- Từ ngữ chính xác của bản tiếng Anh.
