# Graph Report - DATN  (2026-12-18)

## Corpus Check
- 109 files · ~704,962 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 807 nodes · 2018 edges · 33 communities (31 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ee50a54a`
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
- incidentService.js
- search-api/index.js
- pushService.js
- rule-based/detector.js
- expo
- stream_real_hdfs.js
- sqlite.js
- DrainParser
- opensearchQueries.js
- cronService.js
- alertService.js
- full_evaluation.js
- normalizer.js
- anomaly-engine/index.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- ref_fs
- log_generator.js
- e2e_and_fault_benchmark.js
- parser/index.js
- api_security.test.js
- aiService.js
- statistical/detector.js
- pipelineMetrics.js

## God Nodes (most connected - your core abstractions)
1. `useTheme()` - 45 edges
2. `App()` - 31 edges
3. `apiClient()` - 28 edges
4. `useAuth()` - 28 edges
5. `react-native` - 26 edges
6. `lucide-react-native` - 20 edges
7. `ghiNhatKyHeThong()` - 18 edges
8. `react-native-safe-area-context` - 18 edges
9. `useToast()` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/alertService.js → BE/database/sqlite.js
- `addIncidentNote()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `assignIncident()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `checkAndEscalateOverdueIncidents()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `updateIncidentStatus()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js

## Import Cycles
- None detected.

## Communities (33 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.05
Nodes (101): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), setSessionExpiredHandler(), CURRENT_LAN_IP, DEFAULT_API_BASE (+93 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (45): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, express@^4.19.2, ioredis@^5.3.2, jsonwebtoken@^9.0.3 (+37 more)

### Community 2 - "authService.js"
Cohesion: 0.22
Nodes (14): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+6 more)

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.06
Nodes (75): App(), getServiceHealth(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+67 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (38): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+30 more)

### Community 6 - "FE/package.json"
Cohesion: 0.08
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "incidentService.js"
Cohesion: 0.26
Nodes (15): addIncidentNote(), assignIncident(), backfillIncidentSnapshot(), buildIncidentGroupKey(), checkAndEscalateOverdueIncidents(), correlateAnomalyToIncident(), enrichAnomaliesWithIncidentState(), getIncidentState() (+7 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.08
Nodes (30): db, aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, broadcastNewLog(), corsOptions (+22 more)

### Community 9 - "pushService.js"
Cohesion: 0.16
Nodes (15): getPushTokens(), removePushToken(), dotenv@^16.4.5, __dirname, uploadAvatarToCloudinary(), emitSreChatMessage(), base64UrlEncode(), __dirname (+7 more)

### Community 10 - "rule-based/detector.js"
Cohesion: 0.26
Nodes (11): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectMaliciousPayload(), detectRuleBased(), getEffectiveKeywords(), MALICIOUS_PATTERNS (+3 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 13 - "sqlite.js"
Cohesion: 0.14
Nodes (17): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+9 more)

### Community 14 - "DrainParser"
Cohesion: 0.24
Nodes (6): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain()

### Community 15 - "opensearchQueries.js"
Cohesion: 0.14
Nodes (33): danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo(), buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats() (+25 more)

### Community 17 - "cronService.js"
Cohesion: 0.29
Nodes (13): ghiLichSuCron(), cronConfig, generate24hDigestData(), initCronJobs(), loadCronConfigFromSqlite(), reloadCronJobs(), runLogRetentionCleanup(), runSlaEscalationCheck() (+5 more)

### Community 18 - "alertService.js"
Cohesion: 0.19
Nodes (21): alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), checkDeduplication(), dispatchAlerts(), escapeHtml() (+13 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.17
Nodes (15): BGL_LOG, BGL_STRUCTURED, calculateMetrics(), calculatePercentiles(), __dirname, evaluateDrainQuality(), generateMockLogs(), HDFS_LABEL (+7 more)

### Community 20 - "normalizer.js"
Cohesion: 0.20
Nodes (17): app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), luuLogDuPhong(), logParserWorker, ENV_ALIASES, generateLogHashId() (+9 more)

### Community 21 - "anomaly-engine/index.js"
Cohesion: 0.20
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.25
Nodes (8): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, main(), OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.27
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 25 - "ref_fs"
Cohesion: 0.28
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 26 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 27 - "e2e_and_fault_benchmark.js"
Cohesion: 0.11
Nodes (11): calcStats(), __dirname, runE2EAndFaultBenchmark(), testDbPath, __dirname, tempDbPath, TEST_CASES, children (+3 more)

### Community 28 - "parser/index.js"
Cohesion: 0.15
Nodes (15): computeHybridAnomalyScore(), refreshDynamicKeywords(), errorRateTracker, logBuffer, saveBatch(), LOG_QUEUE_NAME, PARSER_CONFIG, REALTIME_LOG_CHANNEL (+7 more)

### Community 29 - "api_security.test.js"
Cohesion: 0.12
Nodes (6): createBatchBuffer(), add(), flush(), execFileAsync, testDbPath, ./database/sqlite.js

### Community 30 - "aiService.js"
Cohesion: 0.23
Nodes (15): maskSensitiveData(), sanitizeLogMessage(), buildLiveIncidentAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput() (+7 more)

### Community 31 - "statistical/detector.js"
Cohesion: 0.50
Nodes (7): buildTimeSeries(), createErrorRateTracker(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 32 - "pipelineMetrics.js"
Cohesion: 0.39
Nodes (7): calculateAvgLatency(), calculateThroughput(), checkCollector(), checkOpenSearch(), getPipelineHealth(), latencySamples, secondBuckets

## Knowledge Gaps
- **2 isolated node(s):** `./database/sqlite.js`, `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 245 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dotenv` connect `pushService.js` to `BE/package.json`, `authService.js`, `search-api/index.js`, `opensearchQueries.js`, `cronService.js`, `alertService.js`, `normalizer.js`, `anomaly-engine/index.js`, `e2e_and_fault_benchmark.js`, `parser/index.js`, `aiService.js`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **What connects `./database/sqlite.js`, `RFC-3164` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.05431515671962216 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `App.jsx` to `FE/package.json`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05410628019323672 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0707070707070707 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06472564389697648 - nodes in this community are weakly interconnected._