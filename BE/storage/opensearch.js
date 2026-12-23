// OpenSearch Client — kết nối :9200, ghi bulk log, replay dự phòng từ SQLite khi OpenSearch sập
import { Client } from '@opensearch-project/opensearch';
import dotenv from 'dotenv';
import { luuLogDuPhong, layLogDuPhongChuaDongBo, danhDauLogDuPhongDaDongBo } from '../database/sqlite.js';

dotenv.config();

const OPENSEARCH_NODE = process.env.OPENSEARCH_NODE || 'http://localhost:9200';

export const opensearchClient = new Client({
  node: OPENSEARCH_NODE,
  ssl: {
    rejectUnauthorized: false
  }
});

/**
 * Tạo tên index theo thời gian dạng: logs-yyyy.mm.dd
 */
export function getDailyIndexName(timestamp) {
  const dateObj = new Date(timestamp || Date.now());
  const year = dateObj.getUTCFullYear();
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getUTCDate()).padStart(2, '0');
  return `logs-${year}.${month}.${day}`;
}

/**
 * Ghi 1 document log vào OpenSearch với Idempotent Document ID
 */
export async function indexLogDocument(normalizedLog) {
  const indexName = getDailyIndexName(normalizedLog.timestamp);

  try {
    const response = await opensearchClient.index({
      index: indexName,
      id: normalizedLog.hash_id, // Idempotent write: hash ID làm doc ID
      body: normalizedLog,
      refresh: true
    });
    return response;
  } catch (error) {
    // Nếu OpenSearch chưa bật hoặc không kết nối được, ghi vào bảng SQLite log_du_phong để không mất dữ liệu
    console.warn(`[OpenSearch Storage Warning] Không thể kết nối tới OpenSearch (${OPENSEARCH_NODE}): ${error.message}`);
    const savedId = luuLogDuPhong(normalizedLog);
    return { fallback: true, saved: Boolean(savedId) };
  }
}

/**
 * Ghi nhiều document log vào OpenSearch bằng Bulk API (tăng throughput đáng kể).
 * Mỗi document vẫn dùng hash_id làm Document ID để đảm bảo Idempotency.
 *
 * @param {Array<Object>} normalizedLogs - Mảng log đã chuẩn hóa (Standard Schema)
 * @returns {Promise<{ indexed: number, errors: number, fallback: boolean, unsaved: Object[] }>}
 *   unsaved: các log chưa nằm trong cả OpenSearch lẫn SQLite, bên gọi cần thử lại
 */
// Index template cho logs-*: nếu không, kiểu của anomaly_score do tài liệu đầu tiên trong ngày quyết định
// (điểm đúng 1 -> long, mọi điểm 0.85 sau đó bị cắt về 0 và truy vấn gte 0.7 đếm sai)
let templateReady = null;
export function ensureLogIndexTemplate(client = opensearchClient) {
  if (process.env.NODE_ENV === 'test') return Promise.resolve(false);
  if (!templateReady) {
    templateReady = client.indices.putIndexTemplate({
      name: 'logpulse-logs',
      body: {
        index_patterns: ['logs-*'],
        priority: 10,
        template: {
          mappings: {
            properties: {
              timestamp: { type: 'date' },
              anomaly_score: { type: 'float' },
              is_anomaly: { type: 'boolean' }
            }
          }
        }
      }
    }).then(() => true).catch((err) => {
      console.warn('[OpenSearch] Chưa tạo được index template, sẽ thử lại ở lô sau:', err.message);
      templateReady = null;
      return false;
    });
  }
  return templateReady;
}

export async function bulkIndexLogs(normalizedLogs) {
  if (!normalizedLogs || normalizedLogs.length === 0) {
    return { indexed: 0, errors: 0, fallback: false, unsaved: [] };
  }
  await ensureLogIndexTemplate();

  // Xây dựng mảng body theo cú pháp Bulk API:
  // [{ index: { _index, _id } }, { document }, ...]
  const body = normalizedLogs.flatMap(log => [
    { index: { _index: getDailyIndexName(log.timestamp), _id: log.hash_id } },
    log
  ]);

  try {
    const response = await opensearchClient.bulk({ body, refresh: true });
    const items = response.body?.items || [];
    const rejected = normalizedLogs.filter((_, i) => !items[i]?.index || items[i].index.error);
    const errors = rejected.length;
    const indexed = normalizedLogs.length - errors;

    // Bulk trả 200 nhưng từng dòng lỗi (index chỉ đọc, xung đột mapping...): vẫn rơi xuống SQLite dự phòng.
    // Chỉ log mà SQLite cũng không lưu được mới trả về để BullMQ thử lại.
    const unsaved = [];
    for (const log of rejected) {
      if (!luuLogDuPhong(log)) unsaved.push(log);
    }

    if (errors > 0) {
      console.warn(`[OpenSearch Bulk] ${errors}/${normalizedLogs.length} documents ghi lỗi, ${errors - unsaved.length} đã chuyển vào SQLite dự phòng.`);
    }

    return { indexed, errors, fallback: errors > 0, unsaved };
  } catch (error) {
    console.warn(`[OpenSearch Bulk Warning] Không thể ghi lô vào OpenSearch: ${error.message}`);
    // Fallback: ghi từng cái một
    let indexed = 0;
    const unsaved = [];
    for (const log of normalizedLogs) {
      const res = await indexLogDocument(log);
      if (!res?.fallback) indexed++;
      else if (!res.saved) unsaved.push(log);
    }
    return { indexed, errors: normalizedLogs.length - indexed, fallback: true, unsaved };
  }
}

/**
 * Đồng bộ ngược các bản ghi log dự phòng (da_dong_bo = 0) từ SQLite lên OpenSearch khi phục hồi.
 * - Log do Collector lưu lúc Redis sập (chưa qua phát hiện bất thường): đưa lại vào hàng đợi qua `requeue`
 *   để Parser chạy đủ 3 tầng phát hiện, cảnh báo và phát realtime.
 * - Log còn lại: ghi bằng thao tác `create` để không ghi đè bản đã làm giàu (409 = đã có, coi như đã đồng bộ).
 */
export async function replayPendingFallbackLogs({ limit = 100, client = opensearchClient, requeue = null } = {}) {
  const pending = layLogDuPhongChuaDongBo(limit);
  if (!pending || pending.length === 0) {
    return { replayed: 0, failed: 0, remaining: 0 };
  }

  const docs = [];
  const docRefs = [];
  const requeuedRowIds = [];
  let requeueFailed = 0;
  for (const row of pending) {
    let parsedDoc = null;
    try {
      parsedDoc = row.raw_payload ? JSON.parse(row.raw_payload) : null;
    } catch {}
    const doc = parsedDoc && typeof parsedDoc === 'object'
      ? parsedDoc
      : {
          timestamp: row.timestamp,
          service_name: row.service,
          level: row.level,
          message: row.message,
          hash_id: row.id
        };
    if (doc.fallback_source === 'collector' && typeof requeue === 'function') {
      try {
        const { fallback_source, ...cleanDoc } = doc;
        await requeue(cleanDoc);
        requeuedRowIds.push(row.id);
      } catch {
        requeueFailed++;
      }
      continue;
    }
    const docId = doc.hash_id || doc.id || row.id;
    docs.push(doc);
    docRefs.push({ rowId: row.id, docId });
  }
  if (requeuedRowIds.length > 0) {
    danhDauLogDuPhongDaDongBo(requeuedRowIds);
  }
  if (docs.length === 0) {
    return {
      replayed: requeuedRowIds.length,
      failed: requeueFailed,
      remaining: layLogDuPhongChuaDongBo(1).length
    };
  }

  const body = docs.flatMap((doc, idx) => [
    { create: { _index: getDailyIndexName(doc.timestamp), _id: docRefs[idx].docId } },
    doc
  ]);

  try {
    const response = await client.bulk({ body, refresh: true });
    const items = response.body?.items || [];
    const syncedRowIds = [];
    const poisonRowIds = [];
    for (let i = 0; i < docRefs.length; i++) {
      const item = items[i]?.create || items[i]?.index;
      if (!item) continue;
      const status = Number(item.status || 0);
      if (!item.error || status === 409) {
        syncedRowIds.push(docRefs[i].rowId);
      } else if (status >= 400 && status < 500 && status !== 429) {
        // Lỗi vĩnh viễn (vd. xung đột mapping): bỏ khỏi hàng chờ để không chặn các bản ghi phía sau
        poisonRowIds.push(docRefs[i].rowId);
      }
    }
    if (syncedRowIds.length > 0) {
      danhDauLogDuPhongDaDongBo(syncedRowIds);
    }
    if (poisonRowIds.length > 0) {
      danhDauLogDuPhongDaDongBo(poisonRowIds);
      console.warn(`[Fallback Replay] ${poisonRowIds.length} bản ghi bị OpenSearch từ chối vĩnh viễn, vẫn giữ trong bảng log_du_phong để tra cứu.`);
    }
    return {
      replayed: syncedRowIds.length + requeuedRowIds.length,
      failed: docRefs.length - syncedRowIds.length + requeueFailed,
      remaining: layLogDuPhongChuaDongBo(1).length
    };
  } catch (err) {
    return { replayed: requeuedRowIds.length, failed: docRefs.length + requeueFailed, error: err.message };
  }
}

