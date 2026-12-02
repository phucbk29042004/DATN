# Graph Report - DATN  (2026-12-02)

## Corpus Check
- 104 files · ~125,610 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 742 nodes · 1797 edges · 34 communities (31 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4f890cde`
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
- parser/index.js
- search-api/index.js
- pushService.js
- aiService.js
- expo
- anomaly-engine/index.js
- sqlite.js
- scripts
- opensearchQueries.js
- incidentService.js
- alertService.js
- full_evaluation.js
- rule-based/detector.js
- DrainParser
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- dotenv
- ref_path
- statistical/detector.js
- stream_real_hdfs.js
- log_generator.js
- pipelineMetrics.js
- api_security.test.js
- parseLog
- opensearch.js

## God Nodes (most connected - your core abstractions)
1. `react` - 47 edges
2. `useTheme()` - 45 edges
3. `App()` - 29 edges
4. `apiClient()` - 28 edges
5. `useAuth()` - 28 edges
6. `react-native` - 26 edges
7. `lucide-react-native` - 20 edges
8. `react-native-safe-area-context` - 18 edges
9. `useToast()` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `buildLiveIncidentAiContext()` --calls--> `backfillIncidentSnapshot()`  [EXTRACTED]
  BE/search-api/aiService.js → BE/search-api/incidentService.js
- `runFullEvaluation()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/full_evaluation.js → BE/anomaly-engine/template-mining/drain.js
- `runBenchmark()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/pipeline_benchmark.js → BE/anomaly-engine/template-mining/drain.js
- `MainTabNavigator()` --calls--> `CustomTabBar()`  [EXTRACTED]
  Mobile/src/navigation/MainTabNavigator.js → Mobile/src/components/CustomTabBar.js
- `RootNavigator()` --calls--> `AppStackNavigator()`  [EXTRACTED]
  Mobile/src/navigation/RootNavigator.js → Mobile/src/navigation/AppStackNavigator.js

## Import Cycles
- None detected.

## Communities (34 total, 3 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (100): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+92 more)

### Community 1 - "BE/package.json"
Cohesion: 0.11
Nodes (24): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, cors@^2.8.5, ioredis@^5.3.2, jsonwebtoken@^9.0.3, node-cron@^4.6.0, nodemailer@^10.3.1 (+16 more)

### Community 2 - "authService.js"
Cohesion: 0.22
Nodes (15): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+7 more)

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.06
Nodes (73): App(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast(), AdminSettingsModal() (+65 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (38): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+30 more)

### Community 6 - "FE/package.json"
Cohesion: 0.08
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "parser/index.js"
Cohesion: 0.16
Nodes (14): refreshDynamicKeywords(), bullmq@^5.1.0, addToBuffer(), flushBuffer(), logBuffer, logParserWorker, LOG_QUEUE_NAME, REALTIME_LOG_CHANNEL (+6 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.08
Nodes (30): db, aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, broadcastNewLog(), corsOptions (+22 more)

### Community 9 - "pushService.js"
Cohesion: 0.29
Nodes (11): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), loadFirebaseCredentials() (+3 more)

### Community 10 - "aiService.js"
Cohesion: 0.24
Nodes (12): buildLiveIncidentAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS, __dirname (+4 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "anomaly-engine/index.js"
Cohesion: 0.17
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 13 - "sqlite.js"
Cohesion: 0.18
Nodes (11): DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo(), luuTinNhanNoiBo() (+3 more)

### Community 14 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, benchmark, benchmark:full, generate:logs, generate:vectors-bgl, generate:vectors-hdfs, ml:train-bgl, ml:train-hdfs (+9 more)

### Community 15 - "opensearchQueries.js"
Cohesion: 0.19
Nodes (23): buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies() (+15 more)

### Community 17 - "incidentService.js"
Cohesion: 0.29
Nodes (11): addIncidentNote(), assignIncident(), backfillIncidentSnapshot(), enrichAnomaliesWithIncidentState(), getIncidentState(), getIncidentStmt, getNotesStmt, getTrackedIncidentRecords() (+3 more)

### Community 18 - "alertService.js"
Cohesion: 0.13
Nodes (30): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), checkDeduplication(), dispatchAlerts() (+22 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.24
Nodes (10): BGL_LOG, calculateMetrics(), calculatePercentiles(), __dirname, generateMockLogs(), HDFS_LABEL, HDFS_LOG, RESULTS_BGL (+2 more)

### Community 20 - "rule-based/detector.js"
Cohesion: 0.26
Nodes (9): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectRuleBased(), getEffectiveKeywords(), calculatePercentiles(), generateMockLogs() (+1 more)

### Community 21 - "DrainParser"
Cohesion: 0.23
Nodes (8): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), sequenceToVector(), vectorizeWithFrozenVocab()

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.24
Nodes (7): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.27
Nodes (8): __dirname, LABEL_FILE, LOG_FILE, OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels(), parseHdfsLogFile()

### Community 26 - "dotenv"
Cohesion: 0.22
Nodes (7): app, VALID_LEVELS, dotenv@^16.4.5, express@^4.19.2, rawLogsQueue, dotenv, express

### Community 27 - "ref_path"
Cohesion: 0.11
Nodes (13): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run(), children (+5 more)

### Community 28 - "statistical/detector.js"
Cohesion: 0.62
Nodes (6): buildTimeSeries(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 29 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 30 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 31 - "pipelineMetrics.js"
Cohesion: 0.32
Nodes (7): REDIS_HOST, REDIS_PORT, calculateAvgLatency(), calculateThroughput(), getPipelineHealth(), latencySamples, secondBuckets

### Community 33 - "parseLog"
Cohesion: 0.62
Nodes (6): generateLogHashId(), parseJsonLog(), parseLog(), parseNginxLog(), parseSyslog(), RFC-3164

### Community 34 - "opensearch.js"
Cohesion: 0.60
Nodes (5): luuLogDuPhong(), bulkIndexLogs(), getDailyIndexName(), indexLogDocument(), opensearchClient

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 226 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `useTheme` to `App.jsx`, `Mobile/package.json`, `FE/package.json`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.05566154191448771 - nodes in this community are weakly interconnected._
- **Why does `dotenv` connect `dotenv` to `BE/package.json`, `authService.js`, `opensearch.js`, `parser/index.js`, `search-api/index.js`, `pushService.js`, `aiService.js`, `anomaly-engine/index.js`, `alertService.js`, `ref_path`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.11 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `BE/package.json`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._