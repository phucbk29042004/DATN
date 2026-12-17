# TÀI LIỆU ĐẶC TẢ NGHIỆP VỤ HỆ THỐNG
## HỆ THỐNG PHÂN TÍCH LOG TẬP TRUNG VÀ PHÁT HIỆN BẤT THƯỜNG (LOGPULSE ANALYTICS)

> **Dự án Đồ án tốt nghiệp Công nghệ Thông tin**  
> **Đề tài**: Nghiên cứu và xây dựng hệ thống phân tích log tập trung và phát hiện bất thường  
> **Mã dự án**: `DATN-2026-LOGPULSE`  
> **Cập nhật lần cuối**: Tháng 12/2026

---

## MỤC LỤC
1. [TỔNG QUAN & BỐI CẢNH NGHIỆP VỤ](#1-tổng-quan--bối-cảnh-nghiệp-vụ)
2. [ĐỐI TƯỢNG NGƯỜI DÙNG & VAI TRÒ (ACTORS & PERSONAS)](#2-đối-tượng-người-dùng--vai-trò-actors--personas)
3. [MA TRẬN PHÂN QUYỀN TRUY CẬP (RBAC MATRIX)](#3-ma-trận-phân-quyền-truy-cập-rbac-matrix)
4. [CÁC QUY TRÌNH NGHIỆP VỤ CỐT LÕI (CORE BUSINESS WORKFLOWS)](#4-các-quy-trình-nghiệp-vụ-cốt-lõi-core-business-workflows)
   - [Quy trình 1: Thu thập & Đệm log thông lượng cao](#quy-trình-1-thu-thập--đệm-log-thông-lượng-cao)
   - [Quy trình 2: Bóc tách cấu trúc log tự động (Drain Algorithm)](#quy-trình-2-bóc-tách-cấu-trúc-log-tự-động-drain-algorithm)
   - [Quy trình 3: Phân tích & Phát hiện bất thường 3 tầng](#quy-trình-3-phân-tích--phát-hiện-bất-thường-3-tầng)
   - [Quy trình 4: Cảnh báo đa kênh thông minh & Chống bão thông báo](#quy-trình-4-cảnh-báo-đa-kênh-thông-minh--chống-bão-thông-báo)
   - [Quy trình 5: Quản lý vòng đời sự cố (Incident Lifecycle)](#quy-trình-5-quản-lý-vòng-đời-sự-cố-incident-lifecycle)
   - [Quy trình 6: Trợ lý AI LogPulse Copilot hỗ trợ xử lý sự cố](#quy-trình-6-trợ-lý-ai-logpulse-copilot-hỗ-trợ-xử-lý-sự-cố)
   - [Quy trình 7: Giám sát độ tin cậy & Sức khỏe Pipeline](#quy-trình-7-giám-sát-độ-tin-cậy--sức-khỏe-pipeline)
   - [Quy trình 8: Báo cáo định kỳ tự động & Quản lý lưu trữ log](#quy-trình-8-báo-cáo-định-kỳ-tự-động--quản-lý-lưu-trữ-log)
   - [Quy trình 9: Tra cứu đa môi trường, Soi chi tiết log & Xuất Excel (.xlsx)](#quy-trình-9-tra-cứu-đa-môi-trường-soi-chi-tiết-log--xuất-excel-xlsx)
5. [KỊCH BẢN VẬN HÀNH THỰC TẾ ĐIỂN HÌNH (OPERATIONAL SCENARIOS)](#5-kịch-bản-vận-hành-thực-tế-điển-hình-operational-scenarios)
6. [BỘ CHỈ SỐ ĐO LƯỜNG HIỆU QUẢ NGHIỆP VỤ (KPIS & METRICS)](#6-bộ-chỉ-số-đo-lường-hiệu-quả-nghiệp-vụ-kpis--metrics)

---

## 1. TỔNG QUAN & BỐI CẢNH NGHIỆP VỤ

### 1.1. Bài toán thực tế
Trong môi trường doanh nghiệp hiện đại vận hành kiến trúc Microservices, Điện toán đám mây (Cloud) và Hệ thống phân tán tải cao (như cụm Hadoop HDFS, siêu máy tính BGL), số lượng log sinh ra hàng ngày lên tới hàng triệu bản ghi từ hàng chục dịch vụ khác nhau. Việc giám sát thủ công gặp phải các khó khăn nghiêm trọng:
- **Dữ liệu phân tán, không đồng nhất**: Mỗi máy chủ/dịch vụ ghi log ở một định dạng riêng biệt, không có cấu trúc chuẩn hóa.
- **Phát hiện lỗi quá trễ**: Đội ngũ kỹ thuật thường chỉ biết sự cố khi khách hàng phàn nàn hoặc khi hệ thống đã sập hoàn toàn (MTTD cao).
- **Hiện tượng bão cảnh báo (Alert Fatigue)**: Hàng ngàn email hoặc tin nhắn thông báo lỗi gửi đến liên tục gây quá tải, dẫn đến việc bỏ sót các sự cố nghiêm trọng thực sự.
- **Khó xác định nguyên nhân gốc rễ**: Khi lỗi xảy ra, kỹ sư mất hàng giờ đọc log thô để tìm manh mối (MTTR cao).

### 1.2. Mục tiêu của hệ thống LogPulse
Hệ thống giải quyết triệt để các bài toán trên bằng cách:
1. **Tập trung hóa**: Thu thập toàn bộ log về một đầu mối duy nhất qua giao thức HTTP tải cao và cơ chế hàng đợi bất đồng bộ.
2. **Tự động chuẩn hóa**: Ứng dụng thuật toán cây tiền tố **Drain** để tự động bóc tách tham số biến đổi và sinh mẫu template đại diện cho log.
3. **Phát hiện bất thường đa tầng**: Kết hợp giữa luật nghiệp vụ (Rule-based), thống kê đột biến tần suất (Z-Score) và mô hình học máy (Isolation Forest, Logistic Regression).
4. **Cảnh báo thông minh & Tối ưu vận hành**: Tự động khử trùng lặp (Deduplication) tách kênh, chế độ bảo trì im lặng (Silence Mode), gom cụm sự cố 30 phút, leo thang SLA 15 phút và gửi cảnh báo bất thường tức thì qua Discord và Gmail. Push Firebase FCM tới Mobile chỉ gửi khi có tin nhắn SRE hoặc phân công sự cố.
5. **Đưa AI vào hỗ trợ kỹ sư**: Trợ lý AI LogPulse Copilot phân tích nguyên nhân gốc rễ (kèm lọc secret `***REDACTED***`) và gợi ý phương án khắc phục ngay trên Web Dashboard và Mobile App.

---

## 2. ĐỐI TƯỢNG NGƯỜI DÙNG & VAI TRÒ (ACTORS & PERSONAS)

Hệ thống được thiết kế phục vụ 2 nhóm đối tượng người dùng chính với phân quyền rõ ràng:

```
                  ┌──────────────────────────────────────────────┐
                  │            HỆ THỐNG LOGPULSE                 │
                  └──────────────────────┬───────────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
    ┌──────────────────────────┐                    ┌──────────────────────────┐
    │   QUẢN TRỊ VIÊN (ADMIN)  │                    │ NGƯỜI GIÁM SÁT (VIEWER)  │
    │  (DevOps / SRE / Lead)   │                    │ (SOC / Dev / L1 Support) │
    └──────────────────────────┘                    └──────────────────────────┘
    - Cấu hình ngưỡng phát hiện                      - Theo dõi Dashboard realtime
    - Quản lý từ khóa cảnh báo                       - Tìm kiếm, lọc và soi chi tiết log
    - Bật/tắt chế độ bảo trì                         - Xem biểu đồ thống kê
    - Dọn dẹp log cũ (Retention)                     - Nhờ AI Copilot phân tích lỗi
    - Gửi báo cáo định kỳ tức thì                    - Tiếp nhận sự cố được giao (ACK) & ghi chú
    - Giám sát sức khỏe Pipeline & Backup SQLite    - Xuất dữ liệu báo cáo ra Excel (.xlsx)
```

### 2.1. Quản trị viên hệ thống (Admin / DevOps Lead)
- **Mục tiêu**: Đảm bảo pipeline thu thập log hoạt động ổn định không bị nghẽn, kiểm soát tài nguyên lưu trữ, thiết lập chính sách cảnh báo, phân loại mức độ ưu tiên sự cố (P1/P2/P3) và phê duyệt biên bản nghiệm thu xử lý lỗi (Root Cause + Action Taken).
- **Quyền hạn**: Toàn quyền trên toàn bộ các tính năng, bao gồm các hành động can thiệp cấu hình, dọn dẹp dữ liệu, tiếp nhận gán Priority và giải quyết sự cố.
- **Tài khoản mẫu**: `admin` / mật khẩu khởi tạo nội bộ.

### 2.2. Người giám sát & Kỹ sư vận hành (Viewer / SOC Analyst / L1 Support)
- **Mục tiêu**: Theo dõi luồng log thời gian thực, phát hiện sớm dấu hiệu bất thường, chủ động ghi chú điều tra phân tích (Investigation & Triage Notes), hỗ trợ đội ngũ Admin khoanh vùng lỗi.
- **Quyền hạn**: Theo dõi toàn bộ dashboard và biểu đồ, tra cứu và lọc log không giới hạn, hỏi đáp cùng AI Copilot, bổ sung nhật ký điều tra sự cố (`INVESTIGATION` notes), theo dõi biên bản xử lý sự cố chuẩn SRE của Admin.
- **Tài khoản mẫu**: `viewer` / mật khẩu khởi tạo nội bộ.

---

## 3. MA TRẬN PHÂN QUYỀN TRUY CẬP (RBAC MATRIX)

| Tính Năng / Thao Tác | Quản Trị Viên (Admin) | Người Giám Sát (Viewer) | Ghi Chú Giao Diện |
| :--- | :---: | :---: | :--- |
| **Đăng nhập hệ thống (JWT)** | ✅ Có | ✅ Có | Có sẵn 2 nút Quick Login trên Modal |
| **Xem Dashboard & Log Realtime** | ✅ Có | ✅ Có | Cập nhật tự động qua Socket.IO |
| **Tìm kiếm & Lọc log đa môi trường** | ✅ Có | ✅ Có | Lọc theo Environment (`PROD`/`STG`/`DEV`), Service, Level, Keyword, Time |
| **Soi chi tiết log & Xem Drain Template** | ✅ Có | ✅ Có | Thẻ văn bản có cấu trúc + Dữ liệu JSON gốc |
| **Chat & Nhờ AI Copilot phân tích log** | ✅ Có | ✅ Có | Đã che `***REDACTED***` trước khi gọi AI |
| **Xem Widget Sức khỏe Pipeline (Health)** | ✅ Có | ✅ Có | Theo dõi BullMQ, Throughput, Latency |
| **Xuất báo cáo danh sách log ra Excel (`.xlsx`)** | ✅ Có | ✅ Có | Tải file `.xlsx` trực tiếp về máy |
| **Tiếp nhận sự cố (ACK & Priority P1/P2/P3)** | ✅ Có | ✅ (việc được gán) | Admin tiếp nhận mọi sự cố; Viewer ACK việc được phân công |
| **Phân công người phụ trách (`Assignee`) & SLA (`15p`)** | ✅ Có | ❌ Bị khóa | Tự động đẩy lên `P1` (`ESCALATED`) khi `NEW` quá 15 phút |
| **Ghi chú điều tra sự cố (Investigation Notes)** | ✅ Có | ✅ Có | Viewer & Admin cùng ghi chú phân tích, log trace |
| **Giải quyết sự cố (RESOLVED & SRE Report)** | ✅ Có | 👁️ Xem | Admin chọn Root Cause & Action Taken chuẩn SRE |
| **Xem biên bản nghiệm thu sự cố (SRE Report)** | ✅ Có | ✅ Có | Minh bạch nguyên nhân & hành động khắc phục |
| **Trao đổi SRE Messenger (Kênh Chung & 1-1)** | ✅ Có | ✅ Có | Nhắn chung hoặc nhắn riêng 1-1, đính kèm thẻ log |
| **Trung tâm thông báo (`thong_bao`) & Push FCM** | ✅ Có | ✅ Có | Đồng bộ chuông thông báo realtime & Firebase Push 2 lớp |
| **Sao lưu & Phục hồi SQLite (Backup/Restore)** | ✅ Có | ❌ Bị khóa | Tạo snapshot `db.backup()`, tải về và phục hồi an toàn |
| **Bật / Tắt chế độ bảo trì (Silence Mode)** | ✅ Có | ❌ Bị khóa | Viewer chỉ thấy trạng thái đang bật/tắt |
| **Chỉnh sửa từ khóa cảnh báo (Alert Keywords)** | ✅ Có | ❌ Bị khóa | Nút thêm/xóa tag bị vô hiệu hóa với Viewer |
| **Thay đổi ngưỡng Anomaly Score / Cooldown** | ✅ Có | ❌ Bị khóa | Nút "Lưu Cấu Hình" bị ẩn/khóa với Viewer |
| **Kích hoạt gửi báo cáo Daily Digest tức thì** | ✅ Có | ❌ Bị khóa | Chỉ Admin được phát lệnh gửi báo cáo |
| **Kích hoạt dọn dẹp log quá hạn (Retention)** | ✅ Có | ❌ Bị khóa | Hành động nhạy cảm giải phóng OpenSearch |

---

## 4. CÁC QUY TRÌNH NGHIỆP VỤ CỐT LÕI (CORE BUSINESS WORKFLOWS)

```mermaid
flowchart TD
    subgraph S1["1. INGESTION & QUEUE"]
        N1[Log Streamer / Client] -->|HTTP POST :4000| N2[Collector Service]
        N2 -->|Enqueues Job| N3[(Redis BullMQ Queue)]
    end

    subgraph S2["2. PARSING & MINING"]
        N3 -->|Worker Pop| N4[Parser Service]
        N4 -->|Drain Algorithm| N5[Template & Parameters Extracted]
    end

    subgraph S3["3. ANOMALY DETECTION (3 TẦNG)"]
        N5 --> N6{Tầng 1: Rule-Based}
        N6 -->|Khớp từ khóa lỗi| N9[Tính Anomaly Score]
        N6 -->|Không khớp| N7{Tầng 2: Z-Score Spike}
        N7 -->|Tần suất tăng vọt| N9
        N7 -->|Bình thường| N8{Tầng 3: Machine Learning}
        N8 -->|Isolation Forest / Logistic| N9
    end

    subgraph S4["4. STORAGE & REALTIME DISPATCH"]
        N9 -->|Index Doc| N10[(OpenSearch :9200)]
        N9 -->|Broadcast Socket.IO| N11[React Frontend :3000]
    end

    subgraph S5["5. ALERT & INCIDENT"]
        N9 -->|Nếu là Bất thường| N12{Kiểm tra Silence Mode?}
        N12 -->|Đang bảo trì| N13[Chỉ lưu, không bắn cảnh báo]
        N12 -->|Bình thường| N14{Deduplication 60s?}
        N14 -->|Trùng lặp| N15[Tăng biến đếm, nén thông báo]
        N14 -->|Mới phát sinh| N16[Bắn Discord Webhook + Email Gmail]
        N16 --> N17[Tạo Incident: Trạng thái NEW]
    end
```

---

### Quy trình 1: Thu thập & Đệm log thông lượng cao
- **Mục đích**: Tiếp nhận dòng log liên tục từ hàng ngàn microservices mà không gây treo hoặc quá tải hệ thống.
- **Các bước thực hiện**:
  1. Client/Ứng dụng gửi log đa môi trường (`production`/`staging`/`development`) qua HTTP API `POST /api/v1/logs` hoặc `POST /api/v1/logs/batch` tới Collector Service (Port 4000).
  2. Collector kiểm tra hợp lệ dữ liệu (`timestamp`, `service`, `level`, `message`), lọc ký tự điều khiển CRLF/ANSI chống Log Injection và che secret (`***REDACTED***`) ở bước chuẩn hóa.
  3. Đẩy bản ghi vào hàng đợi **BullMQ (Redis)** kèm timeout 2,5 giây; nếu Redis gián đoạn sẽ tự ghi dự phòng xuống bảng SQLite `log_du_phong` và vẫn trả `202 Accepted` để tránh mất log.
  4. Tác vụ Cron mỗi 60 giây tự động đồng bộ `log_du_phong` sang OpenSearch bằng `_id = hash_id` chống trùng lặp khi hệ thống phục hồi.

---

### Quy trình 2: Bóc tách cấu trúc log tự động (Drain Algorithm) & Khai phá mẫu log
- **Mục đích**: Chuyển đổi các dòng log thô phi cấu trúc thành mẫu log chuẩn hóa (Template) có thể phân tích được bằng máy.
- **Các bước thực hiện**:
  1. Parser Worker lấy từng job từ BullMQ ra xử lý, hoặc trích xuất trực tiếp từ 100% dữ liệu log thật của hệ thống (OpenSearch/HDFS/BGL).
  2. Áp dụng thuật toán **Drain** (cấu trúc cây chiều sâu cố định):
     - Lọc bỏ các giá trị biến thiên (IP, ID tiến trình, số khối block, hex address, UUID, đường dẫn tệp) thành các token `<*>`, `<IP>`, `<HEX>`, `<UUID>`.
     - Ánh xạ dòng log về một mẫu tổng quát, ví dụ: `Received block <*> of size <*> from <*>`.
  3. Trích xuất các tham số động vào mảng dữ liệu phục vụ điều tra chuyên sâu.
  4. Hỗ trợ hiển thị trên Tab **"Mẫu Log Tự Động (Drain Mining)"** với cơ chế kéo cuộn vô hạn (Infinite Scroll 10 bản ghi/lần) tối ưu hóa hiệu năng render.

---

### Quy trình 3: Phân tích & Phát hiện bất thường 3 tầng
- **Mục đích**: Đảm bảo phát hiện chính xác mọi hành vi bất thường, từ lỗi cú pháp cơ bản đến sự biến thiên tần suất và bất thường phức tạp trong chuỗi sự kiện.
- **Tầng 1 (Rule-based & Regex Security Matching)**:
  - So khớp thông điệp log với danh sách từ khóa nguy hiểm (`ERROR`, `FATAL`, `Exception`, `OutOfMemory`, `Deadlock`, từ khóa Admin cấu hình) và phát hiện payload tấn công mạng (`XSS`, `SQLi`, `Command Injection`, `Log4Shell`, `Path Traversal`).
  - Khi khớp: Gán điểm bất thường $S_{\text{rule}}$ ($0,85$ với lỗi nghiêm trọng; $0,88–0,98$ với mối đe dọa bảo mật).
- **Tầng 2 (Statistical Z-Score Sliding Window)**:
  - Tính độ lệch chuẩn và trung bình tần suất log của từng dịch vụ trong cửa sổ trượt 60 giây.
  - Nếu $|Z| > 2.5$: Đánh dấu cảnh báo đột biến lưu lượng ($S_{\text{stat}} = 0.75$).
- **Tầng 3 (Machine Learning Isolation Forest & Logistic Regression + Hybrid Formula)**:
  - Chuẩn hóa TF-IDF trên vector tần suất mẫu Drain rồi chấm điểm qua **Isolation Forest** (không giám sát) và **Logistic Regression** (có giám sát) tại FastAPI (`:8000`) để sinh $S_{\text{ml}}$ (nếu ML API offline sẽ tự hạ cấp an toàn về Tầng 1–2).
  - Tổng hợp bằng công thức $S_{\text{hybrid}} = \min(1, \max(r,\; 0.35r + 0.25s + 0.40m,\; m))$; nếu $\ge 0.75$ (mặc định), xếp loại **ANOMALY**.

---

### Quy trình 4: Cảnh báo đa kênh thông minh & Chống bão thông báo
- **Mục đích**: Thông báo ngay tức khắc cho người phụ trách khi có sự cố, đồng thời bảo vệ người dùng không bị "tra tấn" bởi hàng ngàn tin nhắn trùng lặp.
- **Cơ chế chống bão (Deduplication trong 60 giây)**:
  - Khi nhận một cảnh báo, hệ thống băm chuỗi nhận diện duy nhất `hash(service + message)`.
  - Trong khung thời gian 60 giây, nếu lỗi này tiếp tục xuất hiện hàng trăm lần, hệ thống không gửi thêm tin nhắn mà chỉ tăng biến đếm số lần lặp lại (`count`).
  - Hết thời gian cooldown hoặc khi gửi báo cáo, hệ thống gửi thông báo tổng hợp kèm số lần lặp: *"Sự cố X đã xuất hiện 142 lần trong 60 giây qua"*.
- **Chế độ bảo trì (Silence Mode)**:
  - Khi Admin bảo trì máy chủ hoặc triển khai phiên bản mới, Admin bật chế độ bảo trì trên web (15 phút, 30 phút, 60 phút).
  - Hệ thống tạm dừng bắn tin Discord và Email, nhưng vẫn nạp và lưu log đầy đủ vào OpenSearch để tránh mất dấu vết kiểm toán.
- **Phát hành cảnh báo đa kênh**:
  - **Discord Webhook**: Gửi Rich Embed trực quan với màu sắc theo cấp độ nguy hiểm (Đỏ cho FATAL/ERROR, Vàng cho WARN), hiển thị đầy đủ môi trường, dịch vụ, lỗi, Anomaly Score và thời gian.
  - **Gmail SMTP (Nodemailer)**: Gửi email HTML tối giản chống XSS tới hộp thư Quản trị viên (`ADMIN_EMAIL`), tách biệt cửa sổ Deduplication độc lập với Discord.
  - **Firebase Cloud Messaging (FCM HTTP v1) & Notification Center**: Gửi thông báo đẩy 2 lớp tới Mobile App khi có tin nhắn SRE hoặc phân công sự cố (không gửi cho cảnh báo bất thường), và lưu vào bảng `thong_bao` để điều hướng chi tiết sự cố trên cả Web và Mobile.

---

### Quy trình 5: Quản lý vòng đời sự cố chuẩn SRE (SRE Incident Lifecycle)
- **Mục đích**: Chuẩn hóa quy trình ứng phó và xử lý sự cố (Incident Response Workflow), kết nối phối hợp chặt chẽ giữa Quản trị viên (Admin/SRE Lead) và Người giám sát (Viewer/SOC/Dev), lưu vết toàn diện phục vụ kiểm toán và hậu kiểm (Post-mortem Analysis).
- **Vòng đời 3 trạng thái & phân loại mức độ ưu tiên**:
  ```
  [MỚI (NEW)] ──(Admin Tiếp nhận & Gán P1/P2/P3)──► [ĐÃ TIẾP NHẬN (ACK)] ──(Admin Giải quyết + SRE Report)──► [ĐÃ XỬ LÝ (RESOLVED)]
       │                                                      │
       └── Viewer & Admin: Phân tích & Ghi chú Điều tra ──────┘
  ```
  1. **MỚI (NEW) & Gom cụm sự cố (30 phút)**: Các bản ghi bất thường trùng `environment + service + drain_template` trong cửa sổ 30 phút (có thể cấu hình) được gom thành 1 sự cố (`occurrence_count xN`, lưu tối đa 50 `related_log_ids`). Nếu `NEW` quá `15 phút` chưa có người nhận, Cron tự động leo thang SLA lên `P1` (`ESCALATED`).
  2. **ĐÃ TIẾP NHẬN (ACKNOWLEDGED)**:
     - Admin phân công người phụ trách (`Assignee`) và chọn mức độ ưu tiên (`P1`/`P2`/`P3`), hoặc bấm Tiếp nhận trực tiếp; **Viewer được phân công** cũng có quyền bấm **Tiếp nhận (ACK)**:
       - `P1 (Critical)`: Sự cố khẩn cấp, ảnh hưởng toàn hệ thống (Database chết, OutOfMemory hàng loạt) hoặc sự cố bị leo thang SLA.
       - `P2 (High)`: Sự cố nghiêm trọng, suy giảm hiệu năng dịch vụ chính (Auth-service phản hồi chậm, nghẽn hàng đợi).
       - `P3 (Medium)`: Sự cố trung bình, lỗi logic nghiệp vụ cục bộ.
     - Hệ thống lưu vết người tiếp nhận và thời điểm tiếp nhận (MTTA - Mean Time to Acknowledge).
  3. **ĐIỀU TRA & PHỐI HỢP LIÊN TỤC (Investigation & Triage)**:
     - Kỹ sư giám sát (Viewer) và Admin mở Modal Sự cố để trao đổi thông tin, nhập các phát hiện mới (`INVESTIGATION` notes): IP nghi vấn, traceback lỗi, log correlation.
     - Lịch sử ghi chú hiển thị dạng dòng thời gian (Timeline) kèm vai trò rõ ràng (ADMIN/VIEWER) và thời gian thực.
  4. **ĐÃ XỬ LÝ (RESOLVED & SRE Resolution Report)**:
     - Khi sự cố đã được khôi phục, Admin mở hộp thoại đóng sự cố và hoàn tất Biên bản nghiệm thu SRE:
       - **Nguyên nhân gốc rễ (Root Cause)**: Lỗi phần mềm (Bug / Exception), Quá tải tài nguyên (CPU/RAM/Disk), Lỗi kết nối CSDL / OpenSearch, Lỗi mạng / Timeout, Dịch vụ bên thứ ba (Third-party), hoặc Khác.
       - **Hành động khắc phục (Action Taken)**: Khởi động lại Pod / Service, Rollback bản phát hành, Tăng tài nguyên phần cứng, Điều chỉnh cấu hình / Rule, Vá lỗi mã nguồn (Hotfix), hoặc Đã kiểm tra và phục hồi.
       - **Ghi chú nghiệm thu (Resolution Note)**: Chi tiết giải pháp xử lý.
     - Hệ thống niêm phong biên bản, hiển thị trực quan khung **"Biên Bản Nghiệm Thu Sự Cố (SRE Resolution Report)"** trên cả giao diện Web và Mobile để toàn bộ đội ngũ (kể cả Viewer) đều nắm rõ.

---

### Quy trình 6: Trợ lý AI LogPulse Copilot hỗ trợ xử lý sự cố
- **Mục đích**: Cắt giảm thời gian tìm kiếm nguyên nhân gốc từ hàng giờ xuống còn vài giây nhờ năng lực hiểu ngôn ngữ tự nhiên và kiến thức chuyên sâu về hệ thống phân tán của các mô hình LLM tiên tiến.
- **Cơ chế hoạt động**:
  - **Phân tích log chuyên sâu (Root Cause Analysis - RCA)**:
    - Kỹ sư nhấp vào một dòng log lỗi trên bảng ➔ Bấm nút **"🤖 Phân tích cùng AI"**.
    - Hệ thống tự động trích xuất ngữ cảnh: dịch vụ, mức độ, mẫu template, thông điệp lỗi, Anomaly Score và gửi đến LLM.
    - AI trả về kết quả gồm 3 phần rõ ràng:
      1. *Nguyên nhân cốt lõi (Root Cause)*: Giải thích bản chất lỗi bằng tiếng Việt dễ hiểu.
      2. *Mức độ ảnh hưởng (Impact)*: Đánh giá tác động tới người dùng và hệ thống.
      3. *Hành động khắc phục đề xuất (Remediation Actions)*: Các câu lệnh cụ thể, các file cấu hình cần kiểm tra.
  - **Trợ lý trò chuyện thông minh (Floating Copilot)**:
    - Kỹ sư có thể mở thanh chat ở góc phải màn hình để hỏi đáp tự do về cách tối ưu hệ sinh thái, cấu hình OpenSearch, hoặc giải thích các hiện tượng lạ trong hệ thống.
    - **Hiệu ứng Typewriter Render**: Phản hồi được sinh dần từng từ mượt mà, trực quan.
    - **Multimodal Vision (Phân tích ảnh chụp)**: Hỗ trợ người dùng kéo thả, upload hoặc dán trực tiếp (`Ctrl + V`) ảnh chụp màn hình terminal, sơ đồ kiến trúc, mã lỗi để Trợ lý Gemini phân tích và đưa ra giải pháp ngay trong khung chat.
  - **Kiến trúc High Availability (HA) & Bảo mật dữ liệu**: Trước khi gửi payload sang LLM, hệ thống dùng `maskSensitiveData()` che toàn bộ chuỗi nhạy cảm (Bearer token, password, api_key, private_key) thành `***REDACTED***`. Kênh chính gọi **Groq API** (`openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`); tự động chuyển đổi sang **Google Gemini API** (`gemini-2.5-flash`, `gemini-3.6-flash`) làm kênh dự phòng khi hết quota/lỗi mạng, đồng thời xử lý Multimodal Vision đọc ảnh chụp lỗi.

---

### Quy trình 7: Giám sát độ tin cậy & Sức khỏe Pipeline
- **Mục đích**: Đảm bảo toàn bộ luồng truyền tải log hoạt động ổn định, minh chứng tính sẵn sàng và khả năng chịu tải của đề tài đồ án.
- **Các chỉ số sức khỏe được theo dõi liên tục (5 giây/lần)**:
  - **BullMQ Queue Health**: Số lượng job đang chờ (`waiting`), đang chạy (`active`), đã hoàn thành (`completed`), và bị lỗi (`failed`).
  - **Thông lượng (Rolling Throughput)**: Số lượng log xử lý thành công trên mỗi giây (`log/s`).
  - **Độ trễ xử lý (Processing Latency)**: Thời gian từ lúc log đến Collector cho đến khi xuất hiện trên OpenSearch và UI (`ms`).
  - **Trạng thái tự động**:
    - `HEALTHY`: Hàng đợi trống hoặc dưới 100 job, không có job thất bại.
    - `WARNING`: Hàng đợi tích tụ trên 100 job hoặc có một vài job thất bại.
    - `DEGRADED`: Hàng đợi nghẽn trên 1000 job hoặc tỷ lệ lỗi cao.

---

### Quy trình 8: Báo cáo định kỳ tự động & Quản lý lưu trữ log
- **Mục đích**: Bàn giao ca trực tự động và kiểm soát dung lượng ổ cứng của cụm máy chủ lưu trữ.
- **Báo cáo định kỳ 24h (Daily Digest)**:
  - Sử dụng `node-cron` lập lịch tự động kích hoạt vào lúc **08:00 sáng mỗi ngày**.
  - Hệ thống thực hiện truy vấn tổng hợp trên OpenSearch trong 24 giờ qua: tổng số log tiếp nhận, số lượng bất thường phát hiện, tỷ lệ phần trăm các mức độ nghiêm trọng (INFO, WARN, ERROR, FATAL), và Top 5 dịch vụ sinh nhiều lỗi nhất.
  - Tự động đóng gói và phát hành báo cáo qua cả 2 kênh:
    - **Discord Webhook**: Bảng Rich Embed màu Indigo với các trường dữ liệu rõ ràng.
    - **Gmail**: Email HTML giao diện chuyên nghiệp gửi đến Ban quản trị.
  - Cung cấp nút bấm **"Gửi Báo Cáo 24h Ngay"** trên UI cho Admin để phục vụ việc kiểm tra đột xuất hoặc thuyết trình demo.
- **Quản lý vòng đời lưu trữ (Log Retention Policy)**:
  - Định kỳ **00:00 nửa đêm mỗi ngày**, hệ thống tự động gọi OpenSearch `deleteByQuery` để xóa các bản ghi log có thời gian cũ hơn $N$ ngày (mặc định 30 ngày, có thể tùy chỉnh từ 1 đến 365 ngày).
  - Giúp hệ thống không bao giờ bị tràn đĩa cứng, duy trì tốc độ truy vấn ổn định lâu dài. Admin có thể bấm nút **"Dọn Dẹp Log Cũ Ngay"** bất cứ lúc nào.

---

### Quy trình 9: Tra cứu đa môi trường, Soi chi tiết log & Xuất Excel (.xlsx)
- **Mục đích**: Phục vụ việc tra cứu, kiểm toán và báo cáo số liệu cho các bên liên quan.
- **Tìm kiếm đa năng**: Tìm kiếm toàn văn vượt mốc `10.000` bản ghi (`track_total_hits`), lọc đồng thời theo Environment (`production`/`staging`/`development`), Service, Level, Khoảng thời gian (`1h`/`6h`/`24h`/`7d`/`30d`) và Trạng thái bất thường qua bộ chọn `CustomSelect` Dark/Light Mode.
- **Chế độ tạm dừng phát sóng (Pause/Resume)**: Cho phép kỹ sư bấm "Tạm dừng" để cố định danh sách log khi đang đọc soi lỗi mà không bị các dòng log mới đẩy trôi màn hình.
- **Ma trận Heatmap 24h tương tác**: Căn chuẩn CSS Grid `repeat(24, 28px)` giữa giờ và ô dữ liệu, click vào từng ô mở Modal soi danh sách các log lỗi trong khung giờ đó, đi kèm thống kê giờ cao điểm và khuyến nghị SRE.
- **Xuất dữ liệu Excel (`.xlsx`)**: Bấm nút **"Xuất Excel (.xlsx)"** để tải về tệp tin bảng tính chứa đầy đủ các trường thông tin log hiện đang lọc để lập báo cáo kỹ thuật.

---

### Quy trình 10: Kênh trao đổi nội bộ thời gian thực SRE Messenger (Admin <-> Viewer)
- **Mục đích**: Cung cấp kênh liên lạc tức thì tại hiện trường giữa Quản Trị Viên (Admin) và Kỹ Sư Trực Ban (Viewer) để phối hợp xử lý sự cố mà không cần chuyển ngữ cảnh sang ứng dụng chat bên ngoài.
- **Cơ chế hoạt động**:
  - Giao tiếp thời gian thực 2 chiều qua kết nối WebSocket (`Socket.IO`) và lưu trữ bền vững trong bảng `tin_nhan_noi_bo` của SQLite Enterprise.
  - Hỗ trợ ghim/gắn thẻ (`tag`) trực tiếp bản ghi log sự cố hoặc dòng log nghi vấn vào tin nhắn.
  - Người nhận chỉ cần bấm vào thẻ log đính kèm là có thể mở ngay Modal xem chi tiết sự cố với đầy đủ stack trace, Drain template và Anomaly Score.
  - Phân định rõ ràng huy hiệu vai trò `ADMIN` (màu xanh tím) và `VIEWER` (màu lam ngọc) kèm mốc thời gian chi tiết.

---

## 5. KỊCH BẢN VẬN HÀNH THỰC TẾ ĐIỂN HÌNH (OPERATIONAL SCENARIOS)

### Kịch bản: Xử lý sự cố lỗi kết nối cụm lưu trữ HDFS DataNode

```
[Máy chủ HDFS] ── sinh lỗi "Connection refused to datanode-4:50010"
      │
      ▼
[Collector + BullMQ] ── Tiếp nhận trong 3ms ➔ Parser Worker bóc tách Drain
      │
      ▼
[Anomaly Engine] ── Tầng 1 khớp từ khóa "Connection refused" + Score 0.88
      │
      ▼
[Thông Báo & Hiển Thị]
  ├── Giao diện Dashboard: Nhảy dòng log màu đỏ, phát âm thanh/hiệu ứng cảnh báo
  ├── Discord Webhook: Bắn thẻ Embed thông báo sự cố nghiêm trọng
  └── Gmail: Gửi email khẩn cấp đến hộp thư Quản trị viên (`ADMIN_EMAIL`)
      │
      ▼
[Kỹ sư trực ban L1 (Viewer)]
  ├── Mở web tại http://localhost:3000, thấy mục Anomaly mới trạng thái [MỚI]
  ├── Bấm nút "Tiếp nhận" ➔ Chuyển sang [ĐÃ TIẾP NHẬN (bởi viewer)]
  ├── Bấm "🤖 Phân tích cùng AI" ➔ AI LogPulse Copilot phân tích:
  │     "Nguyên nhân: DataNode-4 bị treo tiến trình JVM do hết bộ nhớ Heap.
  │      Khắc phục: Kiểm tra trạng thái service, restart datanode daemon."
  │
  ▼
[Khắc phục sự cố]
  ├── Kỹ sư SSH vào máy chủ khởi động lại tiến trình
  ├── Quay lại giao diện, mở Modal Ghi chú: nhập "Đã restart DataNode-4 thành công"
  └── Bấm nút "Xử lý xong" ➔ Trạng thái chuyển sang [ĐÃ XỬ LÝ] (Màu xanh)
```

---

## 6. BỘ CHỈ SỐ ĐO LƯỜNG HIỆU QUẢ NGHIỆP VỤ (KPIS & METRICS)

Hệ thống được thiết kế và đánh giá dựa trên các chỉ số tiêu chuẩn công nghiệp:

| Chỉ Số Nghiệp Vụ | Định Nghĩa & Ý Nghĩa | Mục Tiêu Đạt Được Trong Dự Án |
| :--- | :--- | :---: |
| **MTTD (Mean Time to Detect)** | Thời gian trung bình từ khi log bất thường sinh ra đến khi phát hiện | **< 1.0 giây** (E2E đo thực tế `24,45 ms` qua SQLite fallback) |
| **MTTR (Mean Time to Resolve)** | Thời gian từ khi phát hiện lỗi đến khi khắc phục xong | **Giảm 50% - 70%** (hỗ trợ định tính qua AI RCA `1.229 ms` + SLA `15p`) |
| **Throughput (Thông lượng nạp)** | Số lượng bản ghi log tiếp nhận và xử lý mỗi giây | **> 1,500 - 3,000 log/s** (lõi `109.216 log/s`; E2E máy đơn `775 log/s`) |
| **End-to-End Latency** | Độ trễ từ Collector đến khi xử lý xong | **< 200 ms** (đo thực tế Avg `24,45 ms`, p99 = `61 ms`) |
| **Alert Noise Reduction** | Tỷ lệ giảm tin nhắn cảnh báo rác nhờ Deduplication 60s | **Giảm > 85%** (đo thực tế giảm **`98,5%`**) |
| **Detection Precision / F1** | Độ chính xác phát hiện bất thường trên bộ dữ liệu chuẩn HDFS / BGL | **F1-Score 0.85 - 0.95** (Hybrid đạt **`0,9143`** BGL_2k; **`0,7600`** HDFS_100k) |

---

*Tài liệu này là một phần trong hồ sơ nghiệm thu Đồ án tốt nghiệp Công nghệ Thông tin.*

