# Thiết kế: Khung luyện hai tab (Dictation / Full transcript)

**Ngày:** 2026-12-05
**Trạng thái:** chờ duyệt
**Sửa đổi cho:** [2026-12-05-youtube-dictation-extension-design.md](2026-12-05-youtube-dictation-extension-design.md), gồm điều tuyệt đối tránh thứ nhất, mục 5.5, 5.6 và 5.7. Phần nào không nhắc đến ở đây thì giữ như bản thiết kế gốc.
**Mockup đã duyệt:** `.superpowers/brainstorm/87212-1796441183/content/panel-tabs.html`

## Mục đích

Người dùng muốn khung luyện trình bày và hoạt động giống trang luyện chép họ đưa làm mẫu:

- hai tab "Dictation" và "Full transcript";
- chuyển câu bằng "← n / N →";
- một thanh phát riêng cho câu đang luyện.

Tab Full transcript phải **hiện hết lời thoại**, vì mục đích là xem được bản đầy đủ.

## Thay đổi so với bản thiết kế gốc

- **Điều tuyệt đối tránh thứ nhất, viết lại:** "Không lộ đáp án ngoài ý người học. Phụ đề YouTube luôn bị ẩn khi đang luyện. Tab Dictation không hiện chữ của câu chưa xong. Tab Full transcript là chỗ người học chủ động mở để xem toàn bộ lời thoại." Câu cũ "danh sách câu chỉ hiện chữ của những câu đã xong" bị bỏ, vì danh sách câu không còn nữa.
- **Mục 5.5:** bố cục bên trong khung thay đổi như phần dưới. Vị trí khung (cột phải hoặc dưới video), nút ⇄ và việc tự chuyển ở chế độ rạp hát giữ nguyên.
- **Mục 5.6:** thêm thanh phát câu (tạm dừng, tua trong câu). Các quy tắc cũ giữ nguyên: dừng ở cuối câu cộng 200 ms, bắt đầu sớm 100 ms, chờ hết quảng cáo, không giành quyền điều khiển khi người học tự dùng nút của YouTube.
- **Mục 5.4:** sau mỗi lần kiểm tra, từ sai đầu tiên tự hiện đầy đủ (mục "Hiện từ sai đầu tiên" bên dưới). Nút Gợi ý hiện thêm một chữ cái của từ đầu tiên còn bị che. Nút "Bỏ qua" bị bỏ.
- **Mục 5.7:** `Alt + .` giờ chỉ chuyển sang câu sau, giống nút →, và không đánh dấu câu là "bỏ qua".

## Các cách đã cân nhắc

1. **Sửa khung hiện có và mở rộng bộ phát câu (đã chọn).** Âm thanh vẫn là video YouTube. Thanh phát chỉ điều khiển video trong khoảng của câu.
2. **Dùng thẻ `<audio>` như trang mẫu: loại.** Extension không có file âm thanh riêng. Muốn có thì phải tải luồng video của YouTube về, vừa nặng vừa trái điều khoản.
3. **Thêm thanh phát cả bài trong tab Full transcript: loại.** Trình phát YouTube ngay phía trên đã làm việc đó.

## Giao diện

**Hàng tab** ở trên cùng khung: [Dictation] [Full transcript], góc phải có nút ⇄ và Thoát. Các thông báo (đang tải, lỗi, lưu thất bại…) nằm ngay dưới hàng tab, ở cả hai tab.

**Tab Dictation**, từ trên xuống:

1. Hàng chuyển câu: `←  n / N  →`, cùng nhãn loại phụ đề ở bên phải. Nút ← mờ ở câu đầu, nút → mờ ở câu cuối.
2. Hàng phát:
   - Thanh phát gồm nút ▶/⏸, thời gian tính trong câu (`0:01 / 0:03`) và thanh tua.
   - Bên cạnh là ô chọn tốc độ `1x ▾`, gồm 0.5×, 0.75× và 1×.
3. Ô gõ, rồi dòng kết quả, chấm điểm và che `***` như cũ.
4. Các nút Kiểm tra (hoặc "Câu sau →" khi đã đúng hết), Gợi ý, Đáp án.
5. Các link "Ghép với câu sau" và "Tách câu" (sau khi xem đáp án).
6. Thanh tiến độ ("2 / 14 câu · chính xác 88%"), rồi dòng nhắc phím tắt.
7. Câu hỏi "Tiếp tục từ câu N?" hiện ở chỗ phần thân của tab này, như cũ.

**Tab Full transcript:**

- Mọi câu theo cách chia hiện tại (đã tính các lần ghép và tách), mỗi câu một dòng, chữ thường không đánh dấu.
- Câu đang luyện được tô nền xanh nhạt.
- Bấm một dòng: chuyển về tab Dictation ở câu đó và phát câu đó, giống việc bấm vào danh sách câu trước đây.
- Khi mở tab, chỉ cuộn khung lời thoại tới câu đang luyện. Không cuộn cả trang.

**Bỏ đi:**

- danh sách câu;
- nút "Bỏ qua →";
- nút "▶ Nghe lại", ba nút tốc độ và nút ⏮;
- dòng chữ "Câu x / N".

Ở bố cục dưới video, thanh tiến độ không còn dùng để mở danh sách câu.

## Hiện từ sai đầu tiên

Người dùng yêu cầu: gõ rồi bấm Enter thì từ gần nhất (từ sai hoặc thiếu đầu tiên) phải hiện ra. Lý do là người học có thể đang vấp, hoặc chưa nghe ra chỗ đó.

- Mỗi lần kiểm tra mà còn từ sai, **từ sai đầu tiên hiện đầy đủ**, màu đỏ. Các từ sai sau nó vẫn là `***`.
- Người học gõ lại từ đó rồi Enter, thì từ sai tiếp theo hiện ra. Cứ thế cho đến hết câu.
- Nếu bấm Enter lại mà không sửa gì, từ sai đầu tiên vẫn là từ đó, nên không có thêm từ nào hiện ra. *(Sửa đổi 2026-12-07: mỗi lần chấm, dòng kết quả nháy nhẹ và hiện "Còn N từ chưa đúng". Xem [2026-12-07-enter-check-feedback-design.md](2026-12-07-enter-check-feedback-design.md).)*
- Từ đã hiện vẫn bấm được để "Bỏ qua từ này". *(Sửa đổi 2026-12-07: khi câu chưa xong, bấm lại vào từ đang bỏ qua để huỷ. Từ bỏ qua mà người học gõ đúng thì hiện xanh, nhưng không tính điểm.)*
- **Độ chính xác không đổi cách tính:** lần kiểm tra đầu tiên được ghi theo phần người học gõ, trước khi có từ nào hiện ra.
- **Trạng thái:** gõ đúng hết thì câu tính là "đã xong", dù có những từ đã được hiện trong quá trình làm. Chỉ nút "Đáp án" mới đánh dấu "đã xem đáp án".

Ví dụ, câu gốc là "If you answered yes to these questions,". Người học gõ `if you answer yes to these question` rồi Enter:

```text
If you answered yes to these *********,
       ^^^^^^^^ hiện đỏ: từ sai đầu tiên
```

Sửa thành `answered` rồi Enter:

```text
If you answered yes to these questions,
                             ^^^^^^^^^ hiện đỏ
```

## Hành vi

- **Thanh phát:**
  - ▶ phát câu. Nếu đang dừng giữa câu thì phát tiếp từ chỗ đó, nếu đã hết câu thì phát lại từ đầu. ⏸ dừng giữa câu.
  - Kéo hoặc bấm thanh tua để tua trong phạm vi câu. Sau khi tua, nếu đang phát thì phát tiếp tới cuối câu rồi tự dừng.
  - Thời gian và thanh tua cập nhật theo từng khung hình trong lúc phát. Nếu video đang ở ngoài khoảng của câu (người học tự tua bằng nút YouTube), hai thứ này dừng ở đầu hoặc cuối câu.
- **`Ctrl`:** nghe lại câu từ đầu, như cũ.
- **← và →, `Alt + ,` và `Alt + .`:** chuyển câu và tự phát câu mới. Trạng thái của câu vừa rời đi không đổi.
- **Trạng thái "bỏ qua":** bị bỏ. Một câu chỉ có các trạng thái chưa làm, đã thử, đã xong hoặc đã xem đáp án. Extension chưa phát hành, nên không có dữ liệu cũ cần chuyển.
- **Tab đang mở:** không lưu. Mỗi lần mở khung luyện đều vào tab Dictation.

## Ngoài phạm vi

- Nút âm lượng và menu ⋮ của thanh phát: dùng âm lượng của YouTube.
- Tốc độ khác ngoài 0.5×, 0.75× và 1×.
- Đánh dấu trạng thái (✓…) trong tab Full transcript.
- Tải âm thanh về máy.

## Quyết định của Claude (cần người dùng xem lại)

- Nhãn tab qua i18n. Tiếng Anh: "Dictation" / "Full transcript". Tiếng Việt: "Luyện chép" / "Toàn bộ lời thoại".
- Tốc độ dùng ô chọn có sẵn của trình duyệt (`<select>`), không tự vẽ menu.
- Tab Full transcript vẽ mọi dòng cùng lúc, không chia cửa sổ như danh sách câu cũ. Dòng chỉ có chữ, và tab chỉ được vẽ khi đang mở. Video 3 giờ (khoảng 3000 câu) phải mở tab không thấy giật.
- Bấm vào câu trong tab Full transcript thì phát câu đó ngay, giống danh sách câu cũ.

## Để lại cho người xây dựng

- Cách bộ phát câu báo vị trí cho thanh phát (theo dõi khung hình khi đang phát), miễn là thời điểm dừng cuối câu vẫn chính xác khoảng 50 ms như mục 5.6.
- Cấu trúc component và CSS, theo phong cách YouTube sáng/tối như mục 5.5.
- Cập nhật checklist thủ công trong README cho giao diện mới.
