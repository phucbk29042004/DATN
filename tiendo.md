# Tiến Độ Thực Hiện Dự Án Monitoring & Log Analytics Dashboard

## Nhật Ký Cập Nhật (Chronological Log)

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

### [18/12/2026 00:20] — Sửa Các Chức Năng Chưa Chạy Được & Bắt Buộc Đăng Nhập Với API Đọc
- **Loại**: Khắc phục lỗi & bảo mật (Backend, Web, Mobile)
- **File**: `BE/datasets/stream_real_hdfs.js`, `BE/anomaly-engine/`, `BE/parser/index.js`, `BE/queue/config.js`, `BE/search-api/`, `BE/tests/api_security.test.js`, `FE/src/` (`App.jsx`, `config.js`, `AiAssistant.jsx`, `PipelineHealthWidget.jsx`), `Mobile/src/` (`client.js`, `AuthContext.js`, `DashboardScreen.js`, `QuickActionScreen.js`), `README.md`, `kientruchethong.md`
- **Mô tả**:
  1. `npm run stream:real` đọc đúng định dạng HDFS, dùng `environment: development`, phát xen kẽ HDFS/BGL và báo lỗi khi Collector từ chối.
  2. Tầng Z-Score realtime so số ERROR/FATAL của phút hiện tại với tối đa 30 phút trước (cần ít nhất 5 phút lịch sử).
  3. API đọc, AI, giả lập log và Socket.IO bắt buộc JWT; Web/Mobile tự quay về màn hình đăng nhập khi token hết hạn.
  4. Lưu bật/tắt báo cáo ngày, bật/tắt dọn log, số ngày lưu vào SQLite; báo cáo 24h trả kết quả thật của từng kênh.
  5. Bỏ số liệu dựng sẵn khi OpenSearch ngắt, đánh dấu `data_source: fallback` và hiện thông báo trên Web/Mobile.
- **Kết quả**: `BE npm test` đạt **28/28 pass**, `vite build` thành công. Chạy thật với Redis/OpenSearch/SQLite tạm: log HDFS và BGL vào OpenSearch, đủ 3 tầng `rule`/`z-score`/`ml` gắn cờ, Web mở được mọi tab. Mobile mới kiểm tra cú pháp, chưa thử trên điện thoại.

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
