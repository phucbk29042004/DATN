# Kế Hoạch Kiểm Thử Toàn Diện Web & Mobile Trước Khi Show Dự Án (Admin & Viewer)

> Tài liệu hướng dẫn test từng bước tất cả **Tab chính, Tab con, Modal và màn hình Stack** cho 2 tài khoản **`admin` (`admin123`)** và **`viewer` (`viewer123`)** trên **Web Dashboard** và **Mobile App (Expo)**, kèm điều kiện để kết quả **PASS 100%** khi trình bày/bảo vệ đồ án.

---

## 0. Chuẩn Bị Môi Trường Trước Khi Test / Demo (Checklist 1 Phút)

1. **Khởi động hệ thống Web + Backend:**
   - Chạy `start_all.bat` (hoặc đảm bảo 4 dịch vụ đang mở: Redis `:6379`, OpenSearch `:9200`, Search API `:5000` + Collector `:4000`, Vite FE `:3000`).
   - Nếu cần luồng log sống liên tục để trình bày Realtime & Biểu đồ: mở thêm 1 terminal chạy `cd d:\DATN\BE && npm run stream:real` (hoặc bấm nút phát log mẫu trên giao diện).
2. **Khởi động Mobile App (Expo):**
   - Chạy `cd d:\DATN\Mobile && npx expo start`.
   - Đảm bảo điện thoại/Emulator cùng mạng LAN hoặc cấu hình đúng URL Backend `:5000` trong `Mobile/src/api/config.js` để Socket.IO, Cloudinary Avatar và API đồng bộ thời gian thực với Web.
3. **Quy tắc vàng để test luôn PASS mượt:**
   - Khi đang có luồng log đổ về liên tục ở `Tổng quan` hoặc `Danh Sách Sự Cố`, luôn bấm **`Tạm dừng`** trước khi click mở dòng log hoặc bấm `Tiếp nhận` / `Biên bản & Ghi chú` để tránh bị trượt dòng.
   - Khi demo AI Copilot (`RCA` / `Chat` / `Vision`), chờ khoảng `5–20 giây` (nếu Groq hết quota hệ thống sẽ tự fallback sang Gemini — không bấm gửi liên tiếp gây rate-limit `429`).

---

## PHẦN 1: KIỂM THỬ WEB DASHBOARD — ROLE `ADMIN` (`admin` / `admin123`)

Truy cập `http://localhost:3000/`. Đăng nhập bằng `admin` / `admin123` (lưu ý hệ thống đã gỡ bỏ nút Quick Login theo chuẩn bảo mật, cần nhập tay).

### 1.1. Header, Giao Diện & Menu Tài Khoản (Góc trên phải)
| Hạng mục | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Badge Realtime** | Quan sát góc trên phải Header | Hiện trạng thái kết nối xanh (`Live / Connected`). |
| **Dark / Light Mode** | Bấm nút Mặt trời / Mặt trăng đổi giao diện qua lại | Nền, bảng, biểu đồ và Modal `Chi Tiết Dòng Log` đồng bộ màu sáng/tối mượt, giữ nguyên sau khi F5 (`localStorage`). |
| **Đa ngôn ngữ (`VI ↔ EN`)** | Bấm nút chuyển `EN`, kiểm tra tiêu đề & nhãn bảng -> chuyển lại `VI` | Toàn bộ Sidebar, Header, Breadcrumb, KPI (`Logs/min (Realtime)`), chân bảng (`Showing ... / ... logs`) đổi đúng sang tiếng Anh rồi về tiếng Việt. |
| **Menu Dropdown Admin** | Bấm nút `Admin` góc trên phải | Hiện đủ Avatar/chữ cái đầu, `Đổi Mật Khẩu`, `Sức Khỏe Pipeline`, **`Cấu Hình & Báo Cáo`**, `Đăng Xuất`. |
| **Nút Trợ giúp (`?`)** | Bấm icon `?` cạnh Breadcrumb trên Header | Mở `TabHelpModal` hiển thị đúng nội dung hướng dẫn nghiệp vụ của tab đang mở. |

---

### 1.2. Tab `Tổng quan` (Nằm ngoài nhóm Báo cáo)
| Khu vực / Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **4 Thẻ KPI** | Kiểm tra số liệu và bấm thử từng thẻ KPI | - `Tổng Số Log (24h)` hiển thị số thực tế (`> 10,000` nếu OpenSearch có >10k log, không bị kẹt ở `10,000`).<br>- Bấm từng thẻ sẽ nhảy/cuộn đúng tới khu vực tương ứng (`Sự cố`, `Templates`, bảng Log Realtime). |
| **Thẻ Sức khỏe Pipeline** | Bấm vào thẻ tóm tắt Pipeline dưới 4 KPI | Chuyển thẳng sang tab `Sức khỏe Pipeline`. |
| **2 Biểu đồ Tổng quan** | Quan sát `AreaChart` (Lưu lượng log) & `PieChart` (Phân bố mức độ) | Hiển thị đủ dữ liệu, hover hiện Tooltip rõ chữ ở cả Light/Dark mode. |
| **Bảng Realtime Logs** | - Gõ từ khóa (vd `auth` hoặc `error`) vào ô tìm kiếm.<br>- Đổi lọc mức độ (`ERROR` -> `ALL`).<br>- Bấm **`Tạm dừng`**, đợi 3–5 giây rồi bấm **`Tiếp tục`**.<br>- Cuộn xuống cuối bảng. | - Bảng lọc đúng dòng theo từ khóa và Level.<br>- Khi `Tạm dừng`: bảng đứng yên tuyệt đối, nút đổi sang **`Tiếp tục (+N)`** đếm số log đệm; bấm `Tiếp tục` đổ lại đủ log mới.<br>- Cuộn đáy nạp thêm (`+10` dòng). |
| **Modal `Chi Tiết Dòng Log`** | - Click 1 dòng log (nên bấm `Tạm dừng` trước).<br>- Chuyển qua lại giữa chế độ **Thẻ văn bản** và nút **`Dữ liệu gốc`** (JSON).<br>- Bấm **`Phân tích nguyên nhân (RCA)`**.<br>- Bấm **`Trao đổi trong SRE Chat`**. | - Modal mở rộng dễ nhìn, đúng màu Light/Dark Mode.<br>- `RCA` trả về 3 phần (Nguyên nhân, Ảnh hưởng, Khắc phục).<br>- `Trao đổi trong SRE Chat` tự chuyển sang tab SRE kèm thanh preview **`[tên-service] nội dung`** (không bị `[]` rỗng). |

---

### 1.3. Tab `Báo cáo > Quản lý tài khoản` (Chỉ Admin thấy)
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Thanh tìm kiếm & Bộ lọc inline** | - Nhập tên/username -> Enter (`Tìm`).<br>- Bấm nút **`Bộ lọc`** (panel xổ xuống ngay dưới thanh tìm kiếm).<br>- Chọn Vai trò (`viewer`), bấm nút chọn ngày nhanh (`24h` / `7d`) hoặc `CustomDateTimePicker` -> `Áp dụng bộ lọc` -> `Đặt lại`. | Panel lọc xổ xuống đúng vị trí; lọc chuẩn theo Role/Thời gian; các nút hiển thị thông báo Toast rõ ràng. |
| **Xem tất cả & Infinite Scroll** | Bấm `Xem tất cả` / `Làm mới`, cuộn xuống cuối danh sách (nếu nhiều user) | Nạp thêm mượt (`+12` dòng/lần), giữ nguyên bộ lọc/dữ liệu mới nhất. |
| **CRUD Tài khoản** | 1. Bấm **`+ Tạo tài khoản`**: tạo user tạm `demo_qa` (`Pass: Demo@1234`, role `viewer`) -> Lưu.<br>2. Bấm icon **Xem chi tiết** & **Sửa** trên `demo_qa`: đổi tên hiển thị -> Lưu.<br>3. Bấm **Đổi ảnh đại diện**: chọn 1 ảnh nhỏ (< 2MB) upload lên Cloudinary.<br>4. Bấm **Xóa** `demo_qa` (dọn sạch dữ liệu sau khi test). | - `POST 201`, `PATCH 200`, Avatar Cloudinary hiển thị ngay ở bảng.<br>- Xóa thành công (`200`), danh sách sạch sẽ.<br>- *Thử phụ:* Kiểm tra hệ thống chặn không cho xóa/hạ quyền Admin cuối cùng. |

---

### 1.4. Tab `Báo cáo > Phát Hiện Bất Thường` (2 Tab Con)

#### A. Tab con `Danh Sách Sự Cố`
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Lọc trạng thái & Xuất Excel** | Bấm lần lượt `Tất cả`, `MỚI`, `ĐÃ TIẾP NHẬN`, `ĐÃ XỬ LÝ`; bấm `Xuất Excel (.xlsx)` | Lọc đúng danh sách; tải được file `.xlsx` không lỗi HTTP. |
| **Tạm dừng & Phân công (`Assignee`)** | 1. Bấm **`Tạm dừng`** ở góc trên phải bảng sự cố.<br>2. Bấm **`Tiếp nhận`** trên 1 sự cố `NEW` -> chọn ưu tiên `P1` hoặc `P2`.<br>3. Mở **`Biên bản & Ghi chú`**: chọn `Người phụ trách` (`@viewer` hoặc `@admin`) -> bấm `Lưu Phân Công`. | Không bị trượt dòng; trạng thái đổi sang `ACK` kèm nhãn `P1/P2` và badge `Phụ trách: @...` (`200 OK`). |
| **Ghi chú điều tra & Đóng sự cố (`RESOLVED`)** | 1. Trong Modal, nhập nội dung **Ghi chú điều tra** -> Gửi.<br>2. Bấm **`Xử lý xong`**: thử bỏ trống `Nguyên nhân gốc rễ` / `Hành động khắc phục` xem hệ thống có chặn không, sau đó chọn đầy đủ 2 mục + nhập ghi chú nghiệm thu -> Lưu. | Ghi chú hiện ngay trên Timeline kèm vai trò; hệ thống chặn đóng nếu thiếu `Root Cause`/`Action Taken`; khi điền đủ thì chuyển sang `RESOLVED` kèm Biên bản nghiệm thu hoàn chỉnh. |

#### B. Tab con `Biểu Đồ Phân Tích`
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **4 Khung giờ (`1h / 6h / 24h / 7d`)** | Bấm lần lượt `1h` -> `6h` -> `24h` -> `7d` và quan sát 4 thẻ KPI | - `6h / 24h / 7d` hiển thị đúng con số thực tế `> 10,000` (nếu OpenSearch đang có >10k log).<br>- Tỷ lệ `% ERROR/FATAL` và `% Bất thường` luôn hợp lệ (`<= 100%`). |
| **Biểu đồ `24h` & `7d`** | Kiểm tra 2 biểu đồ đường `Lượng Log Theo Thời Gian...` và `Diễn Biến Điểm Bất Thường` ở `24h` và `7d` | Trục X hiển thị định dạng `DD-MM HH:mm` thoáng, không bó cục, không đè chữ; chuyển qua lại `7d ↔ 24h` mượt. |
| **Lọc chéo & Heatmap** | - Click 1 cột dịch vụ ở biểu đồ `Dịch Vụ Nào Lỗi Nhiều Nhất?` để lọc chéo (rồi bỏ lọc).<br>- Click 1 ô có số > 0 trên **Heatmap**. | Lọc chéo cập nhật lại toàn bộ biểu đồ; click ô Heatmap mở Modal danh sách lỗi khung giờ tương ứng. |
| **Card `Top Mẫu Log (Drain Mining)`** | Cuộn xuống khối góc dưới bên phải | Hiển thị bảng danh sách mẫu Template (`Mẫu Template`, `Số lượng`, `Level`) khớp với khung giờ đang chọn (không bị trống nếu có log). |

---

### 1.5. Tab `Báo cáo > Tìm Kiếm Log`
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Mặc định & Tổng log** | Mở tab (chưa lọc gì) và quan sát dòng `Kết quả: X log` | Hiển thị đúng tổng số thực tế (`> 10,000` nếu OpenSearch có >10k log), cập nhật đồng bộ khi có log realtime. |
| **Tìm kiếm, Ngày nhanh & Reset** | Nhập từ khóa (vd `error`) + chọn Level `ERROR` + bấm nút nhanh **`24 Giờ Qua`** (hoặc `7 Ngày Qua`) -> **`Truy Vấn Ngay`** -> sau đó bấm **`Đặt lại bộ lọc`**. | Trả kết quả đúng tiêu chí, `Đặt lại` khôi phục toàn bộ mặc định. |
| **Infinite Scroll & Xuất File** | Cuộn đáy bảng -> bấm **`Xuất CSV (.csv)`** và **`Xuất Excel (.xlsx)`**. | Cuộn đáy tải thêm log mượt; cả 2 nút xuất tải được file sạch font UTF-8. |

---

### 1.6. Tab `Báo cáo > Khai Phá Template`
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Hiển thị & Cuộn vô hạn** | Mở tab -> kiểm tra badge tổng số Template -> cuộn xuống cuối danh sách | Hiện các mẫu log đã ẩn biến (`<IP>`, `<*>`, `<HEX>`) kèm số lần xuất hiện `×N` và dịch vụ; cuộn xuống nạp thêm `10` mẫu/lần mượt mà. |

---

### 1.7. Tab `Báo cáo > Sức khỏe Pipeline`
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Theo dõi & Làm mới** | Bấm nút **`Làm mới`** trên header | Hiện trạng thái `HEALTHY` (hoặc thực tế), sơ đồ 5 bước Pipeline, hàng đợi BullMQ (`Waiting`, `Active`, `Completed`, `Failed`), Throughput (`log/s`), Latency (`ms`) và trạng thái Redis. |

---

### 1.8. Tab `Báo cáo > Kênh trao đổi SRE`
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Kênh Chung (`ALL`)** | Gõ tin nhắn và **bấm trực tiếp vào nút Gửi (icon mũi tên góc dưới phải)** -> bấm `Tải lại tin nhắn` | Bấm được trực tiếp nút Gửi (không bị bong bóng AI che); tin nhắn hiện ngay và giữ nguyên sau khi tải lại. |
| **Chat Riêng `1-1`** | Chọn **`@viewer`** ở cột danh bạ bên trái -> gửi 1 tin nhắn riêng (vd `"Admin kiểm tra DM 1-1"`) | Chỉ hiển thị trong hội thoại giữa `@admin` và `@viewer` (không tràn ra Kênh Chung). |
| **Thẻ Log Đính Kèm** | Nếu đang gắn log từ tab Tổng quan, kiểm tra preview `[service_name]` -> gửi -> bấm vào thẻ log trong khung chat | Hiển thị đúng `[service_name]`; bấm vào thẻ mở ngay Modal `Chi Tiết Dòng Log`. |

---

### 1.9. Tab `Báo cáo > Quản lý Cron Job` (Chỉ Admin thấy)
| Chức năng | Thao tác test | Điều kiện PASS |
|---|---|---|
| **Cấu hình & Kích hoạt thủ công** | - Bấm **`Gửi Báo Cáo 24h Ngay`**.<br>- *Lưu ý khi test nút `Dọn Dẹp Log Cũ Ngay`:* giữ nguyên `30 ngày` (tránh chỉnh về `0` hoặc `1` ngày làm mất log demo). | Gửi Digest thành công (`200`), hiện thông báo Toast và tự thêm 1 dòng lịch sử mới bên dưới. |
| **Card `Lịch sử thực thi Cron`** | Bấm **`Làm mới`** ở riêng card này -> bấm vào 1 dòng xem Modal chi tiết | Nạp riêng card Cron (không reset bộ lọc Kiểm toán); Modal hiển thị dạng **thẻ văn bản có cấu trúc** (kèm nút `Dữ liệu gốc`), dễ nhìn ở cả Light/Dark Mode. |
| **Card `Kiểm toán thao tác hệ thống`** | - Bấm **`Bộ lọc`** (inline) -> lọc theo từ khóa `demo_qa` hoặc `USER_` + nút ngày nhanh `24h`.<br>- Bấm **`Làm mới`** riêng card Kiểm toán.<br>- Click 1 dòng xem chi tiết. | Thấy đầy đủ log kiểm toán các thao tác vừa test (`USER_CREATE`, `USER_UPDATE`, `USER_DELETE`, `ASSIGN_INCIDENT`...); ngày giờ format chuẩn `DD/MM/YYYY HH:mm:ss`; Modal chi tiết hiển thị văn bản sạch. |

---

### 1.10. Modals Cấu Hình Admin & Bong Bóng AI Copilot
1. **Cấu Hình Hệ Thống (Header > `Cấu Hình & Báo Cáo`):**
   - Thử đổi ngưỡng Anomaly (`0.75`), thêm/xóa 1 tag từ khóa cảnh báo -> Lưu (`200 OK`).
   - Bật thử **Chế độ bảo trì (`Silence Mode` 15 phút)** -> xác nhận xuất hiện banner bảo trì trên toàn hệ thống -> sau khi test xong nhớ **Tắt chế độ bảo trì** lại để cảnh báo hoạt động bình thường khi demo!
2. **Bong bóng AI Copilot (góc dưới phải):**
   - Mở khung chat, hỏi `"Hệ thống hiện tại có lỗi gì nổi bật?"` -> nhận phản hồi hợp lý (kèm hiệu ứng Typewriter).
   - Thử dán (`Ctrl + V`) hoặc chọn 1 ảnh chụp màn hình lỗi -> AI phân tích được nội dung ảnh (`Multimodal Vision`).

---

## PHẦN 2: KIỂM THỬ WEB DASHBOARD — ROLE `VIEWER` (`viewer` / `viewer123`)

Bấm `Đăng Xuất` ở đáy Sidebar -> Đăng nhập bằng `viewer` / `viewer123`.

### 2.1. Kiểm Tra Phân Quyền Chặn / Ẩn (BẮT BUỘC PASS)
| Vị trí | Kết quả kỳ vọng (PASS) |
|---|---|
| **Điều hướng vào trang** | Tự động vào thẳng tab **`Tổng quan`** (không bị kẹt lại tab Admin trước đó). |
| **Sidebar (`Báo cáo`)** | **ẨN hoàn toàn** 2 mục **`Quản lý tài khoản`** và **`Quản lý Cron Job`**. |
| **Header Dropdown (`Viewer`)** | **KHÔNG có** mục `Cấu Hình & Báo Cáo`; chỉ có `Đổi Mật Khẩu`, `Sức Khỏe Pipeline`, `Đăng Xuất`. |
| **Tab `Phát Hiện Bất Thường`** | **KHÔNG có** nút `Tiếp nhận`, `Xử lý xong` và quyền chỉnh `Người phụ trách (Assignee)`; chỉ hiện nút **`Biên bản & Ghi chú`** / xem chi tiết và thông tin người phụ trách hiện tại. |
| **Banner Bảo trì / Cài đặt** | Không cho phép chỉnh sửa Silence Mode hay cấu hình cảnh báo. |

### 2.2. Kiểm Tra Các Chức Năng Được Phép Hoạt Động Mượt
1. **`Tổng quan`**: Xem KPI, lọc log, `Tạm dừng / Tiếp tục`, mở Modal chi tiết log, bấm AI RCA & chuyển sang SRE Chat -> **PASS**.
2. **`Phát Hiện Bất Thường`**:
   - Bấm **`Tạm dừng`** -> mở **`Biên bản & Ghi chú`** trên 1 sự cố -> nhập **Ghi chú điều tra mới** từ góc nhìn Viewer -> bấm Gửi -> Xác nhận `POST /notes` thành công (`200`) và hiện lên Timeline -> bấm `Tiếp tục`.
   - Mở `Biểu Đồ Phân Tích` (`1h / 6h / 24h / 7d`) & click ô Heatmap -> **PASS**.
3. **`Tìm Kiếm Log`**, **`Khai Phá Template`**, **`Sức khỏe Pipeline`**: Tra cứu, xuất CSV/Excel và làm mới -> **PASS**.
4. **`Kênh trao đổi SRE`**:
   - Quan sát Badge thông báo tin chưa đọc trên Sidebar -> mở chat `1-1` với **`@admin`** -> xác nhận nhận được tin nhắn DM từ Admin và gửi trả lời lại -> **PASS** (đăng nhập lại hoặc kiểm tra bằng tab/Mobile thấy ngay).
5. **`Đổi Mật Khẩu` & AI Copilot**: Test mở form & hỏi AI -> **PASS**.

---

## PHẦN 3: KIỂM THỬ MOBILE APP (EXPO) — ROLE `ADMIN` & `VIEWER`

Mở ứng dụng Expo trên điện thoại/Simulator. Kiểm tra đầy đủ **5 Tabs dưới đáy (`Tổng quan`, `Sự cố`, `Tra cứu`, `Trao đổi`, `Tài khoản`)**, **5 màn hình Stack**, **Floating AI Bubble** và **Thông báo đẩy**.

### 3.1. Role `ADMIN` (`admin` / `admin123`) trên Mobile
| Màn hình | Thao tác test chi tiết | Điều kiện PASS |
|---|---|---|
| **Đăng nhập (`LoginScreen`)** | Nhập tay `admin` / `admin123` -> Đăng nhập | Vào thẳng tab `Tổng quan` (không có nút Quick Login). |
| **Tab 1: `Tổng quan` (`DashboardScreen`)** | - Kiểm tra 4 thẻ KPI (`Tổng số log`, `Sự cố bất thường`, **`Mẫu Drain`**, `Logs/phút`) & bấm thử từng thẻ.<br>- Bấm thẻ **`Sức khỏe Pipeline`**.<br>- Bấm 1 dòng log ở `Luồng Log Thời Gian Thực`. | - Bấm `Tổng số log` nhảy sang tab `Tra cứu`; `Sự cố bất thường` sang `Sự cố`; **`Mẫu Drain` mở Stack `DrainTemplatesScreen`** hiển thị danh sách mẫu (ẩn TabBar dưới, có nút quay lại).<br>- Bấm `Sức khỏe Pipeline` mở Modal BullMQ/Throughput/Redis.<br>- Bấm dòng log mở Modal chi tiết + phân tích AI RCA được. |
| **Tab 2: `Sự cố` (`AnomaliesScreen`) — Sub-tab `Danh Sách Sự Cố`** | - Đổi bộ lọc `TẤT CẢ / MỚI / TIẾP NHẬN / ĐÃ XỬ LÝ`.<br>- Chạm vào 1 sự cố mở Stack **`IncidentDetailScreen`**:<br>  1. Bấm `Tiếp nhận` (`P1/P2/P3`).<br>  2. Bấm **`Phân công`** chọn `@viewer` hoặc `@admin`.<br>  3. Nhập **Ghi chú điều tra** -> Gửi.<br>  4. Bấm `Xử lý xong` -> chọn `Root Cause` + `Action Taken` + ghi chú -> Xác nhận.<br>  5. Bấm mở **`SRE Messenger`** từ màn chi tiết. | Toàn bộ thao tác đồng bộ tức thì với Web (`Dashboard` Web F5 hoặc lắng nghe sẽ khớp trạng thái `RESOLVED`, `Assignee`, `Notes`, và tin nhắn đính kèm sự cố). |
| **Tab 2: `Sự cố` — Sub-tab `Biểu Đồ Phân Tích`** | - Chạm lần lượt `1h / 6h / 24h / 7d`.<br>- Quan sát 2 biểu đồ `SvgLineChart` (`Lượng Log & Bất Thường` và `Điểm Bất Thường`).<br>- Chạm 1 ô có số > 0 trên `Heatmap` cuộn ngang.<br>- Cuộn xuống cuối xem card `Top Mẫu Log (Drain Mining)`. | - `6h/24h/7d` hiện đúng số log thực (`> 10,000`).<br>- Ở `24h` và `7d`, `SvgLineChart` tự tỉa điểm gọn gàng, trục X hiện `DD/MM HH:mm` căn lề đẹp không đè/cắt chữ.<br>- Chạm Heatmap mở Modal lỗi khung giờ; card `Top Mẫu Log` có dữ liệu. |
| **Tab 3: `Tra cứu` (`QuickActionScreen`)** | - Nhập từ khóa, chọn Level, đổi mốc `1 giờ / 24 giờ / 7 ngày / Tất cả`.<br>- Bật/tắt nút chế độ **`Realtime`**.<br>- Chạm 1 dòng log. | Tổng kết quả khớp Web (`> 10,000`); bật `Realtime` thấy log đổ về trực tiếp trên Mobile; chạm dòng mở Modal chi tiết. |
| **Tab 4: `Trao đổi` (`SreChatScreen`)** | - Gửi tin nhắn trên **Kênh Chung (`ALL`)**.<br>- Chọn `@viewer` gửi tin nhắn **1-1**.<br>- Chạm thử thẻ log đính kèm từ Web gửi sang. | Tin nhắn đồng bộ hai chiều tức thì với Web (`Socket.IO`), chạm thẻ log mở xem được chi tiết. |
| **Tab 5: `Tài khoản` (`ProfileScreen`) + Các Stack Admin** | - Chạm **Avatar (icon Camera)** -> chọn 1 ảnh từ thư viện -> Upload Cloudinary.<br>- Bật/tắt **`Dark Mode`**.<br>- Vào **`Đổi Mật Khẩu`** kiểm tra UI (không cần đổi nếu giữ pass demo).<br>- Vào **`Quản Lý Tài Khoản` (`UserManagementScreen`)**: thử Tạo -> Sửa -> Xóa user tạm.<br>- Vào **`Cấu Hình Báo Cáo & Lưu Trữ` (`AdminSettingsScreen`)**: sửa ngưỡng `0.75`, thêm/xóa tag từ khóa, bật/tắt Discord/Email/Daily Digest/Auto Cleanup -> Lưu. | - Ảnh Avatar upload Cloudinary thành công và hiển thị đồng bộ trên Header Web.<br>- Dark/Light mode đổi màu toàn bộ `SvgLineChart` và thẻ.<br>- Stack `UserManagement` và `AdminSettings` lưu thành công (`200 OK`). |
| **Floating AI Bubble & Push FCM** | - Mở bong bóng AI nổi: hỏi 1 câu + thử nút chọn ảnh (`expo-image-picker`) phân tích ảnh.<br>- Kiểm tra thông báo đẩy khi có log `FATAL` (nếu test trên máy thật chạy Dev Build/FCM). | AI trả lời mượt; thông báo đẩy hiển thị đúng cho tài khoản đang đăng nhập. |

### 3.2. Role `VIEWER` (`viewer` / `viewer123`) trên Mobile
1. Bấm **`Đăng Xuất`** ở tab `Tài khoản` (xác nhận gọi `/push/unregister` để ngắt nhận Push của `admin`).
2. Đăng nhập **`viewer` / `viewer123`**:
   - **Tab `Tài khoản` (`ProfileScreen`)**: Xác nhận badge hiển thị **`GIÁM SÁT VIÊN`**, **KHÔNG hiển thị** 2 mục **`Quản Lý Tài Khoản`** và **`Cấu Hình Báo Cáo & Lưu Trữ`**, thay bằng dòng *"Tài khoản Viewer chỉ có quyền xem dữ liệu"*; vẫn đổi được **Avatar Cloudinary**, `Dark Mode`, `Đổi Mật Khẩu`.
   - **Tab `Sự cố` (`IncidentDetailScreen`)**: Xác nhận **KHÔNG có** nút `Tiếp nhận`, `Phân công`, `Xử lý xong`; vẫn thêm được **Ghi chú điều tra** mới (`POST /notes -> 200`) và đồng bộ lên Web.
   - **Tab `Trao đổi` (`SreChatScreen`)**: Đọc được tin nhắn DM 1-1 từ `@admin` và gửi phản hồi lại lên Web.
   - **Tab `Tổng quan`, `Tra cứu`, `Biểu Đồ Phân Tích`, `Mẫu Drain`, `AI Bubble`**: Hoạt động bình thường, không lỗi API `403`.

---

## 4. Checklist Chốt Trước Giờ Trình Chiếu / Bảo Vệ

- [ ] Đã xóa sạch các user test tạm (`demo_qa` / `test_qa_user`) khỏi `Quản lý tài khoản`.
- [ ] Đã **TẮT `Chế độ bảo trì (Silence Mode)`** nếu lúc test có bật thử.
- [ ] Giao diện Web và Mobile đang để ở tài khoản/ngôn ngữ/theme mong muốn khi mở đầu demo (`VI`, `Light` hoặc `Dark` tùy không gian máy chiếu).
- [ ] Luồng `npm run stream:real` (nếu dùng để trình diễn Realtime) đang chạy ổn định, biểu đồ `1h/6h/24h/7d` có đầy đủ dữ liệu đẹp (> 10,000 log).

