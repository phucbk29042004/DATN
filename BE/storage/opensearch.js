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
export async function bulkIndexLogs(normalizedLogs) {
  if (!normalizedLogs || normalizedLogs.length === 0) {
    return { indexed: 0, errors: 0, fallback: false, unsaved: [] };
  }

  // Xây dựng mảng body theo cú pháp Bulk API:
  // [{ index: { _index, _id } }, { document }, ...]
  const body = normalizedLogs.flatMap(log => [
    { index: { _index: getDailyIndexName(log.timestamp), _id: log.hash_id } },
    log
  ]);

  try {
    const response = await opensearchClient.bulk({ body, refresh: true });
    const items = response.body?.items || [];
    const unsaved = normalizedLogs.filter((_, i) => !items[i]?.index || items[i].index.error);
    const errors = unsaved.length;
    const indexed = normalizedLogs.length - errors;

    if (errors > 0) {
      console.warn(`[OpenSearch Bulk] ${errors}/${normalizedLogs.length} documents ghi lỗi.`);
    }

    return { indexed, errors, fallback: false, unsaved };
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
 */
export async function replayPendingFallbackLogs({ limit = 100, client = opensearchClient } = {}) {
  const pending = layLogDuPhongChuaDongBo(limit);
  if (!pending || pending.length === 0) {
    return { replayed: 0, failed: 0, remaining: 0 };
  }

  const docs = [];
  const docRefs = [];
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
    const docId = doc.hash_id || doc.id || row.id;
    docs.push(doc);
    docRefs.push({ rowId: row.id, docId });
  }

  const body = docs.flatMap((doc, idx) => [
    { index: { _index: getDailyIndexName(doc.timestamp), _id: docRefs[idx].docId } },
    doc
  ]);

  try {
    const response = await client.bulk({ body, refresh: true });
    const items = response.body?.items || [];
    const syncedRowIds = [];
    for (let i = 0; i < docRefs.length; i++) {
      if (!items[i]?.index?.error) {
        syncedRowIds.push(docRefs[i].rowId);
      }
    }
    if (syncedRowIds.length > 0) {
      danhDauLogDuPhongDaDongBo(syncedRowIds);
    }
    return {
      replayed: syncedRowIds.length,
      failed: docRefs.length - syncedRowIds.length,
      remaining: layLogDuPhongChuaDongBo(1).length
    };
  } catch (err) {
    return { replayed: 0, failed: docRefs.length, error: err.message };
  }
}

