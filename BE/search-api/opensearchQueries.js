// OpenSearch Queries — truy vấn log, KPI, biểu đồ, mẫu Drain; fallback dữ liệu mẫu khi offline
import { opensearchClient } from '../storage/opensearch.js';
import db from '../database/sqlite.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeEnvironment } from '../parser/normalizer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_DATASET_PATH = path.resolve(__dirname, '../datasets/real_logs_dataset.json');

const INDEX_PATTERN = 'logs-*';

let realLogsCache = null;
let dynamicTotalLogs = 0; // Số log nhận qua realtime từ lúc khởi động
const runtimeAnomaliesBuffer = [];

/**
 * Ghi nhận anomaly mới phát sinh vào bộ đệm runtime (đồng bộ tức thì với KPI & Chatbot)
 */
export function recordRuntimeAnomaly(log) {
  if (!log) return;
  const isAnomaly = (log.anomaly_score || 0) >= 0.5 || log.is_anomaly || log.level === 'ERROR' || log.level === 'FATAL';
  if (!isAnomaly) return;

  const key = log.id || `${log.timestamp}_${log.message}`;
  const exists = runtimeAnomaliesBuffer.some(a => (a.id && a.id === log.id) || `${a.timestamp}_${a.message}` === key);
  if (!exists) {
    runtimeAnomaliesBuffer.unshift({
      ...log,
      anomaly_score: log.anomaly_score || (log.level === 'FATAL' ? 0.95 : log.level === 'ERROR' ? 0.85 : 0.65)
    });
    if (runtimeAnomaliesBuffer.length > 500) runtimeAnomaliesBuffer.pop();
  }
}

/**
 * Cập nhật và truy xuất bộ đếm tổng log runtime (tránh nhảy số khi OpenSearch offline)
 */
export function incrementDynamicTotalLogs(amount = 1) {
  dynamicTotalLogs += amount;
  return dynamicTotalLogs;
}

export function getDynamicTotalLogs() {
  return dynamicTotalLogs;
}

/**
 * Nạp tập dữ liệu log THẬT từ HDFS/BGL (chỉ đọc khi OpenSearch offline)
 */
function getRealDatasetLogs() {
  if (realLogsCache && realLogsCache.length > 0) return realLogsCache;
  try {
    if (fs.existsSync(REAL_DATASET_PATH)) {
      const raw = fs.readFileSync(REAL_DATASET_PATH, 'utf-8');
      realLogsCache = JSON.parse(raw);
    }
  } catch (err) {
    console.warn('[OpenSearch Fallback] Không thể đọc real_logs_dataset.json:', err.message);
    realLogsCache = [];
  }
  return realLogsCache || [];
}

/**
 * Chọn bước thời gian thích ứng cho date_histogram dựa theo độ dài khoảng [from, to],
 * giúp giữ số điểm biểu đồ ổn định (~30-48 điểm) và không bị bó cục ở khung 24h / 7d.
 */
export function getTimelineConfig(from, to) {
  const fromMs = new Date(from).getTime();
  const toMs = new Date(to).getTime();
  const rangeMs = (!Number.isNaN(fromMs) && !Number.isNaN(toMs) && toMs > fromMs)
    ? (toMs - fromMs)
    : 3600 * 1000;

  if (rangeMs <= 2 * 3600 * 1000) {
    return { interval: '2m', bucketMs: 2 * 60 * 1000, includeDate: false };
  }
  if (rangeMs <= 8 * 3600 * 1000) {
    return { interval: '10m', bucketMs: 10 * 60 * 1000, includeDate: false };
  }
  if (rangeMs <= 36 * 3600 * 1000) {
    return { interval: '30m', bucketMs: 30 * 60 * 1000, includeDate: true };
  }
  if (rangeMs <= 10 * 24 * 3600 * 1000) {
    return { interval: '4h', bucketMs: 4 * 3600 * 1000, includeDate: true };
  }
  return { interval: '1d', bucketMs: 24 * 3600 * 1000, includeDate: true };
}

// Giờ hiển thị luôn theo Việt Nam (UTC+7, không đổi giờ mùa hè), kể cả khi máy chủ chạy UTC (Render)
const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function vnParts(ts) {
  const ms = new Date(ts).getTime();
  if (Number.isNaN(ms)) return null;
  const v = new Date(ms + VN_OFFSET_MS);
  return { year: v.getUTCFullYear(), month: v.getUTCMonth() + 1, day: v.getUTCDate(), hour: v.getUTCHours(), weekday: v.getUTCDay() };
}

function formatBucketLabel(ts, includeDate = false) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const hhmm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: VN_TIME_ZONE });
  if (!includeDate) return hhmm;
  const ddmm = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: VN_TIME_ZONE });
  return `${ddmm} ${hhmm}`;
}

/**
 * Đảm bảo lấy đúng tổng số log thực tế ngay cả khi OpenSearch hits.total bị giới hạn mặc định 10,000 (relation: "gte").
 */
async function resolveExactTotal({ index = INDEX_PATTERN, query, hitsTotal, aggTotal }) {
  const rawHitTotal = hitsTotal?.value || 0;
  let exact = typeof aggTotal === 'number' && !Number.isNaN(aggTotal)
    ? Math.max(aggTotal, rawHitTotal)
    : rawHitTotal;

  if (hitsTotal?.relation === 'gte' || (exact === 10000 && query)) {
    try {
      const countResp = await opensearchClient.count({ index, body: { query } });
      const counted = countResp?.body?.count;
      if (typeof counted === 'number') {
        exact = Math.max(exact, counted);
      }
    } catch {
      // Giữ giá trị hiện có nếu _count lỗi tạm thời
    }
  }
  return exact;
}

// ── BỘ XỬ LÝ DỮ LIỆU THẬT DỰ PHÒNG (FALLBACK ENGINE KHI OPENSEARCH OFFLINE) ──

function resolveEnvFilter(environment) {
  if (!environment || String(environment).trim().toUpperCase() === 'ALL') return null;
  return normalizeEnvironment(environment, null);
}

function matchesEnvironment(log, envFilter) {
  if (!envFilter) return true;
  const logEnv = normalizeEnvironment(log?.environment ?? log?.env, 'production') || 'production';
  return logEnv === envFilter;
}

function fallbackSearchLogs({ query, level, service, environment, page = 1, size = 50 }) {
  const all = getRealDatasetLogs();
  const envFilter = resolveEnvFilter(environment);
  let filtered = all.filter(l => matchesEnvironment(l, envFilter));

  if (level && level !== 'ALL') {
    filtered = filtered.filter(l => (l.level || '').toUpperCase() === level.toUpperCase());
  }
  if (service && service !== 'ALL') {
    filtered = filtered.filter(l => l.service === service || l.service_name === service);
  }
  if (query && query.trim()) {
    const q = query.trim().toLowerCase();
    filtered = filtered.filter(l => 
      (l.message && l.message.toLowerCase().includes(q)) ||
      (l.service && l.service.toLowerCase().includes(q)) ||
      (l.drain_template && l.drain_template.toLowerCase().includes(q))
    );
  }

  const total = filtered.length;
  const pageNum = Math.max(1, parseInt(page, 10));
  const pageSize = Math.max(1, parseInt(size, 10));
  const from_offset = (pageNum - 1) * pageSize;
  const logs = filtered.slice(from_offset, from_offset + pageSize);

  return {
    total,
    page: pageNum,
    size: pageSize,
    total_pages: Math.ceil(total / pageSize) || 1,
    logs,
    data_source: 'fallback'
  };
}

function fallbackLogStats({ from, to, environment }) {
  const envFilter = resolveEnvFilter(environment);
  const logs = getRealDatasetLogs().filter(l => matchesEnvironment(l, envFilter));
  const levelCounts = {};
  const serviceCounts = {};
  const timeBuckets = {};

  for (const l of logs) {
    const lvl = l.level || 'INFO';
    levelCounts[lvl] = (levelCounts[lvl] || 0) + 1;

    const svc = l.service || l.service_name || 'hdfs-cluster';
    serviceCounts[svc] = (serviceCounts[svc] || 0) + 1;

    const timeKey = new Date(l.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: VN_TIME_ZONE });
    if (!timeBuckets[timeKey]) timeBuckets[timeKey] = { timestamp: l.timestamp, count: 0 };
    timeBuckets[timeKey].count += 1;
  }

  return {
    time_range: { from, to },
    total: logs.length,
    by_level: Object.entries(levelCounts).map(([level, count]) => ({ level, count })),
    by_service: Object.entries(serviceCounts).map(([service, count]) => ({ service, count })),
    // Dataset mẫu xếp mới nhất trước, biểu đồ cần thời gian tăng dần
    over_time: Object.entries(timeBuckets)
      .sort(([, a], [, b]) => new Date(a.timestamp) - new Date(b.timestamp))
      .slice(-30)
      .map(([time, bucket]) => ({
        time,
        timestamp: bucket.timestamp,
        logs: bucket.count
      })),
    data_source: 'fallback'
  };
}

function fallbackKpiStats({ environment } = {}) {
  const envFilter = resolveEnvFilter(environment);
  const logs = getRealDatasetLogs().filter(l => matchesEnvironment(l, envFilter));
  const anomalyCount = logs.filter(l => (l.anomaly_score || 0) >= 0.7).length;
  const fatalCount = logs.filter(l => l.level === 'FATAL').length;

  return {
    total_logs_24h: logs.length + dynamicTotalLogs,
    anomaly_count_1h: anomalyCount,
    template_count: buildTemplatesFromLogs(logs, 0).total,
    fatal_count_1h: fatalCount,
    avg_latency_ms: null,
    data_source: 'fallback'
  };
}

function fallbackRecentAnomalies({ threshold = 0.5, size = 50, environment } = {}) {
  const envFilter = resolveEnvFilter(environment);
  const logs = getRealDatasetLogs().filter(l => matchesEnvironment(l, envFilter));
  const datasetAnomalies = logs.filter(l => (l.anomaly_score || 0) >= threshold);

  // Hợp nhất anomaly runtime với dataset thật (đảm bảo số lượng khớp với KPI)
  const combinedMap = new Map();
  for (const anom of runtimeAnomaliesBuffer) {
    if ((anom.anomaly_score || 0) >= threshold && matchesEnvironment(anom, envFilter)) {
      combinedMap.set(anom.id || `${anom.timestamp}_${anom.message}`, anom);
    }
  }
  for (const anom of datasetAnomalies) {
    const key = anom.id || `${anom.timestamp}_${anom.message}`;
    if (!combinedMap.has(key)) {
      combinedMap.set(key, anom);
    }
  }

  const sortedAnomalies = Array.from(combinedMap.values()).sort((a, b) => {
    const scoreDiff = (b.anomaly_score || 0) - (a.anomaly_score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    return new Date(b.timestamp) - new Date(a.timestamp);
  });

  return {
    total: sortedAnomalies.length,
    anomalies: sortedAnomalies.slice(0, size),
    data_source: 'fallback'
  };
}

function extractDrainTemplate(message) {
  if (!message) return 'UNKNOWN_TEMPLATE';
  return message
    .replace(/\b(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?::[0-9]+)?\b/g, '<IP>')
    .replace(/blk_-?\d+/g, 'blk_<ID>')
    .replace(/0x[0-9a-fA-F]+/g, '<HEX>')
    .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '<UUID>')
    .replace(/\b\d+\b/g, '<*>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildTemplatesFromLogs(logs = [], size = 100) {
  const templateMap = new Map();

  for (const l of logs) {
    const tmplStr = l.drain_template || extractDrainTemplate(l.message);
    if (!tmplStr || tmplStr === 'UNKNOWN_TEMPLATE') continue;
    const existing = templateMap.get(tmplStr);
    if (existing) {
      existing.count += 1;
    } else {
      templateMap.set(tmplStr, {
        template: tmplStr,
        count: 1,
        template_id: l.drain_template_id || `T_${templateMap.size + 1}`,
        level: l.level || 'INFO',
        service: l.service || l.service_name || 'hdfs-cluster'
      });
    }
  }

  const templates = Array.from(templateMap.values())
    .sort((a, b) => b.count - a.count)
    .map((t, idx) => ({ id: idx + 1, ...t }));

  return {
    total: templates.length,
    templates: size ? templates.slice(0, size) : templates
  };
}

function fallbackDrainTemplates({ size = 100 }) {
  return { ...buildTemplatesFromLogs(getRealDatasetLogs(), size), data_source: 'fallback' };
}

function toHeatmapCell(ts, errorCount, total) {
  const d = new Date(ts);
  const p = vnParts(ts) || { weekday: d.getDay(), hour: d.getHours() };
  return {
    day: d.toLocaleDateString('vi-VN', { weekday: 'short', timeZone: VN_TIME_ZONE }),
    dayIndex: p.weekday,
    hour: p.hour,
    date: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: VN_TIME_ZONE }),
    error_count: errorCount,
    count: errorCount,
    total
  };
}

function fallbackAnomalyAnalytics({ from, to, service, level }) {
  const allLogs = getRealDatasetLogs();
  let filtered = allLogs;

  if (service && service !== 'ALL') {
    filtered = filtered.filter(l => l.service === service || l.service_name === service);
  }
  if (level && level !== 'ALL') {
    filtered = filtered.filter(l => (l.level || '').toUpperCase() === level.toUpperCase());
  }

  const totalLogs = filtered.length;
  const errorCount = filtered.filter(l => l.level === 'ERROR' || l.level === 'FATAL').length;
  const anomalyCount = filtered.filter(l => (l.anomaly_score || 0) >= 0.7).length;

  const kpi = {
    total_logs: totalLogs,
    error_count: errorCount,
    error_fatal_count: errorCount,
    anomaly_count: anomalyCount,
    throughput: 0
  };

  const { bucketMs, includeDate } = getTimelineConfig(from, to);
  const levelMap = {};
  const serviceMap = {};
  const timelineMap = {};

  const sortedLogs = [...filtered].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  for (const l of sortedLogs) {
    const lvl = l.level || 'INFO';
    levelMap[lvl] = (levelMap[lvl] || 0) + 1;

    if (lvl === 'ERROR' || lvl === 'FATAL') {
      const svc = l.service || l.service_name || 'hdfs-cluster';
      serviceMap[svc] = (serviceMap[svc] || 0) + 1;
    }

    const rawMs = new Date(l.timestamp).getTime();
    const bucketKey = Number.isNaN(rawMs) ? 0 : Math.floor(rawMs / bucketMs) * bucketMs;
    const bucketIso = new Date(bucketKey || Date.now()).toISOString();
    if (!timelineMap[bucketKey]) {
      timelineMap[bucketKey] = {
        time: formatBucketLabel(bucketIso, includeDate),
        timestamp: bucketIso,
        total: 0,
        anomaly_count: 0,
        max_score: 0,
        top_service: l.service || l.service_name || 'hdfs-cluster',
        top_level: lvl,
        INFO: 0,
        WARN: 0,
        ERROR: 0,
        FATAL: 0
      };
    }
    const bucket = timelineMap[bucketKey];
    bucket.total += 1;
    bucket[lvl] = (bucket[lvl] || 0) + 1;
    const score = l.anomaly_score || 0;
    if (score >= 0.7) bucket.anomaly_count += 1;
    if (score >= bucket.max_score) {
      bucket.max_score = score;
      bucket.top_service = l.service || l.service_name || 'hdfs-cluster';
      bucket.top_level = lvl;
    }
  }

  const orderedBuckets = Object.entries(timelineMap)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([, val]) => val);

  const timeline = orderedBuckets.slice(-48).map(({ max_score, top_service, top_level, ...entry }) => entry);
  const levelDistribution = Object.entries(levelMap).map(([name, value]) => ({ name, value }));
  const topErrorServices = Object.entries(serviceMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([service, count]) => ({ service, count }));

  const bucketScores = orderedBuckets
    .filter(b => b.max_score > 0)
    .slice(-48)
    .map(b => ({
      time: b.time,
      timestamp: b.timestamp,
      score: b.max_score,
      service: b.top_service,
      level: b.top_level
    }));

  const anomalyScores = bucketScores.length > 0
    ? bucketScores
    : sortedLogs
        .filter(l => (l.anomaly_score || 0) > 0)
        .slice(-45)
        .map(l => ({
          time: formatBucketLabel(l.timestamp, includeDate),
          timestamp: l.timestamp,
          score: l.anomaly_score,
          service: l.service || l.service_name,
          level: l.level
        }));

  const hourMap = new Map();
  for (const l of sortedLogs) {
    const ms = new Date(l.timestamp).getTime();
    if (Number.isNaN(ms)) continue;
    const key = Math.floor(ms / 3_600_000) * 3_600_000;
    const cell = hourMap.get(key) || { errors: 0, total: 0 };
    cell.total += 1;
    if (l.level === 'ERROR' || l.level === 'FATAL') cell.errors += 1;
    hourMap.set(key, cell);
  }
  const heatmap = Array.from(hourMap, ([key, cell]) => toHeatmapCell(key, cell.errors, cell.total));

  const topTemplates = fallbackDrainTemplates({ size: 8 }).templates;

  return {
    kpi,
    timeline,
    levelDistribution,
    level_distribution: levelDistribution,
    topErrorServices,
    top_services: topErrorServices,
    anomalyScores,
    score_timeline: anomalyScores,
    heatmap,
    topTemplates,
    top_templates: topTemplates,
    data_source: 'fallback'
  };
}

// ── CÁC HÀM TRUY VẤN CHÍNH (ƯU TIÊN OPENSEARCH, TỰ ĐỘNG FALLBACK KHI OFFLINE) ──

/**
 * Truy vấn log với bộ lọc đầy đủ: full-text, level, service, time range, pagination
 */
// P8.1 Tìm kiếm toàn văn & lọc log đa môi trường (OpenSearch >10.000 hits)
export async function searchLogs({ query, level, service, environment, from, to, page, size }) {
  const from_offset = (page - 1) * size;
  const envFilter = resolveEnvFilter(environment);

  const filters = [
    { range: { timestamp: { gte: from, lte: to } } }
  ];

  if (level) {
    filters.push({ term: { 'level.keyword': level } });
  }
  if (service) {
    filters.push({ term: { 'service_name.keyword': service } });
  }
  if (envFilter) {
    filters.push({ term: { 'environment.keyword': envFilter } });
  }

  const mustClauses = query
    ? [{
        multi_match: {
          query,
          fields: ['message^2', 'service_name^3', 'level', 'drain_template'],
          type: 'phrase_prefix'
        }
      }]
    : [{ match_all: {} }];

  const body = {
    track_total_hits: true,
    query: { bool: { must: mustClauses, filter: filters } },
    sort: [{ timestamp: { order: 'desc' } }],
    from: from_offset,
    size
  };

  try {
    const response = await opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body });
    const hits = response.body.hits;
    const exactTotal = await resolveExactTotal({ query: body.query, hitsTotal: hits.total });
    return {
      total: exactTotal,
      page,
      size,
      total_pages: Math.ceil(exactTotal / size),
      logs: hits.hits.map(h => ({ id: h._id, ...h._source }))
    };
  } catch (error) {
    // OpenSearch offline (Render Cloud) -> fallback dataset log thật HDFS/BGL
    return fallbackSearchLogs({ query, level, service, environment, page, size });
  }
}

/**
 * Thống kê số log theo level và danh sách services trong time window
 */
export async function getLogStats({ from, to, environment }) {
  const { interval, includeDate } = getTimelineConfig(from, to);
  const envFilter = resolveEnvFilter(environment);
  const filter = [{ range: { timestamp: { gte: from, lte: to } } }];
  if (envFilter) filter.push({ term: { 'environment.keyword': envFilter } });
  const body = {
    track_total_hits: true,
    query: { bool: { filter } },
    size: 0,
    aggs: {
      total_logs: { value_count: { field: 'timestamp' } },
      by_level: { terms: { field: 'level.keyword', size: 10 } },
      by_service: { terms: { field: 'service_name.keyword', size: 50 } },
      logs_over_time: {
        date_histogram: { field: 'timestamp', fixed_interval: interval }
      }
    }
  };

  try {
    const response = await opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body });
    const aggs = response.body.aggregations;
    const total = await resolveExactTotal({
      query: body.query,
      hitsTotal: response.body.hits?.total,
      aggTotal: aggs?.total_logs?.value
    });
    return {
      time_range: { from, to },
      total,
      by_level: aggs.by_level.buckets.map(b => ({ level: b.key, count: b.doc_count })),
      by_service: aggs.by_service.buckets.map(b => ({ service: b.key, count: b.doc_count })),
      over_time: aggs.logs_over_time.buckets.map(b => ({
        time: formatBucketLabel(b.key_as_string, includeDate),
        timestamp: b.key_as_string,
        logs: b.doc_count
      }))
    };
  } catch (error) {
    // OpenSearch offline (Render Cloud) -> fallback dataset log thật HDFS/BGL
    return fallbackLogStats({ from, to, environment });
  }
}

/**
 * Lấy 4 KPI metrics cho Dashboard Overview
 */
export async function getKpiStats({ environment } = {}) {
  const now = new Date().toISOString();
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const envFilter = resolveEnvFilter(environment);

  try {
    const statsFilters = [{ range: { timestamp: { gte: twentyFourHoursAgo, lte: now } } }];
    if (envFilter) statsFilters.push({ term: { 'environment.keyword': envFilter } });
    const statsBody = {
      track_total_hits: true,
      query: { bool: { filter: statsFilters } },
      size: 0,
      aggs: {
        total_logs: { value_count: { field: 'timestamp' } },
        template_count: { cardinality: { field: 'drain_template_id.keyword' } },
        // FATAL chỉ đếm trong 1 giờ gần nhất (khớp tên KPI)
        fatal_1h: {
          filter: {
            bool: {
              filter: [
                { term: { 'level.keyword': 'FATAL' } },
                { range: { timestamp: { gte: oneHourAgo, lte: now } } }
              ]
            }
          }
        }
      }
    };

    const anomalyFilters = [
      { range: { timestamp: { gte: oneHourAgo, lte: now } } },
      { range: { anomaly_score: { gte: 0.7 } } }
    ];
    if (envFilter) anomalyFilters.push({ term: { 'environment.keyword': envFilter } });
    const anomalyBody = {
      track_total_hits: true,
      query: {
        bool: {
          filter: anomalyFilters
        }
      },
      size: 0,
      aggs: {
        total_anomalies: { value_count: { field: 'timestamp' } }
      }
    };

    const [statsResp, anomalyResp] = await Promise.all([
      opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body: statsBody }),
      opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body: anomalyBody })
    ]);

    const aggs = statsResp.body.aggregations || {};
    const anomAggs = anomalyResp.body.aggregations || {};
    const [totalLogs, anomalyCount] = await Promise.all([
      resolveExactTotal({
        query: statsBody.query,
        hitsTotal: statsResp.body.hits?.total,
        aggTotal: aggs.total_logs?.value
      }),
      resolveExactTotal({
        query: anomalyBody.query,
        hitsTotal: anomalyResp.body.hits?.total,
        aggTotal: anomAggs.total_anomalies?.value
      })
    ]);
    let templateCount = aggs.template_count?.value || 0;

    if (templateCount === 0) {
      const derived = await getDrainTemplates({ size: 200 });
      templateCount = derived.total || 0;
    }

    const fatalCount = aggs.fatal_1h?.doc_count || 0;

    return {
      total_logs_24h: totalLogs,
      anomaly_count_1h: anomalyCount,
      template_count: templateCount,
      fatal_count_1h: fatalCount,
      avg_latency_ms: null,
      data_source: 'opensearch'
    };
  } catch (error) {
    // OpenSearch offline (Render Cloud) -> fallback KPI thật
    return fallbackKpiStats({ environment });
  }
}

/**
 * Đếm tổng số log đã lưu trong OpenSearch (toàn thời gian). Trả null nếu OpenSearch không đọc được.
 */
export async function getTotalLogCount({ environment } = {}) {
  const envFilter = resolveEnvFilter(environment);
  const query = envFilter
    ? { bool: { filter: [{ term: { 'environment.keyword': envFilter } }] } }
    : { match_all: {} };
  try {
    const resp = await opensearchClient.count({ index: INDEX_PATTERN, body: { query } });
    const counted = resp?.body?.count;
    return typeof counted === 'number' ? counted : null;
  } catch {
    return null;
  }
}

/**
 * Lấy danh sách anomaly events gần nhất (anomaly_score > threshold)
 */
export async function getRecentAnomalies({ from, to, threshold = 0.5, size = 50, environment }) {
  const envFilter = resolveEnvFilter(environment);
  const filters = [
    { range: { timestamp: { gte: from, lte: to } } },
    { range: { anomaly_score: { gte: threshold } } }
  ];
  if (envFilter) filters.push({ term: { 'environment.keyword': envFilter } });
  const body = {
    track_total_hits: true,
    query: {
      bool: {
        filter: filters
      }
    },
    sort: [
      { anomaly_score: { order: 'desc', unmapped_type: 'float' } },
      { timestamp: { order: 'desc', unmapped_type: 'date' } }
    ],
    size
  };

  try {
    const response = await opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body });
    const hits = response.body.hits;
    const exactTotal = await resolveExactTotal({ query: body.query, hitsTotal: hits.total });
    return {
      total: exactTotal,
      anomalies: hits.hits.map(h => ({ ...h._source, id: h._id }))
    };
  } catch (error) {
    // OpenSearch offline (Render Cloud) -> fallback anomaly thật từ HDFS/BGL
    return fallbackRecentAnomalies({ threshold, size, environment });
  }
}

/**
 * Truy vấn bổ sung danh sách sự cố theo danh sách ID từ OpenSearch
 * (phục vụ giữ nguyên các sự cố ĐÃ XỬ LÝ / ĐANG XỬ LÝ / ĐÃ PHÂN CÔNG sau khi reload)
 */
export async function getAnomaliesByIds(ids = []) {
  const cleanIds = [...new Set((ids || []).map(x => String(x || '').trim()).filter(Boolean))];
  if (cleanIds.length === 0) return [];

  try {
    const response = await opensearchClient.search({
      index: INDEX_PATTERN,
      track_total_hits: true,
      body: {
        query: {
          bool: {
            should: [
              { ids: { values: cleanIds } },
              { terms: { 'id.keyword': cleanIds } },
              { terms: { 'hash_id.keyword': cleanIds } }
            ],
            minimum_should_match: 1
          }
        },
        size: cleanIds.length * 2
      }
    });
    return (response?.body?.hits?.hits || []).map(h => ({ ...h._source, id: h._id }));
  } catch {
    const idSet = new Set(cleanIds);
    const datasetMatches = getRealDatasetLogs().filter(l => idSet.has(String(l.id || '')) || idSet.has(String(l.hash_id || '')));
    const runtimeMatches = runtimeAnomaliesBuffer.filter(l => idSet.has(String(l.id || '')) || idSet.has(String(l.hash_id || '')));
    const map = new Map();
    for (const item of [...runtimeMatches, ...datasetMatches]) {
      const key = String(item?.id || item?.hash_id || '');
      if (key) map.set(key, item);
    }
    return Array.from(map.values());
  }
}

function matchesHeatmapCellDateHour(ts, targetDate, targetHour) {
  if (!ts) return false;
  const p = vnParts(ts);
  if (!p) return false;
  if (p.hour !== Number(targetHour)) return false;
  const pad = n => String(n).padStart(2, '0');
  const dateShort = `${pad(p.day)}/${pad(p.month)}`;
  const dateFull = `${dateShort}/${p.year}`;
  const dateIso = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  const target = String(targetDate || '').trim();
  return target === dateShort || target === dateFull || target === dateIso;
}

/**
 * Đổi ô heatmap (ngày + giờ theo giờ Việt Nam) thành khoảng thời gian UTC chính xác [start, end).
 * Ngày dạng dd/mm không có năm thì lấy năm của mốc `to` (giờ VN).
 */
function heatmapCellRange(targetDate, targetHour, refTs) {
  const target = String(targetDate || '').trim();
  const hour = Number(targetHour);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  let y; let m; let d;
  let match = target.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) { [, y, m, d] = match.map(Number); }
  else if ((match = target.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/))) {
    d = Number(match[1]); m = Number(match[2]);
    y = match[3] ? Number(match[3]) : (vnParts(refTs || Date.now())?.year || new Date().getUTCFullYear());
  } else {
    return null;
  }
  const start = Date.UTC(y, m - 1, d, hour) - VN_OFFSET_MS;
  if (Number.isNaN(start)) return null;
  return { start: new Date(start).toISOString(), end: new Date(start + 3_600_000).toISOString() };
}

/**
 * Lấy danh sách log lỗi chi tiết cho một ô trên Bản Đồ Nhiệt (date + hour)
 */
export async function getHeatmapCellLogs({ from, to, date, hour, service, level, size = 100 }) {
  const targetHour = Number(hour);
  const cleanLevels = level
    ? [String(level).toUpperCase()]
    : ['ERROR', 'FATAL'];

  // Đưa đúng khung giờ của ô vào truy vấn, thay vì lấy 500 log mới nhất rồi lọc (ô cũ sẽ rỗng)
  const cellRange = heatmapCellRange(date, targetHour, to);
  const filter = [
    { range: { timestamp: { gte: from, lte: to } } },
    ...(cellRange ? [{ range: { timestamp: { gte: cellRange.start, lt: cellRange.end } } }] : []),
    { terms: { 'level.keyword': cleanLevels } }
  ];
  if (service) {
    filter.push({
      bool: {
        should: [
          { term: { 'service_name.keyword': service } },
          { term: { 'service.keyword': service } },
          { match_phrase: { service_name: service } },
          { match_phrase: { service } }
        ],
        minimum_should_match: 1
      }
    });
  }

  try {
    const response = await opensearchClient.search({
      index: INDEX_PATTERN,
      track_total_hits: true,
      body: {
        query: { bool: { filter } },
        sort: [{ timestamp: { order: 'desc', unmapped_type: 'date' } }],
        size: 500
      }
    });
    const hits = (response?.body?.hits?.hits || []).map(h => ({ id: h._id, ...h._source }));
    const matched = hits
      .filter(item => matchesHeatmapCellDateHour(item.timestamp, date, targetHour))
      .slice(0, size);
    const hitTotal = response?.body?.hits?.total?.value;
    return { total: cellRange && typeof hitTotal === 'number' ? hitTotal : matched.length, logs: matched };
  } catch {
    const pool = [...runtimeAnomaliesBuffer, ...getRealDatasetLogs()];
    const seen = new Set();
    const matched = [];
    for (const item of pool) {
      const key = item.id || `${item.timestamp}_${item.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const itemLevel = String(item.level || '').toUpperCase();
      if (!cleanLevels.includes(itemLevel)) continue;
      if (service && (item.service || item.service_name) !== service) continue;
      if (!matchesHeatmapCellDateHour(item.timestamp, date, targetHour)) continue;
      matched.push(item);
      if (matched.length >= size) break;
    }
    return { total: matched.length, logs: matched };
  }
}

/**
 * Lấy danh sách các Drain template đã được khai phá
 */
export async function getDrainTemplates({ size = 100 } = {}) {
  const body = {
    query: { exists: { field: 'drain_template' } },
    size: 0,
    aggs: {
      templates: {
        terms: {
          field: 'drain_template.keyword',
          size,
          order: { _count: 'desc' }
        },
        aggs: {
          example_id: { top_hits: { size: 1, _source: ['drain_template', 'drain_template_id', 'level', 'service_name'] } }
        }
      }
    }
  };

  try {
    const response = await opensearchClient.search({ index: INDEX_PATTERN, body });
    const buckets = response.body.aggregations?.templates?.buckets || [];
    if (buckets.length > 0) {
      return {
        total: buckets.length,
        templates: buckets.map((b, idx) => ({
          id: idx + 1,
          template: b.key,
          count: b.doc_count,
          template_id: b.example_id?.hits?.hits?.[0]?._source?.drain_template_id || `T${idx + 1}`,
          level: b.example_id?.hits?.hits?.[0]?._source?.level || 'INFO',
          service: b.example_id?.hits?.hits?.[0]?._source?.service_name || 'Không rõ'
        }))
      };
    }

    // Nếu OpenSearch local sống nhưng log chưa có field drain_template.keyword -> bóc trực tiếp từ log OpenSearch
    const rawResp = await opensearchClient.search({
      index: INDEX_PATTERN,
      body: {
        track_total_hits: true,
        query: { match_all: {} },
        sort: [{ timestamp: { order: 'desc', unmapped_type: 'date' } }],
        size: 250,
        _source: ['message', 'drain_template', 'drain_template_id', 'level', 'service_name', 'service']
      }
    });
    const rawHits = (rawResp.body?.hits?.hits || []).map(h => h._source).filter(Boolean);
    if (rawHits.length > 0) {
      return buildTemplatesFromLogs(rawHits, size);
    }

    // Nếu OpenSearch local rỗng -> kiểm tra log dự phòng trong SQLite trước
    const sqliteLogs = db.prepare('SELECT level, service, message, raw_payload FROM log_du_phong ORDER BY id DESC LIMIT 250').all();
    if (sqliteLogs.length > 0) {
      const normalized = sqliteLogs.map(row => {
        try {
          const parsed = row.raw_payload ? JSON.parse(row.raw_payload) : {};
          return { ...parsed, level: row.level, service: row.service, message: row.message };
        } catch {
          return { level: row.level, service: row.service, message: row.message };
        }
      });
      return buildTemplatesFromLogs(normalized, size);
    }

    return { total: 0, templates: [] };
  } catch (error) {
    // OpenSearch offline (Render Cloud) -> fallback templates thật
    return fallbackDrainTemplates({ size });
  }
}

/**
 * Truy vấn dữ liệu phân tích bất thường đa chiều (Anomaly Analytics Dashboard)
 */
// P8.2 Thống kê biểu đồ 24h, Heatmap & Top mẫu lỗi
export async function getAnomalyAnalytics({ from, to, service, level }) {
  const filters = [
    { range: { timestamp: { gte: from, lte: to } } }
  ];
  if (service) filters.push({ term: { 'service_name.keyword': service } });
  if (level) filters.push({ term: { 'level.keyword': level } });
  const { interval, includeDate } = getTimelineConfig(from, to);

  try {
    const mainBody = {
      track_total_hits: true,
      query: { bool: { filter: filters } },
      size: 0,
      aggs: {
        total_logs: { value_count: { field: 'timestamp' } },
        error_count: {
          filter: { terms: { 'level.keyword': ['ERROR', 'FATAL'] } }
        },
        anomaly_count: {
          filter: { range: { anomaly_score: { gte: 0.7 } } }
        },
        timeline: {
          date_histogram: {
            field: 'timestamp',
            fixed_interval: interval
          },
          aggs: {
            by_level: {
              terms: { field: 'level.keyword', size: 5 }
            },
            anomaly_markers: {
              filter: { range: { anomaly_score: { gte: 0.7 } } }
            },
            max_score: { max: { field: 'anomaly_score' } },
            top_score_hit: {
              top_hits: {
                size: 1,
                sort: [{ anomaly_score: { order: 'desc', unmapped_type: 'float' } }],
                _source: ['service_name', 'level', 'anomaly_score']
              }
            }
          }
        },
        by_level: {
          terms: { field: 'level.keyword', size: 10 }
        },
        top_error_services: {
          filter: { terms: { 'level.keyword': ['ERROR', 'FATAL'] } },
          aggs: {
            services: {
              terms: { field: 'service_name.keyword', size: 10, order: { _count: 'desc' } }
            }
          }
        },
        heatmap: {
          date_histogram: {
            field: 'timestamp',
            calendar_interval: 'hour'
          },
          aggs: {
            error_count: {
              filter: { terms: { 'level.keyword': ['ERROR', 'FATAL'] } }
            }
          }
        },
        top_templates: {
          filter: { exists: { field: 'drain_template' } },
          aggs: {
            templates: {
              terms: { field: 'drain_template.keyword', size: 8, order: { _count: 'desc' } },
              aggs: {
                sample: { top_hits: { size: 1, _source: ['drain_template_id', 'level', 'service_name'] } }
              }
            }
          }
        }
      }
    };

    const scoreBody = {
      track_total_hits: true,
      query: {
        bool: {
          filter: [
            ...filters,
            { range: { anomaly_score: { gt: 0 } } }
          ]
        }
      },
      size: 60,
      sort: [{ timestamp: { order: 'desc' } }],
      _source: ['timestamp', 'anomaly_score', 'service_name', 'level']
    };

    const [mainResp, scoreResp] = await Promise.all([
      opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body: mainBody }),
      opensearchClient.search({ index: INDEX_PATTERN, track_total_hits: true, body: scoreBody })
    ]);

    const aggs = mainResp?.body?.aggregations || {};
    const totalLogs = await resolveExactTotal({
      query: mainBody.query,
      hitsTotal: mainResp?.body?.hits?.total,
      aggTotal: aggs.total_logs?.value
    });
    
    const errorCount = aggs.error_count?.doc_count || 0;
    const kpi = {
      total_logs: totalLogs,
      error_count: errorCount,
      error_fatal_count: errorCount,
      anomaly_count: aggs.anomaly_count?.doc_count || 0,
      throughput: totalLogs > 0 ? (() => {
        const fromMs = new Date(from).getTime();
        const toMs = new Date(to).getTime();
        const durationSec = Math.max((toMs - fromMs) / 1000, 1);
        return parseFloat((totalLogs / durationSec).toFixed(2));
      })() : 0
    };

    const rawTimelineBuckets = aggs.timeline?.buckets || [];
    const timeline = rawTimelineBuckets.map(b => {
      const entry = {
        time: formatBucketLabel(b.key_as_string, includeDate),
        timestamp: b.key_as_string,
        total: b.doc_count,
        anomaly_count: b.anomaly_markers?.doc_count || 0
      };
      (b.by_level?.buckets || []).forEach(lb => {
        entry[lb.key] = lb.doc_count;
      });
      return entry;
    });

    const levelDistribution = (aggs.by_level?.buckets || []).map(b => ({
      name: b.key,
      value: b.doc_count
    }));

    const topErrorServices = (aggs.top_error_services?.services?.buckets || []).map(b => ({
      service: b.key,
      count: b.doc_count
    }));

    const bucketScores = rawTimelineBuckets
      .filter(b => typeof b.max_score?.value === 'number')
      .map(b => {
        const topHit = b.top_score_hit?.hits?.hits?.[0]?._source;
        return {
          time: formatBucketLabel(b.key_as_string, includeDate),
          timestamp: b.key_as_string,
          score: b.max_score.value,
          service: topHit?.service_name || 'cluster',
          level: topHit?.level || 'INFO'
        };
      });

    const anomalyScores = bucketScores.length >= 3
      ? bucketScores
      : (scoreResp?.body?.hits?.hits || []).slice().reverse().map(h => ({
          time: formatBucketLabel(h._source.timestamp, includeDate),
          timestamp: h._source.timestamp,
          score: h._source.anomaly_score,
          service: h._source.service_name,
          level: h._source.level
        }));

    const heatmapRaw = (aggs.heatmap?.buckets || []);
    const heatmap = heatmapRaw.map(b => toHeatmapCell(b.key_as_string, b.error_count?.doc_count || 0, b.doc_count));

    let topTemplates = (aggs.top_templates?.templates?.buckets || []).map((b, idx) => ({
      id: idx + 1,
      template: b.key,
      count: b.doc_count,
      template_id: b.sample?.hits?.hits?.[0]?._source?.drain_template_id || `T${idx + 1}`,
      level: b.sample?.hits?.hits?.[0]?._source?.level || 'INFO',
      service: b.sample?.hits?.hits?.[0]?._source?.service_name || 'Không rõ'
    }));

    // Nếu OpenSearch chưa lập trường drain_template.keyword -> tự bóc tách mẫu Drain từ log thô khớp bộ lọc
    if (topTemplates.length === 0 && totalLogs > 0) {
      try {
        const rawTplResp = await opensearchClient.search({
          index: INDEX_PATTERN,
          track_total_hits: true,
          body: {
            query: mainBody.query,
            sort: [{ timestamp: { order: 'desc', unmapped_type: 'date' } }],
            size: 250,
            _source: ['message', 'drain_template', 'drain_template_id', 'level', 'service_name', 'service']
          }
        });
        const rawHits = (rawTplResp?.body?.hits?.hits || []).map(h => h._source).filter(Boolean);
        if (rawHits.length > 0) {
          topTemplates = buildTemplatesFromLogs(rawHits, 8).templates;
        }
      } catch {
        // Bỏ qua nếu truy vấn raw hits gặp lỗi tạm thời
      }
      if (topTemplates.length === 0) {
        const derived = await getDrainTemplates({ size: 8 });
        topTemplates = derived.templates || [];
      }
    }

    return {
      kpi,
      timeline,
      levelDistribution,
      level_distribution: levelDistribution,
      topErrorServices,
      top_services: topErrorServices,
      anomalyScores,
      score_timeline: anomalyScores,
      heatmap,
      topTemplates,
      top_templates: topTemplates
    };
  } catch (error) {
    // OpenSearch offline (Render Cloud) -> fallback analytics từ dataset log thật
    return fallbackAnomalyAnalytics({ from, to, service, level });
  }
}
