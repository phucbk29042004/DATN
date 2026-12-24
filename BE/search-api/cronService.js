// Cron Service — báo cáo 24h tự động, dọn log quá hạn, leo thang SLA, múi giờ Việt Nam
/**
 * Cron Service — Scheduled Daily Digest Reports & OpenSearch Log Retention Cleanup
 * Tự động tạo báo cáo ca trực 24h và dọn dẹp log quá hạn lưu trữ.
 */
import cron from 'node-cron';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { opensearchClient, replayPendingFallbackLogs } from '../storage/opensearch.js';
import { alertConfig, escapeHtml, renderOperationalEmailShell, sendEscalationAlert } from './alertService.js';
import { checkAndEscalateOverdueIncidents } from './incidentService.js';
import db, { ghiLichSuCron } from '../database/sqlite.js';
import { rawLogsQueue, redisConnection } from '../queue/config.js';

dotenv.config();

const INDEX_PATTERN = 'logs-*';
// Lịch cron và giờ hiển thị luôn theo giờ Việt Nam, kể cả khi máy chủ chạy UTC (Render, Docker)
const VN_TZ = 'Asia/Ho_Chi_Minh';

// Đưa log Collector lưu lúc Redis sập quay lại hàng đợi để Parser chạy phát hiện bất thường & cảnh báo
async function requeueCollectorFallbackLog(doc) {
  if (redisConnection.status !== 'ready') throw new Error('Redis chưa sẵn sàng');
  const payload = {
    ...(doc.attributes && typeof doc.attributes === 'object' ? doc.attributes : {}),
    timestamp: doc.timestamp,
    service: doc.service_name || doc.service,
    level: doc.level,
    message: doc.message,
    environment: doc.environment
  };
  let timer;
  try {
    await Promise.race([
      // jobId cố định: hết giờ chờ mà lệnh vẫn tới Redis thì lần đưa lại sau bị BullMQ bỏ qua, không xử lý 2 lần
      rawLogsQueue.add('replay-log', { receivedAt: new Date().toISOString(), payload },
        (doc.hash_id || doc.id) ? { jobId: `replay-${doc.hash_id || doc.id}` } : undefined),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Redis queue timeout')), 2500); })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Số ngày giữ log luôn trong khoảng 1–365: giá trị âm/0 sẽ đẩy mốc cắt về tương lai và xóa sạch log
export function clampRetentionDays(value, fallback = 30) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(365, n));
}

export const cronConfig = {
  dailyDigestEnabled: process.env.DAILY_DIGEST_ENABLED !== 'false',
  dailyDigestCron: process.env.DAILY_DIGEST_CRON || '0 8 * * *',
  retentionDays: clampRetentionDays(process.env.RETENTION_DAYS || '30'),
  autoCleanupEnabled: process.env.AUTO_CLEANUP_ENABLED !== 'false',
  autoCleanupCron: process.env.AUTO_CLEANUP_CRON || '0 0 * * *'
};

/**
 * Nạp các tùy chọn cron Admin đã lưu trong SQLite (ưu tiên hơn giá trị mặc định từ .env)
 */
export function loadCronConfigFromSqlite() {
  try {
    const rows = db.prepare("SELECT khoa, gia_tri FROM cau_hinh_he_thong WHERE khoa IN ('dailyDigestEnabled', 'retentionDays', 'autoCleanupEnabled')").all();
    for (const { khoa, gia_tri } of rows) {
      if (khoa === 'retentionDays') cronConfig.retentionDays = clampRetentionDays(gia_tri, cronConfig.retentionDays);
      else cronConfig[khoa] = gia_tri === 'true';
    }
  } catch (err) {
    console.warn('[Cron Service] Không thể đọc cấu hình cron từ SQLite:', err.message);
  }
}

let digestJob = null;
let cleanupJob = null;
let fallbackReplayInterval = null;
let slaEscalationInterval = null;
let slaEscalationHook = null;

export function setSlaEscalationHook(fn) {
  slaEscalationHook = typeof fn === 'function' ? fn : null;
}

export async function runSlaEscalationCheck({ nowMs = Date.now() } = {}) {
  if (!alertConfig.slaEscalationEnabled) return [];
  const t0 = Date.now();
  const escalated = await checkAndEscalateOverdueIncidents({
    escalateMinutes: alertConfig.slaEscalationMinutes || 15,
    nowMs
  });
  if (escalated.length > 0) {
    // Gộp cả lượt kiểm tra thành 1 cảnh báo để tránh bão thông báo và cạn hạn mức Gmail
    await sendEscalationAlert(escalated).catch(() => {});
    if (slaEscalationHook) {
      try {
        await slaEscalationHook(escalated);
      } catch (err) {
        console.warn('[SLA Escalation Hook Warning]:', err.message);
      }
    }
    ghiLichSuCron('SlaEscalationCheck', 'SUCCESS', Date.now() - t0, { escalatedCount: escalated.length });
  }
  return escalated;
}

/**
 * Thu thập dữ liệu thống kê tổng hợp trong 24 giờ qua
 */
export async function generate24hDigestData() {
  const now = new Date();
  const past24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const body = {
    query: {
      range: {
        timestamp: {
          gte: past24h.toISOString(),
          lte: now.toISOString()
        }
      }
    },
    size: 0,
    track_total_hits: true, // không có thì hits.total bị chặn ở 10.000
    aggs: {
      by_level: { terms: { field: 'level.keyword', size: 10 } },
      by_service: { terms: { field: 'service_name.keyword', size: 5 } },
      anomaly_count: {
        filter: {
          // Cùng ngưỡng 0.7 với KPI và chatbot, để các nơi báo cùng một số
          range: { anomaly_score: { gte: 0.7 } }
        }
      }
    }
  };

  try {
    const resp = await opensearchClient.search({ index: INDEX_PATTERN, body });
    const hits = resp.body.hits;
    const aggs = resp.body.aggregations || {};

    const totalLogs = hits.total.value || 0;
    const anomalyCount = aggs.anomaly_count?.doc_count || 0;

    const levelBuckets = aggs.by_level?.buckets || [];
    const fatalCount = levelBuckets.find(b => b.key === 'FATAL')?.doc_count || 0;
    const errorCount = levelBuckets.find(b => b.key === 'ERROR')?.doc_count || 0;
    const warnCount = levelBuckets.find(b => b.key === 'WARN')?.doc_count || 0;
    const infoCount = levelBuckets.find(b => b.key === 'INFO')?.doc_count || 0;

    const topServices = (aggs.by_service?.buckets || []).map(b => ({
      service: b.key,
      count: b.doc_count
    }));

    return {
      period: '24h',
      from: past24h.toISOString(),
      to: now.toISOString(),
      totalLogs,
      anomalyCount,
      levels: {
        FATAL: fatalCount,
        ERROR: errorCount,
        WARN: warnCount,
        INFO: infoCount
      },
      topServices,
      generatedAt: now.toISOString()
    };
  } catch (err) {
    console.warn('[Cron Digest] Không thể truy vấn thống kê OpenSearch:', err.message);
    return {
      period: '24h',
      from: past24h.toISOString(),
      to: now.toISOString(),
      totalLogs: 0,
      anomalyCount: 0,
      levels: { FATAL: 0, ERROR: 0, WARN: 0, INFO: 0 },
      topServices: [],
      dataUnavailable: true,
      generatedAt: now.toISOString()
    };
  }
}

/**
 * Gửi báo cáo Daily Digest qua Discord Webhook
 * @returns {Promise<{ status: 'sent' | 'failed' | 'disabled', error?: string }>}
 */
async function sendDiscordDigest(data) {
  if (!alertConfig.discordEnabled || !alertConfig.discordWebhookUrl) return { status: 'disabled' };

  const topSvcStr = data.topServices.length > 0
    ? data.topServices.map(s => `• \`${s.service}\`: ${s.count.toLocaleString('vi-VN')} log`).join('\n')
    : 'Chưa ghi nhận';

  const embed = {
    title: '[Báo Cáo Tổng Hợp LogPulse] Tổng Kết Ca Trực 24 Giờ',
    description: `Báo cáo tình trạng hệ thống tự động từ ${new Date(data.from).toLocaleString('vi-VN', { timeZone: VN_TZ })} đến ${new Date(data.to).toLocaleString('vi-VN', { timeZone: VN_TZ })}.${data.dataUnavailable ? '\nLưu ý: không đọc được OpenSearch nên các số liệu bên dưới là 0.' : ''}`,
    color: 6513905, // Màu Indigo #6366f1
    fields: [
      { name: 'Tổng Log Thu Thập', value: `\`${data.totalLogs.toLocaleString('vi-VN')}\``, inline: true },
      { name: 'Sự Kiện Bất Thường', value: `\`${data.anomalyCount.toLocaleString('vi-VN')}\``, inline: true },
      { name: 'Log Lỗi / Nghiêm trọng', value: `\`${(data.levels.ERROR + data.levels.FATAL).toLocaleString('vi-VN')}\``, inline: true },
      { name: 'Top Dịch Vụ Hoạt Động', value: topSvcStr, inline: false },
      {
        name: 'Phân Bố Mức Độ Nghiêm Trọng',
        value: `Thông tin: \`${data.levels.INFO}\` | Chú ý: \`${data.levels.WARN}\` | Lỗi: \`${data.levels.ERROR}\` | Nghiêm trọng: \`${data.levels.FATAL}\``,
        inline: false
      }
    ],
    footer: { text: 'LogPulse Sentinel • Báo cáo tổng hợp hằng ngày tự động' },
    timestamp: new Date().toISOString()
  };

  try {
    const res = await fetch(alertConfig.discordWebhookUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'LogPulse Digest Reporter',
        avatar_url: 'https://cdn-icons-png.flaticon.com/512/9638/9638804.png',
        embeds: [embed]
      })
    });
    if (!res.ok) throw new Error(`Discord trả về HTTP ${res.status}`);
    console.log('[Cron Digest] Đã gửi báo cáo Daily Digest sang Discord thành công.');
    return { status: 'sent' };
  } catch (err) {
    console.error('[Cron Digest Error] Gửi Discord thất bại:', err.message);
    return { status: 'failed', error: err.message };
  }
}

/**
 * Tạo HTML báo cáo Daily Digest 24h tối giản
 */
export function buildDailyDigestEmailHtml(data) {
  const fromStr = new Date(data.from).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const toStr = new Date(data.to).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const criticalCount = (data.levels.ERROR || 0) + (data.levels.FATAL || 0);

  const topServicesRows = data.topServices.length > 0
    ? data.topServices.map((s) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #ececee; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; color: #1d1d1f;">${escapeHtml(s.service)}</td>
        <td align="right" style="padding: 8px 12px; border-bottom: 1px solid #ececee; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; color: #1d1d1f;">${Number(s.count || 0).toLocaleString('vi-VN')}</td>
      </tr>`).join('')
    : `<tr><td colspan="2" style="padding: 10px 12px; font-size: 12.5px; color: #86868b;">Chưa phát sinh dữ liệu trong chu kỳ</td></tr>`;

  const bodyHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border: 1px solid #e0e0e0; border-radius: 5px; border-collapse: separate; border-spacing: 0; margin-bottom: 20px;">
      <tr>
        <td width="33.33%" style="padding: 14px 12px; border-right: 1px solid #ececee; text-align: left;">
          <div style="font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; color: #6e6e73;">Tổng log 24h</div>
          <div style="margin-top: 6px; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; color: #1d1d1f;">${Number(data.totalLogs || 0).toLocaleString('vi-VN')}</div>
        </td>
        <td width="33.33%" style="padding: 14px 12px; border-right: 1px solid #ececee; text-align: left;">
          <div style="font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; color: #6e6e73;">Sự kiện bất thường</div>
          <div style="margin-top: 6px; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; color: ${data.anomalyCount > 0 ? '#b45309' : '#1d1d1f'};">${Number(data.anomalyCount || 0).toLocaleString('vi-VN')}</div>
        </td>
        <td width="33.33%" style="padding: 14px 12px; text-align: left;">
          <div style="font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; color: #6e6e73;">Lỗi / Nghiêm trọng</div>
          <div style="margin-top: 6px; font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; color: ${criticalCount > 0 ? '#b91c1c' : '#1d1d1f'};">${criticalCount.toLocaleString('vi-VN')}</div>
        </td>
      </tr>
    </table>

    <div style="font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; color: #6e6e73; margin-bottom: 8px;">
      Phân bổ theo mức độ log
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border: 1px solid #e0e0e0; border-radius: 5px; border-collapse: collapse; margin-bottom: 20px; font-size: 12.5px;">
      <tr style="background-color: #f5f5f7;">
        <th align="left" style="padding: 7px 12px; font-weight: 600; color: #6e6e73; border-bottom: 1px solid #e0e0e0;">Thông tin</th>
        <th align="left" style="padding: 7px 12px; font-weight: 600; color: #6e6e73; border-bottom: 1px solid #e0e0e0;">Chú ý</th>
        <th align="left" style="padding: 7px 12px; font-weight: 600; color: #6e6e73; border-bottom: 1px solid #e0e0e0;">Lỗi</th>
        <th align="left" style="padding: 7px 12px; font-weight: 600; color: #6e6e73; border-bottom: 1px solid #e0e0e0;">Nghiêm trọng</th>
      </tr>
      <tr>
        <td style="padding: 9px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; color: #1d1d1f;">${Number(data.levels.INFO || 0).toLocaleString('vi-VN')}</td>
        <td style="padding: 9px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; color: #b45309;">${Number(data.levels.WARN || 0).toLocaleString('vi-VN')}</td>
        <td style="padding: 9px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; color: #c2410c;">${Number(data.levels.ERROR || 0).toLocaleString('vi-VN')}</td>
        <td style="padding: 9px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; color: #b91c1c; font-weight: 600;">${Number(data.levels.FATAL || 0).toLocaleString('vi-VN')}</td>
      </tr>
    </table>

    <div style="font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; color: #6e6e73; margin-bottom: 8px;">
      Dịch vụ phát sinh log cao nhất
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border: 1px solid #e0e0e0; border-radius: 5px; border-collapse: collapse;">
      <tr style="background-color: #f5f5f7;">
        <th align="left" style="padding: 7px 12px; font-size: 11.5px; font-weight: 600; color: #6e6e73; border-bottom: 1px solid #e0e0e0;">Dịch vụ</th>
        <th align="right" style="padding: 7px 12px; font-size: 11.5px; font-weight: 600; color: #6e6e73; border-bottom: 1px solid #e0e0e0;">Số bản ghi</th>
      </tr>
      ${topServicesRows}
    </table>
  `;

  return renderOperationalEmailShell({
    badgeText: 'TỔNG HỢP 24H',
    badgeColor: '#0066cc',
    title: 'Báo cáo tổng kết vận hành 24 giờ',
    subtitle: `Kỳ giám sát: ${fromStr} – ${toStr} (UTC+7)${data.dataUnavailable ? '. Lưu ý: không đọc được OpenSearch nên các số liệu bên dưới là 0.' : ''}`,
    bodyHtml,
    footerText: 'Báo cáo tổng kết ca trực tự động từ Hệ thống LogPulse SRE.'
  });
}

/**
 * Gửi báo cáo Daily Digest qua Email (Gmail SMTP)
 */
async function sendEmailDigest(data) {
  if (!alertConfig.emailEnabled || !alertConfig.smtpUser || !alertConfig.smtpPass || !alertConfig.receiverEmail) {
    return { status: 'disabled' };
  }

  const html = buildDailyDigestEmailHtml(data);

  try {
    const transporter = nodemailer.createTransport({
      host: alertConfig.smtpHost,
      port: alertConfig.smtpPort,
      secure: alertConfig.smtpPort === 465,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: {
        user: alertConfig.smtpUser,
        pass: (alertConfig.smtpPass || '').replace(/\s+/g, '')
      }
    });

    await transporter.sendMail({
      from: `"LogPulse Reporter" <${alertConfig.smtpUser}>`,
      to: alertConfig.receiverEmail,
      subject: `[LogPulse Báo Cáo 24h] ${data.totalLogs.toLocaleString('vi-VN')} log, ${data.anomalyCount} bất thường`,
      html
    });

    console.log(`[Cron Digest] Đã gửi báo cáo Daily Digest sang Email: ${alertConfig.receiverEmail}`);
    return { status: 'sent' };
  } catch (err) {
    console.error('[Cron Digest Error] Gửi Email thất bại:', err.message);
    return { status: 'failed', error: err.message };
  }
}

/**
 * Thực hiện gửi báo cáo Daily Digest tổng hợp (gọi cả Discord lẫn Email)
 */
// P10.1 Cron gửi báo cáo tổng hợp ca trực 24h (Daily Digest)
export async function sendDailyDigestReport() {
  const startTime = Date.now();
  console.log('[Cron Digest] Bắt đầu tổng hợp và phát hành báo cáo Daily Digest 24h...');
  try {
    const data = await generate24hDigestData();
    const [discord, email] = await Promise.all([
      sendDiscordDigest(data),
      sendEmailDigest(data)
    ]);
    const channels = { discord, email };
    const statuses = [discord.status, email.status];
    const ok = statuses.includes('sent') && !statuses.includes('failed');
    ghiLichSuCron('DailyDigestReport', ok ? 'SUCCESS' : 'FAILED', Date.now() - startTime, {
      totalLogs: data.totalLogs,
      anomalyCount: data.anomalyCount,
      channels
    });
    return { ...data, channels };
  } catch (err) {
    ghiLichSuCron('DailyDigestReport', 'FAILED', Date.now() - startTime, { error: err.message });
    throw err;
  }
}

/**
 * Xóa các log cũ hơn N ngày trong OpenSearch (Log Retention Cleanup)
 * @param {number} days 
 */
// P10.2 Cron tự động dọn dẹp log quá hạn (Retention Cleanup)
export async function runLogRetentionCleanup(days = cronConfig.retentionDays) {
  const startTime = Date.now();
  const retentionDays = clampRetentionDays(days, 30);
  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();

  console.log(`[Retention Policy] Bắt đầu dọn dẹp log cũ hơn ${retentionDays} ngày (Trước thời điểm: ${cutoffDate})...`);

  try {
    const response = await opensearchClient.deleteByQuery({
      index: INDEX_PATTERN,
      body: {
        query: {
          range: {
            timestamp: {
              lt: cutoffDate
            }
          }
        }
      },
      conflicts: 'proceed'
    });

    const deletedCount = response.body?.deleted ?? 0;
    console.log(`[Retention Policy] Dọn dẹp hoàn tất: Đã xóa ${deletedCount} logs cũ.`);

    const result = {
      success: true,
      deletedCount,
      cutoffDate,
      retentionDays
    };
    ghiLichSuCron('LogRetentionCleanup', 'SUCCESS', Date.now() - startTime, result);
    return result;
  } catch (err) {
    console.error('[Retention Policy Error] Lỗi khi dọn dẹp log cũ:', err.message);
    const result = {
      success: false,
      deletedCount: 0,
      error: err.message,
      cutoffDate,
      retentionDays
    };
    ghiLichSuCron('LogRetentionCleanup', 'FAILED', Date.now() - startTime, result);
    return result;
  }
}

/**
 * Khởi động các Cron Jobs định kỳ
 */
export function initCronJobs() {
  loadCronConfigFromSqlite();

  // 1. Cron gửi Daily Digest (Mặc định 08:00 sáng hàng ngày: "0 8 * * *")
  if (cronConfig.dailyDigestEnabled) {
    digestJob = cron.schedule(cronConfig.dailyDigestCron, () => {
      console.log(`[Cron Trigger] Kích hoạt gửi báo cáo Daily Digest theo lịch (${cronConfig.dailyDigestCron})`);
      sendDailyDigestReport().catch(err => console.error('[Cron Error] Digest error:', err.message));
    }, { timezone: VN_TZ });
    console.log(`[Cron Service] Đã lên lịch Daily Digest: '${cronConfig.dailyDigestCron}' (08:00 sáng hàng ngày).`);
  }

  // 2. Cron tự động dọn dẹp log quá hạn Retention (Mặc định 00:00 nửa đêm hàng ngày: "0 0 * * *")
  if (cronConfig.autoCleanupEnabled) {
    cleanupJob = cron.schedule(cronConfig.autoCleanupCron, () => {
      console.log(`[Cron Trigger] Kích hoạt tự động dọn dẹp log cũ theo lịch (${cronConfig.autoCleanupCron})`);
      runLogRetentionCleanup(cronConfig.retentionDays).catch(err => console.error('[Cron Error] Cleanup error:', err.message));
    }, { timezone: VN_TZ });
    console.log(`[Cron Service] Đã lên lịch Retention Auto-Cleanup: '${cronConfig.autoCleanupCron}' (Log cũ hơn ${cronConfig.retentionDays} ngày).`);
  }

  // 3. Đồng bộ ngược log dự phòng SQLite -> OpenSearch mỗi 60 giây khi OpenSearch phục hồi
  if (!fallbackReplayInterval && process.env.NODE_ENV !== 'test') {
    fallbackReplayInterval = setInterval(async () => {
      const t0 = Date.now();
      const res = await replayPendingFallbackLogs({ limit: 100, requeue: requeueCollectorFallbackLog });
      if (res.replayed > 0) {
        console.log(`[Fallback Replay] Đã đồng bộ lại ${res.replayed} bản ghi log dự phòng lên OpenSearch.`);
        ghiLichSuCron('FallbackLogReplay', 'SUCCESS', Date.now() - t0, res);
      }
    }, 60_000);
  }

  // 4. Kiểm tra cảnh báo leo thang SLA định kỳ mỗi 60 giây
  if (!slaEscalationInterval && process.env.NODE_ENV !== 'test') {
    slaEscalationInterval = setInterval(() => {
      runSlaEscalationCheck().catch(err => console.warn('[SLA Escalation Warning]:', err.message));
    }, 60_000);
  }
}

/**
 * Dừng toàn bộ các Cron Jobs đang chạy
 */
export function stopCronJobs() {
  if (digestJob) {
    try { digestJob.stop(); } catch (e) {}
    digestJob = null;
  }
  if (cleanupJob) {
    try { cleanupJob.stop(); } catch (e) {}
    cleanupJob = null;
  }
  if (fallbackReplayInterval) {
    clearInterval(fallbackReplayInterval);
    fallbackReplayInterval = null;
  }
  if (slaEscalationInterval) {
    clearInterval(slaEscalationInterval);
    slaEscalationInterval = null;
  }
}

/**
 * Tái nạp lại toàn bộ lịch trình Cron Jobs khi cấu hình thay đổi
 */
export function reloadCronJobs() {
  stopCronJobs();
  initCronJobs();
  console.log('[Cron Service] Đã tái nạp cấu hình các Cron Jobs thành công.');
}


