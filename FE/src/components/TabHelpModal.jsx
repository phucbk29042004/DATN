import React from 'react';
import { X, HelpCircle, Activity, AlertTriangle, Search, Cpu, Settings, ShieldCheck, CheckCircle2, GitCommit, Layers, Wrench } from 'lucide-react';

const TAB_INFO = {
  overview: {
    titleVi: 'Hướng Dẫn: Tổng Quan Hệ Thống',
    titleEn: 'Guide: System Overview Dashboard',
    icon: Activity,
    badgeVi: 'GIÁM SÁT THỜI GIAN THỰC',
    badgeEn: 'REALTIME MONITORING',
    descVi: 'Trung tâm chỉ huy hiển thị tổng quan tình trạng của toàn bộ hệ sinh thái dịch vụ vi mô và hạ tầng.',
    descEn: 'Command center showing the overall health of the entire microservice and infrastructure ecosystem.',
    sectionsVi: [
      {
        heading: '4 Thẻ Chỉ Số KPI Trực Tiếp',
        content: 'Tổng số log lưu trữ, số lượng sự kiện bất thường phát hiện, số mẫu log Drain đã trích xuất và tốc độ thu nạp log theo thời gian thực. Bấm trực tiếp vào từng thẻ để chuyển nhanh đến màn hình tương ứng.'
      },
      {
        heading: 'Bản Đồ Nhiệt Mật Độ Lỗi (24 giờ)',
        content: 'Trực quan hóa tần suất lỗi theo 24 giờ trong ngày, căn lề chuẩn xác giữa các cột giờ. Bấm trực tiếp vào bất kỳ ô nào để mở hộp thoại xem chi tiết các lỗi trong khung giờ đó.'
      },
      {
        heading: 'Phân Tích Giờ Cao Điểm & Tỉ Lệ Mức Độ Lỗi',
        content: 'Thống kê tự động giờ cao điểm hay phát sinh sự cố nhất và phân bố tỷ lệ mức độ Nghiêm trọng, Lỗi, Chú ý để đội SRE chủ động phòng ngừa.'
      },
      {
        heading: 'Luồng Log Thời Gian Thực',
        content: 'Hiển thị dữ liệu log đẩy về theo thời gian thực với cơ chế cuộn mượt tự động theo lô 10 log kèm bộ lọc mức độ tức thì.'
      }
    ],
    sectionsEn: [
      {
        heading: '4 Live KPI Metric Cards',
        content: 'Total stored logs, detected anomaly events, extracted Drain log templates, and realtime ingestion throughput. Click any card to jump directly to the corresponding tab.'
      },
      {
        heading: 'Error Density Heatmap (24h)',
        content: 'Visualizes hourly error frequency over 24 hours with pixel-aligned columns. Click any cell to open a modal inspecting logs within that hour.'
      },
      {
        heading: 'Peak Hour & Severity Distribution Analytics',
        content: 'Automatically identifies the peak incident hour and breaks down Fatal, Error, and Warning proportions for proactive SRE prevention.'
      },
      {
        heading: 'Realtime Log Streams',
        content: 'Displays incoming log streams in realtime with smooth 10-log batched scrolling and instant severity filtering.'
      }
    ]
  },
  anomalies: {
    titleVi: 'Hướng Dẫn: Giám Sát Sự Kiện Bất Thường (3 Tầng)',
    titleEn: 'Guide: AIOps Anomaly Detection Engine',
    icon: AlertTriangle,
    badgeVi: 'PHÂN TÍCH BẤT THƯỜNG 3 TẦNG',
    badgeEn: 'AIOPS 3-TIER ENGINE',
    descVi: 'Cơ chế phát hiện bất thường kết hợp 3 tầng thông minh và 3 phân hệ trực quan hóa chuyên sâu.',
    descEn: 'Three-tier intelligent anomaly detection engine paired with specialized incident analytics views.',
    sectionsVi: [
      {
        heading: 'Phát Hiện Sự Kiện Bất Thường',
        content: 'Kết hợp Tập luật, Thống kê Z-Score và mô hình học máy Isolation Forest (ngưỡng điểm bất thường >= 0.5) để nhận diện sự cố chuẩn xác. Dữ liệu đồng bộ tức thì với bộ đếm KPI và Trợ lý AI.'
      },
      {
        heading: 'Vòng Đời Xử Lý Sự Cố',
        content: 'Hỗ trợ cập nhật trạng thái sự cố (MỚI → ĐÃ TIẾP NHẬN → ĐÃ XỬ LÝ) kèm ghi chú nguyên nhân gốc và biện pháp khắc phục.'
      },
      {
        heading: 'Dự Báo Chuỗi Thời Gian',
        content: 'Sử dụng mô hình chuỗi thời gian để dự báo lưu lượng log và cảnh báo sớm các đột biến lỗi trước khi xảy ra sự cố gián đoạn hệ thống.'
      },
      {
        heading: 'Phân Cụm Không Gian (PCA)',
        content: 'Giảm chiều dữ liệu vector hóa log xuống không gian 2D/3D giúp phát hiện các cụm log bất thường tách biệt khỏi hành vi bình thường.'
      }
    ],
    sectionsEn: [
      {
        heading: 'Anomaly Event Detection',
        content: 'Combines Rule-Based checks, Z-Score statistics, and Isolation Forest (anomaly score >= 0.5) to accurately catch anomalies, synced live with KPI counters and AI Assistant.'
      },
      {
        heading: 'Incident Lifecycle Management',
        content: 'Supports updating incident status (NEW → ACKNOWLEDGED → RESOLVED) with root cause and action-taken notes.'
      },
      {
        heading: 'Time Series Forecast',
        content: 'Predicts log traffic trends and raises early alerts for error surges before outages occur.'
      },
      {
        heading: 'Spatial Clustering (PCA)',
        content: 'Projects vectorized logs into 2D/3D space to visually isolate anomalous log clusters from normal baselines.'
      }
    ]
  },
  search: {
    titleVi: 'Hướng Dẫn: Tìm Kiếm & Lọc Log Nâng Cao',
    titleEn: 'Guide: Advanced Log Search & Analytics',
    icon: Search,
    badgeVi: 'CỤM OPENSEARCH',
    badgeEn: 'OPENSEARCH CLUSTER',
    descVi: 'Công cụ truy vấn dữ liệu log tốc độ cao hỗ trợ điều tra sự cố và phân tích chuyên sâu.',
    descEn: 'High-speed log querying engine built for incident investigation and deep forensics.',
    sectionsVi: [
      {
        heading: 'Bộ Lọc Đa Chiều Hiện Đại',
        content: 'Tìm kiếm theo từ khóa thông minh, lọc theo mức độ (Thông tin, Chú ý, Lỗi, Nghiêm trọng) và khoảng thời gian linh hoạt.'
      },
      {
        heading: 'Phân Trang Cuộn Vô Hạn',
        content: 'Tự động tải thêm từng đợt 10 log khi người dùng cuộn chuột tới cuối danh sách, tối ưu bộ nhớ trình duyệt.'
      },
      {
        heading: 'Phân Tích Nguyên Nhân Gốc Bằng AI',
        content: 'Bấm nút "AI Giải Thích" tại bất kỳ dòng log lỗi nào để Trợ lý AI phân tích nguyên nhân gốc và đề xuất biện pháp khắc phục tức thì.'
      },
      {
        heading: 'Xuất Báo Cáo Excel & CSV Chuẩn',
        content: 'Tải toàn bộ kết quả lọc ra tệp Excel (.xlsx) có sẵn bộ lọc tự động và CSV định dạng UTF-8.'
      }
    ],
    sectionsEn: [
      {
        heading: 'Multi-Dimensional Filtering',
        content: 'Search by keyword, severity level (Info, Warning, Error, Fatal), and flexible custom time ranges.'
      },
      {
        heading: 'Infinite Scroll Pagination',
        content: 'Automatically loads the next batch of 10 logs as you scroll down, keeping browser memory usage low.'
      },
      {
        heading: 'AI Root Cause Analysis',
        content: 'Click "AI Explain" on any error log row to get immediate root cause analysis and remediation guidance.'
      },
      {
        heading: 'Excel & CSV Export',
        content: 'Export filtered query results into formatted Excel (.xlsx) spreadsheets with Auto-Filter or UTF-8 CSV files.'
      }
    ]
  },
  templates: {
    titleVi: 'Hướng Dẫn: Khai Phá Mẫu Log (Drain)',
    titleEn: 'Guide: Drain Log Template Mining',
    icon: Layers,
    badgeVi: 'THUẬT TOÁN DRAIN',
    badgeEn: 'DRAIN ALGORITHM',
    descVi: 'Thuật toán cây phân tích trực tuyến tự động nhóm hàng triệu dòng log thô thành các mẫu định dạng cấu trúc.',
    descEn: 'Online log parsing tree algorithm that automatically clusters raw log lines into structured templates.',
    sectionsVi: [
      {
        heading: 'Dữ Liệu Thật 100% Từ Hệ Thống',
        content: 'Khai phá mẫu log trực tiếp từ OpenSearch và tập dữ liệu thực tế chuẩn HDFS/BGL bằng thuật toán Drain bóc tách tham số động.'
      },
      {
        heading: 'Phân Tách Biến Số Tham Số Hóa',
        content: 'Thay thế các giá trị biến động (IP, ID khối, mã Hex, Token) bằng ký hiệu đại diện <*> và <IP> để gom nhóm các log cùng loại.'
      },
      {
        heading: 'Cuộn Vô Hạn Theo Nhóm 10 Mẫu',
        content: 'Tải trước 10 mẫu log đầu tiên, tự động nạp tiếp từng nhóm 10 mẫu khi cuộn xuống dưới, giúp trải nghiệm duyệt mượt mà.'
      }
    ],
    sectionsEn: [
      {
        heading: '100% Real System Data',
        content: 'Mines log templates directly from OpenSearch and HDFS/BGL benchmark logs via Drain parameter extraction.'
      },
      {
        heading: 'Dynamic Parameter Masking',
        content: 'Replaces variable tokens (IPs, block IDs, hex hashes, tokens) with placeholders like <*> and <IP> to group recurring patterns.'
      },
      {
        heading: 'Batched Infinite Scroll',
        content: 'Loads the first 10 templates immediately and fetches the next 10 automatically on scroll for smooth browsing.'
      }
    ]
  },
  pipeline: {
    titleVi: 'Hướng Dẫn: Giám Sát Sức Khỏe Pipeline',
    titleEn: 'Guide: Ingestion Pipeline Health',
    icon: Cpu,
    badgeVi: 'GIÁM SÁT PIPELINE',
    badgeEn: 'PIPELINE TELEMETRY',
    descVi: 'Theo dõi tình trạng hoạt động, thông lượng và độ trễ của toàn bộ Pipeline tiếp nhận log.',
    descEn: 'Monitors operational health, throughput, and latency across the entire log ingestion pipeline.',
    sectionsVi: [
      {
        heading: 'Chuỗi Thành Phần Pipeline',
        content: 'Giám sát trạng thái 4 mắt xích cốt lõi: Collector tiếp nhận, Hàng đợi bộ đệm Redis, Drain Parser Worker và Kho lưu trữ OpenSearch.'
      },
      {
        heading: 'Độ Trễ & Thông Lượng Xử Lý',
        content: 'Đo lường thời gian trễ từ khi log phát sinh tới khi lưu trữ (ms) và số lượng log tiếp nhận mỗi giây (EPS).'
      },
      {
        heading: 'Cảnh Báo Nghẽn Hàng Đợi',
        content: 'Cảnh báo tự động khi số lượng log tồn đọng trong hàng đợi Redis vượt ngưỡng an toàn để đội SRE can thiệp mở rộng Parser Worker.'
      }
    ],
    sectionsEn: [
      {
        heading: 'Microservice Pipeline Chain',
        content: 'Tracks all 4 core stages: Ingestion Collector, Redis Buffer Queue, Drain Parser Worker, and OpenSearch Storage.'
      },
      {
        heading: 'Throughput & Latency Metrics',
        content: 'Measures end-to-end ingestion delay (ms) and ingested events per second (EPS).'
      },
      {
        heading: 'Queue Lag Alerts',
        content: 'Automatically warns when backlog messages in Redis Queue exceed safe thresholds so SREs can scale workers.'
      }
    ]
  },
  'sre-chat': {
    titleVi: 'Hướng Dẫn: Kênh Trao Đổi SRE Nội Bộ',
    titleEn: 'Guide: Internal SRE Messenger',
    icon: ShieldCheck,
    badgeVi: 'PHỐI HỢP SRE',
    badgeEn: 'SRE COLLABORATION',
    descVi: 'Kênh trao đổi thời gian thực giữa Quản trị viên và Người xem kèm tính năng gắn thẻ trực tiếp bản ghi log sự cố.',
    descEn: 'Realtime communication channel between Admins and Viewers with direct incident log card attachments.',
    sectionsVi: [
      {
        heading: 'Nhắn Tin Thời Gian Thực',
        content: 'Tin nhắn hiển thị phân biệt vai trò Quản trị viên và Người xem theo thời gian thực, đồng bộ lịch sử hội thoại bền vững trong hệ thống.'
      },
      {
        heading: 'Đính Kèm & Kiểm Tra Thẻ Log Sự Cố',
        content: 'Nhấn "Gắn thẻ vào Chat SRE" từ danh sách sự kiện bất thường hoặc chi tiết log để gửi kèm bản ghi lỗi và mở nhanh hộp thoại kiểm tra chỉ với một chạm.'
      }
    ],
    sectionsEn: [
      {
        heading: 'Realtime Messaging',
        content: 'Displays messages with distinct Admin/Viewer role badges and syncs persistent conversation history.'
      },
      {
        heading: 'Attach & Inspect Incident Log Cards',
        content: 'Click "Tag to SRE Chat" from any anomaly row or log detail to attach and inspect incident cards in one click.'
      }
    ]
  }
};

export default function TabHelpModal({ isOpen, onClose, activeTab, lang = 'vi' }) {
  if (!isOpen) return null;

  const isVi = lang === 'vi';
  const info = TAB_INFO[activeTab] || TAB_INFO.overview;
  const IconComponent = info.icon;
  const sections = isVi ? info.sectionsVi : info.sectionsEn;

  return (
    <div className="modal-overlay" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-container" style={{ maxWidth: '760px', width: '94%' }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'rgba(99, 102, 241, 0.1)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-primary)'
            }}>
              <IconComponent size={17} />
            </div>
            <div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {isVi ? info.titleVi : info.titleEn}
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 600, letterSpacing: '0.04em' }}>
                {isVi ? info.badgeVi : info.badgeEn}
              </span>
            </div>
          </div>
          <button className="toast-close" onClick={onClose} aria-label={isVi ? 'Đóng' : 'Close'} style={{ position: 'static' }}>
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {isVi ? info.descVi : info.descEn}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {sections.map((sec, idx) => (
              <div
                key={idx}
                style={{
                  padding: '0.75rem 0.9rem',
                  background: 'var(--bg-input, rgba(255,255,255,0.03))',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px'
                }}
              >
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.25rem' }}>
                  <CheckCircle2 size={13} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                  {sec.heading}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {sec.content}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer" style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="toggle-btn"
            style={{ padding: '0.4rem 1.1rem', fontSize: '0.84rem', borderRadius: '8px' }}
            onClick={onClose}
          >
            {isVi ? 'Đã Hiểu' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}

