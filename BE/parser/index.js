import { Worker } from 'bullmq';
import dotenv from 'dotenv';
import { redisConnection, LOG_QUEUE_NAME, redisPub, REALTIME_LOG_CHANNEL, PARSER_CONFIG } from '../queue/config.js';
import { parseLog, sanitizeLogEntry } from './normalizer.js';
import { createBatchBuffer } from './batchBuffer.js';
import { bulkIndexLogs } from '../storage/opensearch.js';
import { checkLogLineSingle, refreshDynamicKeywords } from '../anomaly-engine/rule-based/detector.js';
import { runAnomalyDetection, computeHybridAnomalyScore } from '../anomaly-engine/index.js';
import { createErrorRateTracker } from '../anomaly-engine/statistical/detector.js';

dotenv.config();

console.log('[Parser Worker] Đang khởi tạo Worker lắng nghe hàng đợi BullMQ...');

// --- Bulk Buffer: gom log lại trước khi ghi OpenSearch ---
const { bulkSize: BULK_SIZE, flushIntervalMs: BULK_FLUSH_MS } = PARSER_CONFIG;

// Lịch sử số lỗi theo phút cho tầng Z-Score (giữ giữa các lô)
const errorRateTracker = createErrorRateTracker();

/**
 * Phân tích bất thường rồi ghi cả lô vào OpenSearch bằng Bulk API.
 * Sau đó broadcast các log đã lưu lên Socket.IO.
 * Trả về các log không lưu được để job tương ứng được BullMQ thử lại.
 */
async function saveBatch(batch) {
  // Đồng bộ từ khóa cảnh báo động và chạy phân tích 3 tầng trước khi ghi OpenSearch & broadcast
  try {
    await refreshDynamicKeywords();
    const result = await runAnomalyDetection(batch, { errorRate: errorRateTracker.record(batch) });
    if (result?.is_anomaly) {
      const mlScore = result.detections?.template_mining?.ml_prediction?.anomaly_score || 0;
      const statScore = result.detections?.statistical?.is_anomaly ? 0.75 : 0;
      const tierFlags = [
        result.detections?.rule_based?.is_anomaly ? 'rule' : null,
        result.detections?.statistical?.is_anomaly ? 'z-score' : null,
        result.detections?.template_mining?.ml_prediction?.is_anomaly ? 'ml' : null
      ].filter(Boolean);

      for (const log of batch) {
        const lineRuleScore = log.is_anomaly
          ? Math.max(log.anomaly_score || 0, 0.85)
          : (log.level === 'FATAL' ? 0.8 : (log.level === 'ERROR' ? 0.65 : 0));
        const isLineSuspect = log.is_anomaly || log.level === 'ERROR' || log.level === 'FATAL' || tierFlags.includes('ml');
        if (isLineSuspect) {
          log.is_anomaly = true;
          log.anomaly_score = Math.max(
            log.anomaly_score || 0,
            computeHybridAnomalyScore({
              ruleScore: lineRuleScore,
              statScore,
              mlScore: tierFlags.includes('ml') ? Math.max(mlScore, 0.75) : mlScore
            })
          );
          log.detection_tiers = tierFlags;
        }
      }
      console.log(`[Anomaly Engine] [ALERT] Batch anomaly detected | Tiers: ${tierFlags.join(',')} | Latency: ${result.detection_latency_ms}ms`);
    }
  } catch (err) {
    console.warn(`[Anomaly Engine] Batch detection error: ${err.message}`);
  }

  const { indexed, errors, fallback, unsaved } = await bulkIndexLogs(batch);
  console.log(`[Parser Worker] Bulk flush: ${indexed} indexed, ${errors} errors, fallback=${fallback}`);

  // Broadcast từng log lên Frontend qua Redis Pub/Sub (Search API Socket.IO lắng nghe)
  for (const log of batch) {
    if (unsaved.includes(log)) continue;
    try {
      redisPub.publish(REALTIME_LOG_CHANNEL, JSON.stringify(log));
    } catch (err) {
      console.warn('[Parser Worker] Lỗi publish realtime log qua Redis:', err.message);
    }
  }

  return unsaved;
}

const logBuffer = createBatchBuffer({ size: BULK_SIZE, flushMs: BULK_FLUSH_MS, saveBatch });

// --- BullMQ Worker ---
export const logParserWorker = new Worker(
  LOG_QUEUE_NAME,
  async (job) => {
    const { receivedAt, payload } = job.data;

    // 1. Chuẩn hóa Log về Standard Schema & làm sạch chống Log Injection / che secret
    const parsedLog = parseLog(payload);

    if (!parsedLog) {
      console.warn(`[Parser Worker] Skip job ${job.id}: Không thể parse payload`, payload);
      return;
    }

    const normalizedLog = sanitizeLogEntry(parsedLog);

    // Gắn receivedAt từ Collector để tính toán độ trễ (latency) thời gian thực của pipeline
    if (receivedAt) {
      normalizedLog.receivedAt = receivedAt;
    }

    // 2. Per-log Rule-based check (sync, nhanh) — quét từ khóa & payload mã độc trước khi lưu OpenSearch
    const ruleCheck = checkLogLineSingle(normalizedLog);
    if (ruleCheck.is_anomaly) {
      normalizedLog.is_anomaly = true;
      normalizedLog.rule_triggered = ruleCheck.keyword || null;
      normalizedLog.anomaly_score = Math.max(normalizedLog.anomaly_score || 0, ruleCheck.score || 0.85);
      if (ruleCheck.security_tag) {
        normalizedLog.security_threat = ruleCheck.security_tag;
      }
    }

    // 3. Đưa vào buffer và chờ lô được lưu xong — job chỉ hoàn thành khi log đã nằm trong OpenSearch/SQLite
    try {
      await logBuffer.add(normalizedLog);
      console.log(`[Parser Worker] Saved job ${job.id} (Hash: ${normalizedLog.hash_id}) | anomaly: ${normalizedLog.is_anomaly || false}`);
    } catch (err) {
      console.error(`[Parser Worker Error] Fail to save job ${job.id}:`, err.message);
      // Ném lỗi để BullMQ kích hoạt cơ chế retry với backoff
      throw err;
    }
  },
  {
    connection: redisConnection,
    concurrency: PARSER_CONFIG.concurrency,
  }
);

logParserWorker.on('completed', (job) => {
  // Job thành công
});

logParserWorker.on('failed', (job, err) => {
  console.error(`[Parser Worker] Job ${job.id} thất bại sau các lần thử lại: ${err.message}`);
});

// Đảm bảo flush buffer khi process tắt (graceful shutdown)
process.on('SIGTERM', async () => {
  console.log('[Parser Worker] SIGTERM nhận được — đang flush buffer...');
  await logBuffer.flush();
  await logParserWorker.close();
  process.exit(0);
});
