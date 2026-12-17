@.agents/rules/rule.md
@.agents/rules/graphify.md

# LogPulse — Phân tích log tập trung & phát hiện bất thường

Đồ án tốt nghiệp. Thu thập log từ nhiều dịch vụ, phát hiện bất thường theo 3 tầng (luật, Z-Score, học máy), gửi cảnh báo và quản lý vòng đời sự cố trên web và di động.

## Cấu trúc

- `BE/`: Node.js (ES modules) và Python cho phần học máy
  - `collector/`: nhận log qua HTTP, đẩy vào hàng đợi
  - `parser/`: chuẩn hóa, che secret, gom lô và lưu log
  - `anomaly-engine/`: 3 tầng phát hiện, Drain, mô hình học máy
  - `search-api/`: REST API, Socket.IO, sự cố, cảnh báo, AI Copilot, cron
  - `storage/`: OpenSearch; `database/`: SQLite
- `FE/`: web React + Vite
- `Mobile/`: ứng dụng React Native Expo

## Luồng dữ liệu

Collector `:4000` → Redis/BullMQ `:6379` → Parser (gọi ML API `:8000`) → OpenSearch `:9200` → Search API `:5000` → Web `:3000` / Mobile.

Log realtime đi từ Parser qua Redis Pub/Sub tới Search API, rồi phát bằng Socket.IO.

## Lệnh thường dùng

| Việc | Thư mục | Lệnh |
|---|---|---|
| Chạy / dừng toàn bộ | gốc dự án | `.\start_all.bat` / `.\stop_all.bat` |
| Chạy riêng backend | `BE` | `npm start` |
| Test backend | `BE` | `npm test` (không cần Redis hay OpenSearch) |
| Phát log HDFS mẫu | `BE` | `npm run stream:real` |
| Kiểm tra build web | `FE` | `npm run build` |
| Chạy mobile | `Mobile` | `npx expo start` |

`npm start` ở `BE` cũng bật bộ sinh log mẫu `log_generator.js` và ML API. Đặt `ENABLE_ML_API=false` để tắt ML API.

## Điểm dễ làm hỏng

- **Parser:** job BullMQ chỉ được hoàn thành sau khi log đã lưu. `concurrency` phải ≥ `BULK_SIZE`, nếu không lô không bao giờ đầy.
- **Dự phòng:** Redis hoặc OpenSearch lỗi thì log vào bảng SQLite `log_du_phong`; ML API lỗi thì hai tầng còn lại vẫn chạy. Giữ các nhánh này khi sửa.
- **Chống ghi trùng:** `hash_id` là ID tài liệu trong OpenSearch. Đổi cách tính sẽ làm log bị trùng khi thử lại.
- **Bảo mật:** che secret trước khi lưu log và trước khi gửi cho Groq/Gemini. Không commit `BE/.env`.
- **Web và Mobile dùng chung API:** đổi API hoặc sự kiện Socket.IO thì kiểm tra cả hai phía.

## Graphify (bổ sung cho `graphify.md`)

- Chạy từ gốc dự án. Dùng từ khóa tiếng Anh hoặc tên hàm/file có trong code, vì graphify khớp theo chữ: `graphify query "parser batch buffer"`.
- Xem một hàm và nơi gọi nó: `graphify explain "bulkIndexLogs"`. Xem liên kết giữa hai phần: `graphify path "A" "B"`.
- Kết quả báo `TRUNCATED` thì thu hẹp câu hỏi trước, rồi mới tăng `--budget`.
- Đồ thị không chứa file `.md` (bị loại trong `.graphifyignore`), nên đọc trực tiếp tài liệu thay vì dùng `graphify section`.
- Khi người dùng gõ `/graphify` hoặc yêu cầu dựng lại đồ thị: đọc `.agents/skills/graphify/SKILL.md` và làm theo. File dài hơn 800 dòng, không đọc cho việc khác.

## Tài liệu (chỉ đọc khi cần)

- `kientruchethong.md`: kiến trúc, dịch vụ, cổng
- `nghiepvu.md`: nghiệp vụ, phân quyền Admin/Viewer, quy trình sự cố
- `desgin.md`: quy chuẩn giao diện, đọc trước khi sửa UI
- `tiendo.md`: nhật ký thay đổi gần đây
- `README.md`: cài đặt và hướng dẫn sử dụng
