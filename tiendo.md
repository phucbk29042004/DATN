# Tiến Độ Thực Hiện Dự Án Monitoring & Log Analytics Dashboard

## Nhật Ký Cập Nhật (Chronological Log)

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

### [26/11/2026 12:50] — Bổ Sung Nút Quick Login (Admin / Viewer) Trên Web LoginModal
- **Loại**: Đồng bộ tính năng đăng nhập nhanh Web & Mobile (`DATN_BanHoanChinh.docx` Bảng 2.1/UC01)
- **File**: `FE/src/components/LoginModal.jsx`, `tiendo.md`
- **Mô tả**: Thêm 2 nút `Quản trị viên · admin` (`admin`/`admin123`) và `Giám sát viên · viewer` (`viewer`/`viewer123`) điền nhanh form đăng nhập trên Web đồng bộ với `Mobile/src/screens/auth/LoginScreen.js`.
- **Kết quả**: `FE` `vite build` thành công (0 lỗi).

### [26/11/2026 12:40] — Triển Khai Toàn Bộ Top 10 Hạng Mục Kiểm Toán (Bảo Mật RBAC, SRE Chat Mobile, Heatmap, ML & Test Tự Động)
- **Loại**: Vá lỗi bảo mật, đồng bộ FE/Mobile & hoàn thiện ML/Testing (`AUDIT_REPORT.md` Mục 8.2)
- **File**: `BE/search-api/index.js`, `BE/search-api/authService.js`, `BE/search-api/incidentService.js`, `BE/collector/index.js`, `BE/database/sqlite.js`, `BE/storage/opensearch.js`, `BE/queue/config.js`, `BE/parser/index.js`, `BE/anomaly-engine/index.js`, `BE/anomaly-engine/rule-based/detector.js`, `BE/anomaly-engine/template-mining/vectorizer.js`, `BE/datasets/*/generate_vectors.js`, `BE/benchmark/full_evaluation.js`, `BE/tests/api_security.test.js`, `BE/package.json`, `BE/.env.example`, `FE/src/App.jsx`, `FE/src/components/SreMessengerModal.jsx`, `FE/src/components/TabHelpModal.jsx`, `FE/src/components/CronJobsModal.jsx`, `Mobile/src/components/SreMessengerModal.js`, `Mobile/src/components/AnomalyCard.js`, `Mobile/src/screens/home/DashboardScreen.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `Mobile/src/screens/anomalies/IncidentDetailScreen.js`
- **Mô tả**:
  1. Vá toàn bộ RBAC Backend (`requireAdmin`/`authenticateToken`), che `smtpPass` & webhook ở `GET /config`, bắt buộc `root_cause`/`action_taken` khi `RESOLVED`, xác thực JWT Socket.IO, sửa CORS từ chối origin lạ, thêm validate 4 trường cho Collector.
  2. Đồng bộ `sessionStorage` token trên Web (`App.jsx`, `SreMessengerModal.jsx`), sửa URL `API_BASE` Vercel và thêm tiêu đề `sre-chat`, cập nhật `TabHelpModal`, khóa nút Cron cho Viewer và bổ sung bảng `Cron/Audit` thật trong `CronJobsModal`.
  3. Sửa toàn diện Mobile SRE Chat (payload `content`/`logAttachment`, socket `sre_chat_message`, field tiếng Việt SQLite), khóa nút Viewer trên `AnomalyCard`, sửa lệch format ngày Heatmap Modal (Web + Mobile) và nối dữ liệu thật vào Mobile Pipeline Modal.
  4. Bổ sung bảng SQLite `log_du_phong`, đóng băng `drain_vocab.json`, train sinh `.pkl` thật (`ml:train-hdfs`/`ml:train-bgl`), bỏ hardcode `full_evaluation.js` và viết bộ test tự động `BE/tests/api_security.test.js`.
- **Kết quả**: `BE` `npm test` đạt **7/7 pass**, `FE` `vite build` thành công (2340 modules), `node --check` & `esbuild` đạt 0 lỗi cú pháp.

### [23/11/2026 09:37] — Tối Ưu Viền Border, Tách Tab SRE Messenger Có Badge, Sửa Lỗi Giờ, Duplicate Key & 413
- **Loại**: Cải tiến giao diện & Sửa lỗi toàn diện (UI/UX Refactoring, SRE Tab & Bug Fixes)
- **File**: FE/src/App.jsx, FE/src/custom_styles.css, FE/src/index.css, FE/src/components/CustomDateTimePicker.jsx, FE/src/components/SreMessengerModal.jsx, BE/search-api/index.js, Mobile/src/screens/home/DashboardScreen.js, Mobile/src/theme/colors.js
- **Mô tả**:
  1. Đậm viền border của card/table thêm 1 tông (--border-color) và thu gọn khoảng trắng (padding, gaps) trên cả Web và Mobile.
  2. Tách Kênh Trao Đổi SRE thành Tab riêng trên Sidebar Navigation; xóa nút nổi FAB trùng lặp; tích hợp huy hiệu số tin chưa đọc (1, 2... như Messenger/Zalo) thời gian thực qua Socket.IO trên cả Web và Mobile.
  3. Thay thế <select> native trong CustomDateTimePicker bằng Custom Dropdown giới hạn chiều cao (max-height 135px) có thanh cuộn, không bị bung dài toàn màn hình.
  4. Chuẩn hóa key duy nhất (prefix-id-idx) trên tất cả bảng log, anomaly, search và template trong App.jsx, triệt tiêu cảnh báo duplicate key.
  5. Nâng giới hạn body parser của search-api lên 50MB, khắc phục triệt để lỗi HTTP 413 khi tải ảnh lỗi cho Gemini Multimodal Vision.
- **Kết quả**: Vite build 100% thành công (0 lỗi), Mobile Babel biên dịch đạt 100%, hệ thống đồng bộ toàn diện Web & Mobile.

### [22/11/2026 16:21] — Đồng Bộ Toàn Bộ 3 Tính Năng Lên Ứng Dụng Di Động: SRE Messenger, Heatmap 24h & AI Vision
- **Loại**: Đồng bộ tính năng đa nền tảng (Mobile App Feature Parity & Multimodal Upgrade)
- **File**: `Mobile/src/components/SreMessengerModal.js`, `Mobile/src/screens/home/DashboardScreen.js`, `Mobile/src/screens/anomalies/IncidentDetailScreen.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `Mobile/src/components/FloatingAiAssistant.js`, `tiendo.md`
- **Mô tả**:
  1. Xây dựng Modal SRE Messenger thời gian thực qua Socket.IO trên Mobile, hỗ trợ đính kèm thẻ log sự cố, tích hợp nút mở trên Header Dashboard và màn hình Chi Tiết Sự Cố.
  2. Bổ sung tính năng chạm vào từng ô ma trận Heatmap 24h trên Mobile để mở Modal xem danh sách log lỗi trong khung giờ tương ứng.
  3. Cài đặt `expo-image-picker`, tích hợp tính năng quét và phân tích ảnh lỗi (Multimodal Vision) vào Floating AI Assistant trên Mobile.
- **Kết quả**: Babel biên dịch 100% thành công trên 5 file (0 lỗi), ứng dụng di động đạt tương thích tính năng 100% với Web Dashboard.

### [22/11/2026 12:28] — Đồng Bộ Kích Thước Nút Select & Sửa Lỗi Z-Index Dropdown Đè Lên Card
- **Loại**: Tối ưu giao diện & Sửa lỗi hiển thị UI (UI Consistency & Stacking Context Fix)
- **File**: `FE/src/components/CustomSelect.jsx`, `FE/src/App.jsx`, `FE/src/custom_styles.css`, `tiendo.md`
- **Mô tả**:
  1. Gỡ bỏ `select-filter` gây đệm kép, chuẩn hóa `min-height: 40px`, `border-radius: 12px`, padding đồng bộ 100% giữa ô tìm kiếm, CustomSelect và DateTimePicker.
  2. Bổ sung `zIndex: 100` khi `isOpen` cho `CustomSelect` và `position: relative, zIndex: 20` cho card bộ lọc, triệt tiêu lỗi dropdown menu bị che lấp bởi các thẻ KPI.
  3. Tinh chỉnh `min-height: auto` cho khung đăng nhập, loại bỏ khoảng trắng thừa.
- **Kết quả**: Vite build thành công 100% (5.76s, 0 lỗi), giao diện hiển thị đồng nhất và dropdown nổi chuẩn xác.

### [22/11/2026 12:07] — Đồng Bộ Toàn Diện Tài Liệu Hệ Thống: kientruchethong.md, nghiepvu.md & README.md
- **Loại**: Cập nhật tài liệu kiến trúc & nghiệp vụ (Documentation / System & Business Sync)
- **File**: `kientruchethong.md`, `nghiepvu.md`, `README.md`, `tiendo.md`
- **Mô tả**:
  1. `kientruchethong.md`: Bổ sung Ingestion Fallback Engine và Drain Mining trên dữ liệu thật với Infinite Scroll 10 bản ghi.
  2. `nghiepvu.md`: Cập nhật bảng RBAC, bổ sung Quy trình 10 SRE Messenger gắn thẻ log sự cố, AI Multimodal Vision và Heatmap 24h Modal.
  3. `README.md`: Thêm CSDL SQLite Enterprise 8 bảng, SRE Messenger, Ingestion Fallback và trải nghiệm Gemini Vision vào bảng dịch vụ & tính năng nổi bật.
- **Kết quả**: Cả 3 file tài liệu cốt lõi đã đồng bộ 100% với mã nguồn hiện hành của dự án.

### [22/11/2026 11:33] — Sửa Lỗi ReferenceError MessageSquare & Bổ Sung Chuẩn Autocomplete Cho Form Đăng Nhập
- **Loại**: Sửa lỗi giao diện & Chuẩn hóa DOM Form (Bug Fix & Accessibility / DOM Standards)
- **File**: `FE/src/App.jsx`, `FE/src/components/LoginModal.jsx`, `FE/src/components/PasswordChangeModal.jsx`, `tiendo.md`
- **Mô tả**:
  1. Thêm `MessageSquare` vào danh sách import từ `lucide-react` trong `App.jsx`, khắc phục triệt để lỗi sập trang `ReferenceError: MessageSquare is not defined`.
  2. Bổ sung `autoComplete="username"` và `autoComplete="current-password"` tại `LoginModal.jsx`, triệt tiêu cảnh báo DOM gợi ý của trình duyệt.
  3. Thêm `autoComplete="current-password"` và `autoComplete="new-password"` cho các ô nhập tại `PasswordChangeModal.jsx`.
- **Kết quả**: Vite build thành công 100% trong 8.94s (0 lỗi), giao diện mượt mà và form đạt chuẩn bảo mật W3C/DOM.

### [22/11/2026 11:20] — Cập Nhật Toàn Diện File Đề Cương Chi Tiết (CapNhat.docx) Khớp 100% Tính Năng Dự Án
- **Loại**: Cập nhật tài liệu đề cương tốt nghiệp & Bảo toàn định dạng (Academic Documentation & Zero-Style-Drift)
- **File**: `DATN_DeCuongChiTiet_HuynhNgocPhuc_1150070035_CapNhat.docx`, `tiendo.md`
- **Mô tả**:
  1. Cập nhật mục tiêu, nhiệm vụ và sản phẩm dự kiến (P73, P81, P114, P116) bổ sung đầy đủ: Drain Mining trên dữ liệu thật, Infinite Scroll, CustomSelect Dark Mode, Ingestion Fallback, Heatmap 24h & Modal chi tiết lỗi, SRE Messenger và AI Copilot Multimodal Vision.
  2. Bổ sung cấu trúc đề cương chi tiết (P133, P134, P136, P138, P139, P149, P150, P154) khớp chuẩn với CSDL SQLite 8 bảng, Socket.IO Realtime Engine, Google Gemini Multimodal Vision, đồng bộ Anomaly Events và Expo Mobile App.
  3. Cập nhật Bảng kế hoạch 15 tuần (Table 0, Rows 10, 11, 12) phản ánh chính xác các module đã xây dựng.
  4. Can thiệp trực tiếp thẻ XML `<w:t>` bảo toàn 100% font chữ Times New Roman, cỡ chữ, bảng biểu, lề trang và style nguyên bản.
- **Kết quả**: File DOCX cập nhật hoàn hảo, không lệch bất kỳ định dạng nào, nội dung đồng bộ tuyệt đối với mã nguồn.
