# Graph Report - DATN  (2026-12-17)

## Corpus Check
- 109 files · ~702,187 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 792 nodes · 1985 edges · 27 communities (25 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 22 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ecdb9ab5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useTheme
- BE/package.json
- authService.js
- ml_api.py
- App.jsx
- Mobile/package.json
- FE/package.json
- queue/config.js
- search-api/index.js
- pushService.js
- rule-based/detector.js
- expo
- log_generator.js
- sqlite.js
- DrainParser
- opensearchQueries.js
- cronService.js
- alertService.js
- full_evaluation.js
- aiService.js
- anomaly-engine/index.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- e2e_and_fault_benchmark.js
- stream_real_hdfs.js

## God Nodes (most connected - your core abstractions)
1. `useTheme()` - 45 edges
2. `App()` - 29 edges
3. `apiClient()` - 28 edges
4. `useAuth()` - 28 edges
5. `react-native` - 26 edges
6. `lucide-react-native` - 20 edges
7. `ghiNhatKyHeThong()` - 18 edges
8. `react-native-safe-area-context` - 18 edges
9. `useToast()` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `saveBatch()` --calls--> `runAnomalyDetection()`  [EXTRACTED]
  BE/parser/index.js → BE/anomaly-engine/index.js
- `saveBatch()` --calls--> `bulkIndexLogs()`  [EXTRACTED]
  BE/parser/index.js → BE/storage/opensearch.js
- `logParserWorker` --calls--> `checkLogLineSingle()`  [EXTRACTED]
  BE/parser/index.js → BE/anomaly-engine/rule-based/detector.js
- `indexLogDocument()` --calls--> `luuLogDuPhong()`  [EXTRACTED]
  BE/storage/opensearch.js → BE/database/sqlite.js
- `initCronJobs()` --calls--> `replayPendingFallbackLogs()`  [EXTRACTED]
  BE/search-api/cronService.js → BE/storage/opensearch.js

## Import Cycles
- None detected.

## Communities (27 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (99): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+91 more)

### Community 1 - "BE/package.json"
Cohesion: 0.06
Nodes (43): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, cors@^2.8.5, express@^4.19.2, ioredis@^5.3.2, jsonwebtoken@^9.0.3, node-cron@^4.6.0 (+35 more)

### Community 2 - "authService.js"
Cohesion: 0.22
Nodes (15): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+7 more)

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.07
Nodes (73): App(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast(), AdminSettingsModal() (+65 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (39): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+31 more)

### Community 6 - "FE/package.json"
Cohesion: 0.08
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "queue/config.js"
Cohesion: 0.10
Nodes (24): computeHybridAnomalyScore(), refreshDynamicKeywords(), bullmq@^5.1.0, createBatchBuffer(), add(), flush(), logBuffer, saveBatch() (+16 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.08
Nodes (30): db, aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, broadcastNewLog(), corsOptions (+22 more)

### Community 9 - "pushService.js"
Cohesion: 0.16
Nodes (15): getPushTokens(), removePushToken(), dotenv@^16.4.5, __dirname, uploadAvatarToCloudinary(), emitSreChatMessage(), base64UrlEncode(), __dirname (+7 more)

### Community 10 - "rule-based/detector.js"
Cohesion: 0.23
Nodes (11): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectMaliciousPayload(), detectRuleBased(), getEffectiveKeywords(), MALICIOUS_PATTERNS (+3 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 13 - "sqlite.js"
Cohesion: 0.14
Nodes (17): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+9 more)

### Community 14 - "DrainParser"
Cohesion: 0.24
Nodes (7): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), vectorizeWithFrozenVocab()

### Community 15 - "opensearchQueries.js"
Cohesion: 0.14
Nodes (32): danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo(), buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats() (+24 more)

### Community 17 - "cronService.js"
Cohesion: 0.29
Nodes (13): ghiLichSuCron(), cronConfig, generate24hDigestData(), initCronJobs(), reloadCronJobs(), runLogRetentionCleanup(), runSlaEscalationCheck(), sendDailyDigestReport() (+5 more)

### Community 18 - "alertService.js"
Cohesion: 0.19
Nodes (21): alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), checkDeduplication(), dispatchAlerts(), escapeHtml() (+13 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.17
Nodes (15): BGL_LOG, BGL_STRUCTURED, calculateMetrics(), calculatePercentiles(), __dirname, evaluateDrainQuality(), generateMockLogs(), HDFS_LABEL (+7 more)

### Community 20 - "aiService.js"
Cohesion: 0.07
Nodes (46): app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), luuLogDuPhong(), logParserWorker, ENV_ALIASES, generateLogHashId() (+38 more)

### Community 21 - "anomaly-engine/index.js"
Cohesion: 0.21
Nodes (15): callMlPredict(), __dirname, DRAIN_WORKER_PATH, __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS, runAnomalyDetection() (+7 more)

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.17
Nodes (11): exportVectorsForML(), sequenceToVector(), vectorizeDataset(), buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE (+3 more)

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.27
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 27 - "e2e_and_fault_benchmark.js"
Cohesion: 0.09
Nodes (18): calcStats(), __dirname, runE2EAndFaultBenchmark(), testDbPath, __dirname, tempDbPath, TEST_CASES, bglPath (+10 more)

### Community 29 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 238 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dotenv` connect `pushService.js` to `BE/package.json`, `authService.js`, `queue/config.js`, `search-api/index.js`, `opensearchQueries.js`, `cronService.js`, `alertService.js`, `aiService.js`, `anomaly-engine/index.js`, `e2e_and_fault_benchmark.js`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.05572139303482587 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `App.jsx` to `FE/package.json`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.056025369978858354 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0696969696969697 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.065684899485741 - nodes in this community are weakly interconnected._