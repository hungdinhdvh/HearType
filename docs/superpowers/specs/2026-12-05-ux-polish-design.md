# Thiết kế ngắn: Sửa lỗi nhỏ, đồng bộ giao diện, thêm tiện ích (nhóm B, C, D)

**Ngày:** 2026-12-05
**Trạng thái:** người dùng đã duyệt danh sách ("phần A ko cần quan tâm, thực hiện các phần còn lại")
**Dựa trên:** đợt thử toàn bộ chức năng trên Chrome thật với video G9aUtNVVhek
**Sửa đổi cho:** [2026-12-05-panel-tabs-design.md](2026-12-05-panel-tabs-design.md). Mục "Hiện từ sai đầu tiên" của bản đó được làm trong đợt này. Mục "Ngoài phạm vi: đánh dấu ✓ trong tab Full transcript" được đưa vào.

## Mục đích

Người dùng thấy trải nghiệm và sự đồng bộ "chưa được tốt lắm". Đợt thử tìm ra 15 vấn đề. Nhóm A (bố cục dưới video, chữ in trên hình, quảng cáo) người dùng để lại có chủ đích. Đợt này làm nhóm B, C và D.

## Các cách đã cân nhắc

1. **Sửa trực tiếp trên khung hiện có (đã chọn).** Mọi vấn đề đều nằm trong component, CSS, chuỗi i18n, bộ chia câu và bộ điều khiển. Không cần đổi kiến trúc.
2. **Viết lại khung theo một bộ component mới: loại.** Tốn công hơn nhiều mà không giải quyết thêm vấn đề nào trong danh sách.

## Thay đổi

### B. Lỗi nhỏ

- **B4. Gõ chữ sau khi kéo thanh tua.** Thả chuột ở thanh tua thì con trỏ về lại ô gõ. Dùng bàn phím (Tab tới thanh tua rồi bấm mũi tên) thì con trỏ vẫn ở thanh tua, để người dùng bàn phím tua tiếp được.
- **B5. Tốc độ còn lại sau khi thoát.** Lúc bắt đầu luyện, extension nhớ tốc độ video đang chạy, rồi mới đặt tốc độ luyện. Khi dừng luyện thì trả lại tốc độ đó. Nếu lúc bắt đầu đang có quảng cáo thì không đọc được tốc độ thật, khi đó trả về 1×.
- **B6. Hỏi "Tiếp tục từ câu 1?" vô ích.** Chỉ hỏi khi vị trí đã lưu là câu 2 trở đi. Ở câu 1 thì vào luyện luôn, tiến độ đã lưu vẫn giữ.

### C. Đồng bộ giao diện

- **C7. Ba kiểu nút.**
  - Nút chính: Kiểm tra / Câu sau →, Tiếp tục.
  - Nút phụ: Gợi ý, Xem đáp án, nút tốc độ `1x ▾`, Học lại từ đầu.
  - Nút biểu tượng (tròn, không nền, nền xám khi rê chuột): ← →, ▶/⏸, ⇄, ✕ và ⋯.
  - Hai link "Ghép với câu sau" / "Tách câu" chuyển vào menu ⋯ ở cuối hàng nút. Menu chỉ có những mục dùng được lúc đó: Ghép khi chưa phải câu cuối, Tách khi đã hiện đáp án. Nếu không có mục nào thì ẩn nút ⋯.
  - Menu tốc độ và menu ⋯ dùng chung một component và một kiểu.
  - Tab, ô nhập số câu, từ bấm được trong dòng kết quả và dòng trong tab lời thoại giữ kiểu riêng, vì chúng không phải nút.
- **C8. Hai cỡ chữ.** 14px cho mọi chữ giao diện, kể cả dòng phím tắt, thống kê, nhãn và thời gian. 16px cho chữ người học gõ và dòng kết quả. Ký hiệu trên nút biểu tượng không tính là chữ. Nhãn phụ đề tự động rút còn "Phụ đề tự động ⓘ"; câu "Đáp án có thể sai vài từ" chuyển vào chú thích khi rê chuột.
- **C9. Tên gọi.**
  - Nút ✕ trong khung có tên "Dừng luyện", giống nút dưới video. Bỏ chữ "Thoát".
  - Tab tiếng Việt đổi thành "Chép chính tả", khác nút mở khung "Luyện chép". Tiếng Anh giữ "Dictation" / "Full transcript" như trang mẫu.
  - Thống kê: "Xong 1/110 · Đúng lần đầu 16%" (tiếng Anh: "Done 1/110 · 16% right first time"). Thanh tiến độ đã thể hiện phần trăm, nên bỏ con số % thứ hai.
- **C10. Đáp án đã xem.**
  - Khi đã xem đáp án, từ người học gõ đúng vẫn màu xanh. Các từ còn lại hiện màu chữ thường, gạch chân chấm, để không giống "đã đúng".
  - Gợi ý và Xem đáp án bị mờ (không bấm được) khi đã xem đáp án hoặc khi đã đúng hết.
- **C11. Nút "✎ Luyện chép".** Đặt ở đầu hàng nút của YouTube (trước nút Thích), không còn sau nút ⋯. Căn giữa theo chiều dọc với các nút 36px của YouTube.
- **C12. Menu tốc độ.** Các mục chỉ ghi `0.25x`, `0.5x`… Nút mở menu vẫn có tên "Tốc độ" cho trình đọc màn hình.

### D. Thêm

- **D13. Dấu ✓ trong tab lời thoại.** Câu đã xong có ✓ xanh, câu đã xem đáp án có ✓ xám. Dấu vẽ bằng CSS, nên chữ của dòng không đổi.
- **D14. Chia câu dài ở dấu phẩy.**
  - Câu dài hơn 12 từ hoặc 6 giây được chia ở dấu `,` `;` `:` gần giữa câu nhất. Mỗi phần phải có ít nhất 3 từ. Phần nào vẫn dài thì chia tiếp.
  - Câu không có dấu phẩy thì giữ nguyên. Giới hạn cứng cũ (25 từ, 12 giây, cắt ở bất cứ đâu) giữ nguyên.
  - Chỉ ảnh hưởng phụ đề có dấu câu. Phụ đề tự động thường không có dấu phẩy.
  - Video đã luyện dở: phần đầu của câu bị chia giữ id cũ nên giữ trạng thái; phần sau là câu mới, chưa làm. Extension chưa phát hành nên chấp nhận.
- **D15. Hiện từ sai đầu tiên** sau mỗi lần kiểm tra, đúng như mục "Hiện từ sai đầu tiên" của bản thiết kế hai tab. Từ đã hiện đủ chữ thì hiện cả dấu câu đi kèm (`questions,`).

## Ngoài phạm vi

- Nhóm A: bố cục dưới video, che chữ in trên hình, kiểm tra quảng cáo.
- Đổi tên sản phẩm.

## Quyết định của Claude (cần người dùng xem lại)

- Hai cỡ chữ là 14px và 16px; chữ nhỏ 12px không còn dùng.
- Tab tiếng Việt "Chép chính tả".
- Ngưỡng chia ở dấu phẩy: 12 từ hoặc 6 giây, mỗi phần ít nhất 3 từ.
- Nút ✕ thay chữ "Thoát", có tên "Dừng luyện" khi rê chuột và cho trình đọc màn hình.
- Không đọc được tốc độ gốc lúc có quảng cáo thì trả về 1×.
- Chỉ trả con trỏ về ô gõ sau khi tua bằng chuột.
