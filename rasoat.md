# Báo cáo rà soát lỗi logic — LogPulse

- **Ngày:** 20/12/2026.
- **Cách làm:**
  - 6 agent rà soát theo 6 vùng: thu nạp, phát hiện, sự cố/cảnh báo, API, Web, Mobile.
  - 3 agent kiểm chứng lại từng phát hiện.
  - Không sửa code trong lúc rà.
- **Kết quả:**
  - 46 phát hiện được xác nhận, 1 bị loại.
  - Gộp trùng còn 41 lỗi; thêm 1 lỗi bạn báo (T17) thành **42 lỗi**: 3 cao, 22 trung bình, 17 thấp.
- **Trạng thái:**
  - ✅ **Đợt 1** (8 lỗi): 3 lỗi mức cao, cộng các lỗi dính trực tiếp tới yêu cầu (chat, chatbot, số đếm).
  - ✅ **Đợt 2** (33 lỗi): toàn bộ lỗi còn lại, chia 4 nhóm bảo mật, mất dữ liệu, phát hiện/cảnh báo, hiển thị.
  - ⏸ **Giữ nguyên** (1 lỗi): T1 `hash_id`, theo lựa chọn của bạn.

## Tổng hợp nhanh

| Mức | Tổng | Đã sửa | Giữ nguyên |
|---|---|---|---|
| Cao | 3 | 3 | 0 |
| Trung bình | 22 | 22 | 0 |
| Thấp | 17 | 16 | 1 |

---

## 1. Mức cao

### C1. ML chấm cả lô rồi gắn "bất thường" cho mọi dòng — ✅ Đã sửa
- **Vị trí:** `BE/parser/index.js:44`
- **Lỗi:** Khi ML báo lô bất thường, mọi dòng trong lô, kể cả INFO của dịch vụ khác, đều bị gắn `is_anomaly` và điểm ≥ 0.75.
- **Hậu quả:** Sinh sự cố giả và gửi Discord/email cho từng dòng, làm hết hạn mức Gmail.
- **Đã sửa:** Bỏ `tierFlags.includes('ml')` khỏi `isLineSuspect`. Điểm ML chỉ còn cộng vào dòng vốn đã đáng ngờ (ERROR, FATAL, trúng luật).

### C2. Log ERROR không có điểm vẫn thành sự cố "vô hình" và bị leo thang SLA — ✅ Đã sửa
- **Vị trí:** `BE/search-api/index.js:201`
- **Lỗi:** `broadcastNewLog` coi mọi log ERROR/FATAL là bất thường và tạo dòng `su_co` NEW.
- **Hậu quả:** Danh sách sự cố chỉ hiện log có điểm ≥ 0.5, nên không ai thấy hay tiếp nhận được sự cố này. Sau 15 phút nó vẫn bị nâng P1, góp vào đợt 156 lần leo thang trong 1 phút.
- **Đã sửa:** Chỉ gom thành sự cố khi `is_anomaly` hoặc điểm ≥ ngưỡng, khớp điều kiện hiển thị. FATAL vẫn được `dispatchAlerts` xử lý.
- **Dọn dữ liệu (đợt 2):** Đã đóng 1.730 sự cố NEW chưa giao thuộc nhóm INFO/WARN, không snapshot hoặc điểm ≤ 0.5 (sinh do C1/T6). Trước khi đóng đã backup vào `BE/data/backups/truoc_dong_su_co_nhieu_*.sqlite`. Giữ lại 898 sự cố FATAL/ERROR.

### C3. Bấm thông báo sự cố trên Mobile thì không quay lại danh sách được — ✅ Đã sửa
- **Vị trí:** `Mobile/src/screens/anomalies/AnomaliesScreen.js:322`
- **Lỗi:** Tham số `openIncidentId` không bao giờ được xóa. Mỗi lần danh sách làm mới (10 giây một lần, hoặc khi quay lại màn hình) lại mở màn chi tiết lần nữa và ghi đè bộ lọc.
- **Đã sửa:** Mỗi `params.ts` chỉ xử lý một lần (lưu trong ref). Sau khi mở thì gọi `navigation.setParams({ openIncidentId: null, filterAssignedToMe: false })`.

---

## 2. Mức trung bình

### Thu nạp & lưu trữ

**TB1. Lỗi từng dòng trong bulk không rơi xuống SQLite dự phòng** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/storage/opensearch.js:72`
- **Kịch bản:** Index chuyển sang chỉ đọc khi đầy đĩa, hoặc mapping bị xung đột. `bulk()` vẫn trả 200 nhưng từng dòng lỗi.
- **Hậu quả:** Sau 3 lần thử lại, log mất hẳn, không có trong `log_du_phong`. Hàng chờ replay cũng có thể kẹt vì 100 dòng "độc" cũ nhất.
- **Hướng sửa:** Gọi `luuLogDuPhong` cho từng dòng lỗi. Chỉ trả về `unsaved` những dòng mà SQLite cũng không lưu được.

**TB2. Redis mất quá ~30 giây thì toàn bộ pipeline dừng tới khi khởi động lại** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/queue/config.js:29`
- **Lỗi:** `retryStrategy` trả `null` sau 10 lần thử, nên các client chuyển sang trạng thái `end` và không kết nối lại.
- **Hậu quả:** Collector ghi mãi vào SQLite. Parser ngừng xử lý, và `redisPub.publish` có thể ném lỗi không ai bắt.
- **Hướng sửa:** Không bao giờ trả `null`; trả `Math.min(times*1000, 5000)`. Thêm `.catch()` cho `publish`.

**TB3. Che secret bỏ sót** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/parser/normalizer.js:58`
- **Lỗi:** Bỏ sót secret nằm ở:
  - tên khóa nhạy cảm, ví dụ `{"password":"..."}`, `api_key`, `authorization`;
  - phần tử trong mảng;
  - chuỗi JSON có dấu nháy ngay trước dấu `:`.
- **Hậu quả:** Secret được lưu thô vào OpenSearch và gửi sang Groq/Gemini.
- **Hướng sửa:** Che theo tên khóa, xử lý đệ quy cả mảng, và cho phép dấu nháy trong `SECRET_KV_RE`.

**TB4. Replay ghi đè tài liệu đã làm giàu và bỏ qua phát hiện bất thường** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/storage/opensearch.js:126`
- **Lỗi 1:** Replay dùng thao tác `index`, nên bản thô trong SQLite ghi đè bản đã có `is_anomaly` và điểm.
- **Lỗi 2:** Log dự phòng lúc Redis sập được đưa thẳng vào OpenSearch, không chạy phát hiện và không cảnh báo.
- **Hướng sửa:** Dùng thao tác `create` và coi lỗi 409 là đã đồng bộ. Đưa log dự phòng quay lại parser.

**TB5. Mức CRITICAL/WARNING không được quy về FATAL/WARN** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/collector/index.js:19`, `BE/parser/normalizer.js:121`
- **Hậu quả:** Log CRITICAL không tạo sự cố, không cảnh báo, không được tính vào số lỗi. Log WARNING lọt khỏi bộ lọc WARN.
- **Hướng sửa:** Trong `parseJsonLog`, đổi CRITICAL→FATAL và WARNING→WARN trước khi lưu.

### Phát hiện bất thường

**TB6. Bộ mẫu Drain và mô hình ML chỉ phủ BGL** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/anomaly-engine/index.js:33`
- **Lỗi:** Log HDFS và log ứng dụng luôn ra vector toàn 0 (đã thử 2000/2000 dòng HDFS_2k), nên tầng ML không bao giờ bắt được.
- **Hướng sửa:** Chọn vocab và mô hình theo nguồn dữ liệu. Tối thiểu, báo "ML không áp dụng" khi mọi dòng đều là mẫu lạ.

### Sự cố & cảnh báo

**TB7. Sự cố P1 đã leo thang nhưng còn NEW thì rơi khỏi danh sách sau 1 giờ** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/search-api/incidentService.js:319`
- **Lỗi:** Admin nhận thông báo P1 nhưng không tìm thấy sự cố để tiếp nhận.
- **Hướng sửa:** Thêm `OR escalated = 1` vào `getTrackedIncidentRecords`.

**TB8. Viewer được giao có thể đổi mức ưu tiên, nguyên nhân, cách xử lý và mở lại sự cố đã đóng qua nút "tiếp nhận"** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/search-api/incidentService.js:147/159`, route `index.js` (PATCH status)
- **Ví dụ:** Gửi `{status:'ACKNOWLEDGED', priority:'P4', root_cause:'x'}` hạ một sự cố P1 xuống P4 và ghi đè kết luận của admin.
- **Hướng sửa:** Với viewer, bỏ qua `priority/root_cause/action_taken` và chỉ cho đổi NEW→ACKNOWLEDGED. Kiểm tra `priority` thuộc P1–P4.

**TB9. Chat gửi qua socket (cách Web gửi) không tạo mục chuông thông báo** — ✅ Đã sửa
- **Vị trí:** `BE/search-api/index.js:336`
- **Đã sửa:** Thêm hàm dùng chung `notifyChatRecipients()`, gọi ở cả REST lẫn socket `sre_chat_send`. Có test.

### API

**TB10. JWT không kiểm tra lại role hay tài khoản** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/search-api/authService.js:321`
- **Hậu quả:**
  - Admin bị hạ quyền vẫn giữ quyền admin trong 24 giờ và có thể tự nâng quyền lại.
  - Tài khoản đã xóa vẫn truy cập được.
- **Hướng sửa:** Đọc role từ DB trong `authenticateToken` và socket middleware, hoặc dùng cột `token_version`.

**TB11. Ngữ cảnh AI cắt `LIMIT 25` trước khi lọc theo viewer** — ✅ Đã sửa
- **Vị trí:** `BE/search-api/aiService.js:259`
- **Đã sửa:** Lọc `LOWER(nguoi_phu_trach)=LOWER(?)` ngay trong SQL. Có test với hơn 25 sự cố khác.

**TB12. KPI "FATAL 1 giờ" thực ra đếm trong 24 giờ** — ✅ Đã sửa
- **Vị trí:** `BE/search-api/opensearchQueries.js:622`
- **Đã sửa:** Thêm bộ lọc riêng cho 1 giờ. Ngưỡng bất thường đổi sang `gte 0.7`, khớp phần dự phòng.

**TB13. Giờ tin nhắn chat lệch 7 tiếng sau khi tải lại** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/database/sqlite.js:473`, `GET /chat/messages`
- **Lỗi:** `CURRENT_TIMESTAMP` không có `Z`, nên client đọc thành giờ địa phương.
- **Hướng sửa:** Trả qua `normalizeSqliteTimestamp`, hoặc lưu bằng `toISOString()`.

**TB14. Bấm ô heatmap chỉ quét 500 log lỗi mới nhất; giờ trên heatmap lệch múi giờ khi chạy trên Render** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `BE/search-api/opensearchQueries.js:765`
- **Hướng sửa:** Đưa khung giờ chính xác vào range của OpenSearch, và dùng `timeZone: 'Asia/Ho_Chi_Minh'`.

### Web

**TB15. Thẻ KPI chỉ tăng, không bao giờ giảm** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `FE/src/App.jsx:1323`
- **Lỗi:**
  - Dùng `Math.max(prev, server)`.
  - Cộng dồn realtime theo luật lỏng hơn máy chủ.
- **Liên quan:** Chatbot nay đã lấy số từ máy chủ, nên không còn bị ảnh hưởng.
- **Hướng sửa:** Dùng thẳng số máy chủ trả về mỗi lần làm mới.

**TB16. Danh sách sự cố realtime dùng luật khác REST** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `FE/src/App.jsx:1154`
- **Lỗi:** ERROR điểm thấp vẫn hiện realtime, rồi biến mất khi làm mới.
- **Hướng sửa:** Dùng chung ngưỡng cấu hình với máy chủ.

**TB17. Mỗi lần tìm kiếm gửi 2 request; "Đặt lại bộ lọc" chạy đua với bộ lọc cũ** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `FE/src/App.jsx:1509`
- **Hướng sửa:** Effect tự tải chỉ chạy khi đổi tab. Bỏ qua phản hồi cũ bằng request id.

### Mobile

**TB18. Nút "Tiếp nhận" ở màn chi tiết luôn gửi `priority: 'P2'`, hạ sự cố P1** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `Mobile/src/screens/anomalies/IncidentDetailScreen.js:222`
- **Hướng sửa:** Bỏ `priority` (hoặc gửi đúng mức hiện tại), kèm `snapshot`.

**TB19. Màn chi tiết không cập nhật khi người khác đổi trạng thái** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `Mobile/src/screens/anomalies/IncidentDetailScreen.js:215`
- **Hậu quả:** Bấm "Tiếp nhận" trên bản cũ sẽ mở lại sự cố đã xử lý.
- **Hướng sửa:** Nghe `incident_updated` hoặc tải lại khi màn hình được focus, và chặn ở máy chủ (xem TB8).

**TB20. Tải `/config` lỗi mà bấm Lưu thì xóa sạch cấu hình cảnh báo thật** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `Mobile/src/screens/profile/AdminSettingsScreen.js:69`
- **Hậu quả:** Mất webhook Discord, email nhận và từ khóa; cảnh báo bị tắt.
- **Hướng sửa:** Có cờ `loadFailed` và khóa nút Lưu khi tải lỗi.

**TB21. Màn Log nhanh (QuickAction)** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `Mobile/src/screens/quickAction/QuickActionScreen.js:130`
- **Lỗi 1:** Luồng realtime bỏ qua bộ lọc mức và từ khóa, làm tổng bị phồng.
- **Lỗi 2:** Khoảng "Tất cả" thực chất chỉ là 24 giờ.
- **Hướng sửa:** Lọc log realtime theo bộ lọc đang chọn. Với "Tất cả", gửi `from` thật sớm.

**TB22. Phiên hết hạn nhưng mã push vẫn gắn với tài khoản cũ** — ✅ Đã sửa (đợt 2)
- **Vị trí:** `Mobile/src/context/AuthContext.js:176`
- **Hậu quả:** Điện thoại đã đăng xuất vẫn nhận tin nhắn riêng của người dùng cũ trên màn hình khóa.
- **Hướng sửa:** Gỡ mã thiết bị khi phiên hết hạn, bằng chính mã thiết bị làm bằng chứng.

---

## 3. Mức thấp

| # | Vị trí | Lỗi | Hướng sửa | Trạng thái |
|---|---|---|---|---|
| T1 | `BE/parser/normalizer.js:128` | `hash_id = md5(timestamp+service+message)` gộp các sự kiện khác môi trường hoặc cùng mili giây, nên tổng realtime lệch tổng trong OpenSearch | Thêm `environment` hoặc nonce ổn định vào hash | ⏸ Giữ nguyên (bạn chọn, tránh ghi trùng khi retry) |
| T2 | `BE/collector/index.js:27` | `timestamp` sai định dạng làm job lỗi và mất log; epoch tính bằng giây bị lưu thành năm 1970 | Từ chối ngày không hợp lệ; đổi giây sang mili giây | ✅ Đã sửa (đợt 2) |
| T3 | `BE/parser/index.js:30` | Mẫu Drain không được ghi vào log, nên gom sự cố theo message thô: 461 nhóm so với 109 mẫu | Chuẩn hóa hex (`0x...`) trong group key | ✅ Đã sửa (đợt 2) |
| T4 | `rule-based/detector.js:121` | Luật "tần suất lỗi" chỉ đếm trong 1 lô 10 log | Đếm theo phút, xuyên lô | ✅ Đã sửa (đợt 2) |
| T5 | `BE/parser/index.js:33` | Z-Score không bao giờ làm tăng `anomaly_score` | Cộng thêm điểm khi Z-Score bắt được | ✅ Đã sửa (đợt 2) |
| T6 | `rule-based/detector.js:35` | Từ khóa so khớp chuỗi con: "oom" trúng "zoom", "room" | So khớp theo ranh giới từ | ✅ Đã sửa (đợt 2) |
| T7 | `statistical/detector.js:214` | CRITICAL bị loại khỏi bộ đếm tỉ lệ lỗi | Dùng chung một tập mức cảnh báo | ✅ Đã sửa (đợt 2) |
| T8 | `incidentService.js:152` | Sự cố RESOLVED có thể bị mở lại thành ACKNOWLEDGED mà vẫn giữ thông tin "đã xử lý" | Chặn với viewer; xóa trường xử lý khi mở lại | ✅ Đã sửa (đợt 2) |
| T9 | `alertService.js:248` | Cooldown dùng chung cho mọi dịch vụ, có thể nuốt mất cảnh báo FATAL của dịch vụ khác | Cho FATAL vượt cooldown, hoặc gom vào digest | ✅ Đã sửa (đợt 2) |
| T10 | `cronService.js:346` | `retentionDays` âm sẽ xóa toàn bộ log | Kẹp giá trị trong khoảng 1–365 | ✅ Đã sửa (đợt 2) |
| T11 | `BE/search-api/index.js:144` | Rate limiter không bật `trust proxy`: mọi người dùng qua ngrok/Render chung một hạn mức đăng nhập và AI | `app.set('trust proxy', 1)`; giới hạn AI theo username | ✅ Đã sửa (đợt 2) |
| T12 | `FE/src/App.jsx:505` | Bấm thông báo của sự cố ngoài danh sách thì không có phản hồi | Tải sự cố theo ID, hoặc hiện toast | ✅ Đã sửa (đợt 2) |
| T13 | `FE/src/App.jsx:1166` | Cập nhật realtime làm mất `occurrence_count` và cờ `escalated` | Gộp các trường này khi cập nhật | ✅ Đã sửa (đợt 2) |
| T14 | `FE/src/components/CronTab.jsx:313` | Hành động trong nhật ký kiểm toán vẫn là tiếng Việt ở chế độ ENG | Bổ sung bản dịch trong `i18n.js` | ✅ Đã sửa (đợt 2) |
| T15 | `FE/src/components/IncidentNoteModal.jsx:117` | Gửi ghi chú hoặc kết luận lỗi vẫn xóa nội dung đã gõ | Chỉ xóa khi gửi thành công | ✅ Đã sửa (đợt 2) |
| T16 | `Mobile/.../AnomaliesScreen.js:339` | Số đếm theo trạng thái lấy từ danh sách bị cắt (top 50) | Dùng `status_counts` từ máy chủ | ✅ Đã sửa |
| T17 | `FE/src/components/CustomSelect.jsx` | Ô "Nơi nhận" khi gắn log luôn mở danh sách xuống dưới, bị khung chat cắt và không cuộn được (người dùng báo, đã xác nhận) | Tự lật lên khi thiếu chỗ; `maxHeight` theo khoảng trống thực tế | ✅ Đã sửa |

---

## 4. Ghi chú triển khai đợt 2

- **TB3:** che theo tên khóa (`password`, `token`, `api_key`, `authorization`, `cookie`, `secret`...), đệ quy vào mảng, và bắt cả `"password":"x"`.
- **TB10:** mỗi request và kết nối socket đều đọc role từ bảng `nguoi_dung`. Tài khoản bị xóa thì nhận 403 `TOKEN_INVALID` ngay. Đổi mật khẩu (tự đổi hoặc admin đặt lại) tăng `token_version`, nên mọi JWT cũ bị từ chối và socket đang mở bị ngắt. Thiết bị đang đổi nhận token mới.
- **TB22:** `POST /push/unregister` không còn bắt buộc JWT; chính mã thiết bị là bằng chứng.
- **TB4:** replay dùng thao tác `create`. Log Collector lưu lúc Redis sập (`fallback_source: 'collector'`) được đưa lại hàng đợi để Parser chạy phát hiện. Bản ghi bị từ chối vĩnh viễn (4xx) được bỏ khỏi hàng chờ nhưng vẫn giữ trong `log_du_phong`.
- **TB6:** chỉ làm mức tối thiểu như bạn chọn. Lô có mọi dòng là mẫu lạ thì báo `ml_not_applicable`, không gọi ML.
- **T4:** luật tần suất dùng bộ đếm theo phút xuyên lô (`errorRate.count`), ngưỡng 10 lỗi/phút.
- **T7:** đã được TB5 xử lý luôn, vì CRITICAL được quy về FATAL trước khi đến các tầng phát hiện.
- **T9:** FATAL có nhịp cooldown riêng ở mức cơ bản (60 giây Discord, 300 giây email), không bị giãn theo luồng ERROR của dịch vụ khác.
- **T11:** `trust proxy` chỉ tin proxy nội bộ (loopback, mạng riêng). Giới hạn gọi AI tính theo từng tài khoản.
- **T12:** khi sự cố không còn trong danh sách, hiện thông báo; chưa thêm API lấy sự cố theo ID.
- **TB14:** heatmap, nhãn biểu đồ và ô drill-down đều tính theo giờ Việt Nam (UTC+7).
- **Thay đổi dữ liệu:** `buildIncidentGroupKey` nay chuẩn hóa hex. Các sự cố đang mở có hex trong khóa nhóm sẽ tách thành nhóm mới một lần.

## 5. Rà soát lần 2 (20/12/2026)

3 nhánh rà soát song song: luồng thu nạp, API, Web/Mobile. Tìm thêm 25 lỗi mới (không trùng các mục trên). **Đã sửa cả 25.** BE test 49/49, FE build OK, Mobile không lỗi cú pháp.

### Ngoài danh sách: chatbot Mobile báo "chưa có dữ liệu log"
- **Nguyên nhân:** tiến trình Search API khởi động lúc 19:08, trước khi phần số liệu máy chủ cho chatbot được thêm (21:06). Code không sai.
- **Cách xử lý:** khởi động lại backend.
- **Sửa kèm:** prompt AI trỏ đúng tiêu đề `[SỐ LIỆU THỰC TẾ TỪ MÁY CHỦ]`.

### Mức cao
| # | Lỗi | Vị trí | Đã sửa |
|---|---|---|---|
| R1 | Log Collector được đưa lại hàng đợi bị đánh dấu đồng bộ trước; OpenSearch sập thì `INSERT OR IGNORE` bỏ qua và log mất hẳn | `database/sqlite.js` `luuLogDuPhong` | ✅ Lưu lại thì cập nhật `raw_payload` và đưa về `da_dong_bo=0` |
| R2 | Xóa tài khoản hoặc đổi role không ngắt socket, không xóa mã push | `authService.deleteUser`, `index.js` | ✅ Xóa mã push. Ngắt socket khi xóa, đổi role hoặc đặt lại mật khẩu. Web/Mobile tự kết nối lại bằng token mới |
| R3 | `npm test` nạp `BE/.env` và gửi email/Discord thật | `tests/api_security.test.js` | ✅ Đặt rỗng mọi khóa kênh gửi và AI trước khi import (dotenv không ghi đè) |
| R4 | Viewer gửi ghi chú cho ID bất kỳ tạo được sự cố giả và ghi đè snapshot | `index.js` notes/status, `addIncidentNote` | ✅ Người không phải admin: ID phải có trong SQLite hoặc OpenSearch (nếu không thì 404); snapshot lấy từ máy chủ; loại ghi chú chỉ NOTE/INVESTIGATION |

### Mức trung bình
| # | Lỗi | Đã sửa |
|---|---|---|
| R5 | Daily Digest: tổng log tối đa 10.000; ngưỡng bất thường 0.5 | ✅ `track_total_hits: true`, ngưỡng 0.7 như KPI |
| R6 | SLA tính tuổi theo timestamp log, nên replay hàng loạt bị nâng P1 | ✅ Cột mới `su_co.thoi_gian_tao` (giờ máy chủ) dùng cho SLA |
| R7 | Giãn cảnh báo tự về 0 sau mỗi 10 phút kể từ lần gửi, nên email gửi dồn dập | ✅ "Yên ổn" đo từ lần thấy bất thường gần nhất (kể cả lần bị chặn) |
| R8 | Redis đang `connecting`: lệnh nằm trong hàng chờ offline nên log bị xử lý 2 lần | ✅ Collector chỉ đẩy khi Redis `ready`; replay đặt `jobId` cố định |
| R9 | Từ khóa nguy hiểm ở một dòng làm mọi ERROR khác trong lô thành bất thường | ✅ Chỉ tín hiệu cấp lô (tần suất, Z-Score, ML) mới lan sang dòng ERROR |
| R10 | Web lưu cấu hình mặc định khi chưa tải được `/config`, nên xóa mất mật khẩu SMTP | ✅ Khóa lưu cho tới khi tải được; công tắc Cron hoàn lại khi lưu lỗi |
| R11 | Admin tự đặt lại mật khẩu ở Quản lý tài khoản thì bị đăng xuất | ✅ Máy chủ từ chối (dùng Đổi mật khẩu); Web/Mobile ẩn ô mật khẩu khi sửa chính mình |

### Mức thấp
| # | Lỗi | Đã sửa |
|---|---|---|
| R12 | Cron và giờ Discord theo múi giờ máy chủ | ✅ `timezone: 'Asia/Ho_Chi_Minh'` cho cron; thêm `timeZone` khi định dạng giờ |
| R13 | Nhóm lặp quá 50 lần sinh "sự cố ma" | ✅ Log con không còn trong `related_log_ids` tìm cha theo `group_key` và khoảng thời gian |
| R14 | Viewer dùng được trình giả lập; nhánh dự phòng sinh cảnh báo thật | ✅ Chỉ admin; WARN không là bất thường; log mẫu `simulated` không gửi cảnh báo |
| R15 | Bộ đếm lỗi theo phút cộng cả log tồn đọng cũ | ✅ Bỏ qua log cũ hơn 5 phút |
| R16 | `attributes` bị lồng thành `attributes.attributes` | ✅ Gộp phẳng |
| R17 | Collector từ chối mức ERR/CRIT/TRACE và log chỉ có `severity` | ✅ Kiểm tra bằng `normalizeLevel`, nhận `severity` |
| R18 | Không có index template, nên `anomaly_score` có thể bị ánh xạ thành `long` | ✅ Template `logpulse-logs` (`float`/`date`/`boolean`) áp cho index mới |
| R19 | Mobile hiện trùng ghi chú vừa thêm | ✅ Bỏ trùng theo id |
| R20 | Web: ô mức ưu tiên giữ giá trị cũ khi SLA nâng mức, và vẫn hiện cho viewer | ✅ Đồng bộ theo `incident_priority`; ẩn với viewer, ghi chú của viewer không nêu mức |
| R21 | Mobile: bấm thông báo sự cố không còn trong danh sách thì không có phản hồi | ✅ Tải lại 1 lần rồi báo và xóa tham số |
| R22 | Mobile: bấm thông báo chat lần 2 từ cùng người gửi không mở hội thoại | ✅ Xóa tham số `peer` sau khi dùng |
| R23 | Web: phiên hết hạn không dọn dữ liệu của người dùng cũ | ✅ Dọn như `handleLogout` |
| R24 | Mobile dùng ngưỡng realtime khác REST/Web; KPI Mobile tăng rồi tự giảm | ✅ Danh sách dùng `is_anomaly` hoặc điểm ≥ 0.5; KPI chỉ đếm điểm ≥ 0.7 |
| R25 | Prompt AI nhắc một tiêu đề không còn tồn tại | ✅ Đổi cho khớp tiêu đề số liệu máy chủ |
