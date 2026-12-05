# Thiết kế ngắn: Tra từ (nghe UK/US, IPA, nghĩa) và dịch câu

**Ngày:** 2026-12-05
**Trạng thái:** người dùng đã duyệt hướng làm ("ok")
**Sửa đổi cho:** [2026-12-05-ux-polish-design.md](2026-12-05-ux-polish-design.md) và các bản trước. Phần nào không nhắc đến ở đây thì giữ nguyên.
**Mẫu người dùng đưa:** trang luyện chép có ô "Pronunciation". Ở đó bấm một từ thì hiện popup gồm nút nghe UK/US, IPA UK/US và nghĩa tiếng Việt, kèm bản dịch tiếng Việt của cả câu.

## Mục đích

Chép xong một câu, người học muốn biết ngay từ trong câu đọc thế nào (giọng Anh-Anh, Anh-Mỹ), phiên âm ra sao, nghĩa là gì, và cả câu nghĩa là gì. Họ không phải mở từ điển hay trang dịch ở tab khác.

## Các cách đã cân nhắc

1. **Dùng đồ có sẵn trong Chrome, cộng dictionaryapi.dev (đã chọn).**
   - Dịch câu và dịch từ bằng Translator API có sẵn trong Chrome. API này dịch ngay trên máy và cần Chrome 138 trở lên.
   - Nghe bằng giọng đọc có sẵn (`speechSynthesis`, en-GB và en-US).
   - IPA và loại từ lấy từ dictionaryapi.dev.
   - Miễn phí, không cần key, không cần server. Chỉ từ được bấm mới gửi ra ngoài.
2. **Endpoint `translate.googleapis.com …client=gtx` mà người dùng đưa: loại.** Nghĩa của từ phong phú hơn (chia theo loại từ), nhưng đây là cổng không chính thức, trái điều khoản của Google và có thể bị chặn hay đổi bất cứ lúc nào. Như vậy không hợp với một extension định phát hành.
3. **Tự dựng server gọi API dịch chính thức (Google Cloud, DeepL): loại.** Tốn tiền và phải bảo trì, chưa đáng ở giai đoạn này.

## Điều đã kiểm tra trên Chrome của người dùng (Chrome 158)

- `Translator.availability({ sourceLanguage: 'en', targetLanguage: 'vi' })` trả về `downloadable`. Nghĩa là có hỗ trợ, gói ngôn ngữ chỉ tải về ở lần dùng đầu, và lần đó cần một cú bấm của người dùng.
- Có giọng en-GB (ví dụ "Daniel") và en-US. Trên macOS còn nhiều giọng "vui" (Bubbles, Bells, Zarvox…) phải bỏ qua.
- dictionaryapi.dev:
  - Trả JSON kèm `Access-Control-Allow-Origin: *`, nên content script gọi thẳng được, không cần thêm quyền trong manifest.
  - Mọi file mp3 trong kết quả đều lỗi 403 hoặc 404 (đã thử 6 file), nên không dùng phần âm thanh.
  - IPA không ghi rõ UK/US. Chỉ đoán được vùng khi cùng mục có file âm thanh đuôi `-uk` hoặc `-us`.
  - Một số từ không có ("your"). Một số dạng chia có ("answered", "tasks"), một số không.

## Thiết kế

### Khi nào hiện

Chỉ khi câu đang luyện **đã xong hoặc đã xem đáp án**, tức là lúc dòng kết quả hiện cả câu. Trước đó không có gì thay đổi, để không lộ đáp án.

### Từ bấm được

- Mọi từ có chữ cái trong dòng kết quả có gạch chân chấm và bấm được.
- Bấm một từ thì mở popup ngay dưới từ đó, nằm trong khung luyện.
- Đóng popup bằng Esc, bằng cách bấm ra ngoài, hoặc bấm từ khác (mở popup của từ đó).
- Đang ở chế độ "Tách câu" thì bấm vào khoảng giữa các từ vẫn là tách câu, còn bấm vào từ thì tra từ.

### Popup

```text
┌──────────────────────────────┐
│ hard  danh từ, tính từ, trạng từ │
│ [🔊 UK]  [🔊 US]             │
│ IPA  /hɑːd/ · US /hɑɹd/      │
│ Nghĩa: cứng                  │
└──────────────────────────────┘
```

- **Tiêu đề:** từ đúng như trong câu, đã bỏ dấu câu ở hai đầu (giữ chữ hoa, nên tên riêng vẫn viết hoa). Từ điển được tra bằng dạng viết thường, riêng "I" giữ nguyên. Bên cạnh là các loại từ theo thứ tự trong từ điển (tối đa 3), dịch theo ngôn ngữ giao diện. Không chỉ lấy loại từ đầu tiên: với "hard", nghĩa đầu tiên trong từ điển là danh từ ("bãi để kéo thuyền lên"), dễ gây hiểu lầm.
- **🔊 UK / 🔊 US:**
  - Đọc từ bằng `speechSynthesis`, giọng en-GB hoặc en-US.
  - Chọn giọng theo thứ tự: giọng Google, rồi các giọng tự nhiên đã biết (Daniel, Samantha, Alex, Microsoft …), rồi giọng bất kỳ của vùng đó không nằm trong danh sách giọng "vui".
  - Vùng nào không có giọng thì nút đó mờ đi.
  - Bấm lần nữa thì đọc lại từ đầu.
- **IPA:**
  - Phiên âm có nhãn UK hay US khi từ điển cho biết.
  - Phiên âm không có nhãn thì hiện không kèm nhãn, tối đa 2 cái.
  - Không có phiên âm thì không hiện dòng này.
- **Nghĩa:**
  - Giao diện tiếng Việt: nghĩa tiếng Việt của từ, do Translator dịch riêng từ đó.
  - Giao diện tiếng Anh: định nghĩa tiếng Anh đầu tiên của mỗi loại từ (tối đa 3) từ dictionaryapi.dev, không dịch.
- **Tra dạng gốc:** từ không có trong từ điển thì lần lượt thử dạng gốc: bỏ `'s`; `-ies`→`-y`; `-es`; `-s`; `-ied`→`-y`; `-ed` và `-d`; `-ing` và `-ing`→`-e`. Tối đa 3 lần gọi cho một từ. Không tìm được thì vẫn hiện nút nghe và nghĩa, kèm dòng "Không có trong từ điển".
- **Trạng thái:**
  - Đang tra thì hiện "Đang tra…".
  - Lỗi mạng thì hiện "Không tra được, kiểm tra kết nối mạng". Nút nghe vẫn dùng được.
  - Lần đầu cần tải gói tiếng Việt thì phần nghĩa hiện "Đang tải gói tiếng Việt…".

### Dịch câu (chỉ khi giao diện là tiếng Việt)

- Dưới dòng kết quả có dòng dịch, kèm chú thích nhỏ "Dịch bằng Chrome (trên máy)".
- Gói tiếng Việt chưa có trên máy: hiện nút phụ "Dịch câu". Bấm nút thì tải gói (cần cú bấm) rồi dịch.
- Gói đã có: câu vừa xong là tự dịch.
- Bản dịch của mỗi câu được giữ trong bộ nhớ của trang. Quay lại câu cũ thì không dịch lại.
- Chrome không có Translator API: không hiện gì về dịch, cả trong popup lẫn dưới câu.

### Bộ nhớ đệm

- Kết quả tra từ (đã rút gọn: loại từ, IPA, định nghĩa đầu tiên của mỗi loại từ) lưu trong `storage.local` dưới một khoá `dictionary:v1`, tối đa 500 từ, bỏ từ dùng lâu nhất trước. Ước tính dưới 150 KB.
- Từ không tìm thấy cũng được lưu (đánh dấu "không có"), để không hỏi lại.
- Lỗi mạng thì không lưu.
- Nghĩa tiếng Việt của từ không lưu, vì dịch trên máy đủ nhanh.

### Quyền riêng tư và manifest

- Không thêm quyền nào vào manifest.
- Chỉ từ được bấm, ở dạng đã bỏ dấu câu, mới được gửi tới dictionaryapi.dev. Câu và bản dịch không rời khỏi máy.
- Mô tả trên store (khi phát hành) phải ghi điều này.

### Ghi nguồn (bổ sung sau khi người dùng hỏi về dictionaryapi.dev)

- Dữ liệu của dictionaryapi.dev lấy từ Wiktionary, giấy phép CC BY-SA 3.0 (ghi trong trường `license` và `sourceUrls` của mỗi kết quả), nên phải ghi nguồn.
- Khi tra được từ, cuối popup có dòng "Nguồn: Wiktionary · CC BY-SA 3.0". "Wiktionary" dẫn tới trang của từ mà từ điển trả về (ví dụ dạng gốc), "CC BY-SA 3.0" dẫn tới giấy phép; cả hai mở tab mới.
- Không tra được hoặc từ không có trong từ điển thì không có dòng này.
- Mô tả trên store cũng ghi nguồn Wiktionary và giấy phép.

## Ngoài phạm vi

- Ghi chú ("+ note"), sửa bản dịch, micro (luyện nói), nút Settings của trang mẫu.
- Tra từ trong tab "Toàn bộ lời thoại".
- Phát file âm thanh thật của từ điển, vì link đang hỏng. Sau này có thể lấy file gốc từ Wikimedia Commons.
- Nhiều nghĩa theo loại từ, vì Translator chỉ trả một bản dịch.

## Quyết định của Claude (cần người dùng xem lại)

- Nghĩa và dịch câu theo ngôn ngữ giao diện: tiếng Việt thì dịch sang tiếng Việt; tiếng Anh thì hiện định nghĩa tiếng Anh và không dịch câu.
- Lần đầu dịch câu cần bấm "Dịch câu", vì Chrome chỉ cho tải gói ngôn ngữ sau một cú bấm.
- Không dùng file âm thanh của từ điển; nghe hoàn toàn bằng giọng có sẵn trên máy.
- Bộ nhớ đệm tối đa 500 từ.

## Để lại cho người xây dựng

- Cấu trúc module (tra từ, dịch, đọc), cách đặt popup (trong vùng khung, không tràn ra ngoài), CSS theo 3 kiểu nút và 2 cỡ chữ đã có.
- Cập nhật checklist thủ công trong README.
