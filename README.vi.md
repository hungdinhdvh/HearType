<div align="center">

<img src="./docs/assets/banner.png" alt="HearType — Luyện nghe chép chính tả tiếng Anh từng câu trên YouTube" width="100%" />

<br />

[English](./README.md) · **Tiếng Việt**

[![Bản phát hành mới nhất](https://img.shields.io/github/v/release/hungdinhdvh/HearType?label=T%E1%BA%A3i%20b%E1%BA%A3n%20c%C3%A0i%20ZIP&color=065FD4)](https://github.com/hungdinhdvh/HearType/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/hungdinhdvh/HearType/ci.yml?branch=main&label=Tests)](https://github.com/hungdinhdvh/HearType/actions/workflows/ci.yml)
[![Giấy phép: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-3EA6FF)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)

</div>

---

**HearType** là tiện ích mở rộng (Chrome Extension) miễn phí, mã nguồn mở giúp bạn **luyện nghe – chép chính tả (dictation) tiếng Anh từng câu ngay trên YouTube**.

Chỉ cần bấm nút **✎ Luyện chép** bên dưới bất kỳ video nào có phụ đề tiếng Anh: HearType tự chia lời thoại thành từng câu vừa sức, phát lặp từng câu, chấm điểm từng từ bạn gõ, tích hợp từ điển Wiktionary kèm giọng đọc UK/US thật và lưu tiến độ học ngay trên máy bạn.

## ✨ Tính năng nổi bật

- **Tự ngắt từng câu thông minh** — Hoạt động mượt với cả **phụ đề do người làm** lẫn **phụ đề tự động của YouTube**. Tự động ngắt các mệnh đề quá dài hoặc hội thoại hai người thành từng câu gọn gàng; hỗ trợ **Ghép câu / Tách câu** linh hoạt qua menu `⋯`.
- **Chấm từng từ & giữ mạch nghe** — Từ gõ đúng hiện màu xanh; chỉ **từ sai đầu tiên** được mở màu đỏ trong khi các từ phía sau vẫn che `***` để bạn tiếp tục tự nghe mà không bị lộ cả câu. Có nút **Gợi ý 1 chữ** và bấm trực tiếp vào từ khó để bỏ qua.
- **Tra từ điển Wiktionary & nghe phát âm UK/US thật** — Sau khi gõ xong hoặc xem đáp án, bấm vào bất kỳ từ nào để xem ngay nghĩa tiếng Việt / tiếng Anh, phiên âm IPA, loại từ, thành ngữ, tự nhận diện từ gốc (*walked → walk*) và nghe **file ghi âm người thật UK / US** từ Wikimedia Commons (tự chuyển sang giọng đọc tự nhiên trên máy khi mất mạng).
- **Dịch câu trực tiếp trên thiết bị & nhận diện bộ gõ tiếng Việt** — Dịch nhanh cả câu bằng mô hình dịch tích hợp sẵn trên máy của Chrome; đồng thời tự phát hiện khi bạn quên tắt Telex/VNI để nhắc nhở và tránh bấm nhầm `Enter` lúc đang gõ dấu.
- **Hòa nhập tự nhiên với YouTube** — Chuyển đổi linh hoạt giữa bố cục **Cột phải** hoặc **Dưới video** (`⇄`), tương thích chế độ Rạp hát và giao diện Sáng/Tối. Tự nhớ tốc độ luyện riêng (`0.25×`–`2×`) và trả lại tốc độ gốc + trạng thái nút CC của YouTube khi bạn dừng luyện.
- **100% riêng tư & chạy local** — Không cần đăng ký tài khoản, không thu thập dữ liệu, không gửi phụ đề lên máy chủ bên ngoài. Chỉ xin đúng 1 quyền `storage` trên trình duyệt.

---

## 🚀 Cài đặt dùng ngay (Không cần biết lập trình — 30 giây)

Bạn **không cần** cài Node.js hay gõ lệnh để sử dụng HearType:

1. Truy cập mục **[Releases](https://github.com/hungdinhdvh/HearType/releases/latest)** và tải file **`heartype-x.y.z-chrome.zip`** ở phần **Assets** *(lưu ý chọn file `-chrome.zip`, không chọn Source code)*.
2. **Giải nén** file `.zip` vừa tải ra một thư mục cố định trên máy tính *(giữ nguyên thư mục này trong suốt quá trình sử dụng)*.
3. Mở trình duyệt Chrome (hoặc Brave / Edge / Arc), gõ `chrome://extensions` vào thanh địa chỉ và bật công tắc **Developer mode** (*Chế độ dành cho nhà phát triển*) ở góc phải trên cùng.
4. Bấm nút **Load unpacked** (*Tải tiện ích đã giải nén*) ở góc trái trên và chọn thư mục vừa giải nén (thư mục có chứa file `manifest.json`).
5. Mở một video YouTube có phụ đề tiếng Anh — nút **✎ Luyện chép** sẽ xuất hiện ngay đầu hàng nút dưới video (cạnh nút Thích 👍)!

> 💡 **Mẹo:** Ghim biểu tượng **HearType** lên thanh công cụ Chrome để xem lại danh sách các video đang học dở, % hoàn thành, tỉ lệ đúng ngay lần đầu, mở tiếp bài học chỉ với 1 cú nhấp hoặc đổi ngôn ngữ giao diện (**Tự động / Tiếng Việt / English**).

---

## ⌨️ Bảng phím tắt khi luyện

Toàn bộ phím tắt được thiết kế để tay không cần rời bàn phím — không làm kích hoạt nhầm phím tắt của trình phát YouTube (`k`, `j`, `l`, `f`, `m`, phím cách) và tự tắt khi bạn gõ trong ô tìm kiếm hoặc bình luận của YouTube.

| Thao tác | Windows / Linux | macOS |
| :--- | :--- | :--- |
| **Kiểm tra câu gõ** / **Sang câu tiếp theo** (khi đã đúng hết) | `Enter` | `Enter` |
| **Nghe lại câu hiện tại** từ đầu | `Ctrl` *(nhấn rồi thả)* hoặc `Alt + R` | `⌃` *(nhấn rồi thả)* hoặc `⌥ + R` |
| **Phát / Tạm dừng** câu hiện tại | `Alt + K` | `⌥ + K` |
| **Tua lùi / Tua tới 2 giây** trong phạm vi câu | `Alt + J` / `Alt + L` | `⌥ + J` / `⌥ + L` |
| **Câu trước / Câu sau** | `Alt + ,` / `Alt + .` | `⌥ + ,` / `⌥ + .` |
| **Gợi ý thêm 1 chữ cái** | `Alt + H` | `⌥ + H` |
| **Xem đáp án** | `Alt + S` | `⌥ + S` |
| **Giảm / Tăng tốc độ phát** | `Alt + [` / `Alt + ]` | `⌥ + [` / `⌥ + ]` |

---

## 🔒 Quyền riêng tư

- **Chỉ 1 quyền duy nhất (`storage`):** Lưu tiến độ từng video, thống kê độ chính xác, bố cục/tốc độ ưa thích và bộ nhớ đệm từ điển ngay trong trình duyệt của bạn.
- **Không gửi lời thoại ra ngoài:** Phụ đề video được xử lý trực tiếp trên trang và dịch bằng bộ dịch tích hợp trên máy của Chrome.
- **Chỉ tra từ khi bạn bấm:** Kết nối mạng chỉ phát sinh tới `vi.wiktionary.org` / `en.wiktionary.org` khi bạn bấm tra một từ cụ thể (và `upload.wikimedia.org` khi bấm loa 🔊).

---

## 🛠️ Tự build từ mã nguồn (Dành cho lập trình viên)

Yêu cầu **Node.js 20+** và **npm**.

```bash
# 1. Tải mã nguồn
git clone https://github.com/hungdinhdvh/HearType.git
cd HearType

# 2. Cài đặt thư viện
npm install

# 3. Build bản chính thức ra thư mục .output/chrome-mv3
npm run build
```

| Lệnh | Tác dụng |
| :--- | :--- |
| `npm run dev` | Mở Chrome kèm extension ở chế độ phát triển, tự nạp lại khi sửa code |
| `npm run build` | Biên dịch bản Manifest V3 vào `.output/chrome-mv3` |
| `npm run zip` | Build và đóng gói file `.output/heartype-<version>-chrome.zip` |
| `npm test` | Chạy toàn bộ test tự động (Vitest) |
| `npm run typecheck` | Kiểm tra kiểu tĩnh TypeScript |

Xem thêm **[CONTRIBUTING.md](./CONTRIBUTING.md)** để biết quy trình cập nhật fixture phụ đề và checklist kiểm thử thủ công trước khi phát hành.

---

## ❓ Câu hỏi thường gặp (FAQ)

### Cách luyện nghe chép chính tả tiếng Anh trên YouTube miễn phí?
Bạn chỉ cần tải gói cài đặt **HearType** tại trang [Releases](https://github.com/hungdinhdvh/HearType/releases/latest), giải nén và nạp vào `chrome://extensions` (bật *Developer mode* → *Load unpacked*). Sau đó mở bất kỳ video YouTube nào có phụ đề tiếng Anh (TED, BBC, vlog, podcast, bài nghe IELTS/TOEIC) và bấm nút **✎ Luyện chép** dưới video để bắt đầu nghe – gõ từng câu ngay trên trang.

### Video YouTube chỉ có phụ đề tự động (auto-generated captions) thì có luyện nghe chép được không?
Hoàn toàn được. Khi video không có phụ đề do người làm, HearType tự phân tích khoảng nghỉ âm thanh và lượt lời hội thoại để ngắt phụ đề tự động thành từng câu hoàn chỉnh, vừa sức nghe – chép, đồng thời gắn nhãn *Phụ đề tự động* để bạn tiện lưu ý khi đối chiếu đáp án.

### Có tiện ích nào giống DailyDictation nhưng dùng được cho mọi video YouTube tự chọn không?
Đó chính là mục tiêu của **HearType**. Bạn vẫn có trọn vẹn trải nghiệm luyện chép chính tả quen thuộc (bấm `Ctrl` nghe lại câu, chấm đúng/sai từng từ, che `***` các từ chưa đoán ra, gợi ý từng chữ cái, tra từ kèm giọng đọc UK/US), nhưng không bị bó hẹp vào kho bài cố định — bạn tự do học trên bất kỳ kênh YouTube nào mình thích, miễn phí 100% và không quảng cáo.

### HearType có cài được trên Cốc Cốc, Microsoft Edge, Brave hay Arc không?
Có. HearType hoạt động trên mọi trình duyệt nhân Chromium (**Google Chrome, Microsoft Edge, Brave, Cốc Cốc, Arc, Opera**). Bạn chỉ cần mở trang quản lý tiện ích (`chrome://extensions` hoặc `edge://extensions`), bật chế độ nhà phát triển (*Developer mode*) và bấm **Load unpacked** để chọn thư mục đã giải nén.

### Đang bật Unikey / EVKey (Telex, VNI) khi gõ tiếng Anh trên HearType có bị lỗi không?
Không. HearType tự động phát hiện khi bạn đang gõ dấu tiếng Việt để hiện dòng nhắc tắt bộ gõ, đồng thời ngăn phím `Enter` chấm bài nhầm trong lúc bạn đang gõ dở chữ có dấu.

### Lịch sử xem YouTube và dữ liệu học của tôi có bị gửi đi đâu không?
Tuyệt đối không. HearType là phần mềm mã nguồn mở (MIT License), không có máy chủ thu thập dữ liệu, không cần đăng ký tài khoản và lưu toàn bộ tiến độ học ngay trên máy tính cá nhân của bạn.

---

## 📄 Giấy phép

Phát hành theo giấy phép **[MIT License](./LICENSE)**. Dữ liệu mục từ và âm thanh phát âm khi tra cứu thuộc về Wiktionary & Wikimedia Commons theo giấy phép Creative Commons tương ứng.
