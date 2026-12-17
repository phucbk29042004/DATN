# Tiến Độ Thực Hiện Dự Án Monitoring & Log Analytics Dashboard

## Nhật Ký Cập Nhật (Chronological Log)

### [17/12/2026 23:46] — Bổ Sung Hướng Dẫn Graphify Vào `CLAUDE.md`
- **Loại**: Cập nhật tài liệu hướng dẫn AI Agent
- **File**: `CLAUDE.md`, `tiendo.md`
- **Mô tả**: Thêm cách truy vấn graphify (từ khóa tiếng Anh/tên hàm, `explain`, `path`, xử lý `TRUNCATED`), lưu ý đồ thị không chứa `.md` và đường dẫn tới skill `/graphify`.
- **Kết quả**: Đã chạy thử các lệnh ví dụ trên đồ thị hiện tại.

### [17/12/2026 23:43] — Tạo `CLAUDE.md` Cho Claude Code
- **Loại**: Bổ sung tài liệu hướng dẫn AI Agent
- **File**: `CLAUDE.md`, `tiendo.md`
- **Mô tả**: Tự nạp `rule.md` và `graphify.md`; thêm giới thiệu dự án, cấu trúc, luồng dữ liệu, lệnh thường dùng, điểm dễ làm hỏng và danh mục tài liệu.
- **Kết quả**: Đã đối chiếu cổng và lệnh với code thực tế.

### [17/12/2026 23:36] — Sửa Lỗi Mất Log Khi Parser Worker Bị Sập Giữa Lô
- **Loại**: Khắc phục lỗi mất dữ liệu (Backend)
- **File**: `BE/parser/index.js`, `BE/parser/batchBuffer.js`, `BE/storage/opensearch.js`, `BE/tests/api_security.test.js`, `kientruchethong.md`, `tiendo.md`
- **Mô tả**:
  1. Job BullMQ chỉ hoàn thành sau khi lô đã lưu vào OpenSearch/SQLite; lưu lỗi thì job thất bại để BullMQ thử lại (tối đa 3 lần). Tăng `concurrency` `5` → `20` để lô vẫn đủ 10 log.
  2. `bulkIndexLogs()` trả thêm `unsaved` (log chưa nằm trong cả OpenSearch lẫn SQLite).
- **Kết quả**: `BE npm test` đạt **21/21 pass**. Tắt ngang parser với 25 log (Redis thật, OpenSearch giả lập): code cũ mất `25/25`, code mới giữ đủ `25/25`, không ghi trùng, phục hồi sau khoảng `64 giây`.

### [12/12/2026 09:47] — Tạo `BE/requirements.txt` Cho ML API & Huấn Luyện Mô Hình
- **Loại**: Bổ sung danh sách thư viện Python chuẩn theo hồ sơ nộp ĐATN
- **File**: `BE/requirements.txt`, `README.md`, `tiendo.md`
- **Mô tả**: Tạo `BE/requirements.txt` liệt kê 6 thư viện dùng trực tiếp trong `ml_api.py` và `train_and_evaluate.py` (`fastapi`, `uvicorn`, `pydantic`, `scikit-learn`, `joblib`, `numpy`) kèm ghi chú phiên bản kiểm chứng trên Python 3.14; bổ sung lệnh `pip install -r requirements.txt` vào `README.md`.
- **Kết quả**: Xác minh import đủ 6 gói thành công trên môi trường Python hiện tại.

### [12/12/2026 09:20] — Đồng Bộ Hóa Toàn Bộ Tài Liệu `.md` Theo Hệ Thống Thực Tế
- **Loại**: Cập nhật tài liệu dự án (`README.md`, `nghiepvu.md`, `PROJECT_CONTEXT.md`, `Mobile/README.md`, `kientruchethong.md`)
- **File**: `README.md`, `nghiepvu.md`, `PROJECT_CONTEXT.md`, `Mobile/README.md`, `kientruchethong.md`, `tiendo.md`
- **Mô tả**:
  1. `README.md` & `Mobile/README.md`: Cập nhật SQLite `11 bảng`, hướng dẫn chạy Mobile Expo, các benchmark mới, quyền Viewer ACK, gom 30p, SLA 15p, đa môi trường, Backup SQLite, Notification Center, Push FCM, Export `.xlsx`, ẩn mật khẩu mẫu lộ thiên.
  2. `nghiepvu.md` & `PROJECT_CONTEXT.md`: Đổi `CSV` → `.xlsx`, `Telegram Bot` → Discord/Gmail/FCM, `Z > 3` → `Z > 2.5`, cập nhật model Groq/Gemini + che secret `***REDACTED***`, xóa email cá nhân, đồng bộ roadmap `16 tuần` và số liệu thực nghiệm.
  3. `kientruchethong.md`: Chỉnh tên model Gemini dự phòng khớp `aiService.js` (`gemini-2.5-flash` / `gemini-3.6-flash`); giữ nguyên `desgin.md` theo yêu cầu.
- **Kết quả**: Không còn nội dung lỗi thời hay lộ thông tin nhạy cảm trong hệ thống tài liệu `.md`.

### [10/12/2026 01:25] — Rà Soát `v7.docx` & Viết Lại Tự Nhiên `BaoCaoGiaiTrinh_DATN_HoanChinh.docx`
- **Loại**: Rà soát `DATN_BanHoanChinh_v7.docx` & Viết lại bảng giải trình GVHD (`BaoCaoGiaiTrinh_DATN_HoanChinh.docx`)
- **File**: `DATN_BanHoanChinh_v7.docx`, `BaoCaoGiaiTrinh_DATN_HoanChinh.docx`, `tiendo.md`
- **Mô tả**:
  1. Xác nhận `DATN_BanHoanChinh_v7.docx` đã dọn sạch dòng trống `bang` (`BAD_STYLES = []`, `0` lỗi XML, `3` OMML, `35` hình, `17` bảng).
  2. Sửa lỗi tiêu đề mẫu gốc (`CHỈNH SỬA ĐỒ ÁN`), bỏ gạch đầu dòng lẻ ở Mục II, và viết lại 12 dòng giải trình bằng văn phong sinh viên tự nhiên (`0` dấu `—`, `0` tên hàm JS), khớp số trang `v7.docx`.
- **Kết quả**: `BaoCaoGiaiTrinh_DATN_HoanChinh.docx` đạt `XML_ERRORS = 0`, 13 dòng bảng.

### [09/12/2026 10:15] — Rà Soát `v6.docx` & Hoàn Thiện Báo Cáo Giải Trình Chỉnh Sửa ĐATN
- **Loại**: Rà soát tài liệu báo cáo (`DATN_BanHoanChinh_v6.docx`) & Hoàn thiện biểu mẫu giải trình GVHD (`BaoCaoGiaiTrinh_DATN_HoanChinh.docx`)
- **File**: `DATN_BanHoanChinh_v6.docx`, `BaoCaoGiaiTrinh_DATN_HoanChinh.docx`, `tiendo.md`
- **Mô tả**:
  1. Rà soát toàn diện `DATN_BanHoanChinh_v6.docx` (XML, OMML, 17 bảng, 35 hình, TOC và đồng bộ số liệu `109.216` / `775 log/s` / `1.229 ms`).
  2. Điền đầy đủ và trung thực `BaoCaoGiaiTrinh_DATN_HoanChinh.docx` (giữ nguyên style `Mau baocaogiai_trinh_DATN.docx`) đối chiếu đủ 12 hạn chế GVHD kèm số trang `v6.docx`, phân tách rõ `Đã sửa` (9 mục) vs `Sửa một phần` (3 mục: tải cụm phân tán, MTTR thực địa SRE, đánh giá AI trên nhãn chuyên gia quy mô lớn) và Mục II bổ sung bảo mật log + Notification Center.
- **Kết quả**: File xuất hợp lệ (`XML_ERRORS = 0`, 13 dòng bảng giải trình).

### [08/12/2026 17:35] — Hoàn Thiện Chịu Lỗi 4 Thành Phần, AI Copilot 15 Ca & Xuất Báo Cáo Word `v5` (OMML + Word COM)
- **Loại**: Bổ sung các khoảng trống cuối theo góp ý GVHD (`remaining_gaps_completion_plan.md`)
- **File**: `BE/collector/index.js`, `BE/benchmark/e2e_and_fault_benchmark.js`, `BE/benchmark/eval_ai_copilot.js`, `BE/tests/api_security.test.js`, `DATN_BanHoanChinh_v5.docx`, `tiendo.md`, `kientruchethong.md`
- **Mô tả**:
  1. Bổ sung `enqueueWithTimeout()` (`2,5s`) + `persistFallbackLogs()` tại Collector: khi Redis ngắt kết nối, ghi trực tiếp SQLite `log_du_phong` trả HTTP `202` (`TC19` pass).
  2. Chạy benchmark chịu lỗi 4 thành phần (`Redis` 25/25 `202`, `OpenSearch` 50/50 replay `95` docs `0` trùng, `Collector` 20/20 Direct SQLite, `ML API` hạ cấp `ml_api_unavailable`) đạt **`0%` mất log**; mở rộng `eval_ai_copilot.js` đạt `11/11` (`100%`) che secret, `15/15` khớp miền RCA qua `groq` (`1.692 ms` TB) và `2/2` kiểm tra chống ảo giác.
  3. Xuất `DATN_BanHoanChinh_v5.docx` (giữ nguyên style `v4`): thêm 3 công thức Word Equation (`OMML` `<m:oMath>`) tại Mục `3.2.5`/`3.2.6`, mã giả phát hiện đa tầng, `TC19`, `Bảng 3.10`, `Bảng 3.11`, cập nhật `3 TOC` + `173 Fields` (`75` trang) qua Word COM (`0` lỗi XML).
- **Kết quả**: `BE npm test` đạt **19/19 pass**, `0` fail, `0` skipped.

### [07/12/2026 23:00] — Hoàn Thiện Nghiệp Vụ SRE Nâng Cao: Đa Môi Trường, Gom Sự Cố (30p), Leo Thang SLA (15p) & Backup/Restore SQLite (Ưu Tiên 2)
- **Loại**: Bổ sung nghiệp vụ SRE theo góp ý GVHD trên Backend + Web Dashboard + Mobile App (`priority2_sre_features_plan.md`)
- **File**: `BE/database/sqlite.js`, `BE/parser/normalizer.js`, `BE/collector/index.js`, `BE/search-api/opensearchQueries.js`, `BE/search-api/incidentService.js`, `BE/search-api/alertService.js`, `BE/search-api/cronService.js`, `BE/search-api/index.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `FE/src/components/AdminSettingsModal.jsx`, `FE/src/components/IncidentNoteModal.jsx`, `Mobile/src/components/AnomalyCard.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `Mobile/src/screens/anomalies/IncidentDetailScreen.js`, `Mobile/src/screens/profile/AdminSettingsScreen.js`, `tiendo.md`, `kientruchethong.md`
- **Mô tả**:
  1. Quản lý đa môi trường (`environment`): chuẩn hóa `production`/`staging`/`development` tại Collector, Normalizer & OpenSearch/Fallback queries; thêm lọc & badge `PROD`/`STG`/`DEV` trên cả Web và Mobile.
  2. Gom nhiều log thành 1 sự cố & Leo thang SLA: bổ sung `correlateAnomalyToIncident()` (cửa sổ `30 phút`, tăng `occurrence_count`, lưu `related_log_ids`) và `checkAndEscalateOverdueIncidents()` (quá `15 phút` tự nâng lên `P1`, gửi Discord/Email/Notification Center); hiển thị badge `xN` và `ESCALATED` trên Web/Mobile.
  3. Sao lưu & Phục hồi SQLite: thêm `createDatabaseBackup()` (`db.backup()` WAL-safe), `listDatabaseBackups()`, `restoreDatabaseFromBackup()` (tự snapshot `pre_restore_*` trước khi ghi đè) cùng giao diện quản trị trên cả Web (`AdminSettingsModal`) và Mobile (`AdminSettingsScreen`).
- **Kết quả**: `BE npm test` đạt **18/18 pass** (`6.77s`), `FE vite build` đạt **2341 modules** (`46.54s`), `esbuild` Mobile JSX (`4/4` file) 0 lỗi.

### [07/12/2026 22:25] — Chuẩn Hóa Công Thức Hybrid 3 Tầng, Che Secret Trước AI, Tải Loghub Chuẩn & Chạy Lại Toàn Bộ Thực Nghiệm (Ưu Tiên 1)
- **Loại**: Nâng cấp lõi thuật toán, Bảo mật AI, Phục hồi OpenSearch Fallback & Đánh giá thực nghiệm (`priority1_experiments_and_core_fixes_plan.md`)
- **File**: `BE/anomaly-engine/index.js`, `BE/anomaly-engine/template-mining/drain.js`, `BE/anomaly-engine/ml-models/train_and_evaluate.py`, `BE/datasets/hdfs/*`, `BE/datasets/bgl/*`, `BE/parser/normalizer.js`, `BE/parser/index.js`, `BE/search-api/aiService.js`, `BE/storage/opensearch.js`, `BE/search-api/cronService.js`, `BE/benchmark/full_evaluation.js`, `BE/benchmark/e2e_and_fault_benchmark.js`, `BE/benchmark/eval_ai_copilot.js`, `BE/tests/api_security.test.js`, `BE/package.json`, `tiendo.md`
- **Mô tả**:
  1. Thống nhất công thức `computeHybridAnomalyScore()`, `Drain simThreshold=0.5` (cây 3 tầng), `Z-Score=2.5`, `anomalyThreshold=0.75`; sửa `train_and_evaluate.py` chuyển Isolation Forest sang TF-IDF Unsupervised và tách 30% test holdout công bằng cho cả 5 phương pháp.
  2. Tải dữ liệu Loghub chính thức (`BGL_2k`, `HDFS_2k`, `HDFS_100k_seq` với `7,940` sequences); che dữ liệu nhạy cảm trước khi gọi Groq/Gemini (`sanitizeAiPayloadText`/`maskSensitiveData`), cập nhật model Groq/Gemini còn hiệu lực (`openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `gemini-2.5-flash`) + nâng `maxOutputTokens`/`timeout` cho RCA (`1,164 ms`), và thêm `replayPendingFallbackLogs()` tự đồng bộ bảng `log_du_phong` mỗi 60s.
  3. Đo lại thực nghiệm: Drain Grouping Accuracy **95.75%** (HDFS_2k) / **96.25%** (BGL_2k); Hybrid 3-Tier F1 **0.7600** (HDFS_100k) và **0.9143** (BGL_2k); Che secret AI **100%** (`9/9`, Groq RCA live `1,164 ms`); E2E qua Redis BullMQ thật đạt `302 logs/s` (p99 `223 ms`, `0%` mất log), giảm nhiễu cảnh báo **98.5%**, Replay `50/50` bản ghi không trùng lặp.
- **Kết quả**: `BE npm test` đạt **17/17 pass** (`8.67s`).

### [05/12/2026 12:09] — Sửa Lỗi Hụt Cảnh Báo Email, Chống Log Injection, Che Secret & Quét Log Chứa Mã Độc
- **Loại**: Khắc phục lỗi cảnh báo Email & Bổ sung lớp bảo mật Log (Backend)
- **File**: `BE/search-api/alertService.js`, `BE/parser/normalizer.js`, `BE/parser/index.js`, `BE/anomaly-engine/rule-based/detector.js`, `BE/tests/api_security.test.js`, `tiendo.md`
- **Mô tả**:
  1. Email Alert (`alertService.js`): Tách `checkDeduplication` độc lập theo kênh (`discord`/`email`) tránh Discord chặn chéo Email, đặt mốc reset backoff theo `lastSentAt` từng kênh và bổ sung timeout SMTP `10s–15s`.
  2. Bảo mật Log (`normalizer.js`, `parser/index.js`, `detector.js`): Thêm `sanitizeLogEntry()` lọc ký tự điều khiển CRLF/ANSI chống Log Injection và che `Bearer token`/`password`/`api_key` thành `***REDACTED***`; thêm `detectMaliciousPayload()` quét XSS, SQLi, Command Injection, Log4Shell, Path Traversal với điểm cảnh báo `0.88–0.98`.
- **Kết quả**: `BE npm test` đạt **16/16 pass** (`3.01s`).

### [02/12/2026 19:09] — Gửi Cảnh Báo Discord & Email Cho Cả Log Mức `ERROR` Và `FATAL`
- **Loại**: Cập nhật điều kiện phát cảnh báo đa kênh (`BE/search-api/alertService.js`)
- **File**: `BE/search-api/alertService.js`, `tiendo.md`
- **Mô tả**: Mở rộng `dispatchAlerts()` kích hoạt gửi cảnh báo qua Discord và Email khi `level` là `ERROR`, `FATAL` hoặc `anomaly_score >= anomalyThreshold`.
- **Kết quả**: `BE npm test` đạt **15/15 pass**.

### [02/12/2026 17:35] — Sửa Crash `ScrollView`/`Platform`, Bật Realtime Dashboard/Sự Cố, Fix Layout 5 Nút & 4 KPI Biểu Đồ, Auto-Search & Mở Rộng RCA (Mobile + BE)
- **Loại**: Khắc phục lỗi runtime, đồng bộ dữ liệu thời gian thực & tối ưu UX Mobile (`desgin.md`)
- **File**: `Mobile/src/components/SreMessengerModal.js`, `Mobile/src/screens/home/DashboardScreen.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `Mobile/src/screens/quickAction/QuickActionScreen.js`, `BE/search-api/aiService.js`, `tiendo.md`
- **Mô tả**:
  1. Runtime Crash: Bổ sung import `ScrollView` thiếu tại `SreMessengerModal.js` và `Platform` thiếu tại `AnomaliesScreen.js`.
  2. Realtime Tổng quan & Sự cố: Gắn Socket.IO (`new_log`, `incident_updated`, `incident_assigned`), listener `focus` và chu kỳ 10s tại `DashboardScreen.js` & `AnomaliesScreen.js` để tự động cập nhật KPI, log và sự cố mà không cần bấm làm mới.
  3. Layout Sự cố & Biểu đồ (`AnomaliesScreen.js`): Đổi 5 nút trạng thái sang `flexWrap: 'wrap'` kèm bộ đếm `(N)` tránh cắt ngang chữ; sửa 4 thẻ KPI Biểu đồ từ `Dimensions` lệch padding sang grid 2x2 `width: '48.5%'` cân đối chuẩn `desgin.md`.
  4. Tra cứu & RCA (`QuickActionScreen.js`, `aiService.js`): Gỡ nút `Tìm` bên ngoài, tự động tìm kiếm ngay khi bấm `Áp dụng` bộ lọc hoặc nhấn Search bàn phím; mở rộng Modal Chi tiết/RCA lên `88%` màn hình kèm `selectable` và tăng `max_tokens: 1000` cho `callGroq()`.
- **Kết quả**: `esbuild` kiểm tra **32/32** file Mobile JS đạt 0 lỗi; `BE npm test` đạt **15/15 pass**.

### [02/12/2026 17:13] — Thiết Kế Lại Toàn Bộ UI/UX Mobile Chuẩn Apple Minimal (`desgin.md`) & Đồng Bộ Avatar Chat SRE (Mobile + Web)
- **Loại**: Redesign toàn diện 11 màn hình & component Mobile, thống nhất bộ lọc Bottom-Sheet, bổ sung RCA/Chat và đồng bộ Avatar Chat Web/Mobile
- **File**: `Mobile/src/theme/colors.js`, `Mobile/src/components/{UserAvatar,FilterSheetModal,CustomTabBar,KpiCard,PipelineHealthCard,AnomalyCard,SreMessengerModal,NotificationModal}.js`, `Mobile/src/screens/{home/DashboardScreen,anomalies/AnomaliesScreen,anomalies/IncidentDetailScreen,quickAction/QuickActionScreen,templates/DrainTemplatesScreen,chat/SreChatScreen,profile/ProfileScreen,profile/UserManagementScreen,profile/AdminSettingsScreen,profile/ChangePasswordScreen,auth/LoginScreen}.js`, `FE/src/components/SreMessengerModal.jsx`, `tiendo.md`
- **Mô tả**:
  1. Hệ thống theme & component chung: Làm đậm viền thẻ/input (`borderWidth: 1.2`, `colors.border`), dùng bảng màu Apple minimal (`#0066cc`/`#2997ff`), bổ sung `<UserAvatar />` (fallback ký tự viết tắt) và `<FilterSheetModal />` Bottom-Sheet thống nhất cho mọi bộ lọc Mobile.
  2. Tổng quan, Sự cố, Tra cứu & Mẫu Log: Tinh gọn `DashboardScreen`, sửa lỗi cắt chữ 5 nút trạng thái trên `AnomaliesScreen` (bỏ `flex: 1` trong `ScrollView`), gom bộ lọc Biểu đồ phân tích, Tra cứu Log, Drain Templates & Quản lý tài khoản vào thanh compact + Bottom-Sheet; bổ sung 2 nút **Phân tích (RCA)** (`POST /ai/explain-log`) và **Trao đổi Chat SRE** (`taggedLog`) trong Chi tiết Log (`QuickActionScreen`).
  3. Chat SRE & Tài khoản: Sửa khung nhập tin nhắn (`inputBar`) bị che dưới `CustomTabBar` trên tab Trao đổi (`SreMessengerModal.js`), hiển thị `avatarUrl` thật trên cả Mobile và Web (`SreMessengerModal.jsx`); thiết kế lại `ProfileScreen` (Hero card + nhóm cài đặt) và `UserManagementScreen` (tìm kiếm + lọc vai trò + thẻ UserAvatar 2 tầng).
- **Kết quả**: `esbuild` kiểm tra JSX toàn bộ **32/32** file JS Mobile đạt 0 lỗi; `FE vite build` đạt **2341 modules** (`6.86s`).

### [02/12/2026 16:33] — Mặc Định URL Ngrok Cho Mobile & Gỡ UX Nhập Link Trên `LoginScreen`
- **Loại**: Cập nhật cấu hình kết nối Mobile qua ngrok
- **File**: `Mobile/src/api/config.js`, `Mobile/src/screens/auth/LoginScreen.js`, `tiendo.md`
- **Mô tả**:
  1. Đổi `DEFAULT_API_BASE = NGROK_SERVER_URL` (`https://job-observing-corporal.ngrok-free.dev`) và tự bỏ qua giá trị IP LAN cũ lưu trong `AsyncStorage` tại `getServerUrl()`.
  2. Gỡ nút bánh răng, state/handler và modal nhập **Địa Chỉ Máy Chủ API** khỏi `LoginScreen.js`.
- **Kết quả**: `esbuild` parse JSX 2 file `config.js` & `LoginScreen.js` đạt 0 lỗi.

### [02/12/2026 16:23] — Sửa Lỗi Crash Heatmap Modal (`getLocaleCode`) & Trùng Ghi Chú Sự Cố (`BUG-01`, `BUG-02`)
- **Loại**: Khắc phục lỗi Frontend phát hiện qua kiểm thử QA (`TEST_REPORT.md`)
- **File**: `FE/src/App.jsx`, `tiendo.md`
- **Mô tả**:
  1. Bổ sung import `getLocaleCode` từ `./i18n.js` trong `FE/src/App.jsx` để tránh `ReferenceError` làm sập màn hình khi bấm xem chi tiết ô Bản đồ nhiệt có log lỗi.
  2. Trong `handleAddNote` (`FE/src/App.jsx`), bổ sung helper `mergeNotes` ưu tiên `data.incident.notes` từ API hoặc khử trùng theo `note.id`, loại bỏ lỗi render trùng 2 dòng ghi chú và cảnh báo duplicate React key tại `IncidentNoteModal`.
- **Kết quả**: `FE vite build` thành công (**2341 modules**, `6.95s`); xác minh live trình duyệt chưa hoàn tất do các service `:3000/:5000` đã dừng trước khi hoàn thành kiểm tra lại.

### [02/12/2026 13:42] — Chống Mất Danh Sách Sự Cố Khi Chạy Lâu & Giãn Tần Suất Cảnh Báo Discord / Email (Web + BE + Mobile)
- **Loại**: Khắc phục trôi state realtime & Tối ưu chống spam cảnh báo đa kênh
- **File**: `FE/src/{App.jsx,components/AdminSettingsModal.jsx}`, `BE/search-api/{alertService,index}.js`, `BE/tests/api_security.test.js`, `Mobile/src/screens/profile/AdminSettingsScreen.js`, `tiendo.md`
- **Mô tả**:
  1. Web (`App.jsx`): Khi `socket.on('new_log')` hoặc `Tiếp tục` chèn log mới, tách riêng và bảo toàn toàn bộ các bản ghi đã có `assigned_to`, `incident_status !== 'NEW'` hoặc có ghi chú, chỉ giới hạn `.slice(0, 100)` trên phần log `NEW` chưa theo dõi.
  2. Backend (`alertService.js`, `index.js`): Nâng cooldown cơ bản lên `60s` (Discord) và `300s` (Email), chuẩn hóa mẫu khử trùng `<IP>/<UUID>/<HEX>/<NUM>` trong `180s`, bổ sung **Exponential Backoff** (`1x→2x→4x→8x→16x`, tối đa 30p/60p) và tùy chọn `emailFatalOnly`.
  3. Cài đặt Quản trị (`AdminSettingsModal.jsx`, `AdminSettingsScreen.js`): Bổ sung ô chỉnh giãn cách tối thiểu Discord/Email (giây) và công tắc `Chỉ gửi Email mức Nghiêm trọng (FATAL)`.
- **Kết quả**: `BE npm test` đạt **15/15 pass**, `FE vite build` đạt **2341 modules** (`7.69s`), Mobile `esbuild` JSX 0 lỗi.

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

