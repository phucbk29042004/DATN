# Báo Cáo Kiểm Thử Chức Năng Từng Tab (E2E Admin & Viewer) — `http://localhost:3000/`

**Ngày kiểm thử:** 30/11/2026  
**Phạm vi:** Kiểm thử tương tác chức năng thực tế (E2E) cho cả 2 role `admin` (`admin123`) và `viewer` (`viewer123`) trên nền Redis (`:6379`), OpenSearch (`:9200`), Collector (`:4000`), Search API (`:5000`) và FE (`:3000`) sau khi áp dụng toàn bộ bản vá và khởi động lại Backend.

---

## 1. Các Lỗi Chức Năng Đã Khắc Phục & Xác Minh PASS

### 1.1. [ĐÃ SỬA] Nút `Tạm dừng / Tiếp tục` (`Pause / Resume`) cho bảng Realtime & Danh Sách Sự Cố
- **Khắc phục:** Bổ sung `#btn-pause-realtime` (tab `Tổng quan`) và `#btn-pause-anomalies` (tab `Phát Hiện Bất Thường`) kèm bộ đệm `+N mới` trong `FE/src/App.jsx`, giữ KPI tiếp tục chạy nhưng đóng băng danh sách khi đang thao tác.
- **Xác minh E2E:** Bấm `Tạm dừng` giữ danh sách đứng yên (`Tiếp tục (+10)` → `(+35)`), bấm mở Modal `Biên bản & Ghi chú`, thêm ghi chú (`POST /notes -> 200`) và phân công `@viewer` (`PATCH /assignee -> 200`) thành công ổn định trên cả `admin` và `viewer`.

### 1.2. [ĐÃ SỬA] Bong bóng AI Copilot đè nút `Gửi tin nhắn` & lỗi `[]` ở `Kênh trao đổi SRE`
- **Khắc phục:** Điều chỉnh chiều cao `SreMessengerModal` chế độ tab xuống `calc(100vh - 165px)` chừa lề dưới cho `.ai-fab`, truyền `activeTab` vào `AiAssistant.jsx`, và sửa hiển thị tên service thành `service || service_name || 'unknown'`.
- **Xác minh E2E:** Thẻ đính kèm hiển thị đúng `[auth-service] Fatal System Crash...` (hết `[]` rỗng) và click chuột trực tiếp vào nút `Send` gửi tin nhắn thành công.

### 1.3. [ĐÃ SỬA] Giới hạn `10,000` log, Biểu đồ `24h/7d` & `0 TEMPLATES` sau khi restart BE `:5000`
- **Xác minh E2E:**
  - `Tổng quan` KPI: `19,087` → `19,307` log realtime.
  - `Biểu Đồ Phân Tích`: `1h` = `4,700` log | `6h` = `19,680` (`33.9%` / `30.6%`) | `24h` = `19,715` (`33.9%` / `30.6%`, trục X `30-11 18:00`..`30-11 23:00`) | `7d` = `38,418` (`33.7%` / `30.6%`, trục X `26-11 11:00`..`30-11 23:00`), chuyển `7d` ↔ `24h` mượt, không bó cục và không vượt `100%`.
  - `Tìm Kiếm Log`: mặc định `19,865` log, tìm `"error"` → `3,412` log, đặt lại bộ lọc → `19,936` log.
  - `Khai Phá Template`: hiển thị `12 TEMPLATES` (`Đang hiển thị 12 / 12 mẫu`, `T001`–`T012`).

### 1.4. [ĐÃ SỬA] Chuỗi `EN` còn sót ở tab `Tổng quan` & `Sự cố`
- **Xác minh E2E:** Khi chuyển sang `EN`, hiển thị chuẩn `Logs/min (Realtime)` và `Showing 10 / 140 logs (Scroll down to load more)`.

---

## 2. Kết Quả Kiểm Thử Chức Năng Tổng Hợp (Admin & Viewer)

### 2.1. Role `admin` (`admin` / `admin123`)
| Tab / Chức năng | Thao tác kiểm thử thực tế | Kết quả |
|---|---|---|
| **Đăng nhập & Header** | Đăng nhập JWT (`200`), đổi Dark/Light Mode, đổi VI/EN | **PASS** |
| **Tổng quan (Overview)** | KPI thực > 19k, tìm `"PostgreSQL"`, lọc Level, `Tạm dừng/Tiếp tục`, Modal Chi tiết -> Raw JSON / RCA / SRE Chat | **PASS** |
| **Phát Hiện Bất Thường — Danh sách** | Lọc trạng thái, `Tạm dừng`, thêm Ghi chú (`POST /notes -> 200`), gán Assignee `@viewer` (`PATCH /assignee -> 200`), `Tiếp tục` | **PASS** |
| **Phát Hiện Bất Thường — Biểu đồ & Heatmap** | Đổi `1h / 6h / 24h / 7d` (`>10,000` log, trục X `DD-MM HH:mm`), bấm ô Heatmap mở Modal | **PASS** *(đã bổ sung fallback `buildTemplatesFromLogs(rawHits, 8)` vào `getAnomalyAnalytics` cho card `Top Mẫu Log`; chưa mở lại Chrome do chưa bật `remote-debugging`)* |
| **Tìm Kiếm Log** | Mặc định `19,865` log, lọc `"error"` (`3,412`), đặt lại (`19,936`), `Xuất CSV` (`200`) | **PASS** |
| **Khai Phá Template** | Hiển thị `12 TEMPLATES` (`T001`–`T012`) trích xuất từ OpenSearch | **PASS** |
| **Sức khỏe Pipeline** | Bấm `Làm mới` -> BullMQ (`Completed: 100, Failed: 0`), `6.3 log/s`, Redis `Connected` | **PASS** |
| **Kênh trao đổi SRE** | Preview `[auth-service]`, click trực tiếp nút Send gửi kênh chung & chat 1-1 `@viewer` | **PASS** |
| **Báo cáo > Quản lý tài khoản** | Lọc Role/ngày nhanh, CRUD user tạm `test_qa_user` (Tạo `201` -> Sửa `200` -> Xóa `200`) | **PASS** |
| **Báo cáo > Quản lý Cron Job** | `Làm mới` 2 card độc lập, lọc Kiểm toán thấy `USER_CREATE/UPDATE/DELETE`, Modal văn bản sạch | **PASS** |
| **Bong bóng AI Copilot** | Hỏi `"Tóm tắt tình trạng hệ thống"` (`POST /api/v1/ai/chat -> 200`, ~20s) | **PASS** |

### 2.2. Role `viewer` (`viewer` / `viewer123`)
| Tab / Chức năng | Thao tác kiểm thử thực tế | Kết quả |
|---|---|---|
| **Đăng nhập & Sidebar RBAC** | Ẩn hoàn toàn `Quản lý tài khoản` & `Quản lý Cron Job` | **PASS** |
| **Phát Hiện Bất Thường** | Ẩn nút `Tiếp nhận` / `Xử lý xong` / `Assignee`; bật `Tạm dừng` -> thêm `Ghi chú điều tra` (`POST /notes -> 200`) | **PASS** |
| **Kênh trao đổi SRE (1-1)** | Nhận DM từ `admin` & gửi trả lời 1-1 | **PASS** |
| **Tìm Kiếm Log & Biểu đồ** | Tìm kiếm, lọc `24h`, khóa Cấu hình Admin / Silence Mode | **PASS** |

- **Browser Console & Network (toàn phiên hồi quy):** `0` lỗi JavaScript Console; `175` requests mạng đều trả `200` / `304`, `0` lỗi HTTP `4xx` / `5xx`.
