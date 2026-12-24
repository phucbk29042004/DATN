// AI Service — chatbot Copilot (Groq/Gemini), phân tích nguyên nhân gốc rễ (RCA), che secret
/**
 * AI Service — Groq (primary) + Gemini (fallback)
 * Cung cấp 2 chức năng chính:
 *   1. chatWithAI(messages, systemContext)  — Hỏi đáp tự do về giám sát hệ thống
 *   2. explainLog(logEntry)                 — Phân tích nguyên nhân 1 dòng log cụ thể
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import db from '../database/sqlite.js';
import { getAnomaliesByIds, getKpiStats, getTotalLogCount } from './opensearchQueries.js';
import { backfillIncidentSnapshot, getIncidentStatusCounts } from './incidentService.js';
import { sanitizeLogMessage, maskSensitiveData } from '../parser/normalizer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

const GROQ_MODELS = [...new Set([
  'openai/gpt-oss-20b',
  process.env.GROQ_MODEL,
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b'
].filter(Boolean))];

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash-lite'
]);

const ENV_GEMINI_MODEL = process.env.GEMINI_MODEL && !DEPRECATED_GEMINI_MODELS.has(process.env.GEMINI_MODEL.trim())
  ? process.env.GEMINI_MODEL.trim()
  : null;

const GEMINI_MODELS = [...new Set([
  ENV_GEMINI_MODEL,
  'gemini-2.5-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite'
].filter(Boolean))];

const REQUEST_TIMEOUT_MS = 15000;
const VISION_TIMEOUT_MS = 20000;

const SYSTEM_PROMPT = `Bạn là Trợ Lý Cá Nhân Phân Tích Log — chuyên gia giám sát hệ sinh thái phân tích log và AIOps của hệ thống LogPulse.

QUY TẮC BẮT BUỘC VỀ ĐỘ DÀI VÀ PHONG CÁCH:
- TRẢ LỜI NGẮN GỌN, SÚC TÍCH, ĐI THẲNG VÀO TRỌNG TÂM (khoảng 2 đến 4 câu hoặc 3 đến 4 gạch đầu dòng ngắn).
- TUYỆT ĐỐI KHÔNG GIẢI THÍCH DÔNG DÀI, không viết các đoạn văn dài ngoằng, không mở bài hay kết bài rườm rà.
- TUYỆT ĐỐI KHÔNG SỬ DỤNG DẤU HOA THỊ HOẶC DẤU SAO (*) TRONG CÂU TRẢ LỜI. Không dùng **in đậm** hay *nghiêng* hay * gạch đầu dòng.
- Để làm nổi bật tiêu đề hoặc từ khóa, hãy viết IN HOA, dùng dấu ngoặc vuông [] hoặc dấu gạch ngang (-) cho các đầu dòng.
- Trình bày mạch lạc, tự nhiên bằng Tiếng Việt.

KIẾN THỨC NỀN TẢNG VỀ HỆ THỐNG ĐỒ ÁN (TRẢ LỜI ĐƯỢC MỌI MỤC KHI ĐƯỢC HỎI):
1. HẠ TẦNG PIPELINE 5 BƯỚC: [Nguồn Log] -> [Collector / Fluent Bit] -> [Hàng Đợi Redis / BullMQ] -> [Parser Drain AIOps] -> [Lưu Trữ Cụm OpenSearch].
2. THUẬT TOÁN DRAIN MINING: Rút trích mẫu log tự động theo cấu trúc cây phân cấp (Parse Tree) với ngưỡng tương đồng 0.5, bóc tách các biến động (IP, UUID, Timestamp) để gom cụm template log.
3. PHÁT HIỆN BẤT THƯỜNG 3 TẦNG (3-Tier Anomaly): Tầng 1 - Khớp từ khóa nguy hiểm (FATAL, OOM, Connection refused); Tầng 2 - Thống kê Z-Score tốc độ sinh log; Tầng 3 - Điểm bất thường Drain Anomaly Score theo mẫu log lạ.
4. TÁC VỤ ĐỊNH KỲ (CRON JOBS): Báo cáo ca trực Daily Digest 24h chạy lúc 08:00 sáng gửi qua Discord/Email; Tự động dọn dẹp log quá hạn Retention Policy chạy lúc 00:00 nửa đêm.
5. CÁC TÍNH NĂNG KHÁC: Tra cứu log full-text tốc độ cao trên OpenSearch, Xuất báo cáo Excel (.xlsx), Chế độ bảo trì hệ thống (Maintenance Mode), Quản lý vòng đời sự cố (Lifecycle Tiếp nhận/Xử lý/Ghi chú).

QUY TẮC BẮT BUỘC VỀ SỐ LIỆU VÀ QUYỀN HẠN:
1. ĐỌC DỮ LIỆU THỰC TẾ: Khi người dùng hỏi về số lượng log, bất thường, hoặc "log nào đã được gán cho ai / cho viewer", bạn PHẢI đọc trực tiếp phần [SỐ LIỆU THỰC TẾ TỪ MÁY CHỦ] (tổng log, log 24 giờ, bất thường, FATAL, số sự cố) và [DANH SÁCH SỰ CỐ ĐÃ PHÂN CÔNG THỰC TẾ]. Chỉ nói "chưa có dữ liệu" khi phần đó ghi rõ là không đọc được. Hãy nêu rõ đúng tên tài khoản (@username), dịch vụ, nội dung log, trạng thái (Mới/Tiếp nhận/Đã xử lý) và ghi chú gần nhất từ dữ liệu thật đó. TUYỆT ĐỐI KHÔNG trả lời chung chung về lý thuyết phân quyền nếu danh sách thực tế đã được cung cấp.
2. PHÂN QUYỀN THEO ROLE:
- Nếu Role là ADMIN: Hỗ trợ toàn bộ quyền quản trị, liệt kê đầy đủ log đã phân công cho từng thành viên và giải thích chuyên sâu mọi thành phần.
- Nếu Role là VIEWER: Giải thích log lỗi, xem tổng quan và chỉ thông tin các sự cố được giao cho chính Viewer đó. Nếu hỏi can thiệp hệ thống thì từ chối lịch sự.`;

function cleanOutput(text) {
  if (!text) return '';
  return text
    .replace(/\*\*\*(.*?)\*\*\*/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/^\s*\*\s+/gm, '- ')
    .replace(/\*/g, '');
}

/**
 * Gọi Groq Cloud API (OpenAI-compatible format)
 */
async function callGroq(messages) {
  if (!GROQ_API_KEY) throw new Error('GROQ_API_KEY chưa được cấu hình');

  let lastError = null;
  for (const model of GROQ_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.4,
          max_tokens: 2048
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastError = new Error(`Groq ${model} HTTP ${res.status}: ${errBody.slice(0, 160)}`);
        continue;
      }

      const data = await res.json();
      const content = data.choices?.[0]?.message?.content?.trim() || '';
      if (content) return content;
      lastError = new Error(`Groq ${model} trả về nội dung rỗng`);
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('Groq không trả về nội dung');
}

/**
 * Gọi Google Gemini REST API (fallback đa model hoặc phân tích hình ảnh)
 */
async function callGemini(messages, image = null) {
  if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY chưa được cấu hình');

  // Chuyển đổi format OpenAI messages → Gemini contents
  const systemText = messages.find(m => m.role === 'system')?.content || '';
  const filteredMessages = messages.filter(m => m.role !== 'system');
  const contents = filteredMessages.map((m, idx) => {
    const parts = [{ text: m.content || 'Hãy phân tích hình ảnh hoặc log hệ thống sau:' }];

    // Nếu là tin nhắn user cuối cùng và có đính kèm ảnh
    if (idx === filteredMessages.length - 1 && m.role === 'user' && image?.base64) {
      const cleanBase64 = image.base64.replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inline_data: {
          mime_type: image.mimeType || 'image/png',
          data: cleanBase64
        }
      });
    }

    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts
    };
  });

  let lastError = null;
  const timeoutMs = image?.base64 ? VISION_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: systemText ? { parts: [{ text: systemText }] } : undefined,
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 4096
          }
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastError = new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 160)}`);
        continue;
      }

      const data = await res.json();
      const parts = data.candidates?.[0]?.content?.parts || [];
      const content = parts
        .filter(p => !p?.thought && typeof p?.text === 'string')
        .map(p => p.text)
        .join('')
        .trim();
      if (content) return content;
      lastError = new Error(`Gemini ${model} trả về nội dung rỗng (${data.candidates?.[0]?.finishReason || 'EMPTY'})`);
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('Gemini không trả về nội dung');
}

/**
 * Gọi AI với cơ chế fallback: Groq → Gemini (hoặc Gemini Vision nếu có ảnh)
 */
async function callAI(messages, image = null) {
  // Nếu người dùng gửi ảnh (Vision), trực tiếp sử dụng Gemini Multimodal
  if (image && image.base64) {
    if (GEMINI_API_KEY) {
      const result = await callGemini(messages, image);
      if (result) return { text: cleanOutput(result), provider: 'gemini-vision' };
    }
    throw new Error('Tính năng phân tích hình ảnh yêu cầu GEMINI_API_KEY.');
  }

  let groqErrorMsg = '';
  let geminiErrorMsg = '';

  // Thử Groq trước (tốc độ nhanh hơn)
  if (GROQ_API_KEY) {
    try {
      const result = await callGroq(messages);
      if (result) return { text: cleanOutput(result), provider: 'groq' };
    } catch (err) {
      groqErrorMsg = err.message;
      console.warn('[AI Service] Groq failed, falling back to Gemini:', groqErrorMsg);
    }
  }

  // Fallback sang Gemini
  if (GEMINI_API_KEY) {
    try {
      const result = await callGemini(messages);
      if (result) return { text: cleanOutput(result), provider: 'gemini' };
    } catch (err) {
      geminiErrorMsg = err.message;
      console.error('[AI Service] Gemini also failed:', geminiErrorMsg);
    }
  }

  if (!GROQ_API_KEY && !GEMINI_API_KEY) {
    throw new Error('Chưa cấu hình khóa API cho Trợ lý AI (GROQ_API_KEY hoặc GEMINI_API_KEY).');
  }
  const detail = [groqErrorMsg, geminiErrorMsg].filter(Boolean).join(' | ');
  throw new Error(`Cả Groq và Gemini đều không phản hồi (${detail || 'Vui lòng kiểm tra khóa API'}).`);
}

/**
 * Đọc trực tiếp dữ liệu sự cố đã phân công / có tương tác từ SQLite + OpenSearch
 * để AI Chatbot trả lời chính xác câu hỏi nghiệp vụ theo từng role.
 */
// P7.1 Tạo ngữ cảnh sự cố thật từ SQLite để chống AI bịa (Grounding)
export async function buildLiveIncidentAiContext(user = null) {
  try {
    const users = db.prepare('SELECT ten_dang_nhap, ten_hien_thi, vai_tro FROM nguoi_dung').all();
    const userMap = new Map(users.map(u => [String(u.ten_dang_nhap).toLowerCase(), u]));

    const isAdmin = String(user?.role || '').toLowerCase() === 'admin';
    const currentU = String(user?.username || '').trim().toLowerCase();

    // Lọc theo viewer ngay trong SQL, trước LIMIT, để sự cố được giao không bị cắt mất
    let visibleRows = [];
    if (isAdmin) {
      visibleRows = db.prepare(`
        SELECT * FROM su_co
        WHERE (nguoi_phu_trach IS NOT NULL AND TRIM(nguoi_phu_trach) != '')
           OR trang_thai IN ('ACKNOWLEDGED', 'RESOLVED')
        ORDER BY ngay_cap_nhat DESC
        LIMIT 25
      `).all();
    } else if (currentU) {
      visibleRows = db.prepare(`
        SELECT * FROM su_co
        WHERE LOWER(nguoi_phu_trach) = LOWER(?)
        ORDER BY ngay_cap_nhat DESC
        LIMIT 25
      `).all(currentU);
    }

    const missingIds = visibleRows.filter(r => !r.tom_tat_log).map(r => r.id);
    let osFallbackMap = new Map();
    if (missingIds.length > 0) {
      try {
        const fetched = await getAnomaliesByIds(missingIds);
        for (const item of fetched) {
          const itemId = String(item.id || item.hash_id || '');
          if (itemId) {
            osFallbackMap.set(itemId, item);
            backfillIncidentSnapshot(itemId, item);
          }
        }
      } catch {
        // Bỏ qua nếu OpenSearch đang offline
      }
    }

    const latestNoteStmt = db.prepare(
      'SELECT tac_gia, noi_dung, thoi_gian_tao FROM ghi_chu_su_co WHERE su_co_id = ? ORDER BY thoi_gian_tao DESC LIMIT 1'
    );

    const statusLabel = { NEW: 'Mới', ACKNOWLEDGED: 'Tiếp nhận', RESOLVED: 'Đã xử lý' };
    const lines = visibleRows.map(r => {
      let snap = null;
      if (r.tom_tat_log) {
        try { snap = JSON.parse(r.tom_tat_log); } catch {}
      }
      if (!snap) snap = osFallbackMap.get(String(r.id)) || null;
      const assigneeU = r.nguoi_phu_trach ? String(r.nguoi_phu_trach) : null;
      const assigneeInfo = assigneeU ? userMap.get(assigneeU.toLowerCase()) : null;
      const assigneeText = assigneeU
        ? `@${assigneeU}${assigneeInfo?.ten_hien_thi ? ` (${assigneeInfo.ten_hien_thi})` : ''}`
        : 'Chưa giao';
      const lastNote = latestNoteStmt.get(r.id);
      const service = snap?.service || snap?.service_name || 'system-incident';
      const level = snap?.level || 'ERROR';
      const msg = String(snap?.message || snap?.content || `Mã sự cố #${r.id}`).slice(0, 140);
      const noteText = lastNote ? ` | Ghi chú gần nhất (${lastNote.tac_gia}): "${lastNote.noi_dung}"` : '';
      return `- ID=${r.id} | Phụ trách: ${assigneeText} | Trạng thái: ${statusLabel[r.trang_thai] || r.trang_thai} | Mức: ${level} | Dịch vụ: [${service}] | Nội dung: "${msg}"${noteText}`;
    });

    const userListText = isAdmin
      ? `Danh sách tài khoản hệ thống: ${users.map(u => `@${u.ten_dang_nhap} (${u.ten_hien_thi} - ${u.vai_tro})`).join(', ')}.`
      : '';

    return [
      '[DANH SÁCH SỰ CỐ ĐÃ PHÂN CÔNG THỰC TẾ TRONG DATABASE]:',
      userListText,
      lines.length > 0
        ? lines.join('\n')
        : (isAdmin ? '- Hiện chưa có sự cố nào được phân công trong hệ thống.' : '- Hiện chưa có sự cố nào được phân công cho bạn.')
    ].filter(Boolean).join('\n');
  } catch {
    return '';
  }
}

/**
 * Chat tự do với AI — nhận mảng messages từ client + context hệ thống + ảnh đính kèm + user xác thực
 * @param {Array} userMessages - [{role: 'user', content: '...'}, ...]
 * @param {string} systemContext - Tóm tắt KPI / anomaly gần nhất (tùy chọn)
 * @param {Object} image - { base64: string, mimeType: string } (tùy chọn)
 * @param {Object} user - { username, role, displayName } (tùy chọn)
 */
export function sanitizeAiPayloadText(text) {
  return sanitizeLogMessage(text || '').text;
}

/**
 * Số liệu thật do máy chủ đọc (không tin số do client gửi lên).
 * OpenSearch không đọc được thì ghi rõ, không đưa số mặc định.
 */
export async function buildServerStatsAiContext(user = null) {
  const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
  const lines = ['[SỐ LIỆU THỰC TẾ TỪ MÁY CHỦ — ưu tiên dùng các số này khi trả lời]:'];

  const [kpiRes, totalRes] = await Promise.allSettled([getKpiStats(), getTotalLogCount()]);
  const kpi = kpiRes.status === 'fulfilled' ? kpiRes.value : null;
  const totalLogs = totalRes.status === 'fulfilled' ? totalRes.value : null;

  lines.push(typeof totalLogs === 'number'
    ? `- Tổng số log đã lưu trong OpenSearch: ${fmt(totalLogs)}`
    : '- Tổng số log đã lưu: không đọc được (OpenSearch không phản hồi)');

  if (kpi && kpi.data_source === 'opensearch') {
    lines.push(`- Log trong 24 giờ qua: ${fmt(kpi.total_logs_24h)}`);
    lines.push(`- Log bất thường (điểm ≥ 0.7) trong 1 giờ qua: ${fmt(kpi.anomaly_count_1h)}`);
    lines.push(`- Log FATAL trong 1 giờ qua: ${fmt(kpi.fatal_count_1h)}`);
    lines.push(`- Số mẫu log Drain: ${fmt(kpi.template_count)}`);
  } else {
    lines.push('- KPI log 24 giờ / bất thường / FATAL: không đọc được (OpenSearch không phản hồi)');
  }

  try {
    const c = getIncidentStatusCounts({ username: user?.username });
    lines.push(`- Sự cố trong hệ thống: tổng ${fmt(c.ALL)} (Mới ${fmt(c.NEW)}, Đã tiếp nhận ${fmt(c.ACKNOWLEDGED)}, Đã xử lý ${fmt(c.RESOLVED)}); đã phân công ${fmt(c.assigned)}`);
    if (user?.username) {
      lines.push(`- Sự cố đang giao cho @${user.username} (chưa xử lý xong): ${fmt(c.assigned_to_me)}`);
    }
  } catch {
    lines.push('- Số sự cố: không đọc được');
  }

  return lines.join('\n');
}

// P7.2 Trò chuyện & hỏi đáp AI Copilot (Groq / Gemini Vision, che secret)
export async function chatWithAI(userMessages, systemContext = '', image = null, user = null) {
  const [serverStats, liveDbContext] = await Promise.all([
    buildServerStatsAiContext(user).catch(() => ''),
    buildLiveIncidentAiContext(user)
  ]);
  const combinedContext = [serverStats, systemContext, liveDbContext].filter(Boolean).join('\n\n');
  const safeContext = combinedContext ? maskSensitiveData(combinedContext) : '';
  const contextNote = safeContext
    ? `\n\nThông tin hệ thống hiện tại:\n${safeContext}`
    : '';

  const safeMessages = (Array.isArray(userMessages) ? userMessages : []).map((m) => ({
    ...m,
    content: typeof m?.content === 'string' ? sanitizeAiPayloadText(m.content) : m?.content
  }));

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT + contextNote },
    ...safeMessages
  ];

  return callAI(messages, image);
}

/**
 * Phân tích nguyên nhân 1 dòng log cụ thể
 * @param {Object} logEntry - {message, level, service, anomaly_score, rule_triggered, timestamp, ...}
 */
// P7.3 Phân tích nguyên nhân gốc rễ 1 dòng log (RCA)
export async function explainLog(logEntry) {
  const score = ((logEntry.anomaly_score ?? logEntry.anomalyScore ?? 0) * 100).toFixed(0);
  const safeService = sanitizeAiPayloadText(logEntry.service || logEntry.service_name || 'Không rõ');
  const safeRule = sanitizeAiPayloadText(logEntry.rule_triggered || 'Không có');
  const safeMessage = sanitizeAiPayloadText(logEntry.message || logEntry.content || 'N/A');

  const prompt = `Hãy phân tích dòng log hệ thống sau và đưa ra đánh giá chuyên sâu:

[Thông tin log]:
- Thời gian: ${logEntry.timestamp || 'N/A'}
- Dịch vụ: ${safeService}
- Mức độ: ${logEntry.level || 'INFO'}
- Anomaly Score: ${score}%
- Rule kích hoạt: ${safeRule}
- Nội dung log: ${safeMessage}

Hãy trả lời theo cấu trúc:
1. Ý nghĩa: Dòng log này nói về vấn đề gì?
2. Nguyên nhân gốc rễ (Root Cause): Các nguyên nhân có thể gây ra lỗi/cảnh báo này
3. Mức độ nghiêm trọng: Đánh giá mức ảnh hưởng (Thấp / Trung bình / Cao / Nghiêm trọng)
4. Cách khắc phục: Các bước xử lý cụ thể, ưu tiên theo thứ tự`;

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: prompt }
  ];

  return callAI(messages);
}

