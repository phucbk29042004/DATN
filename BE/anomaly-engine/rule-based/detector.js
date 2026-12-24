// Tầng 1: Rule-Based — phát hiện bất thường bằng từ khóa (ERROR, FATAL) và tần suất (≥10 lỗi/phút)
/**
 * Anomaly Detection — Tầng 1: Rule-Based Detector
 * =================================================
 * Phát hiện bất thường dựa trên:
 *  1. Tần suất log ERROR/FATAL vượt ngưỡng trong một time window
 *  2. Xuất hiện từ khóa nghiêm trọng trong nội dung log message
 */

// Danh sách mẫu payload tấn công / mã độc trong nội dung log
const MALICIOUS_PATTERNS = [
  { tag: 'SECURITY_LOG4SHELL', regex: /\$\{\s*jndi\s*:/i, score: 0.98 },
  { tag: 'SECURITY_CMDI', regex: /(;\s*(?:rm\s+-rf|cat\s+\/etc\/passwd|wget\s+|curl\s+[^|]*\|\s*(?:sh|bash))|\|\s*(?:sh|bash)\b)/i, score: 0.95 },
  { tag: 'SECURITY_XSS', regex: /<\s*script\b|javascript\s*:|\bon(?:error|load|click|mouseover)\s*=/i, score: 0.92 },
  { tag: 'SECURITY_SQLI', regex: /(?:\bunion\b\s+(?:all\s+)?\bselect\b|\bor\b\s+1\s*=\s*1\b|['"]\s*or\s*['"]1['"]\s*=\s*['"]1|;\s*drop\s+table\b)/i, score: 0.92 },
  { tag: 'SECURITY_PATH_TRAVERSAL', regex: /(?:\.\.\/|\.\.\\){2,}/i, score: 0.88 }
];

// P4.3 Tầng 1: Quét payload tấn công mạng (XSS, SQLi, CMDi, Log4Shell)
export function detectMaliciousPayload(message) {
  const text = String(message || '');
  if (!text) return { matched: false };
  for (const rule of MALICIOUS_PATTERNS) {
    if (rule.regex.test(text)) {
      return { matched: true, tag: rule.tag, score: rule.score };
    }
  }
  return { matched: false };
}

// Danh sách từ khóa nghiêm trọng mặc định cần phát hiện ngay lập tức
const CRITICAL_KEYWORDS = [
  'fatal error',
  'db connection failed',
  'database connection failed',
  'out of memory',
  'oom',
  'segfault',
  'segmentation fault',
  'kernel panic',
  'disk full',
  'no space left',
  'connection refused',
  'timeout exceeded',
  'service unavailable',
  'deadlock',
  'stack overflow'
];

let cachedDynamicKeywords = [];
let lastKeywordFetchAt = 0;

/**
 * Cập nhật bộ nhớ đệm từ khóa động từ SQLite (gọi bất đồng bộ từ Parser Worker để không chặn/lỗi benchmark thuần)
 */
export async function refreshDynamicKeywords() {
  const now = Date.now();
  if (now - lastKeywordFetchAt < 10_000) return cachedDynamicKeywords;
  lastKeywordFetchAt = now;
  try {
    const { default: db } = await import('../../database/sqlite.js');
    const row = db.prepare("SELECT gia_tri FROM cau_hinh_he_thong WHERE khoa = 'alertKeywords'").get();
    if (row?.gia_tri) {
      const parsed = JSON.parse(row.gia_tri);
      if (Array.isArray(parsed)) {
        cachedDynamicKeywords = parsed.map(k => String(k).trim().toLowerCase()).filter(Boolean);
      }
    }
  } catch {
    // Giữ cache cũ nếu DB chưa sẵn sàng hoặc đang chạy chế độ standalone
  }
  return cachedDynamicKeywords;
}

function getEffectiveKeywords() {
  return Array.from(new Set([...CRITICAL_KEYWORDS, ...cachedDynamicKeywords]));
}

// So khớp từ khóa theo ranh giới từ: "oom" không còn trúng "zoom", "room", "bloom"
const keywordRegexCache = new Map();
export function messageHasKeyword(message, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return false;
  let re = keywordRegexCache.get(kw);
  if (!re) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'iu');
    keywordRegexCache.set(kw, re);
  }
  return re.test(String(message || ''));
}

// Mức log được coi là cần theo dõi tần suất
const ALERT_LEVELS = new Set(['ERROR', 'FATAL', 'CRITICAL']);

/**
 * Tính toán và phát hiện bất thường trong một cửa sổ thời gian (time window)
 *
 * @param {Array<Object>} logs           - Danh sách các log đã được chuẩn hóa (Standard Schema)
 * @param {Object} options
 * @param {number} options.errorThreshold  - Ngưỡng số log ERROR/FATAL trong window (mặc định 10)
 * @param {number} options.windowMs        - Kích thước time window (ms) cho việc đếm tần suất (mặc định 60000 = 1 phút)
 * @returns {Object} Kết quả phân tích: { isAnomaly, reasons, stats }
 */
// P4.4 Tầng 1: Phát hiện bất thường theo từ khóa & luật nghiệp vụ
export function detectRuleBased(logs, { errorThreshold = 10, windowMs = 60_000 } = {}) {
  const reasons = [];
  const stats = {
    total: logs.length,
    errorCount: 0,
    keywordMatches: []
  };

  const effectiveKeywords = getEffectiveKeywords();

  // --- Kiểm tra 1: Từ khóa nghiêm trọng (tĩnh + động từ Admin) & Mã độc ---
  for (const log of logs) {
    const mal = detectMaliciousPayload(log.message);
    if (mal.matched) {
      stats.keywordMatches.push({ keyword: mal.tag, message: log.message, timestamp: log.timestamp });
      reasons.push(`Phát hiện dấu hiệu mã độc/tấn công (${mal.tag}) trong log lúc ${log.timestamp}`);
    }
    for (const kw of effectiveKeywords) {
      if (messageHasKeyword(log.message, kw)) {
        stats.keywordMatches.push({ keyword: kw, message: log.message, timestamp: log.timestamp });
        reasons.push(`Từ khóa nghiêm trọng phát hiện: "${kw}" trong log lúc ${log.timestamp}`);
      }
    }
  }

  // --- Kiểm tra 2: Tần suất ERROR/FATAL vượt ngưỡng trong time window ---
  // Gom log theo từng time window và đếm số lượng ERROR/FATAL
  const alertLogs = logs.filter(l => ALERT_LEVELS.has(l.level));
  stats.errorCount = alertLogs.length;

  // Gom theo window (tổng thể trong tập logs đang xét)
  if (alertLogs.length > 0) {
    const firstTs = new Date(alertLogs[0].timestamp).getTime();
    const lastTs = new Date(alertLogs[alertLogs.length - 1].timestamp).getTime();
    const durationMs = Math.max(lastTs - firstTs, 1);
    const windowCount = Math.ceil(durationMs / windowMs);
    const avgErrorsPerWindow = alertLogs.length / windowCount;

    if (avgErrorsPerWindow >= errorThreshold) {
      reasons.push(
        `Tần suất log lỗi cao: ~${avgErrorsPerWindow.toFixed(1)} ERROR/FATAL mỗi ${windowMs / 1000}s (ngưỡng: ${errorThreshold})`
      );
    }
  }

  return {
    method: 'rule-based',
    is_anomaly: reasons.length > 0,
    reasons,
    stats
  };
}

/**
 * Log FATAL luôn là bất thường khi chạy realtime (điểm 0.8, vượt ngưỡng sự cố 0.75), không phụ thuộc lô có bị phát hiện hay không.
 * Tách riêng khỏi checkLogLineSingle để chỉ số đánh giá tầng luật trong benchmark không đổi.
 */
export function markFatalAsAnomaly(log) {
  if (!log || String(log.level || '').toUpperCase() !== 'FATAL') return log;
  log.is_anomaly = true;
  log.rule_triggered = log.rule_triggered || 'LEVEL_FATAL';
  log.anomaly_score = Math.max(Number(log.anomaly_score) || 0, 0.8);
  return log;
}

/**
 * Kiểm tra nhanh một dòng log đơn lẻ theo từ khóa (dùng cho realtime stream)
 * @param {Object} log - Một log entry đã chuẩn hóa
 * @returns {{ isAnomaly: boolean, keyword?: string }}
 */
export function checkLogLineSingle(log) {
  const mal = detectMaliciousPayload(log?.message);
  if (mal.matched) {
    return { is_anomaly: true, keyword: mal.tag, security_tag: mal.tag, score: mal.score };
  }
  for (const kw of getEffectiveKeywords()) {
    if (messageHasKeyword(log?.message, kw)) {
      return { is_anomaly: true, keyword: kw, score: 0.85 };
    }
  }
  if (ALERT_LEVELS.has(log?.level)) {
    return { is_anomaly: false, level: log.level };
  }
  return { is_anomaly: false };
}
