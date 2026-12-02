# Tiến Độ Thực Hiện Dự Án Monitoring & Log Analytics Dashboard

## Nhật Ký Cập Nhật (Chronological Log)

### [02/12/2026 13:13] — Ưu Tiên Log Đã Gán Khi Làm Mới, Tăng Tốc AI Chatbot Theo Dữ Liệu SQLite, Đồng Bộ Chiều Cao Chuông & Nút `Danh Sách Log Đã Gán` (Web + BE + Mobile)
- **Loại**: Khắc phục luồng gán log/thông báo, tối ưu AI Chatbot & đồng bộ UX bộ lọc đa nền tảng
- **File**: `BE/search-api/{incidentService,aiService,index}.js`, `BE/tests/api_security.test.js`, `FE/src/{i18n,index.css,App.jsx,components/AiAssistant.jsx}`, `Mobile/src/screens/{anomalies/AnomaliesScreen,home/DashboardScreen}.js`, `tiendo.md`
- **Mô tả**:
  1. Backend (`index.js`, `incidentService.js`): Ưu tiên sắp xếp các sự cố đã gán / tiếp nhận / có ghi chú lên đầu danh sách ở `GET /api/v1/anomalies` và tự backfill `tom_tat_log` cho bản ghi cũ; khởi động lại `search-api/index.js` để kích hoạt bảng `thong_bao` & API mới.
  2. AI Chatbot (`aiService.js`, `index.js`, `AiAssistant.jsx`): Đưa `llama-3.1-8b-instant` lên đầu kèm timeout `8s` & tăng tốc typewriter FE; gắn `optionalAuth` + `buildLiveIncidentAiContext(user)` đọc trực tiếp SQLite `su_co`/`ghi_chu_su_co` để trả lời chính xác danh sách log đã gán cho `@viewer` theo role.
  3. Header & Bộ lọc (`index.css`, `i18n.js`, `App.jsx`, `AnomaliesScreen.js`, `DashboardScreen.js`): Cân bằng chiều cao `36px` đồng bộ cho nút Chuông/Theme/Tài khoản; đổi 4 nút trạng thái sang Sentence case giữ màu UX sắc nét khi chưa chọn; thêm nút `Danh sách log đã gán` (kèm lọc theo từng nhân sự) cho Admin trên cả Web & Mobile.
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`6.89s`), Mobile `esbuild` JSX 3 file 0 lỗi, đã restart `search-api`.

### [02/12/2026 11:22] — Sửa Lỗi Chat Riêng/Select, Responsive UI, Quyền & Dữ Liệu `Giao Cho Tôi` Và Xây Dựng Trung Tâm Thông Báo Chuông (Web + BE + Mobile)
- **Loại**: Khắc phục lỗi UX/Logic & Thêm tính năng Notification Center đa nền tảng
- **File**: `BE/database/sqlite.js`, `BE/search-api/{notificationService,opensearchQueries,index}.js`, `BE/tests/api_security.test.js`, `FE/src/{index.css,App.jsx}`, `FE/src/components/{SreMessengerModal,IncidentNoteModal}.jsx`, `Mobile/src/{context/AuthContext,navigation/RootNavigator,components/NotificationModal,components/SreMessengerModal}.js`, `Mobile/src/screens/{home/DashboardScreen,anomalies/AnomaliesScreen,chat/SreChatScreen}.js`, `tiendo.md`, `kientruchethong.md`
- **Mô tả**:
  1. Sửa `ReferenceError: handleSelectConversation` thành `handleSelectPeer` và thay `<select>` thô bằng `<CustomSelect>` chuẩn trong `SreMessengerModal.jsx`, thay `btn-secondary` ở `IncidentNoteModal.jsx` bằng `toggle-btn btn-tone-danger`, bổ sung CSS responsive `@media (max-width: 768px)`.
  2. Giới hạn nút `Giao cho tôi` chỉ hiển thị cho `viewer` (Web & Mobile), tự reset khi bấm tab trạng thái, thêm empty-state bảng, lưu `activeTab` vào `sessionStorage`, sửa `opensearchQueries.js` (`{ ...h._source, id: h._id }`) & `getAnomaliesByIds` giữ nguyên sự cố sau reload và bảo đảm Viewer được giao bấm `Tiếp nhận` (`ACKNOWLEDGED`) thành công.
  3. Thay nút `VN/ENG` trên Header Web bằng icon Cái Chuông (`.notif-bell-btn`) + Popover Trung tâm Thông báo (`Đánh dấu tất cả đã đọc`, `Xóa hết`, `Đã đọc`/`Xóa` từng dòng, click mở thẳng sự cố hoặc hội thoại chat), đưa nút chuyển ngôn ngữ vào Menu dropdown tài khoản, đồng thời đồng bộ `NotificationModal` trên Header Dashboard Mobile (`thong_bao` SQLite + REST `/api/v1/notifications*` + Socket.IO `new_notification`).
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`21.20s`), Mobile `esbuild` JSX 7 file 0 lỗi.

### [02/12/2026 10:43] — Đồng Bộ Phân Công & Ghi Chú Sự Cố Realtime, Giữ `Đã Xử Lý` Khi Reload, Sửa Thời Gian Biên Bản, Đính Kèm Log Chat 1-1 & Dữ Liệu Heatmap (Web + BE + Mobile)
- **Loại**: Khắc phục 5 lỗi luồng nghiệp vụ sự cố, bản đồ nhiệt & chat SRE đồng bộ đa nền tảng
- **File**: `BE/database/sqlite.js`, `BE/search-api/{incidentService,opensearchQueries,index}.js`, `FE/src/{App,components/IncidentNoteModal,components/SreMessengerModal}.jsx`, `Mobile/src/screens/anomalies/{AnomaliesScreen,IncidentDetailScreen}.js`, `Mobile/src/components/{AnomalyCard,SreMessengerModal}.js`, `tiendo.md`
- **Mô tả**:
  1. Phân công & đồng bộ realtime: Khóa nút `Lưu Phân Công` khi chưa chọn/không đổi người phụ trách; phát Socket.IO `incident_updated` & `incident_assigned` đồng bộ ghi chú/trạng thái giữa Quản trị viên ↔ Người xem; cho phép Người xem được giao bấm **Tiếp nhận (`ACKNOWLEDGED`)** và lọc `Giao cho tôi`.
  2. Giữ sự cố `Đã xử lý` (`RESOLVED`) sau F5: `GET /api/v1/anomalies` truy vấn bổ sung các ID đã lưu trong SQLite (`su_co.tom_tat_log` + OpenSearch `ids`) dù ngoài khung `1h`.
  3. Sửa thời gian Biên bản nghiệm thu: Bổ sung `resolved_at` vào `handleUpdateAnomalyStatus` (`App.jsx`), format `toLocaleString` (`IncidentNoteModal.jsx`) và thêm dòng `Thời gian xử lý` trên Mobile (`IncidentDetailScreen.js`).
  4. Chat SRE: Cho phép chọn nhanh `Kênh chung` hoặc gửi riêng từng người (`@username`) ngay trên thẻ log đính kèm (Web & Mobile).
  5. Chi tiết Bản Đồ Nhiệt: Bổ sung `GET /api/v1/anomalies/heatmap/logs` và gọi API trực tiếp khi bấm ô Heatmap trên Web & Mobile.
- **Kết quả**: `BE npm test` đạt **14/14 pass**, `FE vite build` đạt **2341 modules** (`7.29s`), Mobile `esbuild` JSX 4 file 0 lỗi.

### [02/12/2026 09:48] — Gỡ Xuất CSV, Badge Tin Chưa Đọc Theo Người Gửi, Tăng Tông Viền & Chuẩn Hóa Văn Bản Audit Log
- **Loại**: Nâng cấp trải nghiệm UI/UX, Chat & Dữ liệu Audit Log (Web + Backend + Mobile)
- **File**: `FE/src/App.jsx`, `FE/src/i18n.js`, `FE/src/index.css`, `FE/src/custom_styles.css`, `FE/src/components/{AdminSettingsModal,CronTab,SreMessengerModal,TabHelpModal}.jsx`, `BE/search-api/index.js`, `BE/tests/api_security.test.js`, `Mobile/src/theme/colors.js`, `Mobile/src/context/AuthContext.js`, `Mobile/src/navigation/RootNavigator.js`, `Mobile/src/components/{CustomTabBar,SreMessengerModal}.js`, `Mobile/src/screens/chat/SreChatScreen.js`, `Mobile/src/screens/home/DashboardScreen.js`, `tiendo.md`
- **Mô tả**:
  1. Gỡ bỏ hoàn toàn tính năng xuất `.csv` trên Web (`App.jsx`, `AdminSettingsModal.jsx`, `TabHelpModal.jsx`, `i18n.js`), endpoint `/api/v1/export/csv` (`BE/search-api/index.js`) và test CSV tương ứng, giữ nguyên xuất Excel `.xlsx`.
  2. Badge chưa đọc theo từng người gửi trong `Kênh trao đổi SRE` (`App.jsx`, `SreMessengerModal.jsx`, `AuthContext.js`, `RootNavigator.js`, `SreChatScreen.js`, `DashboardScreen.js`, `CustomTabBar.js`, `Mobile/SreMessengerModal.js`): lưu `unreadByPeer`, hiện số tin chưa đọc trên từng hội thoại và chỉ xóa khi mở đúng cuộc trò chuyện.
  3. Tăng độ đậm viền tab, bảng, card, modal và input thêm 1 tông (`FE/src/index.css`, `FE/src/custom_styles.css`, `Mobile/src/theme/colors.js`).
  4. Chuẩn hóa `hanh_dong` trong `/api/v1/audit/logs` (`BE/search-api/index.js`) trả về câu tiếng Việt (không trả mã `LOGIN_SUCCESS`), đồng bộ `mapAuditAction` (`FE/src/i18n.js`) và màu badge/tìm kiếm (`FE/src/components/CronTab.jsx`).
- **Kết quả**: `BE npm test` đạt **14/14 pass**, `FE vite build` đạt **2341 modules**, Mobile `esbuild` JSX 7 file 0 lỗi.

### [01/12/2026 11:30] — Chuẩn Hóa Ngôn Ngữ Giao Diện & API Toàn Hệ Thống (Web + Backend + Mobile)
- **Loại**: Chuẩn hóa ngôn ngữ Việt / Anh theo bảng thuật ngữ thống nhất
- **File**: Nhóm Web (`FE/src/i18n.js`, `FE/src/App.jsx` và 14 component); Nhóm Backend (`BE/search-api/*`, `BE/tests/api_security.test.js`); Nhóm Mobile (`Mobile/src/*` 16 file), `tiendo.md`
- **Mô tả**:
  1. Web (`FE/src`): Chuẩn hóa toàn bộ `i18n.js`, `App.jsx` và 14 component sang hai chế độ VI/EN thuần khiết; định dạng ngày giờ & số theo locale `lang`, thêm tooltip giải thích `P1/P2/P3`, ẩn nhãn `ADMIN/VIEWER` thô.
  2. Backend (`BE/search-api`): Làm sạch nội dung cảnh báo Discord/Email, Daily Digest và lỗi API sang tiếng Việt thuần; đổi tiêu đề cột CSV sang tiếng Việt kèm UTF-8 BOM (`BE/search-api/index.js`) và cập nhật kiểm thử tương ứng trong `BE/tests/api_security.test.js`.
  3. Mobile (`Mobile/src`): Làm sạch toàn bộ 16 màn hình/component sang tiếng Việt thuần theo bảng thuật ngữ (Quản trị viên / Người xem, Thông tin / Chú ý / Lỗi / Nghiêm trọng, giữ nguyên `Log`, `Pipeline`, `Collector`, `Parser Worker`).
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`6.91s`), Mobile `esbuild` JSX 16 file 0 lỗi; đã commit riêng 3 nhóm Web / Backend / Mobile.

### [01/12/2026 10:23] — Bổ Sung Fallback Trích Xuất `Top Mẫu Log (Drain Mining)` Trong `Biểu Đồ Phân Tích`
- **Loại**: Khắc phục dữ liệu trống card `Top Mẫu Log` khi thiếu field `.keyword` (`getAnomalyAnalytics`)
- **File**: `BE/search-api/opensearchQueries.js`, `BE/tests/api_security.test.js`, `browser_test_issues.md`, `tiendo.md`
- **Mô tả**:
  1. Trong `getAnomalyAnalytics` (`opensearchQueries.js`): Khi `aggs.top_templates.templates.buckets` rỗng nhưng `totalLogs > 0`, tự động truy vấn tối đa 250 log thô khớp bộ lọc (`from/to/service/level`) để trích xuất 8 mẫu nổi bật qua `buildTemplatesFromLogs(rawHits, 8)` (và fallback `getDrainTemplates({ size: 8 })`), đồng bộ dữ liệu cho cả Web và Mobile.
  2. Bổ sung assertion kiểm tra luồng fallback này trong `BE/tests/api_security.test.js`.
- **Kết quả**: `BE npm test` đạt **15/15 pass**; đã khởi động Redis/OpenSearch/BE/FE (`browser` subagent chưa gắn được vào Chrome do tắt `remote-debugging`).

### [30/11/2026 23:24] — Hoàn Thiện Nút `Pause/Resume`, Chống Đè Nút Gửi SRE Chat, Sửa i18n `EN` & Xác Minh E2E Toàn Hệ Thống
- **Loại**: Khắc phục lỗi chức năng E2E & Kiểm thử hồi quy trình duyệt (`functional_e2e_fixes_plan.md`)
- **File**: `FE/src/App.jsx`, `FE/src/components/SreMessengerModal.jsx`, `FE/src/components/AiAssistant.jsx`, `browser_test_issues.md`, `tiendo.md`
- **Mô tả**:
  1. `Pause / Resume` (`App.jsx`): Thêm `#btn-pause-realtime` và `#btn-pause-anomalies` kèm bộ đệm `+N mới` giúp đóng băng bảng log/sự cố khi đang mở chi tiết, thêm ghi chú hoặc phân công xử lý.
  2. SRE Chat & AI Bubble (`SreMessengerModal.jsx`, `AiAssistant.jsx`): Điều chỉnh chiều cao tab chat `calc(100vh - 165px)` tránh `.ai-fab` đè nút `Send`; sửa hiển thị thẻ log đính kèm `[service || service_name || 'unknown']` hết `[]` rỗng và hoàn thiện các chuỗi `EN` còn sót trên tab `Tổng quan` / `Sự cố`.
  3. Restart Backend `:5000` & Kiểm thử E2E (`browser` subagent): Xác minh `19,087+` log thực trên `Tổng quan`, `6h` (`19,680`), `24h` (`19,715`), `7d` (`38,418`), `Tìm Kiếm Log` (`19,865`), `12 TEMPLATES`, nhãn trục X `DD-MM HH:mm` rõ nét, cùng thao tác Ghi chú / Assignee thành công cho cả `admin` và `viewer`.
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`6.65s`), E2E trình duyệt `175` requests `0` lỗi HTTP `4xx/5xx`, `0` JS Console errors.

### [30/11/2026 21:03] — Khắc Phục Đếm 10,000 Log OpenSearch & Chống Bó Cục Biểu Đồ 24h / 7d (Web + Mobile)
- **Loại**: Sửa lỗi OpenSearch (`_count` / `aggs.total_logs`) & Tối ưu biểu đồ đa khung giờ (`opensearch_exact_count_and_24h_7d_charts_plan.md`)
- **File**: `BE/search-api/opensearchQueries.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `Mobile/src/components/SvgLineChart.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `tiendo.md`
- **Mô tả**:
  1. Backend (`opensearchQueries.js`): Thêm `resolveExactTotal()` (ưu tiên `value_count` + `opensearchClient.count` fallback khi `hits.total.relation === 'gte'`) và truyền `track_total_hits: true` cả top-level lẫn body cho KPI, Search và Analytics (`6h/24h/7d`).
  2. Biểu đồ `24h` / `7d` (`opensearchQueries.js`, `App.jsx`, `SvgLineChart.js`, `AnomaliesScreen.js`): Đổi sang `getTimelineConfig()` với `fixed_interval` thích ứng (`2m` cho `1h`, `10m` cho `6h`, `30m` cho `24h`, `4h` cho `7d`), nhãn `DD/MM HH:mm`, `max_score` theo bucket trên `score_timeline`, thêm `minTickGap` trên Web và tỉa điểm/căn nhãn SVG trên Mobile.
  3. Search Sync (`App.jsx`): Tự đồng bộ tổng log thực tế ở tab Tìm Kiếm khi chuyển tab hoặc có log live mới chưa lọc hẹp.
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`10.27s`), `esbuild` JSX Mobile 2 file 0 lỗi.

### [30/11/2026 20:43] — Sửa Lỗi Toast Che Nút Chuyển Ngôn Ngữ (`EN`), Lưu Trạng Thái & Đồng Bộ Cổng WebSocket Local `:5000`
- **Loại**: Khắc phục lỗi phát hiện từ Browser Testing (`browser_test_issues.md`)
- **File**: `BE/search-api/index.js`, `BE/.env.example`, `FE/vite.config.js`, `FE/src/index.css`, `FE/src/App.jsx`, `FE/src/components/AdminSettingsModal.jsx`, `FE/src/components/IncidentNoteModal.jsx`, `browser_test_issues.md`, `tiendo.md`
- **Mô tả**:
  1. Cổng Backend & WebSocket (`index.js`, `.env.example`, `vite.config.js`): Khi chạy local ưu tiên `SEARCH_API_PORT` (`5000`) để FE chạy đúng `:3000` và BE chạy đúng `:5000` (Render vẫn dùng `PORT`); bổ sung proxy `/socket.io` (`ws: true`).
  2. Toast & Ngôn ngữ (`index.css`, `App.jsx`, `AdminSettingsModal.jsx`, `IncidentNoteModal.jsx`): Hạ `.toast-container` xuống `top: 4.65rem` + `pointer-events: none` tránh che nút Header khi có thông báo; lưu `lang`/`theme` vào `localStorage` và dịch đủ các nhãn modal còn sót sang `EN`.
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`11.28s`).

### [30/11/2026 18:38] — Gỡ Trần OpenSearch 10,000, Sửa Local Templates = 0, Light Mode Modal, DatePicker & Văn Bản Có Cấu Trúc
- **Loại**: Sửa lỗi OpenSearch (`track_total_hits`, Local Drain Mining) & Nâng cấp UX Modal / DatePicker / Nút đồng bộ (`opensearch_10k_templates_dates_modals_plan.md`)
- **File**: `BE/search-api/opensearchQueries.js`, `BE/tests/api_security.test.js`, `FE/src/custom_styles.css`, `FE/src/index.css`, `FE/src/components/UsersTab.jsx`, `FE/src/components/CronTab.jsx`, `FE/src/App.jsx`, `FE/src/components/AdminSettingsModal.jsx`, `FE/src/components/IncidentNoteModal.jsx`, `FE/src/components/PipelineHealthWidget.jsx`, `FE/src/components/TabHelpModal.jsx`, `FE/src/components/PasswordChangeModal.jsx`, `tiendo.md`
- **Mô tả**:
  1. Backend (`opensearchQueries.js`): Thêm `track_total_hits: true` cho tất cả truy vấn đếm tổng log thực vượt ngưỡng `10,000`; cải tiến `getDrainTemplates()` & `getKpiStats()` tự động trích xuất từ log thô OpenSearch và `log_du_phong` SQLite khi thiếu field `.keyword` ở Local.
  2. Light Mode & Văn bản sạch (`custom_styles.css`, `CronTab.jsx`, `App.jsx`): Đồng bộ `.modal-json-box` theo Light/Dark mode; chuyển Modal chi tiết `CronTab` và `Chi Tiết Dòng Log` sang hiển thị thẻ văn bản có cấu trúc (kèm nút chuyển `Dữ liệu gốc`).
  3. DatePicker, Nút & Chiều rộng Modal (`UsersTab.jsx`, `CronTab.jsx`, `index.css` & 5 Modal): Thay `<input type="date">` bằng `<CustomDateTimePicker />` + dải nút chọn nhanh (`1h`, `24h`, `7d`, `30d`), đồng bộ bộ nút `.users-action-pill btn-tone-*` và mở rộng chiều ngang các Modal (`540px–880px`, `width: 94%`).
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`6.54s`).

### [30/11/2026 18:03] — Bộ Lọc Xổ Xuống, Header Xanh Dịu Không Khe Trắng, Đồng Bộ Nút Màu, Fix Templates/CronTab Refresh, Toast & ENG/VI
- **Loại**: Hoàn thiện UI/UX bảng, Đa ngôn ngữ (ENG/VI), Toast JS & Chuẩn hóa Upload Cloudinary (`ui_polish_i18n_400_plan.md`)
- **File**: `BE/search-api/cloudinaryService.js`, `BE/search-api/index.js`, `FE/src/index.css`, `FE/src/components/UsersTab.jsx`, `FE/src/components/CronTab.jsx`, `FE/src/components/CronJobsModal.jsx`, `FE/src/components/SreMessengerModal.jsx`, `FE/src/components/PasswordChangeModal.jsx`, `FE/src/App.jsx`, `tiendo.md`
- **Mô tả**:
  1. Khắc phục HTTP 400: Chuyển upload Cloudinary sang `URLSearchParams`, nén/resize ảnh `<canvas>` (`512x512`) và validate trước trên `UsersTab.jsx`.
  2. Bảng & Bộ lọc (`index.css`, `UsersTab.jsx`, `CronTab.jsx`): Hạ màu xanh header bảng dịu hơn, sửa khe trắng subpixel bằng `border-collapse: separate`, bo góc 12px & hover nền xám + viền trái xanh giống tab Sự cố; đổi Bộ lọc sang panel xổ xuống ngay bên dưới thanh tìm kiếm và gắn màu theo chức năng cho từng nút (`height: 38px`); gỡ bỏ toàn bộ nhãn SQL trong ngoặc.
  3. Khắc phục logic & khoảng trắng (`CronTab.jsx`, `App.jsx`, `SreMessengerModal.jsx`, `PasswordChangeModal.jsx`): Tách riêng API/state `Làm mới` giữa Cron & Kiểm toán + sửa bug `CustomSelect`; giãn chiều cao thẻ `Khai phá Template`; gắn Toast cho nút Load ở Kênh SRE và toàn bộ tab; dịch đầy đủ **ENG/VI**.
- **Kết quả**: `BE npm test` đạt **14/14 pass**, `FE vite build` đạt **2341 modules** (`19.80s`).

### [29/11/2026 23:28] — Tài Khoản & CronTab Modal UX, Bảng Viền Xanh Hệ Thống, Cloudinary Avatar (Web/Mobile) & Kiểm Toán Thao Tác
- **Loại**: Nâng cấp UI/UX Quản trị, Lưu trữ ảnh Cloudinary Web/Mobile & Kiểm toán Cron (`UsersTab`, `CronTab`)
- **File**: `BE/database/sqlite.js`, `BE/search-api/cloudinaryService.js`, `BE/search-api/authService.js`, `BE/search-api/index.js`, `BE/.env.example`, `BE/tests/api_security.test.js`, `FE/src/index.css`, `FE/src/components/UsersTab.jsx`, `FE/src/components/CronTab.jsx`, `FE/src/App.jsx`, `Mobile/src/api/client.js`, `Mobile/src/context/AuthContext.js`, `Mobile/src/screens/profile/ProfileScreen.js`, `Mobile/src/screens/profile/UserManagementScreen.js`, `tiendo.md`, `kientruchethong.md`
- **Mô tả**:
  1. Backend & Cloudinary: Thêm cột `nguoi_dung.avatar_url`, dịch vụ ký upload ảnh `cloudinaryService.js`, API `PATCH /api/v1/auth/avatar` & `POST /api/v1/upload/avatar`, chuẩn hóa ISO timestamp cho `/api/v1/audit/logs` và `/api/v1/cron/history`.
  2. Web (`UsersTab.jsx` & `index.css`): Đồng bộ màu xanh dương `#0284c7` toàn hệ thống & đường viền ô bảng; sửa khoảng trắng ô tìm kiếm; tách Bộ lọc SQL + Tạo/Sửa/Xóa/Chi tiết thành Modal; hỗ trợ upload Avatar Cloudinary và gắn thông báo Toast trên tất cả nút bấm.
  3. Web (`CronTab.jsx` & `App.jsx`): Đưa Quản lý Cron Job thành tab con dưới `Báo cáo`, bỏ `"Quản Lý Tài Khoản"`/`"Quản Lý Cron Job"` khỏi menu nhỏ góc trên phải, xóa tên bảng SQL thừa và hoàn thiện bảng **Kiểm toán thao tác** đầy đủ `DD/MM/YYYY HH:mm:ss` + bộ lọc/chi tiết modal.
  4. Mobile App: Thêm chọn/upload ảnh đại diện Cloudinary (`expo-image-picker`) tại `ProfileScreen.js` và `UserManagementScreen.js`, đồng bộ `AuthContext.refreshProfile()`.
- **Kết quả**: `BE npm test` đạt **14/14 pass**, `FE vite build` đạt **2341 modules** (`24.43s`), `esbuild` Mobile JSX (`4/4` file) 0 lỗi.

### [29/11/2026 20:42] — Sidebar 2 Cấp (Báo Cáo), Breadcrumb Header, Nút Đăng Xuất Đáy Sidebar, Redesign UsersTab & Bỏ Hiệu Ứng Bóng
- **Loại**: Nâng cấp bố cục điều hướng & Tinh gọn UI/UX Web (`sidebar_breadcrumb_users_polish_plan.md`)
- **File**: `FE/public/favicon.svg`, `FE/src/index.css`, `FE/src/custom_styles.css`, `FE/src/components/UsersTab.jsx`, `FE/src/components/SreMessengerModal.jsx`, `FE/src/App.jsx`, `tiendo.md`
- **Mô tả**:
  1. Khắc phục 404 thiếu `FE/public/favicon.svg`; reset `activeTab='overview'` khi đăng xuất & đăng nhập mọi tài khoản; lọc chính chủ ở `unreadSreCount`.
  2. Cấu trúc lại Sidebar thành 2 cấp (`Tổng quan` bên ngoài + `Báo cáo` bấm đóng/mở với mũi tên xuống `ChevronDown`, đặt `Quản lý tài khoản` đầu tiên), thêm Breadcrumb `Trang chủ > Báo cáo > ... (?)` trên Header và đổi đáy Sidebar thành nút `Đăng Xuất`.
  3. Design lại `UsersTab.jsx` theo layout tối giản (thanh công cụ 1 hàng, bảng header nhấn, avatar tròn 2 chữ cái, nút icon nhỏ, Infinite Scroll); gỡ bỏ hiệu ứng bóng/shimmer khỏi Toast, Skeleton, Header, Live Dot, Badge & mở rộng full chiều rộng cho Tab Kênh Trao Đổi SRE.
- **Kết quả**: `FE vite build` đạt **2341 modules** (`10.46s`), `BE npm test` đạt **13/13 pass**.

### [29/11/2026 20:05] — Tab Tài Khoản Infinite Scroll, Sửa Lỗi UI/Light Mode, JSON 404 & Thông Báo Đẩy Mobile Firebase
- **Loại**: Nâng cấp UI/UX, Xử lý lỗi API/CORS-404 & Tích hợp Push Notification Mobile (`ui_tabs_contrast_404_fcm_plan.md`)
- **File**: `.gitignore`, `BE/database/sqlite.js`, `BE/search-api/pushService.js`, `BE/search-api/index.js`, `BE/.env.example`, `BE/tests/api_security.test.js`, `FE/src/config.js`, `FE/src/components/UsersTab.jsx`, `FE/src/components/AiAssistant.jsx`, `FE/src/components/SreMessengerModal.jsx`, `FE/src/components/IncidentNoteModal.jsx`, `FE/src/App.jsx`, `FE/src/index.css`, `Mobile/app.json`, `Mobile/package.json`, `Mobile/src/services/pushNotifications.js`, `Mobile/src/context/AuthContext.js`, `Mobile/src/navigation/RootNavigator.js`, `tiendo.md`, `kientruchethong.md`
- **Mô tả**:
  1. Backend & Lỗi 404/JSON: Thêm catch-all JSON 404 cho `/api/*`, thêm `safeParseJson` trên Web FE chặn lỗi `Unexpected token '<'`; bổ sung bảng `thiet_bi_thong_bao` & `pushService.js` gửi FCM HTTP v1 (`datn-ec0c7`), ẩn key Service Account vào `.gitignore`.
  2. Web UI/UX: Chuyển danh sách tài khoản thành Tab riêng `UsersTab.jsx` hỗ trợ **Cuộn vô hạn (Infinite Scroll)** `+12` dòng; sửa co dấu `>` 2 tab đầu (`flexShrink: 0`); đồng bộ chiều cao `38px` 2 nút RCA/SRE Chat; tối ưu tương phản thẻ Log Đính Kèm trong SRE Chat ở Light Mode.
  3. Mobile Push (Expo Go + FCM): Cài `expo-notifications`, cấu hình `com.logpulse.mobile` + `google-services.json`, tích hợp `GlobalNotificationBridge` + `/push/register` & `/push/unregister` theo đúng tài khoản đăng nhập để chống chồng thông báo.
- **Kết quả**: `BE npm test` đạt **13/13 pass**, `FE vite build` đạt **2341 modules**, `esbuild` kiểm tra JSX Mobile (3/3) 0 lỗi.

### [29/11/2026 19:25] — Quản Lý Tài Khoản (Web & Mobile), Giao Việc Sự Cố, SRE Chat 1-1 Messenger, Fix Gemini Vision 404 & Redesign Gmail
- **Loại**: Nâng cấp tính năng RBAC/SRE, Đồng bộ Web/Mobile & Sửa lỗi AI/Email (`iam_dm_gemini_email_plan.md`)
- **File**: `BE/database/sqlite.js`, `BE/search-api/authService.js`, `BE/search-api/incidentService.js`, `BE/search-api/index.js`, `BE/search-api/aiService.js`, `BE/search-api/alertService.js`, `BE/search-api/cronService.js`, `BE/.env.example`, `BE/tests/api_security.test.js`, `FE/src/components/UserManagementModal.jsx`, `FE/src/components/SreMessengerModal.jsx`, `FE/src/components/IncidentNoteModal.jsx`, `FE/src/App.jsx`, `Mobile/src/screens/profile/UserManagementScreen.js`, `Mobile/src/screens/profile/ProfileScreen.js`, `Mobile/src/navigation/AppStackNavigator.js`, `Mobile/src/components/SreMessengerModal.js`, `Mobile/src/components/AnomalyCard.js`, `Mobile/src/screens/anomalies/IncidentDetailScreen.js`, `tiendo.md`, `kientruchethong.md`
- **Mô tả**:
  1. Quản lý tài khoản (Admin CRUD): Bổ sung `GET/POST/PATCH/DELETE /api/v1/users` (chặn tự xóa/hạ quyền Admin cuối, ghi kiểm toán SQLite), màn Web `UserManagementModal.jsx` và màn Mobile Stack `UserManagementScreen.js`.
  2. Giao việc sự cố (`nguoi_phu_trach`): Thêm migration cột `nguoi_phu_trach` trên `su_co`, endpoint `PATCH /api/v1/anomalies/:id/assignee` và UI chọn/hiển thị người phụ trách trên Web & Mobile.
  3. SRE Messenger 1-1: Thêm cột `nguoi_nhan` trên `tin_nhan_noi_bo`, `GET /api/v1/chat/users`, route room Socket.IO `user:<username>` cho tin nhắn riêng tư và nâng cấp giao diện 2 cột Messenger trên Web + Danh sách hội thoại ↔ Phòng chat trên Mobile.
  4. Gemini Vision & Email SRE: Cập nhật chuỗi Gemini sang `gemini-3.8-flash` / `gemini-3.6-flash` / `gemini-3.5-flash-lite` (lọc bỏ `gemini-2.0-flash` khai tử); thiết kế lại HTML email trong `alertService.js` & `cronService.js` theo phong cách tối giản kỹ thuật chống XSS.
- **Kết quả**: `BE` `npm test` đạt **12/12 pass**, `FE` `vite build` đạt **2341 modules**, `esbuild` kiểm tra JSX Mobile (6/6 file mới/sửa) 0 lỗi.

### [28/11/2026 21:10] — Khắc Phục AI Fallback, Cloud Log Streamer, SMTP `.env`, Lưu Lịch Sử Chat & 5 Tab Di Động Web
- **Loại**: Sửa lỗi Deploy Cloud & Tối ưu UX Web (`web_deploy_and_ux_fixes_plan.md`)
- **File**: `BE/search-api/aiService.js`, `BE/search-api/index.js`, `BE/database/sqlite.js`, `BE/search-api/alertService.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `FE/src/index.css`, `FE/src/components/AiAssistant.jsx`, `FE/src/components/SreMessengerModal.jsx`, `tiendo.md`
- **Mô tả**:
  1. Backend: Nâng cấp `aiService.js` fallback đa model Groq & Gemini kèm chi tiết lỗi; tự bật `startCloudLogStreamer()` trên Render (`RENDER=true`); đồng bộ seed/fallback SMTP & Discord từ `.env` vào SQLite/`alertService.js`.
  2. Web FE: Bỏ auto-search debounce khi đổi bộ lọc (`App.jsx`); thêm nút phát 35 log mẫu ở empty state `templates`; bấm Card Pipeline mở tab `pipeline`; rút gọn `.mobile-bottom-nav` xuống 5 tab phẳng giống Mobile (`Tổng quan`, `Sự cố`, `Tra cứu`, `Trao đổi`, `Tài khoản`).
  3. Lưu lịch sử chat: Persist tin nhắn `AiAssistant.jsx` (`logpulse_ai_chat_*`) và cache hợp nhất `SreMessengerModal.jsx` (`logpulse_sre_chat_cache`) qua `localStorage`.
- **Kết quả**: `BE` `npm test` đạt **11/11 pass**, `FE` `vite build` 2340 modules.

### [26/11/2026 14:48] — Hoàn Thiện Các Task Còn Tồn Đọng Từ `AUDIT_REPORT.md` (ML API, Rate-Limit, Export CSV, Mobile Stack Wiring)
- **Loại**: Bảo mật, Tích hợp ML, Đồng bộ Web/Mobile & Kiểm thử (`AUDIT_REPORT.md` Nhóm A/B/C còn lại)
- **File**: `BE/database/sqlite.js`, `BE/search-api/pipelineMetrics.js`, `BE/search-api/aiService.js`, `BE/search-api/index.js`, `BE/search-api/cronService.js`, `BE/anomaly-engine/ml-models/train_and_evaluate.py`, `BE/index.js`, `BE/.env.example`, `BE/tests/api_security.test.js`, `start_all.bat`, `FE/src/App.jsx`, `FE/src/components/AdminSettingsModal.jsx`, `Mobile/src/screens/profile/ProfileScreen.js`, `Mobile/src/screens/profile/ChangePasswordScreen.js`, `Mobile/src/screens/profile/AdminSettingsScreen.js`, `tiendo.md`
- **Mô tả**:
  1. Backend: Cập nhật seed `anomalyThreshold='0.75'`, bỏ `120ms` cứng ở `pipelineMetrics.js`, chuẩn hóa model AI + xóa `**` trong `explainLog()`, bổ sung Security Headers, `authLimiter`/`aiLimiter` (`429`), bảo vệ `/export/csv` bằng JWT và hàm `stopCronJobs()`.
  2. ML & Launcher: Cập nhật `evaluate_isolation_forest()` fit trên mẫu Normal, tích hợp khởi chạy `ml_api.py` vào `BE/index.js`, cập nhật `start_all.bat` (xóa dòng Quick Login, thêm `:8000`).
  3. Web FE: Nối `handleExportCsv` gọi API `/export/csv`, thêm nút CSV ở Tab Search & `AdminSettingsModal`, sửa khung giờ SRE động từ Heatmap, thay 4 checkbox gốc bằng `ToggleSwitch`.
  4. Mobile: Nối `ProfileScreen.js` điều hướng sang `ChangePasswordScreen` & `AdminSettingsScreen` (bỏ 2 Modal trùng), bổ sung cấu hình `anomalyThreshold`/`alertKeywords`/`dailyDigestEnabled`/`autoCleanupEnabled` theo chuẩn `desgin.md`.
- **Kết quả**: `BE` `npm test` đạt **10/10 pass** (`4.4s`), `FE` `vite build` đạt **2340 modules** (`5.94s`), `python -m py_compile` & `esbuild` Mobile (**27/27**) 0 lỗi.

### [26/11/2026 14:28] — Loại Bỏ Toàn Bộ File `.md` Khỏi Đồ Thị `graphify-out/graph.html`
- **Loại**: Cấu hình trực quan hóa kiến trúc (`graphify`)
- **File**: `.graphifyignore`, `graphify-out/graph.json`, `graphify-out/graph.html`, `graphify-out/GRAPH_REPORT.md`, `tiendo.md`
- **Mô tả**: Tạo `.graphifyignore` loại trừ `*.md` và `**/*.md`, chạy `graphify update .` để cắt bỏ 177 node từ 10 file `.md` khỏi sơ đồ.
- **Kết quả**: Đồ thị còn `597 nodes`, `1312 edges`, `25 communities`; kiểm tra `graph.json` và `graph.html` đạt 0 node `.md`.

### [26/11/2026 14:22] — Chuẩn Hóa Giao Diện Mobile Theo `desgin.md` & Cơ Cấu Lại 5 Tab Phẳng
- **Loại**: Cải tiến giao diện & Điều hướng Mobile (UI/Navigation Refactor, giữ nguyên codebase logic)
- **File**: `Mobile/src/theme/colors.js`, `Mobile/src/navigation/MainTabNavigator.js`, `Mobile/src/navigation/AppStackNavigator.js`, `Mobile/src/screens/chat/SreChatScreen.js`, `Mobile/src/components/CustomTabBar.js`, `Mobile/src/components/SreMessengerModal.js`, `Mobile/src/components/FloatingAiAssistant.js`, `Mobile/src/components/SvgLineChart.js`, `Mobile/src/components/KpiCard.js`, `Mobile/src/components/PipelineHealthCard.js`, `Mobile/src/components/AnomalyCard.js`, `Mobile/src/screens/home/DashboardScreen.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `Mobile/src/screens/anomalies/IncidentDetailScreen.js`, `Mobile/src/screens/quickAction/QuickActionScreen.js`, `Mobile/src/screens/templates/DrainTemplatesScreen.js`, `Mobile/src/screens/auth/LoginScreen.js`, `Mobile/src/screens/profile/ProfileScreen.js`, `tiendo.md`
- **Mô tả**:
  1. Áp dụng bảng màu và quy chuẩn tối giản Apple (`desgin.md`): 1 accent `#0066cc` / `#0071e3`, nền `#ffffff`/`#f5f5f7`/`#272729`/`#000000`, bo góc `8/11/18/pill`, bỏ shadow/elevation card-tab và `LinearGradient` biểu đồ.
  2. Giữ đúng 5 tab phẳng tại thanh điều hướng dưới (`Tổng quan`, `Sự cố`, `Tra cứu`, `Trao đổi`, `Tài khoản`) và chuyển `Templates` sang Stack mở từ thẻ `Mẫu Drain` trên Dashboard.
  3. Loại bỏ các icon/nhãn mang màu sắc AI (`Zap`, `Cpu`, nhãn `Trợ Lý AI`) sang icon và nhãn kỹ thuật trung tính.
- **Kết quả**: `esbuild` JSX transform toàn bộ 27 file `Mobile/src` đạt 0 lỗi, 0 icon AI/emoji/gradient tồn đọng.

### [26/11/2026 12:53] — Gỡ Bỏ Nút Quick Login Trên Web & Mobile
- **Loại**: Bảo mật & Chuẩn hóa UX đăng nhập (Auth UX Hardening)
- **File**: `FE/src/components/LoginModal.jsx`, `Mobile/src/screens/auth/LoginScreen.js`, `tiendo.md`
- **Mô tả**: Loại bỏ các nút điền nhanh tài khoản `admin`/`viewer` trên cả Web và Mobile, buộc người dùng tự nhập thông tin đăng nhập; cập nhật placeholder Mobile thành `"Nhập tên tài khoản"`.
- **Kết quả**: `FE` `vite build` và `esbuild` kiểm tra Mobile JSX đạt 0 lỗi.
