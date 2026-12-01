# Đề Xuất Cập Nhật Báo Cáo `DATN_BanHoanChinh.docx` Theo Codebase Hiện Tại

> Tài liệu này đối chiếu nội dung hiện có trong [DATN_BanHoanChinh.docx](file:///d:/DATN/DATN_BanHoanChinh.docx) với trạng thái mới nhất của mã nguồn (`BE`, `FE`, `Mobile`), [kientruchethong.md](file:///d:/DATN/kientruchethong.md) và [tiendo.md](file:///d:/DATN/tiendo.md). Không chỉnh sửa trực tiếp vào file `.docx`.

---

## 1. Tóm Tắt Các Điểm Lệch / Chưa Cập Nhật Chính

1. **Số bảng SQLite Enterprise đã tăng từ `8` lên `10` bảng:** Có thêm `log_du_phong` (dự phòng khi OpenSearch/Collector offline) và `thiet_bi_thong_bao` (lưu FCM Push Token theo từng user), cùng các cột mới (`nguoi_dung.avatar_url`, `su_co.nguoi_phu_trach`, `tin_nhan_noi_bo.nguoi_nhan`).
2. **Bổ sung module Quản lý Tài khoản (IAM CRUD), Cloudinary Avatar & Phân công Sự cố:** Trong `.docx` hiện chưa có phần CRUD User, Upload Avatar Cloudinary trên Web/Mobile và tính năng giao việc `nguoi_phu_trach` khi điều phối sự cố.
3. **Thay đổi cơ chế Đăng nhập (`UC01` & `Bảng 2.1`):** File `.docx` vẫn ghi *"chuyển nhanh khi demo (Quick Login)"*, trong khi hệ thống thực tế đã **gỡ bỏ hoàn toàn nút Quick Login** ở cả Web và Mobile để đảm bảo an toàn xác thực.
4. **Nâng cấp Cảnh báo & Thông báo đẩy:** Đã tích hợp thêm **Firebase Cloud Messaging (FCM HTTP v1) + Expo Notifications** cho Mobile (chống chồng thông báo giữa các tài khoản) và thiết kế lại template **Email HTML tối giản chống XSS**.
5. **Nâng cấp SRE Messenger thành Chat 1-1 & Kênh Chung:** File `.docx` mới mô tả phòng chat chung; thực tế đã tách thành Tab riêng có Badge chưa đọc, hỗ trợ nhắn riêng 1-1 theo phòng Socket `user:<username>` và đồng bộ 2 cột danh bạ ↔ hội thoại trên Web & Mobile.
6. **Tái cấu trúc UI/UX Web Dashboard & Mobile App:** Web chuyển sang **Sidebar 2 cấp** (nhóm `Báo cáo` chứa `Quản lý tài khoản` với Infinite Scroll & Filter Modal, `Quản lý Cron Job` kèm bảng **Kiểm toán thao tác Audit Trail**), Breadcrumb Header, xuất **CSV & Excel (`.xlsx`)**, Modal log/cron dạng thẻ văn bản đồng bộ Light/Dark Mode; Mobile App chuyển sang chuẩn tối giản **5 Tabs phẳng + Stack Navigation**.
7. **Model AI Gemini & Xử lý ảnh 50MB:** File `.docx` đang ghi model cũ **`gemini-2.0-flash`** (đã khai tử); mã nguồn hiện dùng chuỗi **`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite`** kèm `body parser 50MB` và lưu lịch sử chat `localStorage`.
8. **Tối ưu OpenSearch (`> 10,000` log) & Biểu đồ `24h / 7d`:** Bổ sung `track_total_hits: true` + `resolveExactTotal()` (`value_count` / `_count`) gỡ trần 10,000 của OpenSearch, fallback Drain Mining từ dữ liệu thô, và bước nhảy thời gian thích ứng (`2m`/`10m`/`30m`/`4h`/`1d`) chống bó cục biểu đồ trên Web và Mobile.
9. **Kiểm thử tự động 15 test cases (`BE/tests/api_security.test.js`):** Cần bổ sung vào phần kiểm thử ngoài bảng kịch bản thủ công, kèm kiểm tra lại sự chênh lệch số liệu giữa `Bảng 3.7` trong `.docx` và file `BE/benchmark/evaluation_summary.json`.

---

## 2. Chi Tiết Các Mục Cần Sửa & Bổ Sung Trong `DATN_BanHoanChinh.docx`

### A. Phần Mở Đầu, Từ Viết Tắt & Chương 1

| Vị trí trong `.docx` | Nội dung hiện tại | Cần cập nhật / bổ sung |
|---|---|---|
| **MỞ ĐẦU** (đoạn 2) | Chỉ nhắc tới cảnh báo qua Discord và Gmail, chưa nhắc FCM Mobile Push, quản lý IAM/Audit, Export Excel. | Bổ sung cụm **"thông báo đẩy thời gian thực trên di động (Firebase FCM)"**, **"quản lý tài khoản phân quyền RBAC và kiểm toán thao tác hệ thống"**. |
| **KÍ HIỆU CÁC CỤM TỪ VIẾT TẮT** (`Bảng 0`) | Thiếu `FCM`, `IAM`, `XSS`, `XLSX`. | Bổ sung các thuật ngữ mới xuất hiện sau khi cập nhật: `FCM` (Firebase Cloud Messaging), `IAM` (Identity and Access Management), `XSS` (Cross-Site Scripting). |
| **Mục 1.2 – Bảng 1.1** (dòng *Lưu trữ & tìm kiếm*) | Ghi `OpenSearch (toàn văn) + SQLite Enterprise (8 bảng SRE)`. | Đổi thành **`SQLite Enterprise (10 bảng SRE)`** (kèm bộ đệm dự phòng `log_du_phong` và quản lý thiết bị `thiet_bi_thong_bao`). |
| **Mục 1.2 – Bảng 1.1** (dòng *Chống bão cảnh báo*) | Ghi `Deduplication 60s + Silence Mode + Discord/Gmail miễn phí`. | Bổ sung **`+ Firebase FCM Push (Mobile)`**. |
| **Mục 1.2 – Bảng 1.1** (dòng *Quản lý sự cố & phối hợp*) | Ghi `Vòng đời SRE (NEW-ACK-RESOLVED) + SRE Messenger realtime`. | Bổ sung **phân công người phụ trách (`Assignee`), chat 1-1 (`SRE Messenger 1-1`) và Audit Trail**. |
| **Mục 1.3 & Mục 1.4** | Nhắc tới RBAC, Audit Trail, Groq/Gemini, SRE Messenger. | Bổ sung **FCM HTTP v1** trong kênh cảnh báo di động và **Cloudinary** cho lưu trữ đa phương tiện hồ sơ người dùng. |

---

### B. Chương 2: Phương Pháp Thực Hiện

| Vị trí trong `.docx` | Nội dung hiện tại | Cần cập nhật / bổ sung |
|---|---|---|
| **Mục 2.1.1** (Yêu cầu chức năng – 10 nhóm) | Chỉ liệt kê 10 nhóm cũ; chưa đề cập CRUD User, Avatar Cloudinary, Assignee sự cố, Chat 1-1, Audit Trail, Export Excel, lọc ngày nhanh. | - **Nhóm 4 (Cảnh báo):** Bổ sung **thông báo đẩy Mobile 2 lớp (Expo Notifications + Firebase FCM HTTP v1)** theo từng thiết bị đăng nhập và email HTML tối giản chống XSS.<br>- **Nhóm 5 (SRE Lifecycle):** Bổ sung bước **phân công người phụ trách (`nguoi_phu_trach`)**.<br>- **Nhóm 9 (Tra cứu & báo cáo):** Bổ sung **xuất Excel (`.xlsx`)**, chọn khoảng thời gian nhanh (`1h`, `24h`, `7d`, `30d`) qua `CustomDateTimePicker`, biểu đồ phân tích đa khung giờ (`1h/6h/24h/7d`) vượt giới hạn `10,000` bản ghi OpenSearch.<br>- **Nhóm 10 (SRE Messenger & Mobile):** Cập nhật hỗ trợ **Kênh Chung & Chat Riêng 1-1**, **Mobile App 5 Tabs phẳng + Stack Navigation**.<br>- **Thêm Nhóm 11 (Quản trị IAM & Kiểm toán thao tác):** CRUD tài khoản (Admin/Viewer), bảo vệ Admin cuối cùng, cập nhật Avatar Cloudinary và tra cứu **Bảng Kiểm toán (`Audit Trail`)** + **Lịch sử Cron Job** tách biệt. |
| **Mục 2.1.1 – Bảng 2.1** (Ma trận RBAC) | Dòng 1 vẫn ghi *"hỗ trợ chuyển nhanh khi demo"*; thiếu quyền CRUD User, Assignee, Avatar, xem Audit Trail / Cron History. | - Sửa ghi chú dòng 1: **Bỏ đoạn *"và chuyển nhanh khi demo"*** (đã gỡ Quick Login).<br>- Thêm 4 dòng mới cuối Bảng 2.1:<br>  1. **Quản lý tài khoản (Tạo/Sửa/Xóa User)**: Admin `Có` \| Viewer `Bị khóa`<br>  2. **Phân công người phụ trách sự cố (`Assignee`)**: Admin `Có` \| Viewer `Chỉ xem`<br>  3. **Cập nhật ảnh đại diện cá nhân (Cloudinary)**: Admin `Có` \| Viewer `Có`<br>  4. **Xem Kiểm toán thao tác & Lịch sử Cron**: Admin `Có` \| Viewer `Bị khóa` |
| **Mục 2.2.1 – Hình 2.1** | Mô tả luồng dữ liệu tổng thể, thiếu Cloudinary & Firebase FCM. | Bổ sung nhánh **Firebase FCM HTTP v1 → Mobile App** và **Cloudinary API → Avatar Web/Mobile** (cập nhật lại sơ đồ Hình 2.1 nếu vẽ lại). |
| **Mục 2.2.2 – Bảng 2.3** (Dịch vụ & Cổng) | - STT 7 (`Frontend UI`): ghi `7 Tab...`<br>- STT 8 (`Mobile App`): ghi `5 Tabs Elevated Dock...`<br>- STT 9 (`Enterprise SQLite DB`): ghi `8 bảng`<br>- STT 11 (`SRE Messenger`): chưa có chat 1-1<br>- STT 13 (`Alerts`): thiếu FCM<br>- Thiếu dịch vụ `Media & Avatar Storage (Cloudinary)` | - Sửa STT 7: `Giao diện Sidebar 2 cấp (Tổng quan & nhóm Báo cáo), Infinite Scroll UsersTab, Cron & Kiểm toán, Heatmap 24h, SRE Messenger 2 cột, Xuất CSV/XLSX`.<br>- Sửa STT 8: `Ứng dụng di động 5 Tabs phẳng + Stack Navigation, Upload Avatar Cloudinary, FCM Push 2 lớp, SRE Chat 1-1`.<br>- Sửa STT 9: Đổi `8 bảng` thành **`10 bảng`**.<br>- Sửa STT 11: Bổ sung **hỗ trợ Kênh Chung & Chat Riêng 1-1 (`user:<username>`)**.<br>- Sửa STT 13: Bổ sung **Firebase FCM HTTP v1 (`pushService.js`)** và **Email chống XSS**.<br>- Thêm STT 15: **Media & Avatar Storage \| Cloudinary Upload API v1.1 (`cloudinaryService.js`) \| HTTPS \| Ký SHA-1 từ backend để lưu `avatar_url` đồng bộ Web & Mobile**. |
| **Mục 2.2.3.b & Hình 2.2** (CSDL Enterprise SQLite) | Tiêu đề và danh sách ghi **8 bảng chuẩn SRE**; sơ đồ Hình 2.2 cũng chỉ có 8 bảng. | - Đổi tiêu đề thành **"(10 bảng chuẩn SRE)"**.<br>- Cập nhật bảng 1 (`nguoi_dung`): thêm cột **`avatar_url`**.<br>- Cập nhật bảng 2 (`su_co`): thêm cột **`nguoi_phu_trach`**.<br>- Cập nhật bảng 8 (`tin_nhan_noi_bo`): thêm cột **`nguoi_nhan`** (mặc định `'ALL'` hoặc username nhận tin 1-1).<br>- Bổ sung thêm 2 mục mới:<br>  - **9. Bảng nhật ký dự phòng (`log_du_phong`)**: Lưu trữ tạm bản ghi log khi Collector/OpenSearch mất kết nối (`Ingestion Fallback`), đồng thời cung cấp nguồn khai phá mẫu Drain khi OpenSearch rỗng.<br>  - **10. Bảng thiết bị thông báo đẩy (`thiet_bi_thong_bao`)**: Lưu `expo_push_token` / `fcm_token` gắn theo từng tài khoản để định tuyến thông báo đúng người dùng và thu hồi khi đăng xuất.<br>- Vẽ lại **Hình 2.2 (ERD)** bổ sung 2 bảng và 3 khóa/cột mới này. |
| **Mục 2.3.2 & 2.3.3 & 2.3.4** | - `2.3.2`: nhắc `CustomSelect Dark Mode`, `Elevated Dock`.<br>- `2.3.3`: nhắc SQLite `8 bảng`.<br>- `2.3.4`: thiếu `Cloudinary`, `Firebase FCM HTTP v1`, thư viện xuất Excel (`xlsx`), `Rate Limiter` & `node:test`. | - `2.3.2`: Cập nhật Web Dashboard sang **hỗ trợ Light/Dark đồng bộ toàn phần** (kể cả Modal chi tiết log dạng thẻ văn bản, Sidebar 2 cấp, Breadcrumb, Infinite Scroll); Mobile đổi mô tả sang **phong cách tối giản 5 Tabs phẳng + Stack Navigation**.<br>- `2.3.3`: Sửa `8 bảng` thành **`10 bảng`**; bổ sung kỹ thuật **`track_total_hits: true` + Aggregation `value_count` + `_count` fallback** trong OpenSearch để đếm chính xác vượt giới hạn 10,000 log.<br>- `2.3.4`: Bổ sung **Cloudinary API v1.1 (ký SHA-1)**, **Firebase Admin / FCM HTTP v1**, và cơ chế **Rate Limiter (`express-rate-limit`)**. |

---

### C. Chương 3: Cài Đặt Thực Nghiệm

| Vị trí trong `.docx` | Nội dung hiện tại | Cần cập nhật / bổ sung |
|---|---|---|
| **Mục 3.1.2** (Hướng giải quyết vấn đề) | Chưa nêu bài toán giới hạn 10,000 bản ghi của OpenSearch và hiện tượng bó cục biểu đồ ở khung giờ dài (`24h`, `7d`). | Có thể bổ sung 1 gạch đầu dòng ngắn gọn về **tối ưu truy vấn & trực quan hóa đa khung giờ**: dùng `resolveExactTotal()` (`value_count` + `_count`) vượt ngưỡng 10,000 doc và chọn bước nhảy `date_histogram` thích ứng (`2m`–`4h`) giúp biểu đồ `24h`/`7d` không bị nén đặc trên cả Web và Mobile. |
| **Mục 3.2.3 & Hình 3.4** (Sơ đồ Use Case) | Chưa thể hiện Use Case **Quản lý tài khoản (CRUD User)**, **Upload Avatar**, **Phân công sự cố** và **Chat SRE 1-1**. | Bổ sung vào đoạn mô tả `3.2.3` và vẽ bổ sung các Use Case trên vào **Hình 3.4** (hoặc nhóm gộp *Quản trị người dùng & Kiểm toán*). |
| **Mục 3.2.4 – Bảng 3.1 (UC01)** | Dòng *Luồng sự kiện chính* bước 1 vẫn ghi *"hoặc chọn nút chuyển vai trò nhanh trên môi trường phát triển"*. | **Xóa bỏ đoạn trong ngoặc** (vì nút Quick Login đã bị gỡ bỏ theo chuẩn bảo mật); có thể thêm vào *Luồng thay thế* thao tác cập nhật ảnh đại diện Cloudinary & đổi mật khẩu. |
| **Mục 3.2.4 – Bảng 3.3 (UC03)** | Chỉ có NEW → ACK (P1/P2/P3) → RESOLVED. | Bổ sung vào bước 2/luồng thay thế thao tác **Admin phân công người phụ trách (`Assignee`)** qua `PATCH /api/v1/anomalies/:id/assignee` trên Web & Mobile. |
| **Mục 3.2.4 – Bảng 3.4 (UC04)** | Dòng *Luồng thay thế* bước 2 ghi **`gemini-2.0-flash`** và chưa nhắc tới giới hạn 50MB hay lưu lịch sử chat. | Đổi `gemini-2.0-flash` thành **`gemini-3.8-flash` (kèm fallback `gemini-3.6-flash` / `gemini-3.5-flash-lite`)**; ghi chú thêm **hỗ trợ gửi ảnh tối đa 50MB** và lưu lịch sử hội thoại trên trình duyệt. |
| **Mục 3.2.5** (Drain Mining) | Mới mô tả chạy trên BullMQ / HDFS / BGL / OpenSearch. | Bổ sung ý: **khi OpenSearch cục bộ chưa có trường `.keyword` hoặc đang trống**, hàm `getDrainTemplates()` tự động trích xuất mẫu log trực tiếp từ **250 log thô gần nhất trong OpenSearch** hoặc từ bảng **`log_du_phong` SQLite**, đảm bảo tính năng luôn hoạt động nhất quán giữa Local và Cloud. |
| **Mục 3.2.8 – Hình 3.11** (Sơ đồ Class) | Chưa phản ánh `CloudinaryService`, `PushService`, lớp/bảng `UserManagement` & `AuditLog`. | Nên bổ sung các thành phần dịch vụ mới vào **Hình 3.11** để đồng bộ với kiến trúc Search API. |
| **Mục 3.3.1** (Kết quả hiện thực hóa sản phẩm) | - Đoạn 1 ghi `SQLite 8 bảng`<br>- Đoạn 2 ghi `7 Tab chức năng`, `xuất CSV`, `CustomSelect Dark Mode`<br>- Đoạn 3 ghi `5 Tabs chuẩn Elevated Dock`, chưa có User Management / Avatar / Push FCM / Sơ đồ biểu đồ mới. | Cập nhật toàn diện đoạn mô tả theo đúng giao diện mới nhất:<br>- **Backend**: SQLite **10 bảng**, khởi động thêm ML API `:8000` trong `BE/index.js`, chuẩn hóa cổng Search API `:5000` & proxy `/socket.io`, cơ chế `resolveExactTotal()` vượt trần `10,000` log.<br>- **Web Dashboard**: **Sidebar 2 cấp** + **Breadcrumb**, Tab **Quản lý Tài khoản (`UsersTab`)** hỗ trợ Infinite Scroll + bộ lọc ngày nhanh + Upload Avatar Cloudinary, Tab **Cron & Kiểm toán thao tác (`CronTab`)**, Modal chi tiết log/cron dạng thẻ văn bản đồng bộ **Light/Dark Mode**, **SRE Messenger 2 cột (Kênh Chung & 1-1)**, biểu đồ `24h/7d` với bước nhảy thích ứng, **Xuất CSV & Excel (`.xlsx`)**.<br>- **Mobile App**: **5 Tabs phẳng** (`Tổng quan`, `Sự cố`, `Tra cứu`, `Trao đổi`, `Tài khoản`) + **Stack Screens** (`Quản lý tài khoản`, `Cài đặt Admin`, `Đổi mật khẩu`, `Mẫu Drain`, `Chi tiết sự cố`), Upload Avatar Cloudinary (`expo-image-picker`), **FCM Push Notification 2 lớp**, tỉa điểm & căn nhãn biểu đồ `SvgLineChart` cho `24h/7d`. |
| **Mục 3.3.1 – Hình 3.12 đến Hình 3.20** | Là bộ ảnh minh họa giao diện bản cũ (vẫn còn mô tả kiểu cũ, thiếu ảnh Tab Tài khoản, Tab Kiểm toán Cron, Mobile mới). | Cần **chụp lại toàn bộ ảnh minh họa giao diện mới**:<br>- `Hình 3.12`: Form Đăng nhập chuẩn (đã bỏ nút Quick Login).<br>- `Hình 3.13`: Dashboard Tổng quan (Sidebar 2 cấp + Breadcrumb + số log thực > 10,000).<br>- `Hình 3.15` / bổ sung hình: **Biểu đồ Phân tích `24h/7d`** không bó cục + Heatmap.<br>- `Hình 3.16`: Modal Sự cố có phân công **Người phụ trách (`Assignee`)** & Biên bản SRE.<br>- `Hình 3.18`: **Kênh SRE Messenger 2 cột** (Kênh chung + 1-1).<br>- **Đề xuất thêm mới 2 hình** (hoặc gộp gọn): Giao diện **Quản lý Tài khoản (`UsersTab` + Avatar)** và **Quản lý Cron Job & Kiểm toán thao tác (`CronTab`)**; cập nhật `Hình 3.20` bằng ảnh chụp Mobile App giao diện phẳng mới + Chat 1-1. |
| **Mục 3.3.2.a – Bảng 3.6** (Kiểm thử) | Mới có 10 kịch bản thủ công, chưa nhắc bộ test tự động CI/Backend. | - Cập nhật dòng **STT 1** (bỏ ý Quick Login nếu ảnh hưởng), **STT 5** (thêm Push Notification Mobile FCM), **STT 8** (SRE Messenger 1-1 & Kênh chung), **STT 10** (Light/Dark Modal văn bản sạch, Export Excel/CSV, Biểu đồ 24h/7d).<br>- Thêm **STT 11**: **Kiểm thử tự động Backend (`node --test`)** \| Chạy 15 test case `BE/tests/api_security.test.js` (RBAC 401/403, Rate Limit 429, Audit ISO, Push Token, `track_total_hits` & `getTimelineConfig`) \| **Đạt (`15/15 pass`)**. |

---

### D. Phần Kết Luận & Tài Liệu Tham Khảo

| Vị trí trong `.docx` | Nội dung hiện tại | Cần cập nhật / bổ sung |
|---|---|---|
| **KẾT LUẬN – Mục 1** | Đoạn 1 ghi `Enterprise SQLite 8 bảng`; đoạn 3 chưa nhắc FCM Mobile Push, IAM CRUD & Audit Trail. | - Đổi `8 bảng` thành **`10 bảng`**.<br>- Bổ sung ngắn gọn: **thông báo đẩy di động (Firebase FCM)**, **quản trị tài khoản & kiểm toán thao tác (IAM/Audit)**, **chat SRE 1-1** và **phân công sự cố**. |
| **TÀI LIỆU THAM KHẢO** (`Bảng 13`) | Có `[1]` đến `[10]`. | Nếu bổ sung FCM & Cloudinary vào Chương 2–3, nên thêm `[11]` cho **Firebase Cloud Messaging (FCM HTTP v1) Documentation** và `[12]` cho **Cloudinary Upload API Documentation**. |

---

## 3. Lưu Ý Quan Trọng Cần Rà Soát Trước Khi Nộp / Bảo Vệ

### 3.1. Đối chiếu số liệu Benchmark (`Bảng 3.7` & `Bảng 3.8`)
- Trong `DATN_BanHoanChinh.docx`, **Bảng 3.7** đang ghi:
  `Parser: 150.376 | Drain: 202.425 | RuleEngine: 936.540` (Avg `0,006 / 0,005 / 0,001 ms`).
- Trong file thực tế hiện có trong repo (`BE/benchmark/evaluation_summary.json` chạy ngày `26/11/2026`), số liệu đang là:
  `Parser: 121.101 | Drain: 205.636 | RuleEngine: 712.175` (Avg `0,008 / 0,005 / 0,001 ms`).
- **Khuyến nghị:** Chạy lại `npm run benchmark:full` ở trạng thái code cuối cùng một lần duy nhất rồi cập nhật **Bảng 3.7** khớp hoàn toàn với `evaluation_summary.json` / `REPORT_BENCHMARK_EVALUATION.md` để khi Hội đồng đối chiếu giữa Báo cáo và Mã nguồn sẽ khớp 100%.
- Trong **Bảng 3.8**, kết quả **Isolation Forest = `0,0000` (Precision/Recall/F1)** trên test size chỉ có `3` (HDFS) và `5` (BGL) mẫu là do tập test nhỏ (`1` anomaly bị dự đoán âm tính). Trong phần nhận xét ngay dưới **Bảng 3.8** của báo cáo, bạn nên **giải thích rõ lý do khách quan** này (mẫu huấn luyện/kiểm thử giới hạn trong tập 2k dòng log và đặc trưng học không giám sát nhạy với tỷ lệ `contamination` trên mẫu test ít điểm) — điều này giúp Hội đồng đánh giá cao tính trung thực khoa học.

### 3.2. Lỗi chính tả / trình bày nhỏ phát hiện trong `.docx`
- Paragraph `0304` (Mục 2.1.1): `"Người giám sát (Viewer."` → thiếu dấu `)` thành `"(Viewer)"`.
- Paragraph `0366` (Mục 2.1.1 – Nhóm 2): `"(OpenSearch/HDFS/BGL."` → thiếu dấu `)` thành `"(OpenSearch/HDFS/BGL)"`.
- Khoảng trắng thừa trước dấu hai chấm `:` ở một số đầu mục (ví dụ `"Hiện tượng bão cảnh báo :"`, `"Kiến trúc Microservices và hướng sự kiện :"`, `"OpenSearch :"`).
- Cân nhắc rà lại mục lục (`TOC`) và số trang sau khi chèn thêm nội dung và ảnh chụp màn hình mới (`Update Field -> Update Entire Table` trong Word).

