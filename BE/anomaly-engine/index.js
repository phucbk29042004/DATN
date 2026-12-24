// Anomaly Engine — điều phối 3 tầng phát hiện (Rule, Z-Score, ML) và tính điểm hybrid
/**
 * Anomaly Engine — Entry Point
 * =============================
 * Tích hợp cả 3 tầng phát hiện bất thường:
 *   1. Rule-based
 *   2. Statistical (Z-Score + Moving Average)
 *   3. Template Mining (Drain) + Vectorize → gọi Python ML API (ml_api.py) để predict real-time
 *
 * Cách hoạt động của Tầng 3 (ML real-time):
 *   - Node.js dùng Drain để vectorize chuỗi log thành feature vector
 *   - Gọi HTTP POST tới Python FastAPI (ml_api.py) tại ML_API_URL
 *   - Nhận kết quả { is_anomaly, anomaly_score, method } và trả về
 *
 * Khởi động ML API (cần chạy trước):
 *   pip install fastapi uvicorn scikit-learn joblib numpy
 *   python anomaly-engine/ml-models/ml_api.py
 */

import { detectRuleBased } from './rule-based/detector.js';
import { detectStatistical } from './statistical/detector.js';
import { vectorizeDataset, vectorizeWithFrozenVocab } from './template-mining/vectorizer.js';
import { writeFileSync, existsSync, readFileSync } from 'fs';
import { Worker as WorkerThread } from 'worker_threads';
import { fileURLToPath } from 'url';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DRAIN_WORKER_PATH = path.join(__dirname, 'drain_worker.js');
const FROZEN_VOCAB_PATH = path.join(__dirname, 'ml-models', 'drain_vocab.json');

const ML_API_URL = process.env.ML_API_URL || 'http://localhost:8000';
const ML_API_TIMEOUT_MS = parseInt(process.env.ML_API_TIMEOUT_MS || '3000', 10);

function loadFrozenVocab() {
  try {
    if (existsSync(FROZEN_VOCAB_PATH)) {
      const parsed = JSON.parse(readFileSync(FROZEN_VOCAB_PATH, 'utf-8'));
      return Array.isArray(parsed.templates) ? parsed.templates : [];
    }
  } catch (err) {
    console.warn(`[Anomaly Engine] Không thể đọc drain_vocab.json: ${err.message}`);
  }
  return [];
}

/**
 * Chạy Drain vectorization trong Worker Thread riêng để không block Event Loop.
 *
 * @param {Array} sequences
 * @param {Object} drainOptions
 * @returns {Promise<{ X, y, templateIds, templates }>}
 */
function vectorizeInWorker(sequences, drainOptions = {}) {
  return new Promise((resolve, reject) => {
    const worker = new WorkerThread(DRAIN_WORKER_PATH, {
      workerData: { sequences, drainOptions }
    });

    worker.on('message', (result) => {
      if (result.success) {
        resolve(result);
      } else {
        reject(new Error(result.error));
      }
    });

    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) reject(new Error(`Drain Worker Thread thoát với code ${code}`));
    });
  });
}


/**
 * Gọi Python ML API để predict anomaly từ feature vector.
 * Trả về null nếu ML service không khả dụng (graceful degradation).
 *
 * @param {number[]} vector - Event Count Vector từ Drain vectorizer
 * @returns {Promise<{is_anomaly: boolean, anomaly_score: number, method: string} | null>}
 */
async function callMlPredict(vector) {
  if (!vector || vector.length === 0) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ML_API_TIMEOUT_MS);

    const response = await fetch(`${ML_API_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vector }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      console.warn(`[Anomaly Engine] ML API trả về lỗi HTTP ${response.status}`);
      return null;
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      console.warn(`[Anomaly Engine] ML API timeout sau ${ML_API_TIMEOUT_MS}ms — bỏ qua.`);
    } else {
      console.warn(`[Anomaly Engine] Không kết nối được ML API (${ML_API_URL}): ${err.message}`);
    }
    return null;
  }
}

/**
 * Tính điểm bất thường tổng hợp 3 tầng:
 *   S_hybrid = min(1, max(S_rule, 0.35*S_rule + 0.25*S_stat + 0.40*S_ml, S_ml))
 */
// P4.1 Công thức tổng hợp điểm bất thường Hybrid 3 tầng
export function computeHybridAnomalyScore({ ruleScore = 0, statScore = 0, mlScore = 0 } = {}) {
  const r = Math.max(0, Math.min(1, Number(ruleScore) || 0));
  const s = Math.max(0, Math.min(1, Number(statScore) || 0));
  const m = Math.max(0, Math.min(1, Number(mlScore) || 0));
  const weighted = 0.35 * r + 0.25 * s + 0.40 * m;
  return Number(Math.min(1, Math.max(r, weighted, m)).toFixed(4));
}

/**
 * Chạy phân tích bất thường đầy đủ 3 tầng trên một tập logs.
 *
 * @param {Array<Object>} logs         - Danh sách log đã chuẩn hóa (Standard Schema)
 * @param {Object} options
 * @param {string} options.service     - Tên service (để thống kê)
 * @param {number} options.errorThreshold - Ngưỡng Rule-based (mặc định 10)
 * @param {number} options.bucketMs    - Time bucket cho statistical (mặc định 60000ms)
 * @param {number} options.zThreshold  - Ngưỡng Z-Score (mặc định 2.5)
 * @param {Object} options.errorRate   - Kết quả createErrorRateTracker().record() khi chạy realtime (thay cho thống kê trong lô)
 */
// P4.2 Điều phối phát hiện bất thường 3 tầng (Rule -> Z-Score -> ML)
export async function runAnomalyDetection(logs, {
  service = 'unknown',
  errorThreshold = 10,
  bucketMs = 60_000,
  zThreshold = 2.5,
  errorRate = null
} = {}) {
  const startTime = Date.now();

  const results = {
    service,
    analyzed_at: new Date().toISOString(),
    log_count: logs.length,
    detections: {}
  };

  // --- Tầng 1: Rule-based ---
  results.detections.rule_based = detectRuleBased(logs, { errorThreshold, windowMs: bucketMs });
  // Luật tần suất phải đếm theo phút xuyên nhiều lô (mỗi lô chỉ ~10 log nên đếm trong lô gần như không bao giờ đạt ngưỡng)
  if (errorRate && typeof errorRate.count === 'number' && errorRate.count >= errorThreshold) {
    const rb = results.detections.rule_based;
    rb.is_anomaly = true;
    rb.reasons = [
      ...(rb.reasons || []),
      `Tần suất log lỗi cao: ${errorRate.count} ERROR/FATAL trong phút hiện tại (ngưỡng: ${errorThreshold})`
    ];
  }

  // --- Tầng 2: Statistical ---
  results.detections.statistical = errorRate || detectStatistical(logs, {
    bucketMs,
    filterLevel: 'ERROR',
    zThreshold
  });

  // --- Tầng 3: Template Mining (Drain) + ML Prediction real-time ---
  const frozenVocab = loadFrozenVocab();
  let featureVector = [];
  let templates = [];
  let mlNotApplicable = false;

  if (frozenVocab.length > 0) {
    const frozenRes = vectorizeWithFrozenVocab(logs, frozenVocab);
    featureVector = frozenRes.vector;
    // Bộ mẫu/mô hình chỉ học trên BGL: mọi dòng đều là mẫu lạ thì vector toàn 0, chấm điểm sẽ vô nghĩa
    mlNotApplicable = logs.length > 0 && frozenRes.unknownCount >= logs.length;
    templates = frozenRes.matchedTemplates.map((tpl, idx) => ({ id: idx + 1, template: tpl }));
  } else {
    const singleSequence = [{ log_lines: logs, is_anomaly: false }];
    const workerRes = await vectorizeInWorker(singleSequence).catch(err => {
      console.warn(`[Anomaly Engine] Drain Worker lỗi, fallback sync: ${err.message}`);
      return vectorizeDataset(singleSequence);
    });
    featureVector = workerRes.X[0] || [];
    templates = workerRes.templates || [];
  }

  // Gọi Python ML API để predict (graceful: nếu service down thì bỏ qua)
  const mlResult = mlNotApplicable ? null : await callMlPredict(featureVector);

  results.detections.template_mining = {
    templates_found: templates.length,
    templates: templates.slice(0, 20),
    feature_vector: featureVector,
    ml_prediction: mlResult
      ? {
          is_anomaly: mlResult.is_anomaly,
          anomaly_score: mlResult.anomaly_score,
          method: mlResult.method,
        }
      : { is_anomaly: false, anomaly_score: 0, method: mlNotApplicable ? 'ml_not_applicable' : 'ml_api_unavailable' }
  };

  // Tổng hợp kết quả: anomaly nếu bất kỳ tầng nào phát hiện
  const anyAnomaly =
    results.detections.rule_based.is_anomaly ||
    results.detections.statistical.is_anomaly ||
    (mlResult?.is_anomaly ?? false);

  results.is_anomaly = anyAnomaly;
  results.detection_latency_ms = Date.now() - startTime;

  return results;
}

/**
 * Xuất feature vectors của một dataset (HDFS/BGL sequences) ra file JSON
 * để script Python (train_and_evaluate.py) có thể đọc và huấn luyện ML model.
 *
 * @param {Array<Object>} sequences   - Sequences với log_lines & is_anomaly
 * @param {string} outputPath         - Đường dẫn file JSON output
 * @param {string} datasetName        - Tên dataset ("hdfs" | "bgl")
 */
export function exportVectorsForML(sequences, outputPath, datasetName = 'unknown') {
  console.log(`[Anomaly Engine] Đang vectorize ${sequences.length} sequences với Drain...`);
  const { X, y, templates } = vectorizeDataset(sequences);

  const output = {
    dataset: datasetName,
    total_sequences: sequences.length,
    template_count: templates.length,
    feature_dim: X[0]?.length || 0,
    X,
    y
  };

  writeFileSync(outputPath, JSON.stringify(output), 'utf-8');
  console.log(`[Anomaly Engine] Đã xuất vectors ra: ${outputPath}`);
  console.log(`  → ${sequences.length} sequences | ${templates.length} templates | vector dim: ${X[0]?.length || 0}`);
  console.log(`  → Anomaly: ${y.filter(v => v === 1).length} | Normal: ${y.filter(v => v === 0).length}`);
}
