# Tiến Độ Thực Hiện Dự Án Monitoring & Log Analytics Dashboard

## Nhật Ký Cập Nhật (Chronological Log)

### [23/12/2026 20:10] — Sửa Lỗi Gom Sự Cố Kéo last_seen Lùi Khi Log Đến Trễ
- **Loại**: Khắc phục lỗi logic gom sự cố (BE) + sửa dữ liệu
- **File**: `BE/search-api/incidentService.js`, `BE/tests/api_security.test.js`
- **Mô tả**:
  - `correlateAnomalyToIncident` chỉ gom log vào sự cố mở có khoảng `[first_seen - cửa sổ, last_seen + cửa sổ]` chứa giờ log; `last_seen` chỉ tiến, `first_seen` chỉ lùi.
  - Tính lại khoảng thời gian 18 sự cố đã bị đảo ngược từ giờ log thật trong OpenSearch (sao lưu `pre_fix_inverted_window_2026-12-23T13-01-57-314Z.sqlite`).
- **Kết quả**: BE 52/52 test, 0 sự cố đảo ngược.

### [23/12/2026 20:05] — Bổ Sung Điểm & Sự Cố Cho Log FATAL Cũ (7 Ngày, Dữ Liệu)
- **Loại**: Dọn/bổ sung dữ liệu (không đổi code)
- **Mô tả**:
  - Từ lúc chạy code mới (19:52), 17/17 log FATAL đều có sự cố; phần lệch chỉ ở log cũ.
  - 27 log FATAL chưa có điểm trong 7 ngày: ghi `anomaly_score=0.8`, `is_anomaly`, `LEVEL_FATAL` vào OpenSearch; 15 đã có sự cố, tạo mới 12 sự cố NEW (log lệch quá 30 phút so với sự cố mở cùng nhóm thì tạo riêng).
  - Thêm 1 log `payment-api` 18:18:32 bị sót. Lần gom này kéo `last_seen` của sự cố `85703d0e` lùi về quá khứ; đã khôi phục từ bản sao lưu.
  - Sao lưu: `BE/data/backups/pre_backfill_fatal_2026-12-23T12-58-57-770Z.sqlite`.
- **Kết quả**: 0 log FATAL thiếu điểm trong 7 ngày; 2.000 log FATAL gần nhất đều có sự cố (299 riêng, 1.319 theo ID gom, 382 theo khoảng thời gian gom).

### [23/12/2026 19:55] — Đồng Bộ Danh Sách Sự Cố Với Tab Tìm Kiếm Log (FATAL & Giờ Lặp Gần Nhất)
- **Loại**: Khắc phục lỗi logic phát hiện & hiển thị (BE + Web + Mobile)
- **File**: `BE/anomaly-engine/rule-based/detector.js`, `BE/parser/index.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `Mobile/src/components/AnomalyCard.js`
- **Mô tả**:
  - Log FATAL không có từ khóa trước đây chỉ có điểm khi cả lô bị phát hiện (3.221 log FATAL không điểm). Thêm `markFatalAsAnomaly` (điểm 0.8, `LEVEL_FATAL`) gọi trong Parser; `checkLogLineSingle` giữ nguyên để chỉ số benchmark không đổi.
  - Sự cố gom nhiều log hiện lần lặp gần nhất (`last_seen`) kèm "từ <giờ đầu>" trên Web và Mobile; Web cập nhật `last_seen` khi log lặp đến qua socket.
- **Kết quả**: BE 51/51 test, FE build OK, Mobile esbuild OK. Log FATAL cũ không được chấm lại.

### [23/12/2026 12:30] — Ngưỡng Realtime Danh Sách Sự Cố Web & Mobile Đổi Thành 0.75
- **Loại**: Đồng bộ ngưỡng phát hiện (Web + Mobile)
- **File**: `FE/src/App.jsx`, `FE/src/components/TabHelpModal.jsx`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`
- **Mô tả**: Log realtime chỉ vào danh sách sự cố khi `is_anomaly` hoặc điểm ≥ 0.75 (khớp ngưỡng đánh giá và mức 1 tầng đã xác nhận). Admin cần đặt "Ngưỡng điểm bất thường" trong Cấu hình = 0.75.
- **Kết quả**: FE build OK, Mobile esbuild OK.

### [23/12/2026 12:10] — Thêm Biến ENABLE_LOG_GENERATOR Để Tắt Bộ Phát Log Mẫu
- **Loại**: Cấu hình khởi động (BE)
- **File**: `BE/index.js`, `BE/.env.example`
- **Mô tả**: `ENABLE_LOG_GENERATOR=false` thì `npm start` / `start_all.bat` không chạy `log_generator.js`; mặc định vẫn bật. `BE/index.js` nạp `dotenv/config` để đọc biến từ `BE/.env` (trước đây `ENABLE_ML_API` trong `.env` cũng không có tác dụng).
- **Kết quả**: `node --check` OK.

### [23/12/2026 11:50] — Dọn 1.799 Sự Cố NEW Leo Thang Tồn Đọng (Dữ Liệu SQLite)
- **Loại**: Dọn dữ liệu (không đổi code)
- **Mô tả**:
  - Sao lưu trước tại `BE/data/backups/pre_cleanup_escalated_2026-12-23T11-47-55-192Z.sqlite`.
  - Đóng RESOLVED (người đóng `system-cleanup`, có ghi chú RESOLUTION và nhật ký `BULK_RESOLVE_ESCALATED`).
  - Giữ lại sự cố đã gán, có ghi chú của người hoặc tạo trong 24h (47 sự cố).
- **Kết quả**: NEW 1.874 → 75, RESOLVED 1.745 → 3.544, ACK giữ 6.

### [23/12/2026 10:00] — Danh Sách Sự Cố Khớp Số Đếm Theo Bộ Lọc (BE + Web + Mobile)
- **Loại**: Khắc phục lỗi logic hiển thị
- **File**: `BE/search-api/{incidentService,index}.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`
- **Mô tả**:
  - Nguyên nhân: số đếm lấy từ toàn bảng `su_co`, còn danh sách chỉ có 200 sự cố theo dõi mới nhất (đầy sự cố NEW leo thang), nên ACK, RESOLVED và đã gán không tải về được.
  - Thêm `listIncidentRecords`. `GET /anomalies` nhận `status`, `assigned` (any|me), `offset`; trả `total`, `has_more`, `assignee_counts`.
  - Web và Mobile lọc trên máy chủ, cuộn tải thêm, tải lại sau khi tiếp nhận, nghiệm thu hoặc gán.
- **Kết quả**: BE 50/50 test, FE build OK, Mobile esbuild OK. Chưa thử trên thiết bị.

### [20/12/2026 23:59] — Rà Soát Lần 2: Sửa 25 Lỗi Logic Mới (BE + Web + Mobile)
- **Loại**: Khắc phục lỗi logic (mất dữ liệu, phân quyền, cảnh báo, hiển thị)
- **Chi tiết**: `rasoat.md` mục 5 (R1–R25)
- **Mô tả**:
  1. **Mức cao:**
     - Log dự phòng lưu lại thì quay về chờ đồng bộ.
     - Xóa tài khoản hoặc đổi role thì ngắt socket và xóa mã push.
     - Test không còn gửi email thật.
     - Viewer không tạo được sự cố giả.
  2. **Mức trung bình:**
     - Daily Digest đếm đủ tổng log và dùng ngưỡng 0.7.
     - SLA tính từ cột mới `su_co.thoi_gian_tao`.
     - Giãn cảnh báo giữ mức khi đang có bão lỗi.
     - Collector chỉ đẩy khi Redis `ready`.
     - ERROR chỉ bị gắn cờ theo tín hiệu cấp lô.
     - Web khóa lưu cấu hình khi chưa tải được.
     - Không cho tự đặt lại mật khẩu ở Quản lý tài khoản.
  3. **Mức thấp:**
     - Cron theo giờ VN.
     - Gộp "sự cố ma" theo `group_key`.
     - Trình giả lập chỉ cho admin.
     - Bỏ qua log cũ khi đếm lỗi theo phút.
     - `attributes` gộp phẳng.
     - Collector nhận ERR/CRIT/`severity`.
     - Index template cho `logs-*`.
     - Mobile: bỏ trùng ghi chú, sửa liên kết từ thông báo, thống nhất ngưỡng realtime.
     - Web: ô mức ưu tiên đồng bộ và ẩn với viewer; dọn dữ liệu khi phiên hết hạn.
  4. **Chatbot Mobile báo "chưa có dữ liệu log":** máy chủ đang chạy bản cũ, cần khởi động lại. Đã sửa prompt cho khớp tiêu đề số liệu.
- **Kết quả**:
  - `BE npm test` đạt **49/49 pass**.
  - `FE npm run build` thành công.
  - Mobile không lỗi cú pháp.

### [20/12/2026 23:00] — Thu Hồi Token Cũ Khi Đổi Mật Khẩu (`token_version`)
- **Loại**: Bảo mật xác thực (BE + Web + Mobile)
- **File**:
  - BE: `BE/database/sqlite.js`, `BE/search-api/{authService,index}.js`, `BE/tests/api_security.test.js`
  - Web: `FE/src/App.jsx`, `FE/src/components/PasswordChangeModal.jsx`
  - Mobile: `Mobile/src/context/AuthContext.js`
- **Mô tả**:
  1. Cột mới `nguoi_dung.token_version`. JWT mang `tv`; `resolveTokenUser` từ chối token lệch số.
  2. Khi tự đổi mật khẩu hoặc admin đặt lại mật khẩu:
     - Tăng `token_version`.
     - Ngắt socket phòng `user:<tên>`.
     - API đổi mật khẩu trả token mới.
  3. Web lưu token mới. Socket đọc token mỗi lần bắt tay và tự kết nối lại sau khi máy chủ ngắt.
  4. Mobile lưu token mới rồi mở lại kết nối realtime.
- **Kết quả**:
  - `BE npm test` đạt **47/47 pass**.
  - `FE npm run build` thành công.
  - Mobile không lỗi cú pháp.

### [20/12/2026 22:00] — Xử Lý Toàn Bộ Lỗi Còn Lại Trong rasoat.md (4 Đợt) & Đóng 1.730 Sự Cố Tạo Nhầm
- **Loại**: Khắc phục lỗi bảo mật, mất dữ liệu, phát hiện, hiển thị (BE + Web + Mobile)
- **File**:
  - BE: `parser/{normalizer,index}.js`, `collector/index.js`, `queue/config.js`, `storage/opensearch.js`, `anomaly-engine/{index,rule-based/detector}.js`, `search-api/{authService,incidentService,alertService,cronService,opensearchQueries,index}.js`, `tests/api_security.test.js`
  - Web: `FE/src/{App.jsx,i18n.js}`, `FE/src/components/IncidentNoteModal.jsx`
  - Mobile: `Mobile/src/{context/AuthContext,screens/anomalies/IncidentDetailScreen,screens/profile/AdminSettingsScreen,screens/quickAction/QuickActionScreen}.js`
- **Mô tả**:
  1. **Bảo mật:**
     - Che secret theo tên khóa và trong mảng.
     - Role đọc lại từ DB ở mỗi request và socket.
     - Viewer chỉ được NEW→ACK, không đổi mức ưu tiên hay kết luận.
     - Gỡ mã push khi phiên hết hạn.
  2. **Mất dữ liệu:**
     - Dòng bulk lỗi rơi xuống SQLite.
     - Redis kết nối lại vô hạn.
     - Replay dùng `create`; log Collector đi lại qua Parser.
     - Khóa nút Lưu khi tải `/config` lỗi.
     - Kiểm tra `timestamp`; kẹp số ngày lưu trữ.
  3. **Phát hiện và cảnh báo:**
     - CRITICAL→FATAL, WARNING→WARN.
     - ML bỏ qua lô toàn mẫu lạ.
     - Luật tần suất đếm xuyên lô; Z-Score được cộng điểm.
     - Từ khóa khớp theo ranh giới từ; hex không tách nhóm sự cố.
     - FATAL có nhịp cooldown riêng; bật `trust proxy`.
  4. **Hiển thị:**
     - Giờ chat có `Z`; heatmap theo giờ VN.
     - KPI dùng thẳng số máy chủ; danh sách realtime cùng luật REST.
     - Tìm kiếm không gửi trùng; màn chi tiết Mobile tự cập nhật.
     - QuickAction lọc realtime và "Tất cả" đúng nghĩa; modal giữ nội dung khi gửi lỗi.
  5. **Dữ liệu:** backup SQLite rồi đóng 1.730 sự cố NEW INFO/WARN tạo nhầm. T1 (`hash_id`) giữ nguyên theo lựa chọn.
- **Kết quả**:
  - `BE npm test` đạt **46/46 pass**.
  - `FE npm run build` thành công.
  - Mobile không lỗi cú pháp.
  - Chưa thử trên thiết bị.

### [20/12/2026 10:00] — Chat Web Tạo Thông Báo, Chatbot Dùng Số Liệu Máy Chủ, Ô Nơi Nhận Tự Lật, Huy Hiệu Số Theo Trạng Thái & Sửa 3 Lỗi Mức Cao
- **Loại**: Khắc phục lỗi & tính năng (BE + Web + Mobile)
- **File**: `BE/search-api/{index,aiService,incidentService,opensearchQueries}.js`, `BE/parser/index.js`, `BE/tests/api_security.test.js`, `FE/src/{App.jsx,index.css}`, `FE/src/components/{CustomSelect,AiAssistant}.jsx`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `rasoat.md` (mới)
- **Mô tả**:
  1. Tin chat gửi qua socket (Web) cũng tạo mục chuông thông báo (`notifyChatRecipients`). Đã chạy `eas init`: `Mobile/app.json` có `extra.eas.projectId` (owner `thanpait123`), iPhone Expo Go lấy được mã push.
  2. Chatbot nhận khối `[SỐ LIỆU THỰC TẾ TỪ MÁY CHỦ]`: tổng log, KPI và số sự cố theo trạng thái. Viewer không còn mất sự cố được giao vì `LIMIT 25`. KPI FATAL nay đếm đúng 1 giờ. Web bỏ số 10.000 và dòng "OpenSearch OK" ghi cứng.
  3. `CustomSelect` tự lật lên khi thiếu chỗ, nên danh sách "Nơi nhận" cuộn được.
  4. `/anomalies` trả `status_counts` (số thật từ SQLite). Web và Mobile hiện huy hiệu số theo màu trạng thái trên 6 nút lọc.
  5. Sửa 3 lỗi mức cao:
     - ML không còn gắn cờ mọi dòng trong lô.
     - Log ERROR điểm thấp không thành sự cố.
     - Deep link thông báo trên Mobile không mở lại màn chi tiết mãi.
  6. Báo cáo rà soát 42 lỗi nằm trong `rasoat.md`.
- **Kết quả**:
  - `BE npm test` đạt **37/37 pass**.
  - `FE npm run build` thành công.
  - Mobile không lỗi cú pháp.
  - Chưa thử trên thiết bị.

### [19/12/2026 12:00] — Mobile: Bàn Phím Không Che Ô Nhập Ở Chat SRE, Trợ Lý AI, Đăng Nhập & Đổi Mật Khẩu
- **Loại**: Khắc phục lỗi giao diện (Mobile)
- **File**: `Mobile/src/components/{SreMessengerModal,FloatingAiAssistant,ChangePasswordModal}.js`, `Mobile/src/screens/auth/LoginScreen.js`
- **Mô tả**: Bỏ `KeyboardAvoidingView`, dùng hook `useKeyboardHeight` chừa đúng chiều cao bàn phím, chạy được cả Android tràn viền (Expo SDK 58) lẫn iOS. Chat SRE thay khoảng chừa thanh tab bằng chiều cao bàn phím khi đang gõ.
- **Kết quả**: 4 file không lỗi cú pháp, không còn `KeyboardAvoidingView` trong app. Chưa thử trên thiết bị.

### [19/12/2026 11:40] — Mobile: Ô Ghi Chú Không Bị Bàn Phím Che (Cả 2 Role) & Gộp Tải Lại Tab Sự Cố
- **Loại**: Khắc phục lỗi & hiệu năng (Mobile)
- **File**: `Mobile/src/hooks/useKeyboardHeight.js` (mới), `Mobile/src/screens/anomalies/{IncidentDetailScreen,AnomaliesScreen}.js`
- **Mô tả**:
  1. Thay `KeyboardAvoidingView` bằng hook đo chiều cao bàn phím (Android tràn viền ở Expo SDK 58 không tự co màn hình); "Nhật ký điều tra" tự cuộn để ô nhập nằm trên bàn phím; áp dụng cả modal ghi chú và modal hoàn tất.
  2. Tab Sự cố gộp các sự kiện `incident_updated`/`incident_assigned` liên tiếp thành 1 lần tải lại sau 1,5 giây.
- **Kết quả**: 3 file Mobile không lỗi cú pháp. Chưa thử trên thiết bị.

### [19/12/2026 11:10] — Gộp Cảnh Báo SLA Theo Lượt, Tên Tác Vụ Cron Theo Ngôn Ngữ, Mẫu Drain & Bàn Phím Ô Ghi Chú (BE + Web + Mobile)
- **Loại**: Khắc phục lỗi & giảm tải cảnh báo
- **File**: `BE/search-api/{cronService,alertService,index}.js`, `BE/tests/api_security.test.js`, `FE/src/i18n.js` (`mapCronJobName`), `FE/src/components/{CronTab,CronJobsModal}.jsx`, `Mobile/src/screens/anomalies/{AnomaliesScreen,IncidentDetailScreen}.js`
- **Mô tả**:
  1. Mỗi lượt quét SLA gộp các sự cố vừa leo thang thành 1 Discord, 1 email, 1 thông báo/người nhận (trước đây 156 sự cố sinh 156 tin, làm Gmail hết hạn mức và Báo cáo hằng ngày thất bại ở kênh email).
  2. Lịch sử cron trên Web hiện tên tác vụ theo VI/ENG.
  3. Thẻ Top mẫu Drain trên Mobile hiện đủ mẫu và có nút "Xem tất cả mẫu log".
  4. Ô ghi chú ở chi tiết sự cố, modal ghi chú và modal hoàn tất không còn bị bàn phím che.
- **Kết quả**: `BE npm test` đạt **33/33 pass**; `FE npm run build` thành công; Mobile không lỗi cú pháp. Chưa thử trên iPhone.

### [19/12/2026 10:05] — Mobile: Thẻ Sự Cố Không Tràn Điểm %, Đổi Mật Khẩu Dạng Modal & Sửa Chatbot Gửi Ảnh
- **Loại**: Khắc phục lỗi & giao diện (Mobile)
- **File**: `Mobile/src/components/{AnomalyCard,FloatingAiAssistant,ChangePasswordModal}.js` (modal mới), `Mobile/src/screens/profile/ProfileScreen.js`, `Mobile/src/navigation/AppStackNavigator.js`; xóa `Mobile/src/screens/profile/ChangePasswordScreen.js`
- **Mô tả**:
  1. Hàng huy hiệu thẻ sự cố xuống dòng khi chật; điểm % không bị đẩy ra ngoài.
  2. Đổi mật khẩu mở modal ngay tại tab Tài khoản; bỏ nhóm "Ứng dụng".
  3. Chatbot gửi ảnh dạng `{ base64, mimeType }` như Web (trước đây ảnh bị backend bỏ qua); ảnh hiện trong khung chat; timeout 60 giây khi có ảnh.
- **Kết quả**: 5 file Mobile không lỗi cú pháp, không còn tham chiếu `ChangePasswordScreen`. Chưa thử trên iPhone.

### [19/12/2026 09:18] — Mobile: Push Cho iPhone Qua Expo, Kết Nối Realtime Dùng Chung & Giảm Giật Lag
- **Loại**: Khắc phục lỗi & hiệu năng (Mobile + BE)
- **File**: `Mobile/src/services/realtime.js` (mới), `Mobile/src/services/pushNotifications.js`, `Mobile/src/navigation/RootNavigator.js`, `Mobile/src/screens/{home/DashboardScreen,anomalies/AnomaliesScreen,quickAction/QuickActionScreen}.js`, `Mobile/src/components/{SreMessengerModal,AnomalyCard}.js`, `Mobile/package.json` (`expo-constants`), `BE/search-api/pushService.js`, `BE/tests/api_security.test.js`, `README.md`, `kientruchethong.md`
- **Mô tả**:
  1. iPhone (Expo Go) đăng ký mã Expo; backend gửi mã này qua Expo Push API, xóa mã khi Expo báo `DeviceNotRegistered`. App đang mở thì bỏ qua push từ máy chủ để không hiện 2 lần.
  2. Gộp 5 kết nối Socket.IO thành 1 kết nối dùng chung; log mới giao theo lô 1,5 giây; tab ẩn không xử lý và không tải lại theo chu kỳ; bỏ tải lại sau từng log.
  3. `AnomalyCard` dùng `React.memo`, danh sách tin nhắn không vẽ lại khi gõ phím; sửa hàng lọc môi trường bị cắt chữ; Tra cứu chỉ cộng tổng với log mới thật.
- **Kết quả**: `BE npm test` đạt **32/32 pass**. `realtime.js` qua 7 tình huống với máy chủ Socket.IO thật. 10 file Mobile không lỗi cú pháp và không có tên chưa khai báo. Chưa thử trên iPhone; cần chạy `npx eas-cli@latest init`.

### [19/12/2026 08:51] — Mobile: Lời Chào Khi Đăng Nhập, Nút Lọc Tab Sự Cố Không Xuống Dòng & Sửa Lỗi Trùng Key
- **Loại**: Tính năng nhỏ & khắc phục lỗi (Mobile)
- **File**: `Mobile/src/screens/auth/LoginScreen.js`, `Mobile/src/screens/anomalies/AnomaliesScreen.js`, `Mobile/src/components/FilterSheetModal.js`, `Mobile/src/screens/home/DashboardScreen.js`, `Mobile/src/screens/quickAction/QuickActionScreen.js`
- **Mô tả**:
  1. Đăng nhập thành công hiện toast "Xin chào, {tên hiển thị}!".
  2. Nút lọc ở tab Sự cố và bộ lọc biểu đồ giữ chữ trên 1 dòng; bỏ `maxHeight` làm cắt hàng lọc môi trường.
  3. Tổng quan và Tra cứu lọc trùng log realtime theo `hash_id` và dùng `hash_id` làm key, vì log cùng sự cố có chung `id`.
- **Kết quả**: 5 file qua kiểm tra cú pháp esbuild, hàm lọc trùng chạy đúng, `BE npm test` đạt **31/31 pass**. Chưa thử trên điện thoại.

### [18/12/2026 00:35] — Sửa Lỗi Khởi Động Trên CSDL Mới & Bỏ Trạng Thái Ghi Cứng Ở Tab Pipeline
- **Loại**: Khắc phục lỗi (Backend, Web)
- **File**: `BE/database/sqlite.js`, `BE/search-api/pipelineMetrics.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `FE/src/components/PipelineHealthWidget.jsx`, `kientruchethong.md`
- **Mô tả**:
  1. `sqlite.js`: tạo bảng và dữ liệu mặc định trong một giao dịch có khóa ghi, thử lại khi bật WAL bị khóa; nhiều dịch vụ khởi động cùng lúc không còn lỗi trùng tài khoản.
  2. `/pipeline/health` trả thêm `sources`; OpenSearch ngừng thì trạng thái chung là `DEGRADED`.
  3. Web: ô Nguồn Log, Redis, Kho Lưu Trữ và dòng kết nối Redis hiện trạng thái thật; số luồng xử lý lấy từ cấu hình thay vì ghi cứng 5.
- **Kết quả**: `BE npm test` đạt **31/31 pass**, `vite build` thành công. Khởi động đồng thời 150 lần x 4 tiến trình trên CSDL mới: 0 lỗi (trước khi sửa 24/32 tiến trình lỗi). Đã xem trạng thái thay đổi thật trên Web.

### [18/12/2026 00:26] — Chấm Trạng Thái Collector, Parser Worker & OpenSearch Phản Ánh Đúng Thực Tế (Web + BE + Mobile)
- **Loại**: Khắc phục lỗi (Backend, Web, Mobile)
- **File**: `BE/search-api/pipelineMetrics.js`, `BE/tests/api_security.test.js`, `FE/src/App.jsx`, `Mobile/src/components/PipelineHealthCard.js`, `Mobile/src/screens/home/DashboardScreen.js`, `kientruchethong.md`
- **Mô tả**:
  1. `/pipeline/health` trả thêm trạng thái thật của `collector`, `parser`, `opensearch`; Collector hoặc Parser ngừng thì trạng thái chung là `DEGRADED`.
  2. Web: chấm ở Tổng quan và ô Collector, Drain Parser ở tab Pipeline hiện xanh/đỏ/xám, cập nhật mỗi 15 giây.
  3. Mobile: bỏ mặc định "OK", bảng chi tiết đọc đúng tên trường thông lượng, độ trễ, Redis và OpenSearch.
- **Kết quả**: `BE npm test` đạt **30/30 pass**, `vite build` thành công. Đã bật/tắt thật Collector, Parser, Redis (dữ liệu tạm) và xem trên Web. Mobile mới kiểm tra cú pháp.

### [18/12/2026 00:19] — Sửa ML API Không Khởi Động Khi Ghi Output Ra File, Thứ Tự Biểu Đồ Mẫu & Mô Tả Push FCM
- **Loại**: Khắc phục lỗi & cập nhật tài liệu (Backend)
- **File**: `BE/anomaly-engine/ml-models/ml_api.py`, `BE/search-api/opensearchQueries.js`, `BE/tests/api_security.test.js`, `nghiepvu.md`
- **Mô tả**:
  1. `ml_api.py` ép output sang UTF-8, không còn dừng vì lỗi in tiếng Việt khi ghi ra file trên Windows.
  2. `fallbackLogStats` xếp mốc thời gian tăng dần và giữ 30 mốc mới nhất khi OpenSearch ngắt.
  3. `nghiepvu.md` ghi đúng: cảnh báo bất thường gửi qua Discord/Gmail, push FCM chỉ cho tin nhắn SRE và phân công sự cố.
- **Kết quả**: `BE npm test` đạt **29/29 pass**. ML API chạy với output ghi ra file, `/health` và `/predict` trả kết quả đúng.
