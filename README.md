# HỆ THỐNG PHÂN TÍCH LOG TẬP TRUNG VÀ PHÁT HIỆN BẤT THƯỜNG (LOG ANALYTICS & ANOMALY DETECTION)

Dự án Đồ án tốt nghiệp Công nghệ Thông tin: **"Nghiên cứu và xây dựng hệ thống phân tích log tập trung và phát hiện bất thường"**.

Hệ thống được thiết kế theo kiến trúc **Microservices & Event-Driven**, hỗ trợ log đa môi trường (`production` / `staging` / `development`), chuẩn hóa và khai phá mẫu bằng thuật toán **Drain** (3 tầng, `simThreshold = 0.5`), phát hiện bất thường đa tầng (**Rule-based + quét XSS/SQLi/CMDi/Log4Shell, Thống kê Z-Score ngưỡng `2.5`, Học máy Isolation Forest & Logistic Regression**), tích hợp **Trợ lý AI LogPulse Copilot (Groq / Gemini kèm che secret `***REDACTED***`)**, kênh trao đổi **SRE Messenger (Chung & 1-1)**, cơ sở dữ liệu **SQLite Enterprise 11 bảng (WAL mode, hỗ trợ Backup/Restore nóng)**, cảnh báo đa kênh (**Discord & Gmail SMTP**), push (**Firebase FCM** cho Android, **Expo Push** cho iPhone) cho tin nhắn và phân công sự cố, kèm gom cụm sự cố 30 phút và leo thang SLA 15 phút trên cả **Web Dashboard** và **Mobile App**.

---
## ⚙️ YÊU CẦU MÔI TRƯỜNG & CHUẨN BỊ

1. **Phần mềm bắt buộc**:
   - **Node.js**: Phiên bản 18.x hoặc 20.x trở lên.
   - **Python**: Phiên bản 3.9+ (nếu chạy mô hình học máy ML).
   - **Redis**: Đã cài đặt trên máy tính (hoặc chạy qua Docker).
   - **OpenSearch**: Phiên bản 2.x (khuyến nghị `2.19.6`).
2. **Cấu hình biến môi trường (`BE/.env`)**:
   - Sao chép file cấu hình mẫu `BE/.env.example` thành `BE/.env`:
     ```powershell
     copy BE\.env.example BE\.env
     ```
   - Cập nhật các thông số kết nối, tài khoản, khóa API cá nhân (Groq/Gemini) và kênh cảnh báo vào file `BE/.env` nội bộ trên máy của bạn (file này đã được đưa vào `.gitignore` để bảo mật tuyệt đối, không chia sẻ lên kho công khai).

---

## 📋 HƯỚNG DẪN KHỞI ĐỘNG DỰ ÁN

---

###  CÁCH 1: KHỞI ĐỘNG (KHUYÊN DÙNG)

Để không phải mở 4–5 cửa sổ terminal thủ công, hệ thống đã trang bị sẵn kịch bản tự động hóa thông minh:

1. **Khởi động toàn bộ hệ thống:**
   - Mở thư mục dự án `d:\DATN` và **nhấp đúp chuột vào file `start_all.bat`** (hoặc mở PowerShell tại `d:\DATN` và gõ `.\start_all.bat`).
   - File script sẽ tự động:
     - Kiểm tra và bật **Redis Server** (`:6379`) nếu chưa chạy.
     - Kiểm tra và bật cụm **OpenSearch Database** (`:9200`) nếu chưa chạy.
     - Khởi động toàn bộ **Backend Pipeline** (Collector `:4000`, Search API `:5000`, Parser Worker).
     - Khởi động **Frontend Dashboard** (`:3000`).
     - Tự động mở trình duyệt web tới **`http://localhost:3000`**.

2. **Dừng toàn bộ hệ thống & Giải phóng cổng khi xong việc:**
   - Khi muốn dừng tất cả các dịch vụ, chỉ cần **nhấp đúp chuột vào file `stop_all.bat`** (hoặc gõ `.\stop_all.bat`).
   - Script sẽ tự động tìm và tắt sạch mọi tiến trình chiếm các cổng `3000`, `4000`, `5000`, ngăn chặn triệt để lỗi chiếm cổng `EADDRINUSE`.

3. **Bật luồng phát log mẫu (Stream dữ liệu thật HDFS):**
   - Mở 1 terminal tại `d:\DATN\BE` và gõ:
     ```powershell
     npm run stream:real
     ```

---

### CÁCH 2: KHỞI ĐỘNG THỦ CÔNG TỪNG BƯỚC (DÀNH CHO LẬP TRÌNH VIÊN)

Nếu bạn muốn mở từng terminal riêng biệt để quan sát chi tiết log xuất ra của từng dịch vụ:

#### BƯỚC 1: KHỞI ĐỘNG HẠ TẦNG CƠ SỞ (REDIS & OPENSEARCH)

1. **Khởi động Redis (Cổng 6379):**
   - Mở thư mục cài đặt Redis trên máy và chạy `redis-server.exe` (hoặc gõ lệnh `redis-server` trong PowerShell).
2. **Khởi động OpenSearch (Cổng 9200):**
    - Mở PowerShell tại thư mục OpenSearch (ví dụ `D:\opensearch-2.19.6\bin`) và chạy:
     ```powershell
     .\opensearch.bat
     ```
   - *Đợi khoảng 20 - 30 giây đến khi màn hình xuất hiện thông báo `Cluster health status changed from [RED] to [GREEN]`.*

---

### BƯỚC 2: KHỞI ĐỘNG CÁC DỊCH VỤ BACKEND PIPELINE
*(Mở 3 cửa sổ PowerShell độc lập tại thư mục `d:\DATN\BE`)*

- **Terminal 1 — Collector Service (Tiếp nhận Log - Port 4000):**
  ```powershell
  cd d:\DATN\BE
  npm run start:collector
  # Hoặc: node collector/index.js
  ```
  *(Khi khởi động thành công sẽ báo: `Collector Service listening on port 4000`)*

- **Terminal 2 — Parser Worker (Bóc tách cấu trúc & nạp OpenSearch):**
  ```powershell
  cd d:\DATN\BE
  npm run start:parser
  # Hoặc: node parser/index.js
  ```
  *(Khi khởi động thành công sẽ báo: `Parser Worker started, waiting for jobs...`)*

- **Terminal 3 — Search API & Socket.IO (Port 5000):**
  ```powershell
  cd d:\DATN\BE
  npm run start:api
  # Hoặc: node search-api/index.js
  ```
  *(Khi khởi động thành công sẽ báo: `Search API & Socket.IO listening on port 5000` và kích hoạt tự động các cron job Daily Digest & Retention)*

---

### BƯỚC 3: KHỞI ĐỘNG ML API SERVICE *(TÙY CHỌN DỰ ĐOÁN HỌC MÁY)*
*(Mở 1 Terminal tại thư mục `d:\DATN\BE`)*

Nếu muốn hệ thống phân loại bất thường bằng mô hình học máy chuyên sâu:
```powershell
cd d:\DATN\BE
pip install -r requirements.txt
python anomaly-engine/ml-models/ml_api.py
```
*(Dịch vụ FastAPI sẽ lắng nghe tại cổng `http://localhost:8000`)*

> 💡 **Huấn luyện mô hình trước khi dùng (chỉ cần chạy 1 lần):**
> ```powershell
> cd d:\DATN\BE
> # Sinh vector đặc trưng từ dữ liệu HDFS và BGL
> npm run generate:vectors-hdfs
> npm run generate:vectors-bgl
> # Huấn luyện mô hình Isolation Forest & Logistic Regression
> npm run ml:train-hdfs
> npm run ml:train-bgl
> # Chạy toàn bộ bộ kiểm thử tự động & thực nghiệm benchmark:
> npm test
> npm run benchmark:full
> node benchmark/e2e_and_fault_benchmark.js
> node benchmark/eval_ai_copilot.js
> ```

---

### BƯỚC 4: KHỞI ĐỘNG GIAO DIỆN WEB & MOBILE APP

1. **Web Dashboard (React + Vite):**
   ```powershell
   cd d:\DATN\FE
   npm run dev
   ```
   👉 Truy cập trình duyệt Web tại địa chỉ: **`http://localhost:3000`**

2. **Mobile App (React Native Expo — Tuỳ chọn):**
   ```powershell
   cd d:\DATN\Mobile
   npm install
   npx expo start
   ```
   *(Quét QR qua ứng dụng **Expo Go**, sau đó cấu hình IP LAN tới Search API `:5000` nếu chạy trên điện thoại thật — xem chi tiết tại [`Mobile/README.md`](Mobile/README.md).)*

---

### BƯỚC 5: KÍCH HOẠT PHÁT LUỒNG DỮ LIỆU LOG THẬT (HDFS / BGL)
*(Mở 1 Terminal tại thư mục `d:\DATN\BE`)*

Để mô phỏng hệ thống thực tế đang vận hành và sinh log:
```powershell
cd d:\DATN\BE
npm run stream:real
# Hoặc: node datasets/stream_real_hdfs.js
```
Ngay sau khi lệnh chạy, log thật từ tập dữ liệu HDFS sẽ được truyền tuần tự về Collector (`:4000`) ➔ Đẩy vào Redis BullMQ ➔ Parser phân tích mẫu log và tính điểm bất thường ➔ Nạp vào OpenSearch (`:9200`) ➔ Search API (`:5000`) phát WebSocket đẩy trực tiếp lên giao diện Dashboard (`:3000`).

---

## THÔNG TIN TÀI KHOẢN ĐĂNG NHẬP & PHÂN QUYỀN (RBAC)

Hệ thống hỗ trợ cơ chế xác thực JWT và phân quyền theo vai trò (Role-Based Access Control):

| Tài Khoản | Mật Khẩu Khởi Tạo | Vai Trò (Role) | Quyền Hạn Thực Tế |
| :--- | :--- | :---: | :--- |
| **`admin`** | *Khởi tạo từ `BE/.env` / SQLite* | **Quản Trị Viên (Admin)** | **Toàn quyền:** Quản trị người dùng (IAM) & Audit Trail, cấu hình ngưỡng/từ khóa/cửa sổ gom sự cố (30p)/leo thang SLA (15p), bật Silence mode, dọn log Retention, Daily Digest, **Sao lưu & Phục hồi SQLite**, phân công Assignee, tiếp nhận (P1/P2/P3) và đóng sự cố (`RESOLVED`). |
| **`viewer`** | *Khởi tạo từ `BE/.env` / SQLite* | **Người Giám Sát (Viewer)** | **Giám sát & Điều tra:** Tra cứu đa môi trường (`PROD`/`STG`/`DEV`), xem Heatmap 24h & biểu đồ, theo dõi sức khỏe pipeline, hỏi đáp AI Copilot, bấm **Tiếp nhận (ACK)** các sự cố được giao cho mình, ghi chú điều tra, chat SRE Messenger và xuất **Excel (`.xlsx`)**. |

> **Lưu ý bảo mật:** Tài khoản khởi tạo mặc định phục vụ phát triển cục bộ (`admin` / `viewer`) được cấu hình khi khởi chạy hệ thống lần đầu; nên đổi mật khẩu ngay hoặc dùng biến môi trường trong `BE/.env` trước khi triển khai thực tế.

---

## HƯỚNG DẪN TRẢI NGHIỆM CÁC TÍNH NĂNG NỔI BẬT

1. **Trợ lý AI LogPulse Copilot (RCA, Multimodal Vision & Chatbot)**:
   - Nhấp vào biểu tượng bot neon nổi ở góc dưới bên phải màn hình để chat trực tiếp với AI về tình trạng hệ thống.
   - **Typewriter Render**: Phản hồi được sinh từng từ mượt mà, trực quan.
   - **Multimodal Vision**: Hỗ trợ kéo thả, upload hoặc dán (`Ctrl + V`) ảnh chụp terminal, sơ đồ hoặc mã lỗi để Gemini phân tích trực tiếp.
   - Nhấp vào bất kỳ dòng log nào trên bảng log ➔ Trong cửa sổ Modal xem chi tiết log, bấm nút **"🤖 Phân tích cùng AI"** để AI tự động phân tích nguyên nhân gốc rễ (Root Cause) và đưa ra các hành động khắc phục cụ thể.
2. **Quản Lý Vòng Đời Sự Cố Chuẩn SRE, Gom Cụm & Leo Thang SLA**:
   - Lọc sự cố theo **Môi trường (`PROD` / `STG` / `DEV`)** và trạng thái `TẤT CẢ`, `MỚI (NEW)`, `ĐÃ TIẾP NHẬN (ACK)`, `ĐÃ XỬ LÝ (RESOLVED)`.
   - **Gom cụm 30 phút & Leo thang SLA 15 phút**: Các log bất thường trùng dịch vụ + mẫu Drain tự gộp thành 1 sự cố kèm badge `xN`; sự cố `NEW` quá 15 phút chưa có người nhận tự đẩy lên mức `P1` (`ESCALATED`).
   - **Phân công & Phối hợp**: Admin phân công người phụ trách (`Assignee`) và chọn mức độ ưu tiên (`P1`/`P2`/`P3`); Viewer được giao cũng có thể bấm **Tiếp nhận (ACK)** và cùng ghi chú điều tra (`INVESTIGATION`).
   - **Admin Nghiệm thu Giải quyết**: Bấm "Xử lý xong" và chọn Nguyên nhân gốc rễ (Root Cause) + Hành động khắc phục (Action Taken) để niêm phong Biên bản SRE Resolution Report. Đồng bộ tức thì giữa Web và Mobile.
3. **Cảnh Báo Đa Kênh Tức Thì, Notification Center & Chịu Lỗi**:
   - Cảnh báo tức thì tới **Discord Webhook** và **Gmail SMTP** (HTML chống XSS) kèm khử trùng lặp 60 giây tách biệt theo kênh và **Trung tâm thông báo (`thong_bao`)** trên Web/Mobile. **Mobile Push** chỉ gửi khi có tin nhắn SRE hoặc được phân công sự cố: Android qua Firebase FCM HTTP v1, iPhone chạy Expo Go qua Expo Push. Để iPhone nhận push khi thoát app, chạy `npx eas-cli@latest init` một lần trong `Mobile` (tạo `projectId`), rồi đăng nhập lại trên app.
   - Cơ chế chịu lỗi 4 thành phần: Collector tự ghi dự phòng SQLite (`log_du_phong`) trả HTTP `202` khi Redis ngắt kết nối; tự động đồng bộ lại OpenSearch mỗi 60 giây khi phục hồi và tự hạ cấp về Rule/Z-Score nếu ML API tắt.
4. **Giám Sát Sức Khỏe Pipeline (Pipeline Health Dashboard)**:
   - Trên thanh Header, nhấp vào thẻ **"Pipeline: HEALTHY"** để mở widget hiển thị trực quan số lượng job BullMQ (Chờ xử lý, Đang chạy, Thất bại), thông lượng thực tế (**Throughput: log/s**) và độ trễ (**Latency: ms**).
5. **Báo Cáo Định Kỳ Tự Động (Daily Digest) & Quản Lý Log Retention**:
   - Chuyển sang tab **Cài Đặt (Settings)**:
     - Bấm nút **"Gửi Báo Cáo 24h Ngay"** để kiểm tra tính năng tổng hợp dữ liệu ca trực và bắn báo cáo sang Discord & Gmail tức thì.
     - Bật/tắt dọn dẹp tự động và bấm nút **"Dọn Dẹp Log Cũ Ngay"** để xóa các log cũ hơn số ngày chỉ định trong OpenSearch.
6. **Chế Độ Bảo Trì (Silence Maintenance Mode)**:
   - Tại tab **Cài Đặt**, bật chế độ bảo trì để tạm ngưng bắn cảnh báo Discord/Email trong thời gian nâng cấp hạ tầng mà không làm gián đoạn việc thu thập log.
7. **Quản Lý Từ Khóa Cảnh Báo Động (Alert Keywords)**:
   - Thêm hoặc xóa trực tiếp các từ khóa cảnh báo trên giao diện web (dạng Tags) mà không cần phải can thiệp sửa code backend.
8. **Đa Ngôn Ngữ & Chế Độ Sáng/Tối**:
   - Dễ dàng chuyển đổi linh hoạt giữa giao diện **Tiếng Việt / English** và **Chế độ Sáng / Tối (Light/Dark Mode)** trên thanh Header.
9. **Kênh Liên Lạc Nội Bộ SRE Messenger**:
   - Mở cửa sổ chat nội bộ góc dưới bên phải để trao đổi trực tiếp thời gian thực giữa Admin và Viewer, hỗ trợ ghim/gắn thẻ (`tag`) trực tiếp bản ghi log sự cố vào cuộc trò chuyện.
10. **Khai Phá Mẫu Log (Drain Mining), Heatmap 24h, Backup SQLite & Xuất Excel (`.xlsx`)**:
   - Bóc tách mẫu log tự động từ 100% dữ liệu thật (OpenSearch/HDFS/BGL), hỗ trợ kéo cuộn vô hạn (`10` bản ghi/lần) và đếm vượt ngưỡng `10.000` logs (`track_total_hits`).
   - Ma trận Heatmap 24h tương tác, hỗ trợ lọc theo môi trường và **Xuất báo cáo Excel (`.xlsx`)**, đồng thời cho phép Admin tạo snapshot/phục hồi SQLite (`db.backup()`) trực tiếp trên Web và Mobile.
