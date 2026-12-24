# Kiến Trúc Hệ Thống Log Analytics & Anomaly Detection Dashboard

## 1. Luồng Dữ Liệu Realtime (Log Streaming Architecture)

```mermaid
graph TD
    A[HDFS / BGL Real Stream Generator] -->|HTTP POST| B[Collector Service :4000]
    B -->|Push Job| C[Redis Queue / BullMQ]
    C -->|Worker Process| D[Parser Service]
    D -->|Index Doc| E[(OpenSearch :9200)]
    D -->|broadcastNewLog| F[Search API / Socket.IO :5000]
    F -->|Query / Mutate| K[(SQLite Database: sre_enterprise.sqlite)]
    F -->|WebSocket Event: new_log| G[Vite React Frontend :3000 / Vercel]
    F -->|WebSocket Event: new_log| J[Expo Mobile App :8081]
    F -->|sendDiscordAlert| H[Discord Webhook API]
    F -->|sendEmailAlert| I[Email SMTP / Gmail]
```

## 2. Các Thành Phần Chính (Services & Ports)

| Service | Công Nghệ | Port | Chức Năng |
| :--- | :--- | :--- | :--- |
| **Collector Service** | Express.js | `4000` | Tiếp nhận log đa môi trường qua HTTP (`/api/v1/logs`, `/batch`); đẩy Redis BullMQ kèm timeout 2,5s và fallback lưu SQLite `log_du_phong` trả HTTP `202` khi Redis ngắt kết nối |
| **Search API & WebSocket** | Express + Socket.IO | `5000` | Cung cấp RESTful Search API, phát sóng log realtime (REST và Socket.IO đều bắt buộc JWT, trừ `/health` và đăng nhập), quản lý cấu hình & phát cảnh báo đa kênh |
| **Parser Service** | Worker Thread / BullMQ | N/A | Bóc tách cấu trúc log (Drain Mining trên 100% dữ liệu thật HDFS/BGL/OpenSearch, hỗ trợ Infinite Scroll 10 bản ghi), gắn Anomaly Score; gom lô 10 log / 2 giây và chỉ báo job hoàn thành sau khi lô đã lưu vào OpenSearch/SQLite; tầng Z-Score so số lỗi của phút hiện tại với tối đa 30 phút trước (`createErrorRateTracker`, giữ trong bộ nhớ) |
| **OpenSearch Storage** | OpenSearch Cluster | `9200` | Lưu trữ chỉ mục log và hỗ trợ tìm kiếm toàn văn |
| **Frontend UI (Web)** | React + Vite + CSS | `3000` | Giao diện theo dõi log, biểu đồ trực quan, bộ lọc đa môi trường (`PROD`/`STG`/`DEV`), bảng chủ đạo xanh dương `#0284c7`, badge gom sự cố `xN` & `ESCALATED`, Tab Users/Cron, SRE Messenger 2 cột, Sao lưu/Phục hồi SQLite (`AdminSettingsModal`) |
| **Mobile App (Expo)** | React Native + Expo | `8081` | Ứng dụng di động đa nền tảng 5 Tabs phẳng, Stack Navigation (`Templates`, `AdminSettings`, `UserManagement`, `IncidentDetail`), badge `PROD`/`STG`/`DEV` · `xN` · `ESCALATED`, lọc môi trường, cấu hình SLA & Backup/Restore SQLite. Một kết nối Socket.IO dùng chung (`services/realtime.js`): mở khi đăng nhập, log `new_log` giao theo lô mỗi 1,5 giây, tab đang ẩn không xử lý |
| **Multi-Channel Alerts** | Discord Webhook + Nodemailer + FCM HTTP v1 | HTTPS / SMTP | Gửi tin nhắn tức thì sang Discord, gửi email báo cáo sự cố qua Gmail với template HTML tối giản chống XSS (`renderOperationalEmailShell`) và gửi push (`pushService.js`) khi có tin nhắn SRE hoặc phân công sự cố: Android qua Firebase FCM HTTP v1, iPhone chạy Expo Go qua Expo Push API (`exp.host`, mã `ExponentPushToken[...]`, cần EAS `projectId`) |
| **Media & Avatar Storage** | Cloudinary Upload API v1.1 (`cloudinaryService.js`) | HTTPS | Lưu trữ và cập nhật ảnh đại diện (`nguoi_dung.avatar_url`) ký SHA-1 từ backend qua `PATCH /api/v1/auth/avatar` & `POST /api/v1/upload/avatar` cho cả Web và Mobile |
| **ML API (Python)** | FastAPI + scikit-learn | `8000` | Serve Isolation Forest & Logistic Regression (`.pkl` + `drain_vocab.json`) real-time qua `POST /predict` |
| **AI Assistant Service** | Groq + Gemini REST API | N/A (tích hợp trong Search API :5000) | Trợ lý AI phân tích log (RCA) kèm che dữ liệu nhạy cảm (`***REDACTED***`). Groq (`openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, primary) + Gemini (`gemini-2.5-flash`, `gemini-3.6-flash` fallback & Multimodal Image Vision). Máy chủ tự gắn khối `[SỐ LIỆU THỰC TẾ TỪ MÁY CHỦ]` (tổng log OpenSearch, KPI 24h/1h, số sự cố theo trạng thái) cho mọi role, không dùng số do client gửi; viewer chỉ nhận sự cố được giao cho mình. |
| **SRE Internal Messenger** | Socket.IO + SQLite (`tin_nhan_noi_bo`) | N/A (tích hợp trong Search API :5000) | Kênh trao đổi realtime xác thực JWT hỗ trợ Kênh Chung (`ALL`) và nhắn riêng 1-1 theo cặp `nguoi_gui`/`nguoi_nhan` (Socket room `user:<username>`, danh bạ `/api/v1/chat/users`), đính kèm thẻ log sự cố. Gửi qua socket hay REST đều tạo mục chuông `SRE_CHAT` (`notifyChatRecipients`) và push. |
| **Pipeline Health Service** | BullMQ API + Rolling Metrics | N/A (tích hợp trong Search API :5000) | Giám sát trạng thái hàng đợi BullMQ (waiting/active/failed), tính thông lượng throughput (log/s) & độ trễ pipeline. `GET /api/v1/pipeline/health` trả trạng thái thật `OK`/`DOWN` của `collector` (gọi `:4000/health`), `parser` (số worker BullMQ) và `opensearch` (ping); `sources` là `OK` nếu có log trong 60 giây gần nhất, ngược lại `IDLE`. Một dịch vụ ngừng thì trạng thái chung là `DEGRADED` |
| **Authentication & RBAC** | JWT + bcryptjs | N/A (tích hợp trong Search API :5000) | Quản lý đăng nhập, phân quyền RBAC chặt chẽ (`requireAdmin` / `authenticateToken`; role và sự tồn tại tài khoản đọc lại từ DB mỗi request và khi bắt tay Socket.IO qua `resolveTokenUser`; JWT mang `tv` khớp cột `nguoi_dung.token_version`, đổi mật khẩu thì tăng số này để thu hồi token cũ, ngắt socket và trả token mới cho thiết bị đang dùng; `trust proxy` chỉ tin proxy nội bộ, giới hạn AI theo tài khoản) và CRUD tài khoản Admin/Viewer (`/api/v1/users`) kèm `avatar_url`, tích hợp kiểm toán `nhat_ky_he_thong` |
| **Incident Lifecycle Service** | SQLite Database (`better-sqlite3`) | N/A (tích hợp trong Search API :5000) | Quản lý vòng đời sự cố (NEW ➔ ACK ➔ RESOLVED), gom nhiều log cùng template trong 30p thành 1 sự cố (`correlateAnomalyToIncident`, `occurrence_count`, `related_log_ids`; log đến trễ chỉ gom khi nằm trong `[first_seen - 30p, last_seen + 30p]`, `last_seen` không bao giờ lùi), tự động leo thang SLA lên P1 sau 15p tính từ giờ máy chủ lúc tạo (`su_co.thoi_gian_tao`, `checkAndEscalateOverdueIncidents`), phân công người phụ trách (`nguoi_phu_trach`), bắt buộc `root_cause` & `action_taken` khi đóng. Chỉ log có `is_anomaly` hoặc điểm ≥ ngưỡng mới thành sự cố (ERROR/FATAL điểm thấp không tạo). `GET /api/v1/anomalies` trả thêm `status_counts` (`ALL/NEW/ACKNOWLEDGED/RESOLVED/assigned/assigned_to_me`, đếm thật trong SQLite) cho huy hiệu bộ lọc Web & Mobile. Có tham số `status` (ALL/NEW/ACKNOWLEDGED/RESOLVED), `assigned` (any/me) hoặc `offset` thì danh sách lấy thẳng từ `su_co` theo đúng điều kiện đếm (`listIncidentRecords`, phân trang, trả `total`, `has_more`, `assignee_counts`); không có thì giữ cách cũ (log 1h + sự cố theo dõi) |
| **Notification Center Service** | SQLite (`thong_bao`) + Socket.IO + REST | N/A (tích hợp trong Search API :5000) | Lưu thông báo nghiệp vụ (`INCIDENT_ASSIGNED`, `INCIDENT_ACK`, `INCIDENT_NOTE`, `INCIDENT_RESOLVED`, `INCIDENT_ESCALATED`, `SRE_CHAT`), phát realtime `new_notification`, điều hướng sâu Web & Mobile (`/api/v1/notifications*`) |
| **Enterprise SQLite Database** | SQLite 3 (WAL mode) | File `BE/data/sre_enterprise.sqlite` | Lưu trữ bền vững 11 bảng dữ liệu SRE (đa môi trường, gom cụm sự cố, SLA escalation, audit trail, lịch sử cron, `log_du_phong`, `thiet_bi_thong_bao`, `thong_bao`) + Sao lưu/Phục hồi nóng qua `db.backup()` (`BE/data/backups/`) |
| **Cron & Retention Service** | node-cron + OpenSearch + SQLite | N/A (tích hợp trong Search API :5000) | Lập lịch Daily Digest (08:00), Retention Cleanup (00:00) theo giờ `Asia/Ho_Chi_Minh`, đồng bộ 60s bảng `log_du_phong` (`replayPendingFallbackLogs`: thao tác `create`, 409 coi như đã có; log Collector lưu lúc Redis sập được đưa lại hàng đợi với `jobId` cố định để Parser chạy phát hiện; Collector chỉ đẩy khi Redis `ready`) và quét leo thang SLA mỗi 60s (`runSlaEscalationCheck`); mỗi lượt quét gộp các sự cố vừa leo thang thành 1 tin Discord, 1 email và 1 thông báo cho mỗi người nhận |

## 3. ML Training Pipeline (Offline — chạy 1 lần)

```
[HDFS_100k_seq.log + anomaly_label.csv]  [BGL_2k.log]
       │ hdfsLoader.js                        │ bglLoader.js
       ▼ (block_id sequences)                 ▼ (time windows 60s)
[generate_vectors.js] ──────────────► [generate_vectors.js]
       │ Drain Vectorizer                     │ Drain Vectorizer
       ▼                                      ▼
[vectors_hdfs.json]                   [vectors_bgl.json]
       │                                      │
       └──────────────────┬───────────────────┘
                          ▼
             [train_and_evaluate.py]
                  │  Isolation Forest (TF-IDF Unsupervised)
                  │  Logistic Regression (Supervised)
                  ▼
        [*.pkl models]   [results_hdfs.json / results_bgl.json]
             (Precision / Recall / F1)
```

## 4. Bộ Công Cụ Benchmark & Đánh Giá Định Lượng (Evaluation Suite)

Hệ thống tích hợp sẵn kịch bản kiểm thử toàn diện `npm run benchmark:full` (`BE/benchmark/full_evaluation.js`), `e2e_and_fault_benchmark.js` và `eval_ai_copilot.js`:
- **Hiệu năng Pipeline & Chịu Lỗi 4 Thành Phần**: Đo thông lượng, phân vị độ trễ (Avg, p50, p90, p99), CPU/RAM, giảm nhiễu cảnh báo và kiểm chứng mất `0%` log khi gián đoạn `Redis`, `OpenSearch`, `Collector` hoặc `ML API`.
- **Đánh giá độ chính xác 5 mô hình & Drain**: Đo Grouping Accuracy của Drain và đối chiếu Precision, Recall, F1-Score, Accuracy, Confusion Matrix giữa Rule-based, Z-Score, Isolation Forest, Logistic Regression và Hybrid 3-Tier trên cùng tập test holdout (`HDFS_100k_seq` và `BGL_2k`).
- **Đánh giá AI Copilot (`15 ca RCA` + Chống ảo giác)**: Kiểm tra tỷ lệ che dữ liệu nhạy cảm (`100%`), đối khớp từ khóa miền nguyên nhân gốc rễ, độ trễ phản hồi Groq/Gemini và bám sát ngữ cảnh sự cố thật/từ chối sự cố không tồn tại.
- **Xuất báo cáo khoa học**: Lưu kết quả tự động ra `BE/benchmark/evaluation_summary.json`, `e2e_fault_summary.json` và `ai_copilot_eval_summary.json` phục vụ trực tiếp cho báo cáo đồ án tốt nghiệp.

