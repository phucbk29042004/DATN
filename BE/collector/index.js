import express from 'express';
import dotenv from 'dotenv';
import { rawLogsQueue, redisConnection } from '../queue/config.js';
import { normalizeEnvironment, parseLog, sanitizeLogEntry } from '../parser/normalizer.js';
import { luuLogDuPhong } from '../database/sqlite.js';

dotenv.config();

const app = express();
app.use(express.json({ limit: '10mb' }));

const PORT = 4000;

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', service: 'collector' });
});

const VALID_LEVELS = new Set(['INFO', 'WARN', 'WARNING', 'ERROR', 'FATAL', 'CRITICAL', 'DEBUG']);

function validateLogPayload(logData) {
  if (!logData || typeof logData !== 'object' || Array.isArray(logData)) {
    return 'Payload log phải là JSON object hợp lệ';
  }
  const hasService = Boolean((logData.service || logData.service_name || '').toString().trim());
  const hasMessage = Boolean((logData.message || logData.msg || '').toString().trim());
  const hasTimestamp = Boolean((logData.timestamp || '').toString().trim());
  const levelStr = (logData.level || '').toString().trim().toUpperCase();

  if (!hasTimestamp || !hasService || !levelStr || !hasMessage) {
    return 'Thiếu trường bắt buộc: timestamp, service, level, message';
  }
  if (!VALID_LEVELS.has(levelStr)) {
    return `Mức độ log (level) không hợp lệ: ${levelStr}`;
  }
  const rawEnv = logData.environment ?? logData.env;
  if (rawEnv !== undefined && rawEnv !== null && String(rawEnv).trim() !== '' && !normalizeEnvironment(rawEnv, null)) {
    return `Môi trường (environment) không hợp lệ: ${rawEnv}. Chỉ chấp nhận production, staging, development`;
  }
  return null;
}

const QUEUE_TIMEOUT_MS = 2500;

function persistFallbackLogs(items) {
  let savedCount = 0;
  for (const rawItem of items) {
    const parsed = parseLog(rawItem);
    if (!parsed) continue;
    const normalized = sanitizeLogEntry(parsed);
    if (luuLogDuPhong(normalized)) savedCount++;
  }
  return savedCount;
}

async function enqueueWithTimeout(queueObj, fn) {
  if (!queueObj || redisConnection.status === 'end' || redisConnection.status === 'close') {
    throw new Error('Redis queue unavailable');
  }
  let timer;
  try {
    return await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis queue timeout')), QUEUE_TIMEOUT_MS);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Single log ingestion endpoint
app.post('/api/v1/logs', async (req, res) => {
  try {
    const logData = req.body;
    const validationError = validateLogPayload(logData);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const queueObj = app.locals.queueOverride || rawLogsQueue;
    try {
      const job = await enqueueWithTimeout(queueObj, () =>
        queueObj.add('single-log', {
          receivedAt: new Date().toISOString(),
          payload: logData
        })
      );
      return res.status(202).json({
        success: true,
        message: 'Log đã được tiếp nhận vào hàng đợi',
        jobId: job.id
      });
    } catch (queueErr) {
      console.warn('[Collector Redis Fallback]:', queueErr.message);
      const saved = persistFallbackLogs([logData]);
      if (saved > 0) {
        return res.status(202).json({
          success: true,
          fallback: 'sqlite_log_du_phong',
          saved,
          message: 'Redis gián đoạn — đã lưu log dự phòng an toàn vào SQLite'
        });
      }
      throw queueErr;
    }
  } catch (error) {
    console.error('[Collector Error]:', error);
    return res.status(500).json({ error: 'Lỗi máy chủ khi tiếp nhận log' });
  }
});

// Batch log ingestion endpoint (dành cho tải cao / agent gửi theo lô)
app.post('/api/v1/logs/batch', async (req, res) => {
  try {
    const { logs } = req.body;

    if (!Array.isArray(logs) || logs.length === 0) {
      return res.status(400).json({ error: 'Danh sách log (logs) phải là một mảng và không rỗng' });
    }

    for (let i = 0; i < logs.length; i++) {
      const errMsg = validateLogPayload(logs[i]);
      if (errMsg) {
        return res.status(400).json({ error: `Log thứ ${i + 1} không hợp lệ: ${errMsg}` });
      }
    }

    const jobs = logs.map((logItem, index) => ({
      name: `batch-log-${index}`,
      data: {
        receivedAt: new Date().toISOString(),
        payload: logItem
      }
    }));

    const queueObj = app.locals.queueOverride || rawLogsQueue;
    try {
      await enqueueWithTimeout(queueObj, () => queueObj.addBulk(jobs));
      return res.status(202).json({
        success: true,
        message: `Đã tiếp nhận ${logs.length} logs vào hàng đợi BullMQ`
      });
    } catch (queueErr) {
      console.warn('[Collector Batch Redis Fallback]:', queueErr.message);
      const saved = persistFallbackLogs(logs);
      if (saved > 0) {
        return res.status(202).json({
          success: true,
          fallback: 'sqlite_log_du_phong',
          saved,
          message: `Redis gián đoạn — đã lưu dự phòng ${saved}/${logs.length} logs vào SQLite`
        });
      }
      throw queueErr;
    }
  } catch (error) {
    console.error('[Collector Batch Error]:', error);
    return res.status(500).json({ error: 'Lỗi máy chủ khi tiếp nhận lô log' });
  }
});

const isMainModule =
  !process.argv[1] ||
  process.argv[1].toLowerCase().endsWith('collector\\index.js') ||
  process.argv[1].toLowerCase().endsWith('collector/index.js');

if (isMainModule) {
  app.listen(PORT, () => {
    console.log(`[Collector Service] Đang chạy tại http://localhost:${PORT}`);
  });
}

export { app, validateLogPayload };
