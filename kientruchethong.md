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
| **Collector Service** | Express.js | `4000` | Tiếp nhận log từ client/streamer qua HTTP API; tích hợp cơ chế Ingestion Fallback ghi trực tiếp SQLite và phát sóng Socket.IO khi collector offline |
| **Search API & WebSocket** | Express + Socket.IO | `5000` | Cung cấp RESTful Search API, phát sóng log realtime, quản lý cấu hình & phát cảnh báo đa kênh |
| **Parser Service** | Worker Thread / BullMQ | N/A | Bóc tách cấu trúc log (Drain Mining trên 100% dữ liệu thật HDFS/BGL/OpenSearch, hỗ trợ Infinite Scroll 10 bản ghi), gắn Anomaly Score |
| **OpenSearch Storage** | OpenSearch Cluster | `9200` | Lưu trữ chỉ mục log và hỗ trợ tìm kiếm toàn văn |
| **Frontend UI (Web)** | React + Vite + CSS | `3000` | Giao diện theo dõi log, biểu đồ trực quan, bảng chủ đạo xanh dương `#0284c7` có viền ô, Tab Quản lý tài khoản Infinite Scroll + Bộ lọc SQL & Modal CRUD + Cloudinary Avatar (`UsersTab`), Tab Cron & Kiểm toán thao tác (`CronTab`), SRE Messenger 2 cột, Phân công sự cố |
| **Mobile App (Expo)** | React Native + Expo | `8081` | Ứng dụng di động đa nền tảng (iOS/Android) 5 Tabs phẳng, Stack Navigation (`Templates`, `ChangePassword`, `AdminSettings`, `UserManagement`, `IncidentDetail`), chọn & upload Avatar Cloudinary (`expo-image-picker`), SRE Messenger 1-1, Phân công sự cố, Thông báo đẩy 2 lớp (`expo-notifications` + FCM `datn-ec0c7` chống chồng tài khoản) |
| **Multi-Channel Alerts** | Discord Webhook + Nodemailer + FCM HTTP v1 | HTTPS / SMTP | Gửi tin nhắn tức thì sang Discord, gửi email báo cáo sự cố qua Gmail với template HTML tối giản chống XSS (`renderOperationalEmailShell`) và gửi Push Firebase FCM HTTP v1 (`pushService.js`) |
| **Media & Avatar Storage** | Cloudinary Upload API v1.1 (`cloudinaryService.js`) | HTTPS | Lưu trữ và cập nhật ảnh đại diện (`nguoi_dung.avatar_url`) ký SHA-1 từ backend qua `PATCH /api/v1/auth/avatar` & `POST /api/v1/upload/avatar` cho cả Web và Mobile |
| **ML API (Python)** | FastAPI + scikit-learn | `8000` | Serve Isolation Forest & Logistic Regression (`.pkl` + `drain_vocab.json`) real-time qua `POST /predict` |
| **AI Assistant Service** | Groq + Gemini REST API | N/A (tích hợp trong Search API :5000) | Trợ lý AI phân tích log, giải thích nguyên nhân bất thường, hỏi đáp tự do về giám sát hệ thống. Groq (primary) + Gemini (`gemini-3.8-flash` fallback & Multimodal Image Vision). Hiệu ứng Typewriter render mượt mà. |
| **SRE Internal Messenger** | Socket.IO + SQLite (`tin_nhan_noi_bo`) | N/A (tích hợp trong Search API :5000) | Kênh trao đổi realtime xác thực JWT hỗ trợ Kênh Chung (`ALL`) và nhắn riêng 1-1 theo cặp `nguoi_gui`/`nguoi_nhan` (Socket room `user:<username>`, danh bạ `/api/v1/chat/users`), đính kèm thẻ log sự cố. |
| **Pipeline Health Service** | BullMQ API + Rolling Metrics | N/A (tích hợp trong Search API :5000) | Giám sát trạng thái hàng đợi BullMQ (waiting/active/failed), tính thông lượng throughput (log/s) & độ trễ pipeline |
| **Authentication & RBAC** | JWT + bcryptjs | N/A (tích hợp trong Search API :5000) | Quản lý đăng nhập, phân quyền RBAC chặt chẽ (`requireAdmin` / `authenticateToken`) và CRUD tài khoản Admin/Viewer (`/api/v1/users`) kèm `avatar_url`, tích hợp kiểm toán `nhat_ky_he_thong` |
| **Incident Lifecycle Service** | SQLite Database (`better-sqlite3`) | N/A (tích hợp trong Search API :5000) | Quản lý vòng đời sự cố SRE chuẩn hóa (NEW ➔ ACK ➔ RESOLVED), phân công người phụ trách (`nguoi_phu_trach` qua `PATCH /api/v1/anomalies/:id/assignee`), lưu `tom_tat_log` snapshot, cho phép Viewer được giao tiếp nhận `ACKNOWLEDGED`, bắt buộc `root_cause` & `action_taken` khi đóng sự cố |
| **Notification Center Service** | SQLite (`thong_bao`) + Socket.IO + REST | N/A (tích hợp trong Search API :5000) | Lưu thông báo nghiệp vụ (`INCIDENT_ASSIGNED`, `INCIDENT_ACK`, `INCIDENT_NOTE`, `INCIDENT_RESOLVED`, `SRE_CHAT`) theo từng tài khoản, phát realtime `new_notification`, hỗ trợ đánh dấu đã đọc/xóa và điều hướng sâu trên Web & Mobile (`/api/v1/notifications*`) |
| **Enterprise SQLite Database** | SQLite 3 (WAL mode) | File `BE/data/sre_enterprise.sqlite` | Lưu trữ bền vững 11 bảng dữ liệu chuẩn SRE: người dùng RBAC (`avatar_url`), vòng đời sự cố (`tom_tat_log`), ghi chú điều tra, cấu hình hệ thống, lịch bảo trì, nhật ký kiểm toán ISO (Audit Trail), lịch sử cron, tin nhắn nội bộ SRE (`nguoi_nhan`), bảng `log_du_phong`, `thiet_bi_thong_bao` và `thong_bao` |
| **Cron & Retention Service** | node-cron + OpenSearch + SQLite | N/A (tích hợp trong Search API :5000) | Lập lịch tự động gửi Daily Digest lúc 08:00 (Discord + Email), dọn dẹp log cũ quá hạn lúc 00:00 (Retention Policy) và ghi lịch sử chạy vào bảng `lich_su_cron` |

## 3. ML Training Pipeline (Offline — chạy 1 lần)

```
[HDFS_2k.log + anomaly_label.csv]     [BGL_2k.log]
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
                  │  Isolation Forest (unsupervised)
                  │  Logistic Regression (supervised)
                  ▼
        [*.pkl models]   [results_hdfs.json / results_bgl.json]
             (Precision / Recall / F1)
```

## 4. Bộ Công Cụ Benchmark & Đánh Giá Định Lượng (Evaluation Suite)

Hệ thống tích hợp sẵn kịch bản kiểm thử toàn diện `npm run benchmark:full` (`BE/benchmark/full_evaluation.js`):
- **Hiệu năng Pipeline**: Đo thông lượng (log/s) và phân vị độ trễ (Avg, p50, p90, p99) qua `perf_hooks`.
- **Đánh giá độ chính xác 4 mô hình**: Đo Precision, Recall, F1-Score, Confusion Matrix đối chiếu giữa Rule-based, Z-Score, Isolation Forest và Logistic Regression trên 2 tập dữ liệu chuẩn quốc tế HDFS và BGL (Loghub).
- **Xuất báo cáo khoa học**: Lưu kết quả tự động ra `BE/benchmark/REPORT_BENCHMARK_EVALUATION.md` và `BE/benchmark/evaluation_summary.json` phục vụ trực tiếp cho báo cáo và slide bảo vệ đồ án tốt nghiệp.

