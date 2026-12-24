// Search API — cổng 5000, REST API + Socket.IO: tìm kiếm log, sự cố, cảnh báo, chat, AI Copilot
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import {
  searchLogs,
  getLogStats,
  getKpiStats,
  getRecentAnomalies,
  getAnomaliesByIds,
  getDrainTemplates,
  getAnomalyAnalytics,
  getHeatmapCellLogs,
  incrementDynamicTotalLogs,
  recordRuntimeAnomaly
} from './opensearchQueries.js';
import { chatWithAI, explainLog } from './aiService.js';
import { alertConfig, dispatchAlerts, sendDiscordAlert, sendEmailAlert, setMaintenanceMode, getMaintenanceMode, saveConfigToSqlite, loadConfigFromSqlite } from './alertService.js';
import db, { ghiNhatKyHeThong, luuTinNhanNoiBo, layDanhSachTinNhanNoiBo, luuLogDuPhong, upsertPushToken, removePushToken, createDatabaseBackup, listDatabaseBackups, resolveBackupFilePath, restoreDatabaseFromBackup } from '../database/sqlite.js';
import { loginUser, changePassword, listUsers, getUserProfileById, listChatDirectory, createUser, updateUser, updateUserAvatar, deleteUser, authenticateToken, requireAdmin, resolveTokenUser, JWT_SECRET } from './authService.js';
import { getPipelineHealth, recordPipelineLog } from './pipelineMetrics.js';
import { getIncidentState, getTrackedIncidentRecords, backfillIncidentSnapshot, updateIncidentStatus, addIncidentNote, assignIncident, correlateAnomalyToIncident, enrichAnomaliesWithIncidentState, getIncidentStatusCounts, listIncidentRecords } from './incidentService.js';
import {
  createAndEmitNotifications,
  getUsernamesByRole,
  listNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotificationById,
  clearAllNotifications
} from './notificationService.js';
import { cronConfig, sendDailyDigestReport, runLogRetentionCleanup, initCronJobs, reloadCronJobs, setSlaEscalationHook, runSlaEscalationCheck, clampRetentionDays } from './cronService.js';
import { sendChatPushNotification, sendIncidentAssignedPush } from './pushService.js';
import { uploadAvatarToCloudinary } from './cloudinaryService.js';
import { redisSub, REALTIME_LOG_CHANNEL } from '../queue/config.js';
import { normalizeEnvironment } from '../parser/normalizer.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REAL_DATASET_FILE = path.resolve(__dirname, '../datasets/real_logs_dataset.json');

let realLogsPool = [];
function getRealLogsPool() {
  if (realLogsPool.length > 0) return realLogsPool;
  try {
    if (fs.existsSync(REAL_DATASET_FILE)) {
      realLogsPool = JSON.parse(fs.readFileSync(REAL_DATASET_FILE, 'utf-8'));
    }
  } catch (e) {
    realLogsPool = [];
  }
  return realLogsPool;
}

let streamInterval = null;
let currentLogIndex = 0;

function startCloudLogStreamer() {
  const shouldStream =
    process.env.ENABLE_DEMO_STREAMER === 'true' ||
    (process.env.RENDER === 'true' && process.env.ENABLE_DEMO_STREAMER !== 'false');
  if (!shouldStream) return;
  const pool = getRealLogsPool();
  if (streamInterval || pool.length === 0) return;
  console.log('[Realtime Streamer] Bắt đầu phát sóng log HDFS/BGL định kỳ cho client trực tuyến.');
  streamInterval = setInterval(() => {
    if (io.engine.clientsCount === 0) {
      console.log('[Realtime Streamer] Không còn client kết nối, tạm dừng phát sóng để tiết kiệm tài nguyên.');
      clearInterval(streamInterval);
      streamInterval = null;
      return;
    }

    const templateLog = pool[currentLogIndex % pool.length];
    currentLogIndex++;

    const dynamicLog = {
      ...templateLog,
      id: `realtime_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString()
    };

    broadcastNewLog(dynamicLog);
  }, 3500);
}

const app = express();
// Sau ngrok/Render, req.ip phải là IP thật của client (lấy từ X-Forwarded-For) thay vì IP của proxy.
// Chỉ tin proxy nội bộ (loopback/mạng riêng) để client ngoài không giả mạo được header.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal');
const httpServer = http.createServer(app);

// --- CORS cho FE dev server (port 3000), Vercel & Mobile (ngrok tunnel) ---
const envCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://localhost:8081',
  'https://fedatn-xi.vercel.app',
  'https://job-observing-corporal.ngrok-free.dev',
  ...envCorsOrigins
];

const corsOptions = {
  origin: (origin, callback) => {
    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
      origin.endsWith('.vercel.app') ||
      origin.endsWith('.ngrok-free.dev') ||
      origin.endsWith('.ngrok-free.app')
    ) {
      return callback(null, true);
    }
    return callback(new Error(`Origin không được phép bởi CORS: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true
};
app.use(cors(corsOptions));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Lightweight in-memory rate limiter cho Auth & AI endpoints
function createRateLimiter({ windowMs, max, message, keyFn = null }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = (keyFn && keyFn(req)) || req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    // Dọn các bản ghi đã hết hạn để Map không phình mãi
    if (hits.size > 1000) {
      for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k);
    }
    const record = hits.get(key);
    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    record.count += 1;
    if (record.count > max) {
      return res.status(429).json({ error: message });
    }
    return next();
  };
}

const authLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '15', 10),
  message: 'Quá nhiều yêu cầu đăng nhập, vui lòng thử lại sau ít phút.'
});

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: parseInt(process.env.AI_RATE_LIMIT_MAX || '30', 10),
  message: 'Đã vượt giới hạn gọi Trợ lý AI, vui lòng thử lại sau.',
  // Giới hạn AI theo từng tài khoản (chạy sau authenticateToken)
  keyFn: (req) => (req.user?.username ? `user:${String(req.user.username).toLowerCase()}` : null)
});

// --- Socket.IO setup ---
const io = new SocketIOServer(httpServer, {
  cors: corsOptions
});

// Bắt buộc JWT hợp lệ khi kết nối Socket.IO (kênh này phát log, sự cố và tin nhắn nội bộ)
io.use((socket, next) => {
  const authHeader = socket.handshake.headers?.authorization;
  const token = socket.handshake.auth?.token || (authHeader && authHeader.split(' ')[1]);
  try {
    socket.user = resolveTokenUser(jwt.verify(token || '', JWT_SECRET));
    if (!socket.user) throw new Error('Tài khoản không còn tồn tại');
  } catch {
    return next(new Error('Yêu cầu đăng nhập để nhận dữ liệu thời gian thực'));
  }
  next();
});

// Cache in-memory để broadcast log mới qua Socket.IO
const recentLogBuffer = [];
const MAX_BUFFER = 200;

/**
 * Hàm này được gọi bởi Parser Worker (thông qua import) mỗi khi
 * một log mới được ghi vào OpenSearch — broadcast ngay cho tất cả client.
 */
export function broadcastNewLog(logEntry) {
  if (!logEntry) return;
  const normalizedEnv = normalizeEnvironment(logEntry.environment ?? logEntry.env, 'production') || 'production';
  const enrichedEntry = { ...logEntry, environment: normalizedEnv };

  // Chỉ gom thành sự cố khi thực sự bất thường (khớp điều kiện hiển thị ở /anomalies).
  // Log ERROR/FATAL không có điểm bất thường vẫn được dispatchAlerts xử lý riêng.
  const isAnomaly = Boolean(
    enrichedEntry.is_anomaly ||
    (enrichedEntry.anomaly_score ?? enrichedEntry.anomalyScore ?? 0) >= alertConfig.anomalyThreshold
  );
  if (isAnomaly && (enrichedEntry.id || enrichedEntry.hash_id)) {
    try {
      const corr = correlateAnomalyToIncident(enrichedEntry, {
        windowMinutes: alertConfig.correlationWindowMinutes || 30
      });
      if (corr) {
        enrichedEntry.id = corr.incidentId;
        enrichedEntry.occurrence_count = corr.state?.occurrence_count || 1;
        enrichedEntry.related_log_ids = corr.state?.related_log_ids || [];
        enrichedEntry.incident_priority = corr.state?.priority || 'P2';
      }
    } catch {}
  }

  recentLogBuffer.unshift(enrichedEntry);
  if (recentLogBuffer.length > MAX_BUFFER) recentLogBuffer.pop();
  incrementDynamicTotalLogs(1);
  recordRuntimeAnomaly(enrichedEntry);
  io.emit('new_log', enrichedEntry);

  // Ghi nhận số liệu thông lượng và độ trễ pipeline
  recordPipelineLog(enrichedEntry);

  // Kích hoạt cảnh báo đa kênh (Discord + Email) nếu là FATAL hoặc vượt ngưỡng Anomaly.
  // Log mẫu của trình giả lập không được gửi cảnh báo thật.
  if (!enrichedEntry.simulated) dispatchAlerts(enrichedEntry);
}

// Nhận cả lượt sự cố vừa leo thang: cập nhật từng thẻ qua socket, nhưng chỉ tạo 1 thông báo cho mỗi người nhận
setSlaEscalationHook(async (records) => {
  const list = Array.isArray(records) ? records : [records];
  if (list.length === 0) return;
  const recipients = new Set(getUsernamesByRole('admin'));
  for (const rec of list) {
    io.emit('incident_updated', {
      incidentId: rec.id,
      incident: rec.incident,
      actor: 'SLA-Watcher',
      action: 'ESCALATION'
    });
    if (rec.assignedTo) recipients.add(rec.assignedTo);
  }

  if (list.length === 1) {
    const rec = list[0];
    const svcTag = rec.snapshot?.service ? `[${rec.snapshot.service}] ` : '';
    createAndEmitNotifications(io, Array.from(recipients), {
      type: 'INCIDENT_ESCALATED',
      title: `[SLA Escalation P1] Sự cố quá hạn ${rec.ageMinutes} phút`,
      body: `${svcTag}${rec.snapshot?.message || `Mã sự cố #${rec.id}`}`.slice(0, 140),
      targetTab: 'anomalies',
      metadata: { incidentId: rec.id, priority: 'P1', service: rec.snapshot?.service || null }
    });
    return;
  }

  const services = [...new Set(list.map(r => r.snapshot?.service).filter(Boolean))];
  const svcText = services.length > 0
    ? `Dịch vụ: ${services.slice(0, 3).join(', ')}${services.length > 3 ? ` và ${services.length - 3} dịch vụ khác` : ''}.`
    : '';
  createAndEmitNotifications(io, Array.from(recipients), {
    type: 'INCIDENT_ESCALATED',
    title: `[SLA Escalation P1] ${list.length} sự cố quá hạn tiếp nhận`,
    body: `${list.length} sự cố đã tự động nâng lên P1. ${svcText}`.trim().slice(0, 140),
    targetTab: 'anomalies',
    metadata: { priority: 'P1', count: list.length }
  });
});

// Lắng nghe log realtime từ Parser Worker qua Redis Pub/Sub
if (process.env.NODE_ENV !== 'test') {
  redisSub.subscribe(REALTIME_LOG_CHANNEL, (err) => {
    if (err) {
      console.error('[Redis PubSub] Lỗi đăng ký kênh realtime log:', err.message);
    } else {
      console.log(`[Redis PubSub] Đã kết nối kênh '${REALTIME_LOG_CHANNEL}' để nhận log realtime từ Parser Worker`);
    }
  });
}

redisSub.on('message', (channel, message) => {
  if (channel === REALTIME_LOG_CHANNEL) {
    try {
      const log = JSON.parse(message);
      broadcastNewLog(log);
    } catch (err) {
      console.warn('[Redis PubSub] Lỗi parse JSON từ log realtime:', err.message);
    }
  }
});

// Helper giải quyết người nhận tin nhắn ('ALL' hoặc username tồn tại trong SQLite) & phát qua Socket.IO
function resolveChatRecipient(rawRecipient) {
  const clean = (rawRecipient || 'ALL').toString().trim();
  if (!clean || clean.toUpperCase() === 'ALL') return 'ALL';
  const target = db.prepare('SELECT ten_dang_nhap FROM nguoi_dung WHERE LOWER(ten_dang_nhap) = LOWER(?)').get(clean);
  if (!target) {
    throw new Error(`Không tìm thấy người nhận: ${clean}`);
  }
  return target.ten_dang_nhap;
}

function emitSreChatMessage(saved) {
  if (!saved) return;
  const recipient = saved.nguoi_nhan || 'ALL';
  if (recipient === 'ALL') {
    io.emit('sre_chat_message', saved);
  } else {
    const senderRoom = `user:${String(saved.nguoi_gui || '').toLowerCase()}`;
    const targetRoom = `user:${String(recipient).toLowerCase()}`;
    io.to(senderRoom).to(targetRoom).emit('sre_chat_message', saved);
  }
  sendChatPushNotification(saved).catch(() => {});
}

// Tạo mục chuông thông báo cho người nhận tin chat (dùng chung cho REST và socket)
function notifyChatRecipients(saved, sender) {
  if (!saved) return;
  try {
    const senderU = sender?.username || saved.nguoi_gui;
    const senderDisplay = sender?.displayName || saved.ten_hien_thi || senderU;
    const recipient = String(saved.nguoi_nhan || 'ALL');
    const isDm = recipient.toUpperCase() !== 'ALL';
    const recipients = isDm ? [recipient] : getUsernamesByRole(null, senderU);
    const preview = (saved.noi_dung || 'Đã đính kèm thẻ log sự cố').slice(0, 120);
    createAndEmitNotifications(io, recipients, {
      type: 'SRE_CHAT',
      title: isDm ? `Tin nhắn mới từ ${senderDisplay}` : `[Kênh SRE Chung] ${senderDisplay}`,
      body: preview,
      targetTab: 'sre-chat',
      metadata: {
        peer: isDm ? senderU : 'ALL',
        sender: senderU
      }
    });
  } catch (err) {
    console.warn('[SRE Chat] Lỗi tạo thông báo:', err.message);
  }
}

io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client kết nối: ${socket.id}`);

  if (socket.user?.username) {
    socket.join(`user:${String(socket.user.username).toLowerCase()}`);
  }

  // Tự động kích hoạt luồng phát log Realtime cho client trực tuyến
  startCloudLogStreamer();

  // Gửi ngay buffer log gần nhất cho client mới kết nối
  if (recentLogBuffer.length > 0) {
    socket.emit('log_buffer', recentLogBuffer.slice(0, 50));
  }

  // Lắng nghe chat nội bộ SRE (Kênh chung ALL hoặc 1-1 Admin/Viewer) — yêu cầu JWT hợp lệ qua handshake
  socket.on('sre_chat_send', (data) => {
    try {
      if (!socket.user) {
        socket.emit('sre_chat_error', { error: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại để nhắn tin.' });
        return;
      }
      const content = (data?.content || '').toString().trim();
      const logAttachment = data?.logAttachment || null;
      if (!content && !logAttachment) return;

      const recipient = resolveChatRecipient(data?.recipient);
      const saved = luuTinNhanNoiBo({
        nguoiGui: socket.user.username,
        vaiTro: socket.user.role || 'viewer',
        tenHienThi: socket.user.displayName || socket.user.username,
        noiDung: content || 'Đã đính kèm thẻ log sự cố',
        dinhKemLog: logAttachment,
        nguoiNhan: recipient
      });
      if (saved) {
        emitSreChatMessage(saved);
        notifyChatRecipients(saved, socket.user);
      }
    } catch (err) {
      socket.emit('sre_chat_error', { error: err.message });
      console.error('[SRE Chat Socket Error]:', err.message);
    }
  });

  socket.on('disconnect', () => {
    console.log(`[Socket.IO] Client ngắt kết nối: ${socket.id}`);
  });
});

const PORT = process.env.RENDER
  ? (process.env.PORT || 5000)
  : (process.env.SEARCH_API_PORT || 5000);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', service: 'search-api' });
});

// ── AUTHENTICATION ROUTES ────────────────────────────────────────────────────
app.post('/api/v1/auth/login', authLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    const result = await loginUser(username, password, req.ip);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.get('/api/v1/auth/me', authenticateToken, (req, res) => {
  const profile = getUserProfileById(req.user.id);
  return res.status(200).json({ user: profile || req.user });
});

app.patch('/api/v1/auth/avatar', authenticateToken, async (req, res) => {
  try {
    const { imageBase64, avatarUrl } = req.body || {};
    let nextUrl = avatarUrl ? String(avatarUrl).trim() : null;
    if (imageBase64) {
      nextUrl = await uploadAvatarToCloudinary(imageBase64, req.user.username);
    }
    const updatedUser = updateUserAvatar(req.user.id, nextUrl, req.user.username);
    return res.status(200).json({ success: true, avatarUrl: updatedUser?.avatarUrl || nextUrl, user: updatedUser });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/v1/upload/avatar', authenticateToken, async (req, res) => {
  try {
    const { imageBase64, targetUserId, previewOnly = false } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: 'Thiếu dữ liệu hình ảnh' });
    }
    if (targetUserId && targetUserId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Chỉ Quản trị viên mới có quyền cập nhật ảnh tài khoản khác' });
    }
    const prefix = targetUserId || req.user.username;
    const avatarUrl = await uploadAvatarToCloudinary(imageBase64, prefix);

    let updatedUser = null;
    if (!previewOnly && (targetUserId || req.body?.saveToProfile)) {
      updatedUser = updateUserAvatar(targetUserId || req.user.id, avatarUrl, req.user.username);
    }
    return res.status(200).json({ success: true, avatarUrl, user: updatedUser });
  } catch (err) {
    console.warn('[Upload Avatar Error]:', err.message);
    return res.status(400).json({ error: err.message });
  }
});

// Đổi mật khẩu thì ngắt socket đang mở của tài khoản; client còn token hợp lệ sẽ tự kết nối lại
function disconnectUserSockets(username) {
  if (!username) return;
  try {
    io.in(`user:${String(username).toLowerCase()}`).disconnectSockets(true);
  } catch (err) {
    console.warn('[Auth] Không ngắt được socket sau khi đổi mật khẩu:', err.message);
  }
}

app.post('/api/v1/auth/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, oldPassword, newPassword } = req.body;
    const currentPass = currentPassword || oldPassword;
    const { username, ...result } = await changePassword(req.user.id, currentPass, newPassword);
    disconnectUserSockets(username);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// ── USER MANAGEMENT (ADMIN CRUD) ─────────────────────────────────────────────
app.get('/api/v1/users', requireAdmin, (req, res) => {
  try {
    return res.status(200).json({ users: listUsers() });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/v1/users', requireAdmin, (req, res) => {
  try {
    const created = createUser(req.body || {}, req.user.username);
    return res.status(201).json({ success: true, user: created });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.patch('/api/v1/users/:id', requireAdmin, (req, res) => {
  try {
    const before = db.prepare('SELECT vai_tro FROM nguoi_dung WHERE id = ?').get(req.params.id);
    const updated = updateUser(req.params.id, req.body || {}, req.user);
    // Đặt lại mật khẩu hoặc đổi role: ngắt socket để lần bắt tay sau đọc lại quyền (token cũ thì bị từ chối)
    if (req.body?.newPassword || (before && before.vai_tro !== updated.role)) disconnectUserSockets(updated.username);
    return res.status(200).json({ success: true, user: updated });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.delete('/api/v1/users/:id', requireAdmin, (req, res) => {
  try {
    const removed = deleteUser(req.params.id, req.user);
    disconnectUserSockets(removed.username);
    return res.status(200).json(removed);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// ── PIPELINE HEALTH & BULLMQ QUEUE METRICS ────────────────────────────────────
app.get('/api/v1/pipeline/health', authenticateToken, async (req, res) => {
  try {
    const health = await getPipelineHealth();
    return res.status(200).json(health);
  } catch (err) {
    console.error('[Pipeline Health Error]:', err.message);
    return res.status(500).json({ error: 'Không thể lấy thông tin sức khỏe pipeline' });
  }
});

// ── GET /api/v1/logs/search ───────────────────────────────────────────────────
/**
 * Query params: q, level, service, from, to, page, size
 */
app.get('/api/v1/logs/search', authenticateToken, async (req, res) => {
  try {
    const { q, level, service, environment, from, to, page = 1, size = 50 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10));
    const pageSize = Math.min(200, Math.max(1, parseInt(size, 10)));

    const results = await searchLogs({
      query: q,
      level: level ? level.toUpperCase() : undefined,
      service,
      environment,
      from: from || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      to: to || new Date().toISOString(),
      page: pageNum,
      size: pageSize
    });

    return res.status(200).json(results);
  } catch (error) {
    console.warn('[Search API Warning]:', error.message);
    return res.status(200).json({ total: 0, page: 1, size: 50, total_pages: 0, logs: [] });
  }
});

// ── GET /api/v1/logs/stats ────────────────────────────────────────────────────
app.get('/api/v1/logs/stats', authenticateToken, async (req, res) => {
  try {
    const {
      from = new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      to = new Date().toISOString(),
      environment
    } = req.query;

    const stats = await getLogStats({ from, to, environment });
    return res.status(200).json(stats);
  } catch (error) {
    console.error('[Stats API Error]:', error.message);
    return res.status(500).json({ error: 'Lỗi máy chủ khi lấy thống kê' });
  }
});

// ── GET /api/v1/stats/kpi ─────────────────────────────────────────────────────
/**
 * Trả về 4 KPI metrics cho Dashboard Overview:
 *   total_logs_24h, anomaly_count_1h, template_count, fatal_count_1h
 */
app.get('/api/v1/stats/kpi', authenticateToken, async (req, res) => {
  try {
    const { environment } = req.query;
    const kpi = await getKpiStats({ environment });
    return res.status(200).json(kpi);
  } catch (error) {
    console.error('[KPI API Error]:', error.message);
    return res.status(500).json({ error: 'Lỗi khi lấy chỉ số KPI' });
  }
});

// Điền dữ liệu log cho các bản ghi su_co: lấy từ OpenSearch, không có thì dùng snapshot đã lưu
async function hydrateIncidentRecords(records) {
  if (!records.length) return [];
  const fetched = await getAnomaliesByIds(records.map(r => r.id));
  return records.map(rec => {
    const recId = String(rec.id);
    const hit = fetched.find(item => String(item.id || '') === recId || String(item.hash_id || '') === recId);
    if (hit) {
      if (!rec.snapshot) backfillIncidentSnapshot(recId, hit);
      return hit;
    }
    return {
      id: rec.id,
      timestamp: rec.snapshot?.timestamp || rec.updatedAt || new Date().toISOString(),
      service: rec.snapshot?.service || 'system-incident',
      level: rec.snapshot?.level || 'ERROR',
      message: rec.snapshot?.message || `Sự cố #${recId}`,
      anomaly_score: rec.snapshot?.anomaly_score ?? 0.65,
      detection_method: rec.snapshot?.detection_method || null,
      environment: rec.snapshot?.environment
    };
  });
}

function safeStatusCounts(environment, username) {
  try {
    return getIncidentStatusCounts({ environment, username });
  } catch (err) {
    console.warn('[Anomalies API] Lỗi đếm sự cố theo trạng thái:', err.message);
    return null;
  }
}

// ── GET /api/v1/anomalies ─────────────────────────────────────────────────────
/**
 * Query params: from, to, threshold (mặc định 0.5), size (mặc định 50), environment
 * Lọc theo máy chủ (khớp status_counts): status (ALL|NEW|ACKNOWLEDGED|RESOLVED), assigned (any|me), offset
 */
app.get('/api/v1/anomalies', authenticateToken, async (req, res) => {
  try {
    const {
      from = new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      to = new Date().toISOString(),
      threshold = 0.5,
      size = 50,
      environment,
      status,
      assigned,
      offset
    } = req.query;

    if (status !== undefined || assigned !== undefined || offset !== undefined) {
      const page = listIncidentRecords({
        status,
        assigned,
        username: req.user?.username,
        environment,
        limit: size,
        offset
      });
      const hydrated = await hydrateIncidentRecords(page.records);
      const enriched = enrichAnomaliesWithIncidentState(hydrated);
      return res.status(200).json({
        total: page.total,
        has_more: page.has_more,
        offset: Math.max(0, parseInt(offset, 10) || 0),
        anomalies: enriched,
        status_counts: safeStatusCounts(environment, req.user?.username),
        assignee_counts: page.assignee_counts
      });
    }

    const result = await getRecentAnomalies({
      from,
      to,
      threshold: parseFloat(threshold),
      size: parseInt(size, 10),
      environment
    });

    // Giữ lại các sự cố đã tiếp nhận / đã xử lý / đã phân công dù ngoài khung 1h hoặc top 50 mới nhất
    const baseAnomalies = Array.isArray(result.anomalies) ? result.anomalies : [];
    const seenIds = new Set(baseAnomalies.map(a => String(a.id || a.hash_id || a._id || '')).filter(Boolean));
    const trackedRecords = getTrackedIncidentRecords();
    const missingRecords = trackedRecords.filter(r => r.id && !seenIds.has(String(r.id)));
    const extraAnomalies = await hydrateIncidentRecords(missingRecords);

    // Bổ sung thông tin vòng đời sự cố (NEW / ACKNOWLEDGED / RESOLVED, notes, correlation, SLA)
    const rawEnvFilter = environment && String(environment).trim().toUpperCase() !== 'ALL'
      ? normalizeEnvironment(environment, null)
      : null;
    let enriched = enrichAnomaliesWithIncidentState([...baseAnomalies, ...extraAnomalies]);
    if (rawEnvFilter) {
      enriched = enriched.filter(a => (a.environment || 'production') === rawEnvFilter);
    }

    // Ưu tiên sự cố đã phân công / đã tiếp nhận / đã có ghi chú lên đầu danh sách để Làm mới không bị trôi sau top 50
    enriched.sort((a, b) => {
      const aTracked = Boolean(a.assigned_to || (a.incident_status && a.incident_status !== 'NEW') || (a.incident_notes && a.incident_notes.length > 0));
      const bTracked = Boolean(b.assigned_to || (b.incident_status && b.incident_status !== 'NEW') || (b.incident_notes && b.incident_notes.length > 0));
      if (aTracked !== bTracked) return aTracked ? -1 : 1;
      if (aTracked && bTracked) {
        const tDiff = new Date(b.updated_at || b.timestamp || 0) - new Date(a.updated_at || a.timestamp || 0);
        if (tDiff !== 0) return tDiff;
      }
      return 0;
    });

    return res.status(200).json({
      total: Math.max(result.total || 0, enriched.length),
      anomalies: enriched,
      status_counts: safeStatusCounts(environment, req.user?.username)
    });
  } catch (error) {
    console.error('[Anomalies API Error]:', error.message);
    return res.status(500).json({ error: 'Lỗi khi lấy danh sách sự kiện bất thường' });
  }
});

// ── INCIDENT LIFECYCLE MANAGEMENT ENDPOINTS ──────────────────────────────────
/**
 * Cập nhật trạng thái sự cố (NEW -> ACKNOWLEDGED -> RESOLVED)
 * PATCH /api/v1/anomalies/:id/status
 * - Admin: thao tác mọi chuyển trạng thái
 * - Viewer được phân công: được phép chuyển NEW -> ACKNOWLEDGED (Tiếp nhận xử lý)
 */
/**
 * Snapshot sự cố được phép ghi theo người gọi.
 * Admin: dùng snapshot client gửi. Người khác: không được ghi đè snapshot đã có;
 * sự cố chưa có trong SQLite phải là log thật trong OpenSearch, snapshot lấy từ máy chủ.
 */
async function resolveActorSnapshot(id, user, clientSnapshot) {
  if (user?.role === 'admin') return clientSnapshot || null;
  if (db.prepare('SELECT 1 FROM su_co WHERE id = ?').get(id)) return null;
  const [found] = await getAnomaliesByIds([id]);
  if (!found) {
    const err = new Error('Không tìm thấy sự cố hoặc log tương ứng');
    err.statusCode = 404;
    throw err;
  }
  return found;
}

app.patch('/api/v1/anomalies/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note, priority, root_cause, action_taken } = req.body;
    const snapshot = await resolveActorSnapshot(id, req.user, req.body?.snapshot);
    const updated = updateIncidentStatus(id, status, req.user, note, { priority, root_cause, action_taken, snapshot });
    const actorName = req.user.displayName || req.user.username;
    io.emit('incident_updated', {
      incidentId: id,
      incident: updated,
      actor: actorName,
      actorUsername: req.user.username,
      action: 'STATUS'
    });

    const svcTag = snapshot?.service ? `[${snapshot.service}] ` : '';
    if (status === 'ACKNOWLEDGED') {
      const admins = getUsernamesByRole('admin', req.user.username);
      createAndEmitNotifications(io, admins, {
        type: 'INCIDENT_ACK',
        title: `${actorName} đã tiếp nhận sự cố`,
        body: `${svcTag}${snapshot?.message || `Mã sự cố #${id}`}`.slice(0, 140),
        targetTab: 'anomalies',
        metadata: { incidentId: id, service: snapshot?.service || null }
      });
    } else if (status === 'RESOLVED' && updated?.assignedTo && updated.assignedTo.toLowerCase() !== req.user.username.toLowerCase()) {
      createAndEmitNotifications(io, [updated.assignedTo], {
        type: 'INCIDENT_RESOLVED',
        title: `${actorName} đã nghiệm thu sự cố`,
        body: `${svcTag}${snapshot?.message || `Mã sự cố #${id}`}`.slice(0, 140),
        targetTab: 'anomalies',
        metadata: { incidentId: id, service: snapshot?.service || null }
      });
    }

    return res.status(200).json({ success: true, incident: updated });
  } catch (err) {
    const statusCode = err.statusCode || (/Chỉ Quản trị viên/i.test(err.message) ? 403 : 400);
    return res.status(statusCode).json({ error: err.message });
  }
});

/**
 * Thêm ghi chú xử lý sự cố (Incident Notes — Admin & Viewer đã xác thực)
 * POST /api/v1/anomalies/:id/notes
 */
app.post('/api/v1/anomalies/:id/notes', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { note } = req.body;
    // Loại ghi chú do máy chủ kiểm soát: RESOLUTION chỉ dành cho admin
    const allowedTypes = req.user?.role === 'admin' ? ['NOTE', 'INVESTIGATION', 'RESOLUTION'] : ['NOTE', 'INVESTIGATION'];
    const type = allowedTypes.includes(String(req.body?.type || '').toUpperCase()) ? String(req.body.type).toUpperCase() : 'NOTE';
    const snapshot = await resolveActorSnapshot(id, req.user, req.body?.snapshot);
    const newNote = addIncidentNote(id, req.user, note, type, snapshot);
    const updated = getIncidentState(id);
    const actorName = req.user.displayName || req.user.username;
    io.emit('incident_updated', {
      incidentId: id,
      incident: updated,
      note: newNote,
      actor: actorName,
      actorUsername: req.user.username,
      action: 'NOTE'
    });

    const recipients = new Set(getUsernamesByRole('admin', req.user.username));
    if (updated?.assignedTo && updated.assignedTo.toLowerCase() !== String(req.user.username || '').toLowerCase()) {
      recipients.add(updated.assignedTo);
    }
    const svcTag = snapshot?.service ? `[${snapshot.service}] ` : '';
    createAndEmitNotifications(io, Array.from(recipients), {
      type: 'INCIDENT_NOTE',
      title: `${actorName} đã thêm ghi chú sự cố`,
      body: `${svcTag}${String(note || '').trim()}`.slice(0, 140),
      targetTab: 'anomalies',
      metadata: { incidentId: id, service: snapshot?.service || null }
    });

    return res.status(200).json({ success: true, note: newNote, incident: updated });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

/**
 * Giao việc sự cố cho thành viên (Assignee — Chỉ Admin)
 * PATCH /api/v1/anomalies/:id/assignee
 */
app.patch('/api/v1/anomalies/:id/assignee', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const assignee = req.body?.assignee ?? req.body?.assigned_to ?? null;
    const snapshot = req.body?.snapshot || null;
    const updated = assignIncident(id, assignee, req.user, snapshot);
    const actorName = req.user.displayName || req.user.username;
    io.emit('incident_updated', {
      incidentId: id,
      incident: updated,
      actor: actorName,
      actorUsername: req.user.username,
      action: 'ASSIGNEE'
    });
    if (updated?.assignedTo) {
      io.to(`user:${String(updated.assignedTo).toLowerCase()}`).emit('incident_assigned', {
        incidentId: id,
        assignee: updated.assignedTo,
        assignedBy: actorName,
        service: snapshot?.service || null,
        message: snapshot?.message || null
      });
      createAndEmitNotifications(io, [updated.assignedTo], {
        type: 'INCIDENT_ASSIGNED',
        title: `${actorName} đã phân công sự cố cho bạn`,
        body: `${snapshot?.service ? `[${snapshot.service}] ` : ''}${snapshot?.message || `Mã sự cố #${id}`}`.slice(0, 140),
        targetTab: 'anomalies',
        metadata: {
          incidentId: id,
          filterAssignedToMe: true,
          service: snapshot?.service || null
        }
      });
      sendIncidentAssignedPush({ incidentId: id, assignee: updated.assignedTo, actorName }).catch(() => {});
    }
    return res.status(200).json({ success: true, incident: updated });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// ── MAINTENANCE MODE (SILENCE ALERTS) ENDPOINTS ──────────────────────────────
app.get('/api/v1/alerts/maintenance', authenticateToken, (req, res) => {
  return res.status(200).json(getMaintenanceMode());
});

app.post('/api/v1/alerts/maintenance', requireAdmin, (req, res) => {
  const { enabled, minutes, reason } = req.body;
  const createdBy = req.user.displayName || req.user.username;
  const updated = setMaintenanceMode({ enabled, minutes, reason, createdBy });
  return res.status(200).json({ success: true, maintenance: updated });
});

// ── GET /api/v1/templates ─────────────────────────────────────────────────────
/**
 * Lấy danh sách Drain templates đã khai phá từ OpenSearch
 * Query params: size (mặc định 100)
 */
app.get('/api/v1/templates', authenticateToken, async (req, res) => {
  try {
    const { size = 100 } = req.query;
    const result = await getDrainTemplates({ size: parseInt(size, 10) });
    return res.status(200).json(result);
  } catch (error) {
    console.error('[Templates API Error]:', error.message);
    return res.status(500).json({ error: 'Lỗi khi lấy mẫu log Drain' });
  }
});

// ── GET /api/v1/config & POST /api/v1/config ──────────────────────────────────
app.get('/api/v1/config', authenticateToken, (req, res) => {
  const isAdmin = req.user?.role === 'admin';
  res.status(200).json({
    ...alertConfig,
    ...cronConfig,
    smtpPass: alertConfig.smtpPass ? '********' : '',
    discordWebhookUrl: isAdmin ? alertConfig.discordWebhookUrl : (alertConfig.discordWebhookUrl ? '********' : ''),
    smtpUser: isAdmin ? alertConfig.smtpUser : (alertConfig.smtpUser ? '********' : '')
  });
});

app.post('/api/v1/config', requireAdmin, (req, res) => {
  const {
    anomalyThreshold,
    discordEnabled,
    discordWebhookUrl,
    discordCooldownSeconds,
    emailEnabled,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    receiverEmail,
    emailCooldownSeconds,
    emailFatalOnly,
    correlationWindowMinutes,
    slaEscalationEnabled,
    slaEscalationMinutes,
    alertKeywords,
    dailyDigestEnabled,
    retentionDays,
    autoCleanupEnabled
  } = req.body;

  if (anomalyThreshold !== undefined) alertConfig.anomalyThreshold = parseFloat(anomalyThreshold);
  if (discordEnabled !== undefined) alertConfig.discordEnabled = Boolean(discordEnabled);
  if (discordWebhookUrl !== undefined) alertConfig.discordWebhookUrl = String(discordWebhookUrl).trim();
  if (discordCooldownSeconds !== undefined) alertConfig.discordCooldownSeconds = Math.max(10, parseInt(discordCooldownSeconds, 10) || 60);
  if (emailEnabled !== undefined) alertConfig.emailEnabled = Boolean(emailEnabled);
  if (smtpHost !== undefined) alertConfig.smtpHost = String(smtpHost).trim();
  if (smtpPort !== undefined) alertConfig.smtpPort = parseInt(smtpPort, 10);
  if (smtpUser !== undefined) alertConfig.smtpUser = String(smtpUser).trim();
  const nextSmtpPass = smtpPass !== undefined && String(smtpPass).trim() !== '********'
    ? String(smtpPass).trim().replace(/\s+/g, '')
    : undefined;
  if (nextSmtpPass !== undefined) alertConfig.smtpPass = nextSmtpPass;
  if (receiverEmail !== undefined) alertConfig.receiverEmail = String(receiverEmail).trim();
  if (emailCooldownSeconds !== undefined) alertConfig.emailCooldownSeconds = Math.max(30, parseInt(emailCooldownSeconds, 10) || 300);
  if (emailFatalOnly !== undefined) alertConfig.emailFatalOnly = Boolean(emailFatalOnly);
  if (correlationWindowMinutes !== undefined) alertConfig.correlationWindowMinutes = Math.max(1, parseInt(correlationWindowMinutes, 10) || 30);
  if (slaEscalationEnabled !== undefined) alertConfig.slaEscalationEnabled = Boolean(slaEscalationEnabled);
  if (slaEscalationMinutes !== undefined) alertConfig.slaEscalationMinutes = Math.max(1, parseInt(slaEscalationMinutes, 10) || 15);
  if (Array.isArray(alertKeywords)) alertConfig.alertKeywords = alertKeywords;
  
  if (dailyDigestEnabled !== undefined) cronConfig.dailyDigestEnabled = Boolean(dailyDigestEnabled);
  if (retentionDays !== undefined) cronConfig.retentionDays = clampRetentionDays(retentionDays, 30);
  if (autoCleanupEnabled !== undefined) cronConfig.autoCleanupEnabled = Boolean(autoCleanupEnabled);

  // Lưu cấu hình vào SQLite và ghi nhật ký kiểm toán
  saveConfigToSqlite({
    anomalyThreshold,
    discordEnabled,
    discordWebhookUrl,
    discordCooldownSeconds: alertConfig.discordCooldownSeconds,
    emailEnabled,
    smtpHost,
    smtpPort,
    smtpUser,
    ...(nextSmtpPass !== undefined ? { smtpPass: nextSmtpPass } : {}),
    receiverEmail,
    emailCooldownSeconds: alertConfig.emailCooldownSeconds,
    emailFatalOnly: alertConfig.emailFatalOnly,
    correlationWindowMinutes: alertConfig.correlationWindowMinutes,
    slaEscalationEnabled: alertConfig.slaEscalationEnabled,
    slaEscalationMinutes: alertConfig.slaEscalationMinutes,
    alertKeywords,
    ...(dailyDigestEnabled !== undefined ? { dailyDigestEnabled: cronConfig.dailyDigestEnabled } : {}),
    ...(retentionDays !== undefined ? { retentionDays: cronConfig.retentionDays } : {}),
    ...(autoCleanupEnabled !== undefined ? { autoCleanupEnabled: cronConfig.autoCleanupEnabled } : {})
  });

  // Tái nạp lại lịch trình các tác vụ Cron Jobs theo cấu hình mới
  try {
    reloadCronJobs();
  } catch (err) {
    console.warn('[Cron Reload Warning]:', err.message);
  }

  ghiNhatKyHeThong(
    req.user.displayName || req.user.username,
    'UPDATE_CONFIG',
    'SystemConfig',
    { updatedKeys: Object.keys(req.body) },
    req.ip
  );

  console.log('[Alert Config Updated]:', {
    ...alertConfig,
    ...cronConfig,
    smtpPass: alertConfig.smtpPass ? '********' : '' // Ẩn mật khẩu khi log
  });
  res.status(200).json({
    status: 'OK',
    config: {
      ...alertConfig,
      ...cronConfig,
      smtpPass: alertConfig.smtpPass ? '********' : ''
    }
  });
});

function normalizeSqliteTimestamp(ts) {
  if (!ts) return null;
  const s = String(ts).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    return `${s.replace(' ', 'T')}Z`;
  }
  return s;
}

const AUDIT_ACTION_TEXT_VI = {
  LOGIN_SUCCESS: 'Đăng nhập thành công',
  LOGIN: 'Đăng nhập thành công',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  CHANGE_PASSWORD: 'Đổi mật khẩu',
  USER_CREATE: 'Tạo tài khoản',
  USER_UPDATE: 'Cập nhật tài khoản',
  USER_DELETE: 'Xóa tài khoản',
  USER_AVATAR_UPDATE: 'Cập nhật ảnh đại diện',
  UPDATE_AVATAR: 'Cập nhật ảnh đại diện',
  UPDATE_CONFIG: 'Cập nhật cấu hình',
  ENABLE_MAINTENANCE: 'Bật tạm ngừng cảnh báo',
  DISABLE_MAINTENANCE: 'Tắt tạm ngừng cảnh báo',
  UPDATE_INCIDENT_STATUS: 'Cập nhật trạng thái sự cố',
  ADD_INCIDENT_NOTE: 'Thêm ghi chú sự cố',
  ASSIGN_INCIDENT: 'Phân công xử lý sự cố',
  SLA_ESCALATION: 'Leo thang SLA sự cố lên P1',
  DB_BACKUP: 'Sao lưu CSDL SQLite',
  DB_RESTORE: 'Phục hồi CSDL SQLite',
  RUN_RETENTION_CLEANUP: 'Chạy dọn dẹp log cũ',
  TRIGGER_DAILY_DIGEST: 'Gửi báo cáo tổng hợp hằng ngày',
  BULK_CLOSE_NOISE_INCIDENTS: 'Đóng hàng loạt sự cố tạo nhầm'
};

function formatAuditActionText(action) {
  const raw = String(action || '').trim();
  if (!raw) return '—';
  const key = raw.toUpperCase();
  return AUDIT_ACTION_TEXT_VI[key] || raw;
}

// ── ENTERPRISE AUDIT & CRON HISTORY ENDPOINTS ───────────────────────────────
app.get('/api/v1/audit/logs', requireAdmin, (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '100', 10), 500);
    const logs = db.prepare('SELECT * FROM nhat_ky_he_thong ORDER BY id DESC LIMIT ?')
      .all(limit)
      .map(l => ({
        ...l,
        hanh_dong: formatAuditActionText(l.hanh_dong),
        thoi_gian: normalizeSqliteTimestamp(l.thoi_gian)
      }));
    return res.status(200).json({ total: logs.length, logs });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/v1/cron/history', requireAdmin, (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
    const history = db.prepare('SELECT * FROM lich_su_cron ORDER BY id DESC LIMIT ?')
      .all(limit)
      .map(h => ({ ...h, thoi_gian_chay: normalizeSqliteTimestamp(h.thoi_gian_chay) }));
    return res.status(200).json({ total: history.length, history });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ── SCHEDULED REPORTS & RETENTION TRIGGER ENDPOINTS ──────────────────────────
/**
 * Nút bấm gửi ngay báo cáo Daily Digest 24h (Manual trigger phục vụ demo)
 */
app.post('/api/v1/reports/digest/trigger', requireAdmin, async (req, res) => {
  try {
    const data = await sendDailyDigestReport();
    const { discord, email } = data.channels;
    const labels = { sent: 'đã gửi', failed: 'gửi lỗi', disabled: 'chưa bật hoặc thiếu cấu hình' };
    const summary = [
      `Discord: ${labels[discord.status]}`,
      `Email: ${labels[email.status]}`,
      ...(data.dataUnavailable ? ['không đọc được OpenSearch nên số liệu trong báo cáo là 0'] : [])
    ].join('; ');
    if (discord.status !== 'sent' && email.status !== 'sent') {
      return res.status(502).json({ error: `Chưa gửi được báo cáo 24h. ${summary}.`, data });
    }
    return res.status(200).json({ success: true, message: `Báo cáo 24h — ${summary}.`, data });
  } catch (err) {
    console.error('[Trigger Digest Error]:', err.message);
    return res.status(500).json({ error: err.message || 'Không thể gửi báo cáo định kỳ' });
  }
});

/**
 * Nút bấm dọn dẹp log cũ ngay lập tức (Retention Cleanup)
 */
app.post('/api/v1/storage/retention/cleanup', requireAdmin, async (req, res) => {
  const { days } = req.body;
  const targetDays = days !== undefined && days !== null && days !== '' ? clampRetentionDays(days, cronConfig.retentionDays) : cronConfig.retentionDays;
  const result = await runLogRetentionCleanup(targetDays);
  return res.status(200).json(result);
});

// ── SLA ESCALATION & SQLITE BACKUP/RESTORE ENDPOINTS (ADMIN ONLY) ────────────
app.post('/api/v1/incidents/escalate/check', requireAdmin, async (req, res) => {
  try {
    const escalated = await runSlaEscalationCheck();
    return res.status(200).json({ success: true, escalatedCount: escalated.length, escalated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/v1/admin/backups', requireAdmin, (req, res) => {
  try {
    const backups = listDatabaseBackups();
    return res.status(200).json({ total: backups.length, backups });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/v1/admin/backups', requireAdmin, async (req, res) => {
  try {
    const actor = req.user.displayName || req.user.username;
    const backup = await createDatabaseBackup('sre_manual', actor);
    return res.status(201).json({ success: true, backup });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/v1/admin/backups/:filename/download', requireAdmin, (req, res) => {
  try {
    const { safeName, fullPath } = resolveBackupFilePath(req.params.filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: `Không tìm thấy bản sao lưu: ${safeName}` });
    }
    return res.download(fullPath, safeName);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.post('/api/v1/admin/backups/:filename/restore', requireAdmin, async (req, res) => {
  try {
    const actor = req.user.displayName || req.user.username;
    const result = await restoreDatabaseFromBackup(req.params.filename, actor);
    loadConfigFromSqlite();
    reloadCronJobs();
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// ── POST /api/v1/ai/chat ─────────────────────────────────────────────────────
/**
 * AI Chatbot — Hỏi đáp tự do về giám sát hệ thống (Hỗ trợ Multimodal Vision)
 * Body: { messages: [{role, content}], systemContext?: string, image?: { base64, mimeType } }
 */
app.post('/api/v1/ai/chat', authenticateToken, aiLimiter, async (req, res) => {
  try {
    let { messages, query, systemContext, image } = req.body;
    if (!messages && query) {
      messages = [{ role: 'user', content: query }];
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Thiếu nội dung tin nhắn' });
    }
    const result = await chatWithAI(messages, systemContext || '', image || null, req.user || null);
    return res.status(200).json({ reply: result.text, answer: result.text, provider: result.provider });
  } catch (err) {
    console.error('[AI Chat Error]:', err.message);
    return res.status(500).json({ error: err.message || 'Trợ lý AI không phản hồi' });
  }
});

// Alias cho các client có thể còn gọi /api/v1/ai/query
app.post('/api/v1/ai/query', authenticateToken, aiLimiter, (req, res) => {
  let { messages, query, systemContext, image } = req.body;
  if (!messages && query) {
    messages = [{ role: 'user', content: query }];
  }
  return chatWithAI(messages || [], systemContext || '', image || null, req.user || null)
    .then(result => res.status(200).json({ reply: result.text, answer: result.text, provider: result.provider }))
    .catch(err => res.status(500).json({ error: err.message || 'Trợ lý AI không phản hồi' }));
});

// ── SRE INTERNAL CHAT (ADMIN <-> VIEWER MESSENGER) ───────────────────────────
/**
 * Lấy danh sách thành viên hệ thống để chat 1-1 / giao việc
 */
app.get('/api/v1/chat/users', authenticateToken, (req, res) => {
  try {
    return res.status(200).json({ users: listChatDirectory() });
  } catch (err) {
    return res.status(500).json({ error: 'Không thể lấy danh sách thành viên' });
  }
});

/**
 * Lấy lịch sử tin nhắn nội bộ SRE (Kênh chung ?peer=ALL hoặc chat 1-1 ?peer=<username>)
 */
app.get('/api/v1/chat/messages', authenticateToken, (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || 50, 10), 100);
    const peer = (req.query.peer || 'ALL').toString().trim();
    const isChannelAll = !peer || peer.toUpperCase() === 'ALL';
    // CURRENT_TIMESTAMP của SQLite là giờ UTC không có 'Z': chuẩn hóa ISO để client không hiểu nhầm là giờ địa phương (lệch 7h)
    const msgs = layDanhSachTinNhanNoiBo(limit, req.user.username, isChannelAll ? 'ALL' : peer)
      .map(m => ({ ...m, thoi_gian: normalizeSqliteTimestamp(m.thoi_gian) }));
    return res.status(200).json(msgs);
  } catch (err) {
    return res.status(500).json({ error: 'Không thể lấy danh sách tin nhắn' });
  }
});

/**
 * Gửi tin nhắn nội bộ SRE (hỗ trợ kênh chung 'ALL' hoặc 1-1 tới `recipient` & đính kèm log)
 */
app.post('/api/v1/chat/messages', authenticateToken, (req, res) => {
  try {
    const { content, logAttachment, recipient } = req.body;
    if (!content && !logAttachment) {
      return res.status(400).json({ error: 'Nội dung tin nhắn hoặc đính kèm không được để trống' });
    }

    const cleanRecipient = resolveChatRecipient(recipient);
    const saved = luuTinNhanNoiBo({
      nguoiGui: req.user.username,
      vaiTro: req.user.role || 'viewer',
      tenHienThi: req.user.displayName || req.user.username,
      noiDung: content || '',
      dinhKemLog: logAttachment || null,
      nguoiNhan: cleanRecipient
    });

    if (saved) {
      emitSreChatMessage(saved);
      notifyChatRecipients(saved, req.user);
      return res.status(200).json(saved);
    }
    return res.status(500).json({ error: 'Không thể lưu tin nhắn vào cơ sở dữ liệu' });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// ── NOTIFICATION CENTER ENDPOINTS ────────────────────────────────────────────
app.get('/api/v1/notifications', authenticateToken, (req, res) => {
  try {
    const result = listNotificationsForUser(req.user.username, req.query.limit || 50);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/v1/notifications/read-all', authenticateToken, (req, res) => {
  try {
    const updatedCount = markAllNotificationsRead(req.user.username);
    return res.status(200).json({ success: true, updatedCount });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/v1/notifications/:id/read', authenticateToken, (req, res) => {
  try {
    const ok = markNotificationRead(req.params.id, req.user.username);
    return res.status(200).json({ success: true, updated: ok });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/v1/notifications/:id', authenticateToken, (req, res) => {
  try {
    const ok = deleteNotificationById(req.params.id, req.user.username);
    return res.status(200).json({ success: true, deleted: ok });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/v1/notifications', authenticateToken, (req, res) => {
  try {
    const deletedCount = clearAllNotifications(req.user.username);
    return res.status(200).json({ success: true, deletedCount });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/v1/ai/explain-log ──────────────────────────────────────────────
/**
 * AI phân tích nguyên nhân 1 dòng log cụ thể
 * Body: { log: {message, level, service, anomaly_score, ...} }
 */
app.post('/api/v1/ai/explain-log', authenticateToken, aiLimiter, async (req, res) => {
  try {
    const { log } = req.body;
    if (!log || !log.message) {
      return res.status(400).json({ error: 'Thiếu thông tin log cần phân tích' });
    }
    const result = await explainLog(log);
    return res.status(200).json({ explanation: result.text, provider: result.provider });
  } catch (err) {
    console.error('[AI Explain Error]:', err.message);
    return res.status(500).json({ error: err.message || 'AI không thể phân tích log' });
  }
});

// ── GET /api/v1/anomalies/analytics ───────────────────────────────────────────
/**
 * Dữ liệu phân tích bất thường đa chiều cho Dashboard Analytics
 * Query params: from, to, service, level
 */
app.get('/api/v1/anomalies/analytics', authenticateToken, async (req, res) => {
  try {
    const {
      from = new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      to = new Date().toISOString(),
      service,
      level
    } = req.query;

    const analytics = await getAnomalyAnalytics({ from, to, service, level });
    return res.status(200).json(analytics);
  } catch (error) {
    console.error('[Anomaly Analytics Error]:', error.message);
    return res.status(500).json({ error: 'Lỗi khi lấy dữ liệu phân tích bất thường' });
  }
});

// ── GET /api/v1/anomalies/heatmap/logs ────────────────────────────────────────
app.get('/api/v1/anomalies/heatmap/logs', authenticateToken, async (req, res) => {
  try {
    const {
      from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      to = new Date().toISOString(),
      date,
      hour,
      service,
      level,
      size = 100
    } = req.query;

    if (!date || hour === undefined) {
      return res.status(400).json({ error: 'Thiếu tham số ngày hoặc giờ của ô bản đồ nhiệt' });
    }

    const result = await getHeatmapCellLogs({
      from,
      to,
      date,
      hour: parseInt(hour, 10),
      service,
      level,
      size: Math.min(parseInt(size, 10) || 100, 200)
    });
    return res.status(200).json(result);
  } catch (error) {
    console.error('[Heatmap Cell Logs Error]:', error.message);
    return res.status(500).json({ error: 'Lỗi khi tải chi tiết lỗi của khung giờ bản đồ nhiệt' });
  }
});

// ── POST /api/v1/simulator/generate ──────────────────────────────────────────
/**
 * Tự động phát sinh batch log mẫu đẩy tới Collector Ingestion API (port 4000)
 * Giúp người dùng kiểm thử trực tiếp trên Web mà không cần mở terminal
 */
app.post('/api/v1/simulator/generate', requireAdmin, async (req, res) => {
  try {
    const count = Math.min(Math.max(parseInt(req.body.count || 25, 10), 5), 100);
    const services = ['auth-service', 'payment-api', 'order-worker', 'inventory-db', 'search-api', 'gateway'];
    const levels = ['INFO', 'INFO', 'WARN', 'ERROR', 'FATAL'];
    const messages = {
      INFO: [
        'User session created token_id=tk_' + Math.floor(Math.random() * 900000 + 100000),
        'Order #ORD-' + Math.floor(Math.random() * 90000 + 10000) + ' successfully processed for customer_id=' + Math.floor(Math.random() * 9000 + 1000),
        'Cache cleared for key user_profile_' + Math.floor(Math.random() * 9000 + 1000),
        'Payment gateway webhook received HTTP 200 OK',
        'Health check probe passed on port 8080 latency=12ms'
      ],
      WARN: [
        'High CPU utilization detected on node-worker-0' + Math.floor(Math.random() * 5 + 1) + ' (88.4%)',
        'Slow query execution detected: SELECT * FROM orders took ' + Math.floor(Math.random() * 2000 + 500) + 'ms',
        'Disk usage exceeded 82% threshold on /data partition',
        'Connection pool reaching 85% capacity threshold'
      ],
      ERROR: [
        'Failed password verification for user admin from IP 192.168.1.' + Math.floor(Math.random() * 250 + 2),
        'Out of memory exception during ElasticSearch query execution window',
        'HTTP 500 Internal Server Error returned by downstream service',
        'Redis connection timeout on key lock:order_9981'
      ],
      FATAL: [
        'Database connection failed: Timeout connecting to PostgreSQL master at 10.0.4.12:5432',
        'Fatal System Crash: Segmentation fault in core process memory pool'
      ]
    };

    const logs = [];
    const now = new Date();
    for (let i = 0; i < count; i++) {
      const level = levels[Math.floor(Math.random() * levels.length)];
      const service = services[Math.floor(Math.random() * services.length)];
      const msgList = messages[level];
      const message = msgList[Math.floor(Math.random() * msgList.length)];
      const logTime = new Date(now.getTime() - Math.floor(Math.random() * 30000)).toISOString();
      logs.push({ timestamp: logTime, service, level, message, environment: 'production' });
    }

    let collectorSuccess = false;
    let collectorData = null;
    try {
      const collectorRes = await fetch('http://localhost:4000/api/v1/logs/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logs })
      });
      if (collectorRes.ok) {
        collectorData = await collectorRes.json();
        collectorSuccess = true;
      }
    } catch (fetchErr) {
      console.warn('[Simulator Info] Collector port 4000 offline, tự động ingestion trực tiếp:', fetchErr.message);
    }

    if (!collectorSuccess) {
      // Direct ingestion fallback: lưu bền vững vào SQLite log_du_phong + phát Socket.IO & tính toán anomaly
      for (const log of logs) {
        // Giống pipeline thật: WARN không phải bất thường; đánh dấu simulated để không gửi Discord/email
        const isAnomaly = log.level === 'FATAL' || log.level === 'ERROR';
        const enrichedLog = {
          id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ...log,
          drain_template: log.message.replace(/\b\d+\b/g, '<*>').replace(/\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}\b/g, '<IP>'),
          anomaly_score: log.level === 'FATAL' ? 0.95 : log.level === 'ERROR' ? 0.85 : log.level === 'WARN' ? 0.3 : 0.05,
          is_anomaly: isAnomaly,
          simulated: true
        };
        luuLogDuPhong(enrichedLog);
        broadcastNewLog(enrichedLog);
      }
      return res.status(200).json({
        success: true,
        count: logs.length,
        mode: 'sqlite_fallback_ingestion',
        message: 'Collector ngoại tuyến — Đã lưu log dự phòng vào SQLite và phát sóng trực tiếp.'
      });
    }

    return res.status(200).json({ success: true, count: logs.length, collector: collectorData });
  } catch (err) {
    console.error('[Simulator Error]:', err.message);
    return res.status(500).json({ error: err.message || 'Không thể phát sinh log mẫu' });
  }
});

// ── MOBILE PUSH TOKEN REGISTRATION (CHỐNG CHỒNG THÔNG BÁO GIỮA CÁC TÀI KHOẢN) ──
app.post('/api/v1/push/register', authenticateToken, (req, res) => {
  try {
    const { token, platform = 'android' } = req.body || {};
    if (!token || !String(token).trim()) {
      return res.status(400).json({ error: 'Thiếu mã thông báo đẩy thiết bị' });
    }
    upsertPushToken({
      token: String(token).trim(),
      username: req.user.username,
      platform
    });
    return res.status(200).json({ success: true, username: req.user.username });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Không bắt buộc JWT: khi phiên đã hết hạn, chính mã thiết bị là bằng chứng để gỡ liên kết
app.post('/api/v1/push/unregister', (req, res) => {
  try {
    const { token } = req.body || {};
    if (token) removePushToken(token);
    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Catch-all JSON 404 cho các route /api/* chưa tồn tại (tránh trả HTML <!DOCTYPE>) ──
app.use('/api', (req, res) => {
  return res.status(404).json({
    error: `Đường dẫn API không tồn tại: ${req.method} ${req.originalUrl}`
  });
});

// ── Start server (Chỉ listen khi chạy trực tiếp file này) ─────────────────────
const currentFile = fileURLToPath(import.meta.url);
const isMainModule = !process.argv[1] || path.resolve(process.argv[1]).toLowerCase() === path.resolve(currentFile).toLowerCase();

if (isMainModule) {
  httpServer.listen(PORT, () => {
    console.log(`[Search API Service] HTTP + Socket.IO đang chạy tại http://localhost:${PORT}`);
    // Khởi động các Cron Jobs (Daily Digest & Retention Auto-Cleanup)
    initCronJobs();
  });
}

export { app, httpServer, io };

