export const LEVEL_MAP = {
  vi: {
    INFO: 'Thông tin',
    WARN: 'Chú ý',
    ERROR: 'Lỗi',
    FATAL: 'Nghiêm trọng'
  },
  en: {
    INFO: 'Info',
    WARN: 'Warning',
    ERROR: 'Error',
    FATAL: 'Fatal'
  }
};

export function getLocaleCode(lang = 'vi') {
  return lang === 'en' ? 'en-US' : 'vi-VN';
}

export function formatNumberByLang(val, lang = 'vi') {
  const num = Number(val ?? 0);
  return Number.isNaN(num) ? '0' : num.toLocaleString(getLocaleCode(lang));
}

export function formatDateTimeByLang(timestamp, lang = 'vi', includeSeconds = true) {
  if (!timestamp || timestamp === '—') return '—';
  let normalized = timestamp;
  if (typeof timestamp === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(timestamp) && !timestamp.includes('T')) {
    normalized = timestamp.replace(' ', 'T') + 'Z';
  }
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return String(timestamp);
  const locale = getLocaleCode(lang);
  const datePart = d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timePart = d.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {})
  });
  return `${datePart} ${timePart}`;
}

export function formatDateByLang(timestamp, lang = 'vi') {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return String(timestamp);
  return d.toLocaleDateString(getLocaleCode(lang), { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function mapLevelLabel(level, lang = 'vi') {
  const key = String(level || 'INFO').toUpperCase();
  return LEVEL_MAP[lang]?.[key] || LEVEL_MAP.vi[key] || key;
}

export function mapRoleLabel(role, lang = 'vi') {
  const isAdmin = String(role || '').toLowerCase() === 'admin';
  if (lang === 'en') return isAdmin ? 'Admin' : 'Viewer';
  return isAdmin ? 'Quản trị viên' : 'Người xem';
}

export function mapIncidentStatus(status, lang = 'vi') {
  const s = String(status || 'NEW').toUpperCase();
  if (lang === 'en') {
    if (s === 'RESOLVED') return 'RESOLVED';
    if (s === 'ACKNOWLEDGED' || s === 'ACK') return 'ACKNOWLEDGED';
    return 'NEW';
  }
  if (s === 'RESOLVED') return 'ĐÃ XỬ LÝ';
  if (s === 'ACKNOWLEDGED' || s === 'ACK') return 'ĐÃ TIẾP NHẬN';
  return 'MỚI';
}

export function getPriorityTooltip(priority, lang = 'vi') {
  const p = String(priority || '').toUpperCase();
  if (lang === 'en') {
    if (p === 'P1') return 'P1 - Critical Priority';
    if (p === 'P2') return 'P2 - High Priority';
    if (p === 'P3') return 'P3 - Medium Priority';
    return p;
  }
  if (p === 'P1') return 'P1 - Mức ưu tiên Khẩn cấp';
  if (p === 'P2') return 'P2 - Mức ưu tiên Nghiêm trọng';
  if (p === 'P3') return 'P3 - Mức ưu tiên Trung bình';
  return p;
}

export function mapHealthStatus(status, lang = 'vi') {
  const s = String(status || 'CHECKING').toUpperCase();
  const map = {
    vi: { HEALTHY: 'Ổn định', WARNING: 'Chú ý', DEGRADED: 'Suy giảm', UNHEALTHY: 'Mất kết nối', CHECKING: 'Đang kiểm tra...' },
    en: { HEALTHY: 'Healthy', WARNING: 'Warning', DEGRADED: 'Degraded', UNHEALTHY: 'Unhealthy', CHECKING: 'Checking...' }
  };
  return map[lang]?.[s] || s;
}

export function mapCronStatus(status, lang = 'vi') {
  const s = String(status || '').toUpperCase();
  const map = {
    vi: { SUCCESS: 'Thành công', COMPLETED: 'Hoàn tất', FAILED: 'Thất bại', ERROR: 'Lỗi', RUNNING: 'Đang chạy', SKIPPED: 'Bỏ qua' },
    en: { SUCCESS: 'Success', COMPLETED: 'Completed', FAILED: 'Failed', ERROR: 'Error', RUNNING: 'Running', SKIPPED: 'Skipped' }
  };
  return map[lang]?.[s] || status || '—';
}

export function mapCronJobName(name, lang = 'vi') {
  const map = {
    vi: {
      DailyDigestReport: 'Báo cáo tổng hợp hàng ngày',
      SlaEscalationCheck: 'Kiểm tra leo thang SLA',
      LogRetentionCleanup: 'Dọn log quá hạn lưu trữ',
      FallbackLogReplay: 'Đẩy lại log dự phòng'
    },
    en: {
      DailyDigestReport: 'Daily digest report',
      SlaEscalationCheck: 'SLA escalation check',
      LogRetentionCleanup: 'Log retention cleanup',
      FallbackLogReplay: 'Fallback log replay'
    }
  };
  return map[lang]?.[name] || name || '—';
}

export function mapAuditAction(action, lang = 'vi') {
  const raw = String(action || '').trim();
  const a = raw.toUpperCase();
  const viMap = {
    UPDATE_CONFIG: 'Cập nhật cấu hình',
    ENABLE_MAINTENANCE: 'Bật tạm ngừng cảnh báo',
    DISABLE_MAINTENANCE: 'Tắt tạm ngừng cảnh báo',
    USER_CREATE: 'Tạo tài khoản',
    USER_UPDATE: 'Cập nhật tài khoản',
    USER_DELETE: 'Xóa tài khoản',
    UPDATE_AVATAR: 'Cập nhật ảnh đại diện',
    USER_AVATAR_UPDATE: 'Cập nhật ảnh đại diện',
    UPDATE_INCIDENT_STATUS: 'Cập nhật trạng thái sự cố',
    ASSIGN_INCIDENT: 'Phân công xử lý sự cố',
    ADD_INCIDENT_NOTE: 'Thêm ghi chú sự cố',
    RUN_RETENTION_CLEANUP: 'Chạy dọn dẹp log cũ',
    TRIGGER_DAILY_DIGEST: 'Gửi báo cáo tổng hợp hằng ngày',
    LOGIN: 'Đăng nhập thành công',
    LOGIN_SUCCESS: 'Đăng nhập thành công',
    LOGIN_FAILED: 'Đăng nhập thất bại',
    CHANGE_PASSWORD: 'Đổi mật khẩu',
    SLA_ESCALATION: 'Leo thang SLA sự cố lên P1',
    DB_BACKUP: 'Sao lưu CSDL SQLite',
    DB_RESTORE: 'Phục hồi CSDL SQLite',
    BULK_CLOSE_NOISE_INCIDENTS: 'Đóng hàng loạt sự cố tạo nhầm'
  };
  const enMap = {
    UPDATE_CONFIG: 'Update Configuration',
    ENABLE_MAINTENANCE: 'Enable Maintenance Mode',
    DISABLE_MAINTENANCE: 'Disable Maintenance Mode',
    USER_CREATE: 'Create Account',
    USER_UPDATE: 'Update Account',
    USER_DELETE: 'Delete Account',
    UPDATE_AVATAR: 'Update Avatar',
    USER_AVATAR_UPDATE: 'Update Avatar',
    UPDATE_INCIDENT_STATUS: 'Update Incident Status',
    ASSIGN_INCIDENT: 'Assign Incident',
    ADD_INCIDENT_NOTE: 'Add Incident Note',
    RUN_RETENTION_CLEANUP: 'Run Retention Cleanup',
    TRIGGER_DAILY_DIGEST: 'Trigger Daily Digest',
    LOGIN: 'Sign In Successful',
    LOGIN_SUCCESS: 'Sign In Successful',
    LOGIN_FAILED: 'Sign In Failed',
    CHANGE_PASSWORD: 'Change Password',
    SLA_ESCALATION: 'SLA Escalation to P1',
    DB_BACKUP: 'Back Up SQLite Database',
    DB_RESTORE: 'Restore SQLite Database',
    BULK_CLOSE_NOISE_INCIDENTS: 'Bulk Close Noise Incidents'
  };
  const viToKey = {
    'cập nhật cấu hình': 'UPDATE_CONFIG',
    'bật tạm ngừng cảnh báo': 'ENABLE_MAINTENANCE',
    'tắt tạm ngừng cảnh báo': 'DISABLE_MAINTENANCE',
    'tạo tài khoản': 'USER_CREATE',
    'cập nhật tài khoản': 'USER_UPDATE',
    'xóa tài khoản': 'USER_DELETE',
    'cập nhật ảnh đại diện': 'USER_AVATAR_UPDATE',
    'cập nhật trạng thái sự cố': 'UPDATE_INCIDENT_STATUS',
    'phân công xử lý sự cố': 'ASSIGN_INCIDENT',
    'thêm ghi chú sự cố': 'ADD_INCIDENT_NOTE',
    'chạy dọn dẹp log cũ': 'RUN_RETENTION_CLEANUP',
    'gửi báo cáo tổng hợp hằng ngày': 'TRIGGER_DAILY_DIGEST',
    'đăng nhập': 'LOGIN',
    'đăng nhập thành công': 'LOGIN_SUCCESS',
    'đăng nhập thất bại': 'LOGIN_FAILED',
    'đổi mật khẩu': 'CHANGE_PASSWORD',
    'leo thang sla sự cố lên p1': 'SLA_ESCALATION',
    'sao lưu csdl sqlite': 'DB_BACKUP',
    'phục hồi csdl sqlite': 'DB_RESTORE',
    'đóng hàng loạt sự cố tạo nhầm': 'BULK_CLOSE_NOISE_INCIDENTS'
  };
  const canonicalKey = viMap[a] ? a : viToKey[raw.toLowerCase()];
  if (canonicalKey) {
    return (lang === 'en' ? enMap[canonicalKey] : viMap[canonicalKey]) || raw || '—';
  }
  return raw || '—';
}

export function mapDetectionMethod(method, lang = 'vi') {
  if (!method) return '—';
  const m = String(method);
  if (lang === 'en') return m;
  const map = {
    'Rule-based': 'Theo quy tắc',
    'Statistical (Z-Score)': 'Thống kê (Z-Score)',
    'Z-Score': 'Thống kê (Z-Score)',
    'ML (Isolation Forest)': 'Học máy (Isolation Forest)',
    'ML (Logistic Regression)': 'Học máy (Logistic Regression)'
  };
  return map[m] || m;
}

export const translations = {
  vi: {
    brand: "Bảng Điều Khiển Phân Tích Log",
    navOverview: "Tổng Quan Hệ Thống",
    navAnomalies: "Phát Hiện Bất Thường",
    navSearch: "Tìm Kiếm Log",
    navTemplates: "Khai Phá Mẫu Log",

    headerTitleOverview: "Hệ Thống Giám Sát Log & Bất Thường Thời Gian Thực",
    headerTitleAnomalies: "Phân Tích Sự Kiện Bất Thường",
    headerTitleSearch: "Truy Vấn & Phân Tích Log Chi Tiết",
    headerTitleTemplates: "Trích Xuất Mẫu Log",
    liveIngestion: "Đang Nhận Log Thời Gian Thực",

    kpiTotalLogs: "Tổng Số Log (24h)",
    kpiAnomalies: "Sự Kiện Bất Thường",
    kpiTemplates: "Số Mẫu Log",
    kpiLatency: "Độ Trễ Phân Tích",
    kpiLogsTrend: "so với giờ trước",
    kpiFatalAlerts: "cảnh báo mức Nghiêm trọng mới",
    kpiDrainActive: "Thuật toán Drain đang chạy",
    kpiRealtimeStream: "Xử lý luồng thời gian thực",
    kpiLogsPerMin: "Log/phút (Thời gian thực)",

    chartIngestionTitle: "Tốc Độ Thu Thập & Bất Thường Theo Thời Gian",
    chartSeverityTitle: "Phân Phối Mức Độ Nghiêm Trọng",
    chartLogsIngested: "Tổng Log Thu Thập",
    chartAnomaliesDetected: "Sự Kiện Bất Thường",

    tableTitle: "Danh Sách Luồng Log & Sự Kiện Bất Thường Thời Gian Thực",
    searchPlaceholder: "Nhập từ khóa tìm kiếm (VD: lỗi kết nối, hết thời gian chờ...)",
    filterAllLevels: "Tất cả mức độ",

    colTime: "Thời Gian",
    colService: "Dịch Vụ",
    colLevel: "Mức Độ Nghiêm Trọng",
    colMessage: "Thông Điệp Log",
    colScore: "Điểm Bất Thường",
    colRule: "Quy Tắc Kích Hoạt",
    colLifecycle: "Trạng Thái & Thao Tác",

    themeLight: "Giao Diện Sáng",
    themeDark: "Giao Diện Tối",
    langVN: "Tiếng Việt",
    langEN: "English",

    // Anomaly Tab UI
    anomalyTier1Title: "Tầng 1: Bộ Phát Hiện Bất Thường Theo Quy Tắc",
    anomalyTier1Desc: "Phát hiện từ khóa lỗi nghiêm trọng & vượt ngưỡng tần suất Lỗi/Nghiêm trọng trong khung thời gian.",
    anomalyTier2Title: "Tầng 2: Bộ Phát Hiện Thống Kê (Z-Score & Trung Bình Động)",
    anomalyTier2Desc: "Phân tích biến động tần suất đột biến của log bằng phương pháp thống kê Z-Score và trung bình động.",
    anomalyTier3Title: "Tầng 3: Khai Phá Mẫu Log (Drain) + Bộ Phân Loại Học Máy",
    anomalyTier3Desc: "Trích xuất vector đếm sự kiện từ cây phân tích Drain và phân loại chuỗi bất thường bằng Isolation Forest / Logistic Regression.",

    // Search Tab UI
    searchFilterTitle: "Bộ Lọc Truy Vấn Nâng Cao",
    searchQueryLabel: "Từ khóa tìm kiếm",
    searchFromLabel: "Thời gian bắt đầu",
    searchToLabel: "Thời gian kết thúc",
    btnSearch: "Truy Vấn Ngay",
    quickTimeTitle: "Chọn nhanh khoảng thời gian:",
    quick1h: "1h qua",
    quick24h: "24h qua",
    quick7d: "7d qua",

    // Templates Tab UI
    templateTreeTitle: "Mẫu Log Tự Động (Khai Phá Drain)",
    templateTreeDesc: "Thuật toán Drain tự động gom nhóm các dòng log tương tự thành Mẫu log cố định và thay thế biến động bằng ký tự đại diện (*).",

    navSettings: "Cấu Hình & Cảnh Báo",
    headerTitleSettings: "Quản Lý Cấu Hình Quy Tắc & Cảnh Báo Đa Kênh",
    modalLogDetailTitle: "Chi Tiết Dòng Log",
    configTitle: "Cấu Hình Hệ Thống & Cảnh Báo",
    configThresholdLabel: "Ngưỡng Điểm Bất Thường Kích Hoạt Cảnh Báo (0.0 - 1.0)",
    configDiscordSection: "Kênh Cảnh Báo Discord (Thời gian thực)",
    configDiscordEnable: "Bật cảnh báo qua Discord",
    configDiscordUrlLabel: "Đường dẫn Webhook Discord",
    configEmailSection: "Kênh Cảnh Báo Email (Báo cáo sự cố)",
    configEmailEnable: "Bật cảnh báo qua Email",
    configReceiverEmailLabel: "Email nhận thông báo",
    configSmtpHostLabel: "Máy chủ SMTP (VD: smtp.gmail.com)",
    configSmtpPortLabel: "Cổng SMTP (587 hoặc 465)",
    configSmtpUserLabel: "Tài khoản Gmail gửi đi",
    configSmtpPassLabel: "Mật khẩu ứng dụng Gmail",
    configSaveBtn: "Lưu Cấu Hình",

    // Log messages translated
    msgAuthFail: "Xác thực mật khẩu thất bại cho người dùng admin từ IP 192.168.1.105",
    msgDbTimeout: "Kết nối Cơ sở dữ liệu thất bại: Hết thời gian chờ kết nối tới PostgreSQL Master tại 10.0.4.12:5432",
    msgOrderOk: "Đơn hàng #ORD-98421 đã xử lý thành công cho khách hàng customer_id=8831",
    msgCpuHigh: "Phát hiện mức sử dụng CPU quá cao trên node-worker-03 (88.4%)",
    msgOom: "Ngoại lệ tràn bộ nhớ trong quá trình thực thi truy vấn OpenSearch",
    msgSessionCreated: "Tạo phiên làm việc thành công mã session token_id=tk_9812497",

    // AI Assistant UI
    aiAssistantTitle: "Trợ lý cá nhân",
    aiWelcome: "Xin chào! Tôi là Trợ lý cá nhân LogPulse.",
    aiWelcomeDesc: "Hãy hỏi tôi bất cứ điều gì về log, sự kiện bất thường hoặc cách khắc phục sự cố hệ thống.",
    aiInputPlaceholder: "Nhập câu hỏi về log, sự kiện bất thường...",
    aiAnalyzing: "Đang phân tích...",
    aiExplainBtn: "Phân tích cùng AI",
    aiExplainResult: "Kết quả phân tích AI",
    aiClearHistory: "Xóa lịch sử",
    clearTimeBtn: "Đặt lại",

    // Auth & Pipeline Health UI
    btnPipelineHealth: "Sức Khỏe Pipeline",
    btnLogin: "Đăng Nhập",
    btnLogout: "Đăng Xuất",
    roleAdmin: "Quản trị viên",
    roleViewer: "Người xem",
    viewerNotice: "Tài khoản Người xem chỉ có quyền xem dữ liệu, không thể lưu cấu hình hệ thống.",

    // Incident Lifecycle & Maintenance UI
    incidentStatusNew: "Mới",
    incidentStatusAck: "Tiếp nhận",
    incidentStatusResolved: "Đã xử lý",
    btnAck: "Tiếp nhận",
    btnResolve: "Xử lý xong",
    btnAddNote: "Ghi chú",
    filterStatusAll: "Tất cả trạng thái",
    maintenanceBanner: "HỆ THỐNG ĐANG TẠM NGỪNG CẢNH BÁO (Chế độ bảo trì: tạm tắt gửi cảnh báo Discord & Email)",
    maintenanceTitle: "Tạm Ngừng Cảnh Báo (Chế độ bảo trì)",
    maintenanceEnable: "Kích hoạt tạm ngừng cảnh báo",
    maintenanceDurationLabel: "Thời hạn tạm ngừng (Phút)",
    alertKeywordsTitle: "Từ Khóa Kích Hoạt Cảnh Báo",

    // Scheduled Reports & Retention UI
    digestTitle: "Báo Cáo Tổng Hợp Hằng Ngày",
    digestDesc: "Tự động tổng hợp và gửi báo cáo tổng hợp hằng ngày (24h) qua Discord & Email mỗi ngày lúc 08:00 sáng.",
    digestEnable: "Bật tự động gửi báo cáo tổng hợp hằng ngày",
    btnTriggerDigest: "Gửi Báo Cáo 24h Ngay",
    retentionTitle: "Chính Sách Lưu Giữ Log",
    retentionDesc: "Tự động dọn dẹp các log cũ trong OpenSearch để tối ưu dung lượng lưu trữ.",
    retentionDaysLabel: "Thời gian lưu trữ tối đa (Số ngày)",
    retentionAutoCleanup: "Tự động dọn dẹp log quá hạn lúc 00:00 hàng ngày",
    btnRetentionCleanup: "Dọn Dẹp Log Cũ Ngay"
  },
  en: {
    brand: "LogPulse AI",
    navOverview: "System Overview",
    navAnomalies: "Anomaly Detection (3-Tier)",
    navSearch: "Log Search (OpenSearch)",
    navTemplates: "Template Mining (Drain)",

    headerTitleOverview: "Realtime Log Monitoring & Anomaly Detection Dashboard",
    headerTitleAnomalies: "Anomaly Event Analytics",
    headerTitleSearch: "Log Search & Deep Analytics",
    headerTitleTemplates: "Log Template Extraction (Drain)",
    liveIngestion: "Live Ingestion Active",

    kpiTotalLogs: "Total Logs (24h)",
    kpiAnomalies: "Anomaly Events",
    kpiTemplates: "Log Templates",
    kpiLatency: "Pipeline Latency",
    kpiLogsTrend: "vs previous hour",
    kpiFatalAlerts: "new Fatal alerts",
    kpiDrainActive: "Drain Mining Active",
    kpiRealtimeStream: "Realtime Streaming",
    kpiLogsPerMin: "Logs/min (Realtime)",

    chartIngestionTitle: "Ingestion Throughput & Anomaly Events Over Time",
    chartSeverityTitle: "Severity Distribution",
    chartLogsIngested: "Total Ingested Logs",
    chartAnomaliesDetected: "Anomaly Events",

    tableTitle: "Realtime Log Streams & Anomaly Events",
    searchPlaceholder: "Search logs by keyword (e.g. block, ERROR, connection...)",
    filterAllLevels: "All Severity Levels",

    colTime: "Timestamp",
    colService: "Service",
    colLevel: "Severity",
    colMessage: "Log Message",
    colScore: "Anomaly Score",
    colRule: "Triggered Rule",
    colLifecycle: "Status & Actions",

    themeLight: "Light Mode",
    themeDark: "Dark Mode",
    langVN: "Vietnamese",
    langEN: "English",

    // Anomaly Tab UI
    anomalyTier1Title: "Tier 1: Rule-Based Anomaly Detector",
    anomalyTier1Desc: "Detects fatal keywords and Error/Fatal frequency thresholds within time windows.",
    anomalyTier2Title: "Tier 2: Statistical Detector (Z-Score & Moving Average)",
    anomalyTier2Desc: "Analyzes log frequency surges using statistical Z-Score and moving average.",
    anomalyTier3Title: "Tier 3: Template Mining (Drain) + ML Classifier",
    anomalyTier3Desc: "Extracts Event Count Vectors from Drain trees for Isolation Forest / Logistic Regression classification.",

    // Search Tab UI
    searchFilterTitle: "Advanced Query Filters",
    searchQueryLabel: "Search Keyword",
    searchFromLabel: "Start Time",
    searchToLabel: "End Time",
    btnSearch: "Execute Search",
    quickTimeTitle: "Quick Time Ranges:",
    quick1h: "Last 1h",
    quick24h: "Last 24h",
    quick7d: "Last 7d",

    // Templates Tab UI
    templateTreeTitle: "Drain Log Template Mining",
    templateTreeDesc: "Drain algorithm automatically clusters log messages into structured templates with wildcard tokens (*).",

    navSettings: "Settings & Alerts",
    headerTitleSettings: "System Configuration & Multi-Channel Alert Rules",
    modalLogDetailTitle: "Log Inspection Detail",
    configTitle: "System Settings & Alerts",
    configThresholdLabel: "Anomaly Score Alert Trigger Threshold (0.0 - 1.0)",
    configDiscordSection: "Discord Alert Channel (Realtime)",
    configDiscordEnable: "Enable Discord Webhook Alerts",
    configDiscordUrlLabel: "Discord Webhook URL",
    configEmailSection: "Email Alert Channel (Incident Reports)",
    configEmailEnable: "Enable Email (SMTP) Alerts",
    configReceiverEmailLabel: "Recipient Email Address",
    configSmtpHostLabel: "SMTP Host (e.g. smtp.gmail.com)",
    configSmtpPortLabel: "SMTP Port (587 or 465)",
    configSmtpUserLabel: "Sender Gmail Account",
    configSmtpPassLabel: "Gmail App Password",
    configSaveBtn: "Save Configuration",

    // Log messages translated
    msgAuthFail: "Failed password verification for user admin from IP 192.168.1.105",
    msgDbTimeout: "Database connection failed: Timeout connecting to PostgreSQL master at 10.0.4.12:5432",
    msgOrderOk: "Order #ORD-98421 successfully processed for customer_id=8831",
    msgCpuHigh: "High CPU utilization detected on node-worker-03 (88.4%)",
    msgOom: "Out of memory exception during OpenSearch query execution window",
    msgSessionCreated: "User session created token_id=tk_9812497",

    // AI Assistant UI
    aiAssistantTitle: "Personal Assistant",
    aiWelcome: "Hello! I am your LogPulse Assistant.",
    aiWelcomeDesc: "Ask me anything about logs, anomaly events, or system troubleshooting.",
    aiInputPlaceholder: "Ask about logs, anomaly events...",
    aiAnalyzing: "Analyzing...",
    aiExplainBtn: "Analyze with AI",
    aiExplainResult: "AI Analysis Result",
    aiClearHistory: "Clear history",
    clearTimeBtn: "Reset",

    // Auth & Pipeline Health UI
    btnPipelineHealth: "Pipeline Health",
    btnLogin: "Sign In",
    btnLogout: "Sign Out",
    roleAdmin: "Admin",
    roleViewer: "Viewer",
    viewerNotice: "Viewer account is read-only and cannot modify system configurations.",

    // Incident Lifecycle & Maintenance UI
    incidentStatusNew: "New",
    incidentStatusAck: "Acknowledged",
    incidentStatusResolved: "Resolved",
    btnAck: "Acknowledge",
    btnResolve: "Resolve",
    btnAddNote: "Notes",
    filterStatusAll: "All statuses",
    maintenanceBanner: "SYSTEM IN MAINTENANCE MODE (Discord & Email alerts silenced)",
    maintenanceTitle: "Maintenance Mode (Silence Alerts)",
    maintenanceEnable: "Enable Maintenance Mode",
    maintenanceDurationLabel: "Maintenance Duration (Minutes)",
    alertKeywordsTitle: "Alert Trigger Keywords",

    // Scheduled Reports & Retention UI
    digestTitle: "Scheduled Daily Digest Reports",
    digestDesc: "Automatically compiles and delivers a 24-hour summary report via Discord & Email daily at 08:00 AM.",
    digestEnable: "Enable Daily Digest Reports",
    btnTriggerDigest: "Send 24h Digest Now",
    retentionTitle: "Log Retention & Storage Cleanup Policy",
    retentionDesc: "Automatically purges older logs in OpenSearch to optimize disk usage.",
    retentionDaysLabel: "Maximum retention period (Days)",
    retentionAutoCleanup: "Auto cleanup expired logs at midnight (00:00)",
    btnRetentionCleanup: "Purge Expired Logs Now"
  }
};
