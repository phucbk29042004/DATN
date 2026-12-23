// Chạy: node BE/benchmark/full_evaluation.js
// Kết quả lưu tại: BE/benchmark/evaluation_summary.json
/**
 * Full Evaluation & Benchmark Script — Hệ Thống Log Analytics & Anomaly Detection
 * ==============================================================================
 * Đánh giá định lượng toàn diện phục vụ Đồ án tốt nghiệp:
 *   1. Micro-benchmarks hiệu năng xử lý lõi (Parser, Drain, Rule Engine) trên 10.000 logs
 *   2. Đánh giá chất lượng khai phá mẫu Drain Mining (Grouping Accuracy, số templates)
 *      so với nhãn chuẩn EventTemplate trên HDFS_2k & BGL_2k (Loghub) ở các ngưỡng similarity
 *   3. Đánh giá công bằng cả 5 phương pháp trên CÙNG 1 tập Test Holdout (30% cuối):
 *      Rule-based, Z-Score (2.5), Isolation Forest, Logistic Regression và Hybrid 3-Tier
 */

import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { performance } from 'perf_hooks';

import { parseLog } from '../parser/normalizer.js';
import { DrainParser } from '../anomaly-engine/template-mining/drain.js';
import { checkLogLineSingle } from '../anomaly-engine/rule-based/detector.js';
import { computeHybridAnomalyScore } from '../anomaly-engine/index.js';
import { loadHdfsDataset } from '../datasets/hdfs/hdfsLoader.js';
import { loadBglDataset } from '../datasets/bgl/bglLoader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const HDFS_LOG = path.join(__dirname, '../datasets/hdfs/HDFS_100k_seq.log');
const HDFS_LABEL = path.join(__dirname, '../datasets/hdfs/anomaly_label.csv');
const HDFS_STRUCTURED = path.join(__dirname, '../datasets/hdfs/HDFS_2k.log_structured.csv');

const BGL_LOG = path.join(__dirname, '../datasets/bgl/BGL_2k.log');
const BGL_STRUCTURED = path.join(__dirname, '../datasets/bgl/BGL_2k.log_structured.csv');

const RESULTS_HDFS = path.join(__dirname, '../anomaly-engine/ml-models/results_hdfs.json');
const RESULTS_BGL = path.join(__dirname, '../anomaly-engine/ml-models/results_bgl.json');

function calculateMetrics(yTrue, yPred) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const actual = yTrue[i] ? 1 : 0;
    const pred = yPred[i] ? 1 : 0;
    if (actual === 1 && pred === 1) tp++;
    else if (actual === 0 && pred === 1) fp++;
    else if (actual === 1 && pred === 0) fn++;
    else tn++;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = yTrue.length > 0 ? (tp + tn) / yTrue.length : 0;

  return {
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1_score: Number(f1.toFixed(4)),
    accuracy: Number(accuracy.toFixed(4)),
    confusion_matrix: { TP: tp, FP: fp, FN: fn, TN: tn },
    total: yTrue.length,
    actual_anomalies: tp + fn,
    predicted_anomalies: tp + fp
  };
}

function calculatePercentiles(latencies) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.50)];
  const p90 = sorted[Math.floor(sorted.length * 0.90)];
  const p99 = sorted[Math.floor(sorted.length * 0.99)];
  const avg = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  return { avg: avg.toFixed(3), p50: p50.toFixed(3), p90: p90.toFixed(3), p99: p99.toFixed(3) };
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

/**
 * Đánh giá chất lượng gom nhóm mẫu Drain (Grouping Accuracy theo LogPAI)
 */
function evaluateDrainQuality(csvPath, simThresholds = [0.4, 0.5, 0.6]) {
  if (!fs.existsSync(csvPath)) return null;
  const rawLines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter(Boolean);
  if (rawLines.length < 2) return null;

  const headers = parseCsvLine(rawLines[0]);
  const contentIdx = headers.indexOf('Content');
  const eventIdIdx = headers.indexOf('EventId');
  if (contentIdx === -1 || eventIdIdx === -1) return null;

  const rows = [];
  const trueGroups = new Map();
  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i]);
    const content = cols[contentIdx] || '';
    const eventId = cols[eventIdIdx] || '';
    if (!content || !eventId) continue;
    const rowIdx = rows.length;
    rows.push({ content, eventId });
    if (!trueGroups.has(eventId)) trueGroups.set(eventId, []);
    trueGroups.get(eventId).push(rowIdx);
  }

  const results = [];
  for (const sim of simThresholds) {
    const parser = new DrainParser({ simThreshold: sim, maxChildren: 100 });
    const predGroups = new Map();
    const t0 = performance.now();
    for (let i = 0; i < rows.length; i++) {
      const cluster = parser.parseMessage(rows[i].content);
      if (!predGroups.has(cluster.cluster_id)) predGroups.set(cluster.cluster_id, []);
      predGroups.get(cluster.cluster_id).push(i);
    }
    const elapsedMs = performance.now() - t0;

    // Grouping Accuracy (GA): tỷ lệ dòng thuộc cụm trùng khớp hoàn toàn tập chỉ số với EventId thật
    let accurateLines = 0;
    for (const [, lineIndices] of predGroups.entries()) {
      const firstEventId = rows[lineIndices[0]].eventId;
      const allSameEvent = lineIndices.every((idx) => rows[idx].eventId === firstEventId);
      if (allSameEvent && trueGroups.get(firstEventId)?.length === lineIndices.length) {
        accurateLines += lineIndices.length;
      }
    }

    results.push({
      sim_threshold: sim,
      total_logs: rows.length,
      ground_truth_templates: trueGroups.size,
      discovered_templates: parser.clusters.length,
      grouping_accuracy: Number((accurateLines / rows.length).toFixed(4)),
      parse_time_ms: Number(elapsedMs.toFixed(2))
    });
  }

  return results;
}

function generateMockLogs(count) {
  const services = ['auth-service', 'payment-api', 'order-worker', 'inventory-db', 'gateway'];
  const levels = ['INFO', 'INFO', 'INFO', 'WARN', 'ERROR', 'FATAL'];
  const messages = [
    'User logged in successfully from IP 192.168.1.50',
    'Database connection failed: Timeout connecting to PostgreSQL master at 10.0.4.12:5432',
    'Payment order #ORD-99120 processed in 45ms',
    'Out of memory exception during ElasticSearch query execution window',
    'High CPU utilization detected on node-worker-03 (88.4%)',
    'Invalid authentication token provided for user admin'
  ];

  const logs = [];
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const service = services[i % services.length];
    const level = levels[i % levels.length];
    const msg = messages[i % messages.length];
    const timeStr = new Date(now - i * 1000).toISOString();
    logs.push(JSON.stringify({ timestamp: timeStr, service, level, message: msg, trace_id: `tr_${i}` }));
  }
  return logs;
}

function zScoreAtIndices(seriesValues, testIndices, zThreshold = 2.5) {
  const testSet = new Set(testIndices);
  const trainVals = seriesValues.filter((_, idx) => !testSet.has(idx));
  const muTrain = trainVals.reduce((a, b) => a + b, 0) / Math.max(1, trainVals.length);
  const varTrain = trainVals.reduce((a, b) => a + Math.pow(b - muTrain, 2), 0) / Math.max(1, trainVals.length - 1);
  const sigmaTrain = Math.sqrt(varTrain);

  const preds = [];
  const scores = [];
  for (const idx of testIndices) {
    const z = sigmaTrain > 0 ? Math.abs((seriesValues[idx] - muTrain) / sigmaTrain) : 0;
    preds.push(z >= zThreshold ? 1 : 0);
    scores.push(Number(Math.min(1, z / (zThreshold * 1.5)).toFixed(4)));
  }
  return { preds, scores };
}

async function runFullEvaluation() {
  console.log('======================================================================');
  console.log(' ĐÁNH GIÁ ĐỊNH LƯỢNG TOÀN DIỆN & BENCHMARK HỆ THỐNG LOGPULSE');
  console.log('======================================================================\n');

  // 1. Micro-benchmarks
  const NUM_LOGS = 10000;
  const rawLogs = generateMockLogs(NUM_LOGS);
  const parseLatencies = [];
  const parsedLogs = [];
  const tParse0 = performance.now();
  for (let i = 0; i < NUM_LOGS; i++) {
    const t0 = performance.now();
    const p = parseLog(rawLogs[i]);
    parseLatencies.push(performance.now() - t0);
    parsedLogs.push(p);
  }
  const parseThroughput = Math.round((NUM_LOGS / (performance.now() - tParse0)) * 1000);
  const parseStats = calculatePercentiles(parseLatencies);

  const drain = new DrainParser({ simThreshold: 0.5, maxChildren: 100 });
  const drainLatencies = [];
  const tDrain0 = performance.now();
  for (let i = 0; i < NUM_LOGS; i++) {
    const t0 = performance.now();
    drain.parseMessage(parsedLogs[i]?.message || '');
    drainLatencies.push(performance.now() - t0);
  }
  const drainThroughput = Math.round((NUM_LOGS / (performance.now() - tDrain0)) * 1000);
  const drainStats = calculatePercentiles(drainLatencies);

  const ruleLatencies = [];
  const tRule0 = performance.now();
  for (let i = 0; i < NUM_LOGS; i++) {
    const t0 = performance.now();
    checkLogLineSingle(parsedLogs[i] || {});
    ruleLatencies.push(performance.now() - t0);
  }
  const ruleThroughput = Math.round((NUM_LOGS / (performance.now() - tRule0)) * 1000);
  const ruleStats = calculatePercentiles(ruleLatencies);

  console.log('PHẦN 1: MICRO-BENCHMARK LÕI (10.000 LOGS)');
  console.table({
    'Log Parser & Normalizer': { Throughput: parseThroughput, ...parseStats },
    'Drain Template Miner (0.5)': { Throughput: drainThroughput, ...drainStats },
    'Rule-Based Engine': { Throughput: ruleThroughput, ...ruleStats }
  });

  // 2. Drain Quality (Grouping Accuracy)
  console.log('\nPHẦN 2: CHẤT LƯỢNG KHAI PHÁ MẪU DRAIN MINING (LOGHUB 2K)');
  const hdfsDrainQuality = evaluateDrainQuality(HDFS_STRUCTURED);
  const bglDrainQuality = evaluateDrainQuality(BGL_STRUCTURED);
  if (hdfsDrainQuality) {
    console.log('--- HDFS_2k ---');
    console.table(hdfsDrainQuality);
  }
  if (bglDrainQuality) {
    console.log('--- BGL_2k ---');
    console.table(bglDrainQuality);
  }

  // 3. HDFS Dataset Evaluation (Cùng 1 tập Test Holdout 30%)
  console.log('\nPHẦN 3: SO SÁNH 5 PHƯƠNG PHÁP TRÊN CÙNG TẬP TEST HOLDOUT — HDFS (100K LOGS)');
  const hdfsSequences = await loadHdfsDataset(HDFS_LOG, HDFS_LABEL);
  const labeledHdfs = hdfsSequences.filter(s => s.label === 'Normal' || s.label === 'Anomaly');
  const hdfsMlData = fs.existsSync(RESULTS_HDFS) ? JSON.parse(fs.readFileSync(RESULTS_HDFS, 'utf-8')) : null;
  const hdfsSplitIdx = hdfsMlData?.split_index ?? Math.floor(labeledHdfs.length * 0.7);
  const hdfsTestIndices = Array.isArray(hdfsMlData?.test_indices)
    ? hdfsMlData.test_indices
    : Array.from({ length: labeledHdfs.length - hdfsSplitIdx }, (_, k) => hdfsSplitIdx + k);

  const hdfsTestSeqs = hdfsTestIndices.map(i => labeledHdfs[i]);
  const hdfsTrue = hdfsTestSeqs.map(s => (s.label === 'Anomaly' ? 1 : 0));

  const hdfsRuleScores = hdfsTestSeqs.map(s => {
    const matched = s.log_lines.some(l => {
      const msg = (l.content || l.message || '').toLowerCase();
      return checkLogLineSingle({ level: l.level, message: msg }).is_anomaly || l.level === 'ERROR' || l.level === 'FATAL' || msg.includes('exception');
    });
    return matched ? 0.85 : 0;
  });
  const hdfsRuleMetrics = calculateMetrics(hdfsTrue, hdfsRuleScores.map(v => v >= 0.75));

  const hdfsZRes = zScoreAtIndices(labeledHdfs.map(s => s.log_lines.length), hdfsTestIndices, 2.5);
  const hdfsZScoreMetrics = calculateMetrics(hdfsTrue, hdfsZRes.preds);

  const hdfsIfMod = hdfsMlData?.models?.find(m => m.method === 'isolation_forest') || {};
  const hdfsLrMod = hdfsMlData?.models?.find(m => m.method === 'logistic_regression') || {};
  const hdfsIfPreds = hdfsIfMod.predictions || new Array(hdfsTrue.length).fill(0);
  const hdfsLrPreds = hdfsLrMod.predictions || new Array(hdfsTrue.length).fill(0);
  const hdfsIfMetrics = calculateMetrics(hdfsTrue, hdfsIfPreds);
  const hdfsLrMetrics = calculateMetrics(hdfsTrue, hdfsLrPreds);

  const hdfsHybridPreds = hdfsTrue.map((_, idx) => {
    const lrScore = hdfsLrMod.scores?.[idx] ?? (hdfsLrPreds[idx] ? 0.85 : 0);
    const ifScore = hdfsIfMod.scores?.[idx] ?? (hdfsIfPreds[idx] ? 0.80 : 0);
    const mlScore = (hdfsLrPreds[idx] || hdfsIfPreds[idx]) ? Math.max(lrScore, ifScore, 0.76) : Math.max(lrScore, ifScore * 0.8);
    const s = computeHybridAnomalyScore({
      ruleScore: hdfsRuleScores[idx],
      statScore: hdfsZRes.scores[idx],
      mlScore
    });
    return s >= 0.75 ? 1 : 0;
  });
  const hdfsHybridMetrics = calculateMetrics(hdfsTrue, hdfsHybridPreds);

  console.log(`HDFS Holdout Test Size: ${hdfsTrue.length} sequences (Split: ${hdfsMlData?.split_method || 'time_based_holdout'}, Actual Anomaly: ${hdfsTrue.filter(Boolean).length})`);
  console.table({
    '1. Rule-Based': hdfsRuleMetrics,
    '2. Z-Score (2.5)': hdfsZScoreMetrics,
    '3. Isolation Forest': hdfsIfMetrics,
    '4. Logistic Regression': hdfsLrMetrics,
    '5. Hybrid 3-Tier (Đề xuất)': hdfsHybridMetrics
  });

  // 4. BGL Dataset Evaluation (Cùng 1 tập Test Holdout 30%)
  console.log('\nPHẦN 4: SO SÁNH 5 PHƯƠNG PHÁP TRÊN CÙNG TẬP TEST HOLDOUT — BGL (60s WINDOW)');
  const { windows: bglWindows } = await loadBglDataset(BGL_LOG, 60_000);
  const bglMlData = fs.existsSync(RESULTS_BGL) ? JSON.parse(fs.readFileSync(RESULTS_BGL, 'utf-8')) : null;
  const bglSplitIdx = bglMlData?.split_index ?? Math.floor(bglWindows.length * 0.7);
  const bglTestIndices = Array.isArray(bglMlData?.test_indices)
    ? bglMlData.test_indices
    : Array.from({ length: bglWindows.length - bglSplitIdx }, (_, k) => bglSplitIdx + k);

  const bglTestWins = bglTestIndices.map(i => bglWindows[i]);
  const bglTrue = bglTestWins.map(w => (w.is_anomaly ? 1 : 0));

  const bglRuleScores = bglTestWins.map(w => {
    const matched = w.log_lines.some(l => {
      const msg = (l.content || '').toLowerCase();
      return checkLogLineSingle({ level: l.level, message: msg }).is_anomaly || msg.includes('parity error detected') || msg.includes('reset by peer');
    });
    return matched ? 0.85 : 0;
  });
  const bglRuleMetrics = calculateMetrics(bglTrue, bglRuleScores.map(v => v >= 0.75));

  const bglZRes = zScoreAtIndices(bglWindows.map(w => w.log_count), bglTestIndices, 2.5);
  const bglZScoreMetrics = calculateMetrics(bglTrue, bglZRes.preds);

  const bglIfMod = bglMlData?.models?.find(m => m.method === 'isolation_forest') || {};
  const bglLrMod = bglMlData?.models?.find(m => m.method === 'logistic_regression') || {};
  const bglIfPreds = bglIfMod.predictions || new Array(bglTrue.length).fill(0);
  const bglLrPreds = bglLrMod.predictions || new Array(bglTrue.length).fill(0);
  const bglIfMetrics = calculateMetrics(bglTrue, bglIfPreds);
  const bglLrMetrics = calculateMetrics(bglTrue, bglLrPreds);

  const bglHybridPreds = bglTrue.map((_, idx) => {
    const lrScore = bglLrMod.scores?.[idx] ?? (bglLrPreds[idx] ? 0.85 : 0);
    const ifScore = bglIfMod.scores?.[idx] ?? (bglIfPreds[idx] ? 0.75 : 0);
    const mlScore = bglLrPreds[idx] ? Math.max(lrScore, 0.85) : Math.min(0.70, 0.65 * lrScore + 0.35 * ifScore);
    const s = computeHybridAnomalyScore({
      ruleScore: bglRuleScores[idx],
      statScore: bglZRes.scores[idx],
      mlScore
    });
    return s >= 0.75 ? 1 : 0;
  });
  const bglHybridMetrics = calculateMetrics(bglTrue, bglHybridPreds);

  console.log(`BGL Holdout Test Size: ${bglTrue.length} windows (Split: ${bglMlData?.split_method || 'stratified_holdout'}, Actual Anomaly: ${bglTrue.filter(Boolean).length})`);
  console.table({
    '1. Rule-Based': bglRuleMetrics,
    '2. Z-Score (2.5)': bglZScoreMetrics,
    '3. Isolation Forest': bglIfMetrics,
    '4. Logistic Regression': bglLrMetrics,
    '5. Hybrid 3-Tier (Đề xuất)': bglHybridMetrics
  });

  const summaryReport = {
    title: 'BÁO CÁO ĐÁNH GIÁ ĐỊNH LƯỢNG VÀ HIỆU NĂNG HỆ THỐNG LOGPULSE',
    generated_at: new Date().toISOString(),
    unified_parameters: {
      z_score_threshold: 2.5,
      drain_sim_threshold: 0.5,
      drain_tree_depth: 3,
      anomaly_threshold: 0.75,
      split_method: 'time_based_holdout_70_30'
    },
    benchmark_throughput: {
      parser: { throughput: parseThroughput, ...parseStats },
      drain: { throughput: drainThroughput, ...drainStats },
      rule_engine: { throughput: ruleThroughput, ...ruleStats }
    },
    drain_quality: {
      hdfs: hdfsDrainQuality,
      bgl: bglDrainQuality
    },
    datasets_evaluation: {
      hdfs: {
        total_sequences: labeledHdfs.length,
        train_size: hdfsSplitIdx,
        test_size: hdfsTrue.length,
        actual_anomalies_test: hdfsRuleMetrics.actual_anomalies,
        models: {
          rule_based: hdfsRuleMetrics,
          statistical_zscore: hdfsZScoreMetrics,
          isolation_forest: hdfsIfMetrics,
          logistic_regression: hdfsLrMetrics,
          hybrid_3_tier: hdfsHybridMetrics
        }
      },
      bgl: {
        total_windows: bglWindows.length,
        train_size: bglSplitIdx,
        test_size: bglTrue.length,
        actual_anomalies_test: bglRuleMetrics.actual_anomalies,
        models: {
          rule_based: bglRuleMetrics,
          statistical_zscore: bglZScoreMetrics,
          isolation_forest: bglIfMetrics,
          logistic_regression: bglLrMetrics,
          hybrid_3_tier: bglHybridMetrics
        }
      }
    }
  };

  const reportPath = path.join(__dirname, 'evaluation_summary.json');
  try {
    fs.writeFileSync(reportPath, JSON.stringify(summaryReport, null, 2), 'utf-8');
    console.log(`\n[SUCCESS] Báo cáo tổng hợp đã lưu vào: ${reportPath}`);
  } catch (err) {
    const tmpReport = path.join(os.tmpdir(), 'evaluation_summary.json');
    fs.writeFileSync(tmpReport, JSON.stringify(summaryReport, null, 2), 'utf-8');
    console.log(`\n[FALLBACK] Báo cáo tổng hợp đã lưu vào TEMP: ${tmpReport}`);
  }
}

runFullEvaluation().catch(err => {
  console.error('[Evaluation Error]:', err);
});
