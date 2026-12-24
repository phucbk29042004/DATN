// Alert Service — gửi cảnh báo qua Discord/Email, khử trùng, giãn cảnh báo (backoff), cooldown
/**
 * Multi-Channel Alert Service: Discord Webhook & Email (SMTP)
 * Tích hợp SQLite Database lưu trữ cấu hình cảnh báo và lịch sử bảo trì.
 */
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import db, { ghiNhatKyHeThong } from '../database/sqlite.js';

dotenv.config();

// Cấu hình in-memory đồng bộ từ SQLite
export const alertConfig = {
  anomalyThreshold: 0.5,
  discordEnabled: true,
  discordWebhookUrl: '',
  discordCooldownSeconds: 60,
  emailEnabled: false,
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  smtpUser: '',
  smtpPass: '',
  receiverEmail: '',
  emailCooldownSeconds: 300,
  emailFatalOnly: false,
  correlationWindowMinutes: 30,
  slaEscalationEnabled: true,
  slaEscalationMinutes: 15,
  alertKeywords: ['FATAL', 'Out of Memory', 'Connection refused', 'Database connection failed']
};

/**
 * Tải cấu hình từ SQLite Database vào memory
 */
export function loadConfigFromSqlite() {
  try {
    const rows = db.prepare('SELECT khoa, gia_tri FROM cau_hinh_he_thong').all();
    const rowMap = new Map(rows.map(r => [r.khoa, r.gia_tri]));
    for (const row of rows) {
      if (row.khoa === 'anomalyThreshold') alertConfig.anomalyThreshold = parseFloat(row.gia_tri);
      else if (row.khoa === 'discordEnabled') alertConfig.discordEnabled = row.gia_tri === 'true';
      else if (row.khoa === 'discordWebhookUrl') alertConfig.discordWebhookUrl = row.gia_tri;
      else if (row.khoa === 'discordCooldownSeconds') alertConfig.discordCooldownSeconds = Math.max(10, parseInt(row.gia_tri, 10) || 60);
      else if (row.khoa === 'emailEnabled') alertConfig.emailEnabled = row.gia_tri === 'true';
      else if (row.khoa === 'smtpHost') alertConfig.smtpHost = row.gia_tri;
      else if (row.khoa === 'smtpPort') alertConfig.smtpPort = parseInt(row.gia_tri, 10);
      else if (row.khoa === 'smtpUser') alertConfig.smtpUser = row.gia_tri;
      else if (row.khoa === 'smtpPass') alertConfig.smtpPass = row.gia_tri;
      else if (row.khoa === 'receiverEmail') alertConfig.receiverEmail = row.gia_tri;
      else if (row.khoa === 'emailCooldownSeconds') alertConfig.emailCooldownSeconds = Math.max(30, parseInt(row.gia_tri, 10) || 300);
      else if (row.khoa === 'emailFatalOnly') alertConfig.emailFatalOnly = row.gia_tri === 'true';
      else if (row.khoa === 'correlationWindowMinutes') alertConfig.correlationWindowMinutes = Math.max(1, parseInt(row.gia_tri, 10) || 30);
      else if (row.khoa === 'slaEscalationEnabled') alertConfig.slaEscalationEnabled = row.gia_tri !== 'false';
      else if (row.khoa === 'slaEscalationMinutes') alertConfig.slaEscalationMinutes = Math.max(1, parseInt(row.gia_tri, 10) || 15);
      else if (row.khoa === 'alertKeywords') {
        try {
          alertConfig.alertKeywords = JSON.parse(row.gia_tri);
        } catch {
          alertConfig.alertKeywords = [row.gia_tri];
        }
      }
    }

    // Tự động kế thừa thông tin SMTP / Discord từ .env nếu SQLite đang rỗng (tránh bắt nhập lại khi restart/deploy)
    if (!alertConfig.discordWebhookUrl && process.env.DISCORD_WEBHOOK_URL) {
      alertConfig.discordWebhookUrl = process.env.DISCORD_WEBHOOK_URL;
    }
    const dbHadNoEmailCreds = !rowMap.get('smtpUser') && !rowMap.get('smtpPass');
    if (!alertConfig.smtpHost && process.env.SMTP_HOST) alertConfig.smtpHost = process.env.SMTP_HOST;
    if (!alertConfig.smtpPort && process.env.SMTP_PORT) alertConfig.smtpPort = parseInt(process.env.SMTP_PORT, 10) || 587;
    if (!alertConfig.smtpUser && process.env.SMTP_USERNAME) alertConfig.smtpUser = process.env.SMTP_USERNAME;
    if (!alertConfig.smtpPass && process.env.SMTP_PASSWORD) alertConfig.smtpPass = process.env.SMTP_PASSWORD;
    if (!alertConfig.receiverEmail && process.env.ADMIN_EMAIL) alertConfig.receiverEmail = process.env.ADMIN_EMAIL;
    if (dbHadNoEmailCreds && !alertConfig.emailEnabled && (process.env.EMAIL_ALERT_ENABLED === 'true' || (alertConfig.smtpUser && alertConfig.smtpPass && alertConfig.receiverEmail))) {
      alertConfig.emailEnabled = true;
    }
  } catch (err) {
    console.warn('[Alert Service] Không thể đọc cấu hình từ SQLite:', err.message);
  }
}

/**
 * Lưu cấu hình vào SQLite
 */
export function saveConfigToSqlite(updates = {}) {
  const stmt = db.prepare(`
    INSERT INTO cau_hinh_he_thong (khoa, gia_tri, ngay_cap_nhat)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(khoa) DO UPDATE SET gia_tri = excluded.gia_tri, ngay_cap_nhat = CURRENT_TIMESTAMP
  `);

  const tx = db.transaction(() => {
    for (const [key, val] of Object.entries(updates)) {
      if (val !== undefined && val !== null) {
        const valStr = typeof val === 'object' ? JSON.stringify(val) : String(val);
        stmt.run(key, valStr);
      }
    }
  });

  tx();
  loadConfigFromSqlite();
  resetAlertBackoff();
}

// Khởi chạy nạp cấu hình ban đầu
loadConfigFromSqlite();

// Exponential Backoff + Cooldown tracking để tự động giãn tần suất gửi khi lỗi kéo dài
const QUIET_RESET_MS = 10 * 60 * 1000; // Yên ổn 10 phút -> reset giãn cách về mức cơ bản
const MAX_DISCORD_BACKOFF_MS = 30 * 60 * 1000; // Tối đa 30 phút
const MAX_EMAIL_BACKOFF_MS = 60 * 60 * 1000;   // Tối đa 60 phút
const alertThrottleState = {
  discord: { lastSentAt: 0, backoffLevel: 0 },
  email: { lastSentAt: 0, backoffLevel: 0 },
  // FATAL có nhịp riêng (chỉ cooldown cơ bản, không bị giãn theo dòng ERROR của dịch vụ khác)
  discordFatal: { lastSentAt: 0 },
  emailFatal: { lastSentAt: 0 },
  lastAnomalySeenAt: 0
};

export function resetAlertBackoff() {
  alertThrottleState.discord = { lastSentAt: 0, backoffLevel: 0 };
  alertThrottleState.email = { lastSentAt: 0, backoffLevel: 0 };
  alertThrottleState.discordFatal = { lastSentAt: 0 };
  alertThrottleState.emailFatal = { lastSentAt: 0 };
  alertThrottleState.lastAnomalySeenAt = 0;
  alertDeduplicationMap.clear();
}

export function getEffectiveCooldownMs(channel) {
  const isDiscord = channel === 'discord';
  const baseSec = isDiscord
    ? Math.max(10, Number(alertConfig.discordCooldownSeconds) || 60)
    : Math.max(30, Number(alertConfig.emailCooldownSeconds) || 300);
  const maxMs = isDiscord ? MAX_DISCORD_BACKOFF_MS : MAX_EMAIL_BACKOFF_MS;
  const level = Math.min(4, alertThrottleState[channel]?.backoffLevel || 0);
  return Math.min(maxMs, baseSec * 1000 * Math.pow(2, level));
}

function getBaseCooldownMs(channel) {
  return channel === 'discord'
    ? Math.max(10, Number(alertConfig.discordCooldownSeconds) || 60) * 1000
    : Math.max(30, Number(alertConfig.emailCooldownSeconds) || 300) * 1000;
}

function isFatalEntry(logEntry) {
  return String(logEntry?.level || '').toUpperCase() === 'FATAL';
}

// FATAL vượt cooldown chung (đang bị giãn bởi luồng lỗi khác) nhưng vẫn giữ nhịp cơ bản riêng để không gây bão
function canSendFatalAlert(channel, now = Date.now()) {
  const st = alertThrottleState[`${channel}Fatal`];
  if (!st || !st.lastSentAt) return true;
  return (now - st.lastSentAt) >= getBaseCooldownMs(channel);
}

function canSendChannelAlert(channel, now = Date.now()) {
  const st = alertThrottleState[channel];
  if (!st) return true;
  // "Yên ổn" đo từ lần thấy bất thường gần nhất (kể cả lần bị chặn gửi), không phải lần gửi gần nhất:
  // đang có bão lỗi thì giãn cách giữ nguyên và tăng dần tới mức trần
  const prevSeen = st.lastSeenAt || st.lastSentAt || 0;
  st.lastSeenAt = now;
  if (!st.lastSentAt) return true;
  if (prevSeen && (now - prevSeen) > QUIET_RESET_MS) {
    st.backoffLevel = 0;
  }
  return (now - st.lastSentAt) >= getEffectiveCooldownMs(channel);
}

export function markChannelAlertSent(channel, now = Date.now()) {
  const st = alertThrottleState[channel];
  if (!st) return;
  st.lastSentAt = now;
  st.backoffLevel = Math.min(4, st.backoffLevel + 1);
  alertThrottleState.lastAnomalySeenAt = now;
}

/**
 * Thiết lập chế độ bảo trì hệ thống (Maintenance Mode) lưu vào SQLite
 */
export function setMaintenanceMode({ enabled, minutes = 30, reason = '', createdBy = 'Admin' }) {
  const now = new Date();
  const isEnabled = Boolean(enabled);
  const until = isEnabled && minutes > 0 ? new Date(now.getTime() + minutes * 60 * 1000).toISOString() : null;
  const reasonText = reason || (isEnabled ? 'Bảo trì hệ thống định kỳ' : '');

  // Vô hiệu hóa các phiên bảo trì cũ
  db.prepare('UPDATE lich_bao_tri SET kich_hoat = 0 WHERE kich_hoat = 1').run();

  if (isEnabled) {
    db.prepare(`
      INSERT INTO lich_bao_tri (kich_hoat, ly_do, thoi_gian_bat_dau, thoi_gian_ket_thuc, nguoi_tao)
      VALUES (1, ?, ?, ?, ?)
    `).run(reasonText, now.toISOString(), until, createdBy);
  }

  ghiNhatKyHeThong(createdBy, isEnabled ? 'ENABLE_MAINTENANCE' : 'DISABLE_MAINTENANCE', 'System', {
    reason: reasonText,
    until
  });

  return getMaintenanceMode();
}

/**
 * Lấy trạng thái bảo trì hiện tại từ SQLite
 */
export function getMaintenanceMode() {
  const active = db.prepare(`
    SELECT * FROM lich_bao_tri 
    WHERE kich_hoat = 1 
    ORDER BY id DESC LIMIT 1
  `).get();

  if (!active) {
    return { enabled: false, until: null, reason: '' };
  }

  if (active.thoi_gian_ket_thuc) {
    const expireTime = new Date(active.thoi_gian_ket_thuc).getTime();
    if (Date.now() >= expireTime) {
      db.prepare('UPDATE lich_bao_tri SET kich_hoat = 0 WHERE id = ?').run(active.id);
      return { enabled: false, until: null, reason: '' };
    }
  }

  return {
    enabled: true,
    until: active.thoi_gian_ket_thuc,
    reason: active.ly_do || ''
  };
}

// Deduplication Store: service::normalized_pattern -> { count, lastAlertedAt }
const deduplicationWindowMs = 180000; // 180s gom nhóm các log cùng mẫu
const alertDeduplicationMap = new Map();

export function normalizeDeduplicationPattern(rawMessage) {
  return String(rawMessage || '')
    .replace(/\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?::[0-9]+)?\b/g, '<IP>')
    .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '<UUID>')
    .replace(/0x[0-9a-fA-F]+/g, '<HEX>')
    .replace(/\d+/g, '<NUM>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function checkDeduplication(logEntry, channel = 'global') {
  const now = Date.now();
  const svc = logEntry.service || logEntry.service_name || 'System';
  const pattern = normalizeDeduplicationPattern(logEntry.message || logEntry.content || '');
  const key = `${channel}::${svc}::${pattern}`;

  const existing = alertDeduplicationMap.get(key);
  if (existing && (now - existing.lastAlertedAt < deduplicationWindowMs)) {
    existing.count += 1;
    return { isDuplicate: true, occurrences: existing.count, key };
  }

  alertDeduplicationMap.set(key, { count: 1, lastAlertedAt: now });
  return { isDuplicate: false, occurrences: 1, key };
}

/**
 * Gửi cảnh báo qua Discord Webhook
 */
// P6.1 Gửi cảnh báo qua Discord Webhook (kèm Deduplication 60s)
export async function sendDiscordAlert(logEntry) {
  if (!alertConfig.discordEnabled || !alertConfig.discordWebhookUrl) {
    return;
  }

  const now = Date.now();
  const fatal = isFatalEntry(logEntry);
  if (!canSendChannelAlert('discord', now) && !(fatal && canSendFatalAlert('discord', now))) {
    return;
  }

  const dedup = checkDeduplication(logEntry, 'discord');
  if (dedup.isDuplicate) {
    return;
  }

  const score = ((logEntry.anomaly_score ?? logEntry.anomalyScore ?? 0) * 100).toFixed(0);
  const isFatal = logEntry.level === 'FATAL';
  const color = isFatal ? 14423100 : 16101643;

  const LEVEL_LABELS_VI = {
    INFO: 'Thông tin',
    WARN: 'Chú ý',
    ERROR: 'Lỗi',
    FATAL: 'Nghiêm trọng'
  };
  const levelKey = String(logEntry.level || 'INFO').toUpperCase();
  const levelVi = LEVEL_LABELS_VI[levelKey] || levelKey;
  const serviceName = logEntry.service || logEntry.service_name || 'Hệ thống';

  const embed = {
    title: `[Cảnh báo LogPulse] Sự kiện ${levelVi} tại ${serviceName}`,
    description: `Hệ thống vừa phát hiện sự kiện bất thường cần chú ý.`,
    color: color,
    fields: [
      { name: 'Dịch vụ', value: `\`${serviceName}\``, inline: true },
      { name: 'Mức độ', value: `\`${levelVi}\``, inline: true },
      { name: 'Điểm bất thường', value: `\`${score}%\``, inline: true },
      { name: 'Thời gian', value: new Date(logEntry.timestamp || Date.now()).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }), inline: false },
      { name: 'Nội dung Log', value: `\`\`\`${(logEntry.message || logEntry.content || '').slice(0, 500)}\`\`\``, inline: false }
    ],
    footer: { text: 'Hệ thống Giám sát LogPulse • Vận hành SRE' },
    timestamp: new Date().toISOString()
  };

  try {
    const res = await fetch(alertConfig.discordWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'LogPulse Sentinel',
        avatar_url: 'https://cdn-icons-png.flaticon.com/512/9638/9638804.png',
        embeds: [embed]
      })
    });

    if (res.ok) {
      markChannelAlertSent('discord', now);
      if (fatal) alertThrottleState.discordFatal.lastSentAt = now;
      console.log(`[Discord Alert] Đã gửi cảnh báo thành công (giãn cách kế tiếp: ${Math.round(getEffectiveCooldownMs('discord') / 1000)}s).`);
    }
  } catch (err) {
    console.error('[Discord Alert Error]:', err.message);
  }
}

/**
 * Escape ký tự HTML đặc biệt để chống XSS khi nhúng chuỗi log vào email
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Khung HTML email tối giản chuẩn vận hành SRE (Apple / Datadog Operational style)
 */
export function renderOperationalEmailShell({
  badgeText,
  badgeColor = '#0066cc',
  title,
  subtitle = '',
  bodyHtml,
  ctaUrl = process.env.DASHBOARD_URL || 'https://fedatn-xi.vercel.app',
  ctaLabel = 'Mở Bảng Điều Khiển LogPulse',
  footerText = 'Thông báo vận hành tự động từ Hệ thống LogPulse SRE.'
}) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 28px 16px; background-color: #f5f5f7; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1d1d1f; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e0e0e0; border-radius: 6px; overflow: hidden;">
          <tr>
            <td style="padding: 20px 24px 16px; border-bottom: 1px solid #ececee;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size: 11px; font-weight: 600; letter-spacing: 0.6px; text-transform: uppercase; color: #6e6e73;">
                    LogPulse Vận Hành
                  </td>
                  <td align="right">
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.4px; color: ${badgeColor}; border: 1px solid ${badgeColor}; background-color: #ffffff;">
                      ${escapeHtml(badgeText)}
                    </span>
                  </td>
                </tr>
              </table>
              <h1 style="margin: 10px 0 0; font-size: 18px; font-weight: 600; line-height: 1.35; color: #1d1d1f; letter-spacing: -0.2px;">
                ${escapeHtml(title)}
              </h1>
              ${subtitle ? `<p style="margin: 4px 0 0; font-size: 13px; color: #6e6e73; line-height: 1.45;">${escapeHtml(subtitle)}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 24px 24px;">
              ${bodyHtml}
              ${ctaUrl ? `
              <div style="margin-top: 22px;">
                <a href="${escapeHtml(ctaUrl)}" target="_blank" style="display: inline-block; padding: 9px 16px; background-color: #0066cc; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 500; border-radius: 5px;">
                  ${escapeHtml(ctaLabel)}
                </a>
              </div>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding: 14px 24px; background-color: #fafafa; border-top: 1px solid #ececee; font-size: 11.5px; color: #86868b; line-height: 1.5;">
              ${escapeHtml(footerText)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Tạo HTML cảnh báo sự cố chi tiết
 */
export function buildAlertEmailHtml(logEntry) {
  const LEVEL_LABELS_VI = {
    INFO: 'Thông tin',
    WARN: 'Chú ý',
    ERROR: 'Lỗi',
    FATAL: 'Nghiêm trọng'
  };
  const level = String(logEntry.level || 'INFO').toUpperCase();
  const levelVi = LEVEL_LABELS_VI[level] || level;
  const isFatal = level === 'FATAL';
  const score = ((logEntry.anomaly_score ?? logEntry.anomalyScore ?? 0) * 100).toFixed(0);
  const serviceName = logEntry.service || logEntry.service_name || 'Hệ thống';
  const timeStr = new Date(logEntry.timestamp || Date.now()).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const levelColor = isFatal ? '#b91c1c' : (level === 'ERROR' ? '#c2410c' : '#b45309');
  const rawMessage = (logEntry.message || logEntry.content || '(Không có nội dung)').slice(0, 1200);

  const bodyHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse: collapse; font-size: 13px; margin-bottom: 18px;">
      <tr>
        <td style="padding: 8px 0; color: #6e6e73; width: 34%; border-bottom: 1px solid #ececee;">Dịch vụ phát sinh</td>
        <td style="padding: 8px 0; font-weight: 600; color: #1d1d1f; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; border-bottom: 1px solid #ececee;">${escapeHtml(serviceName)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #6e6e73; border-bottom: 1px solid #ececee;">Mức độ log</td>
        <td style="padding: 8px 0; font-weight: 600; color: ${levelColor}; border-bottom: 1px solid #ececee;">${escapeHtml(levelVi)}</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #6e6e73; border-bottom: 1px solid #ececee;">Điểm bất thường (Drain)</td>
        <td style="padding: 8px 0; font-weight: 600; color: #1d1d1f; font-variant-numeric: tabular-nums; border-bottom: 1px solid #ececee;">${score}%</td>
      </tr>
      <tr>
        <td style="padding: 8px 0; color: #6e6e73; border-bottom: 1px solid #ececee;">Thời gian ghi nhận</td>
        <td style="padding: 8px 0; color: #1d1d1f; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; border-bottom: 1px solid #ececee;">${escapeHtml(timeStr)} (UTC+7)</td>
      </tr>
    </table>
    <div style="font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; color: #6e6e73; margin-bottom: 8px;">
      Chi tiết bản ghi sự cố
    </div>
    <pre style="margin: 0; padding: 12px 14px; background-color: #f5f5f7; border: 1px solid #e0e0e0; border-left: 3px solid ${levelColor}; border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.55; color: #1d1d1f; white-space: pre-wrap; word-break: break-word;">${escapeHtml(rawMessage)}</pre>
  `;

  return renderOperationalEmailShell({
    badgeText: levelVi,
    badgeColor: levelColor,
    title: `Cảnh báo sự cố tại ${serviceName}`,
    subtitle: `Phát hiện bất thường vượt ngưỡng vận hành (${score}%).`,
    bodyHtml,
    footerText: 'Cảnh báo tự động từ Hệ thống LogPulse SRE. Vui lòng kiểm tra trên bảng điều khiển để tiếp nhận và phân công xử lý.'
  });
}

/**
 * Gửi cảnh báo qua Email (SMTP)
 */
// P6.2 Gửi email cảnh báo HTML chống XSS qua Gmail SMTP
export async function sendEmailAlert(logEntry) {
  if (!alertConfig.emailEnabled || !alertConfig.smtpUser || !alertConfig.smtpPass || !alertConfig.receiverEmail) {
    return;
  }

  if (alertConfig.emailFatalOnly && String(logEntry.level || '').toUpperCase() !== 'FATAL') {
    return;
  }

  const now = Date.now();
  const fatal = isFatalEntry(logEntry);
  if (!canSendChannelAlert('email', now) && !(fatal && canSendFatalAlert('email', now))) {
    return;
  }

  const dedup = checkDeduplication(logEntry, 'email');
  if (dedup.isDuplicate) {
    return;
  }

  const score = ((logEntry.anomaly_score ?? logEntry.anomalyScore ?? 0) * 100).toFixed(0);
  const htmlContent = buildAlertEmailHtml(logEntry);

  try {
    const transporter = nodemailer.createTransport({
      host: alertConfig.smtpHost,
      port: alertConfig.smtpPort,
      secure: alertConfig.smtpPort === 465,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: alertConfig.smtpUser,
        pass: (alertConfig.smtpPass || '').replace(/\s+/g, '')
      }
    });

    const LEVEL_LABELS_VI = { INFO: 'Thông tin', WARN: 'Chú ý', ERROR: 'Lỗi', FATAL: 'Nghiêm trọng' };
    const levelKey = String(logEntry.level || 'INFO').toUpperCase();
    const levelVi = LEVEL_LABELS_VI[levelKey] || levelKey;

    await transporter.sendMail({
      from: `"LogPulse Sentinel" <${alertConfig.smtpUser}>`,
      to: alertConfig.receiverEmail,
      subject: `[Cảnh báo LogPulse] ${levelVi} tại ${logEntry.service || 'Hệ thống'} (${score}%)`,
      html: htmlContent
    });

    markChannelAlertSent('email', now);
    if (fatal) alertThrottleState.emailFatal.lastSentAt = now;
    console.log(`[Email Alert] Đã gửi email cảnh báo tới: ${alertConfig.receiverEmail} (giãn cách kế tiếp: ${Math.round(getEffectiveCooldownMs('email') / 1000)}s)`);
  } catch (err) {
    console.error('[Email Alert Error]:', err.message);
  }
}

/**
 * Điều phối phát cảnh báo song song đa kênh
 */
// P6.3 Điều phối cảnh báo đa kênh (Discord, Gmail, FCM)
export function dispatchAlerts(logEntry) {
  const currentMaint = getMaintenanceMode();
  if (currentMaint.enabled) {
    return;
  }

  const score = logEntry.anomaly_score ?? logEntry.anomalyScore ?? 0;
  const level = String(logEntry.level || '').toUpperCase();
  if (level === 'FATAL' || level === 'ERROR' || score >= alertConfig.anomalyThreshold) {
    Promise.allSettled([
      sendDiscordAlert(logEntry),
      sendEmailAlert(logEntry)
    ]).catch(err => console.error('[Dispatch Alerts Warning]:', err.message));
  }
}

const ESCALATION_LIST_LIMIT = 5;

function describeEscalated(rec) {
  const snap = rec.snapshot || {};
  return {
    id: rec.id,
    serviceName: snap.service || 'system-incident',
    envName: snap.environment || 'production',
    msg: snap.message || `Mã sự cố #${rec.id}`,
    ageMin: rec.ageMinutes ?? alertConfig.slaEscalationMinutes,
    assignedTo: rec.assignedTo || null
  };
}

/**
 * Gửi cảnh báo leo thang SLA: cả lượt kiểm tra gộp thành 1 tin Discord và 1 email.
 * @param {Object|Object[]} escalatedRecords - 1 bản ghi hoặc danh sách sự cố vừa leo thang
 */
// P6.4 Gửi cảnh báo leo thang SLA lên P1
export async function sendEscalationAlert(escalatedRecords) {
  const list = (Array.isArray(escalatedRecords) ? escalatedRecords : [escalatedRecords]).filter(Boolean);
  const currentMaint = getMaintenanceMode();
  if (currentMaint.enabled || list.length === 0) return { sent: false, reason: 'maintenance_or_empty' };

  const items = list.map(describeEscalated);
  const isSingle = items.length === 1;
  const first = items[0];
  const shown = items.slice(0, ESCALATION_LIST_LIMIT);
  const moreCount = items.length - shown.length;
  const { serviceName, envName, msg, ageMin } = first;
  const results = { discord: false, email: false };

  if (alertConfig.discordEnabled && alertConfig.discordWebhookUrl) {
    try {
      const embed = isSingle
        ? {
          title: `[SLA ESCALATION - P1] Sự cố quá hạn tiếp nhận tại ${serviceName}`,
          description: `Sự cố chưa được xác nhận sau ${ageMin} phút và đã tự động nâng lên mức ưu tiên **P1**.`,
          color: 14423100,
          fields: [
            { name: 'Mã sự cố', value: `\`${first.id}\``, inline: true },
            { name: 'Môi trường', value: `\`${envName}\``, inline: true },
            { name: 'Phụ trách', value: `\`${first.assignedTo || 'Chưa phân công'}\``, inline: true },
            { name: 'Nội dung Log', value: `\`\`\`${String(msg).slice(0, 500)}\`\`\``, inline: false }
          ],
          footer: { text: 'LogPulse SLA Watcher • Leo thang tự động' },
          timestamp: new Date().toISOString()
        }
        : {
          title: `[SLA ESCALATION - P1] ${items.length} sự cố quá hạn tiếp nhận`,
          description: `${items.length} sự cố chưa được xác nhận đúng hạn và đã tự động nâng lên mức ưu tiên **P1**.`,
          color: 14423100,
          fields: [
            {
              name: 'Sự cố tiêu biểu',
              value: shown
                .map(it => `• \`${String(it.id).slice(0, 24)}\` · ${it.serviceName} (${it.envName}) · quá hạn ${it.ageMin}p`)
                .join('\n')
                .slice(0, 1000),
              inline: false
            },
            ...(moreCount > 0 ? [{ name: 'Còn lại', value: `+${moreCount} sự cố khác`, inline: false }] : [])
          ],
          footer: { text: 'LogPulse SLA Watcher • Leo thang tự động (gộp theo lượt kiểm tra)' },
          timestamp: new Date().toISOString()
        };
      const res = await fetch(alertConfig.discordWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'LogPulse SLA Watcher', embeds: [embed] })
      });
      results.discord = res.ok;
    } catch (err) {
      console.error('[SLA Discord Error]:', err.message);
    }
  }

  if (alertConfig.emailEnabled && alertConfig.smtpUser && alertConfig.smtpPass && alertConfig.receiverEmail) {
    try {
      const transporter = nodemailer.createTransport({
        host: alertConfig.smtpHost,
        port: alertConfig.smtpPort,
        secure: alertConfig.smtpPort === 465,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: alertConfig.smtpUser,
          pass: (alertConfig.smtpPass || '').replace(/\s+/g, '')
        }
      });
      const bodyHtml = isSingle
        ? `<p style="margin:0 0 12px 0;color:#b91c1c;font-weight:700;">Sự cố <strong>#${escapeHtml(first.id)}</strong> (${escapeHtml(envName)}) quá hạn tiếp nhận <strong>${ageMin} phút</strong> và đã leo thang lên <strong>P1</strong>.</p><div style="background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:8px;font-family:monospace;font-size:12px;">${escapeHtml(msg)}</div>`
        : `<p style="margin:0 0 12px 0;color:#b91c1c;font-weight:700;"><strong>${items.length} sự cố</strong> quá hạn tiếp nhận và đã leo thang lên <strong>P1</strong>.</p><ul style="margin:0;padding-left:18px;font-size:12.5px;">${shown.map(it => `<li style="margin-bottom:4px;"><span style="font-family:monospace;">${escapeHtml(String(it.id).slice(0, 24))}</span> · ${escapeHtml(it.serviceName)} (${escapeHtml(it.envName)}) · quá hạn ${it.ageMin} phút</li>`).join('')}</ul>${moreCount > 0 ? `<p style="margin:10px 0 0 0;font-size:12.5px;color:#6e6e73;">+${moreCount} sự cố khác</p>` : ''}`;
      const htmlContent = renderOperationalEmailShell({
        title: isSingle ? `[SLA ESCALATION - P1] ${serviceName}` : `[SLA ESCALATION - P1] ${items.length} sự cố quá hạn`,
        subtitle: isSingle ? `Cảnh báo leo thang tự động • Môi trường ${envName}` : 'Cảnh báo leo thang tự động • Gộp theo lượt kiểm tra',
        accentColor: '#dc2626',
        bodyHtml,
        footerText: 'LogPulse SLA Watcher • Vui lòng tiếp nhận và xử lý ngay trên Dashboard.'
      });
      await transporter.sendMail({
        from: `"LogPulse SLA Watcher" <${alertConfig.smtpUser}>`,
        to: alertConfig.receiverEmail,
        subject: isSingle
          ? `[SLA ESCALATION P1] ${serviceName} (${envName}) quá hạn ${ageMin}p`
          : `[SLA ESCALATION P1] ${items.length} sự cố quá hạn tiếp nhận`,
        html: htmlContent
      });
      results.email = true;
    } catch (err) {
      console.error('[SLA Email Error]:', err.message);
    }
  }

  return results;
}
