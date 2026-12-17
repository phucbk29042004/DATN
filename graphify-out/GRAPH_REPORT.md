# Graph Report - DATN  (2026-12-18)

## Corpus Check
- 109 files · ~704,111 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 800 nodes · 2005 edges · 33 communities (31 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b0e89956`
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
- api_security.test.js
- sqlite.js
- DrainParser
- opensearchQueries.js
- cronService.js
- alertService.js
- full_evaluation.js
- parser/index.js
- anomaly-engine/index.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- ref_fs
- normalizer.js
- e2e_and_fault_benchmark.js
- aiService.js
- statistical/detector.js
- opensearch.js
- stream_real_hdfs.js
- log_generator.js

## God Nodes (most connected - your core abstractions)
1. `useTheme()` - 45 edges
2. `App()` - 30 edges
3. `apiClient()` - 28 edges
4. `useAuth()` - 28 edges
5. `react-native` - 26 edges
6. `lucide-react-native` - 20 edges
7. `ghiNhatKyHeThong()` - 18 edges
8. `react-native-safe-area-context` - 18 edges
9. `useToast()` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `resolveEnvFilter()` --calls--> `normalizeEnvironment()`  [EXTRACTED]
  BE/search-api/opensearchQueries.js → BE/parser/normalizer.js
- `matchesEnvironment()` --calls--> `normalizeEnvironment()`  [EXTRACTED]
  BE/search-api/opensearchQueries.js → BE/parser/normalizer.js
- `evaluateDrainQuality()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/full_evaluation.js → BE/anomaly-engine/template-mining/drain.js
- `runFullEvaluation()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/full_evaluation.js → BE/anomaly-engine/template-mining/drain.js
- `runBenchmark()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/pipeline_benchmark.js → BE/anomaly-engine/template-mining/drain.js

## Import Cycles
- None detected.

## Communities (33 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.05
Nodes (101): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), setSessionExpiredHandler(), CURRENT_LAN_IP, DEFAULT_API_BASE (+93 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (46): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, ioredis@^5.3.2 (+38 more)

### Community 2 - "authService.js"
Cohesion: 0.22
Nodes (14): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+6 more)

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.07
Nodes (74): App(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast(), AdminSettingsModal() (+66 more)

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
Cohesion: 0.29
Nodes (11): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), loadFirebaseCredentials() (+3 more)

### Community 10 - "rule-based/detector.js"
Cohesion: 0.26
Nodes (11): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectMaliciousPayload(), detectRuleBased(), getEffectiveKeywords(), MALICIOUS_PATTERNS (+3 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "api_security.test.js"
Cohesion: 0.17
Nodes (4): createBatchBuffer(), add(), flush(), testDbPath

### Community 13 - "sqlite.js"
Cohesion: 0.14
Nodes (17): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+9 more)

### Community 14 - "DrainParser"
Cohesion: 0.23
Nodes (8): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), sequenceToVector(), vectorizeWithFrozenVocab()

### Community 15 - "opensearchQueries.js"
Cohesion: 0.20
Nodes (26): buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies() (+18 more)

### Community 17 - "cronService.js"
Cohesion: 0.21
Nodes (19): ghiLichSuCron(), alertConfig, buildAlertEmailHtml(), escapeHtml(), renderOperationalEmailShell(), sendEscalationAlert(), buildDailyDigestEmailHtml(), cronConfig (+11 more)

### Community 18 - "alertService.js"
Cohesion: 0.26
Nodes (15): alertDeduplicationMap, alertThrottleState, canSendChannelAlert(), checkDeduplication(), dispatchAlerts(), getEffectiveCooldownMs(), getMaintenanceMode(), loadConfigFromSqlite() (+7 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.17
Nodes (15): BGL_LOG, BGL_STRUCTURED, calculateMetrics(), calculatePercentiles(), __dirname, evaluateDrainQuality(), generateMockLogs(), HDFS_LABEL (+7 more)

### Community 20 - "parser/index.js"
Cohesion: 0.12
Nodes (21): computeHybridAnomalyScore(), refreshDynamicKeywords(), errorRateTracker, logBuffer, saveBatch(), LOG_QUEUE_NAME, PARSER_CONFIG, rawLogsQueue (+13 more)

### Community 21 - "anomaly-engine/index.js"
Cohesion: 0.17
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.27
Nodes (7): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.29
Nodes (8): __dirname, LABEL_FILE, LOG_FILE, OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels(), parseHdfsLogFile()

### Community 25 - "ref_fs"
Cohesion: 0.28
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 26 - "normalizer.js"
Cohesion: 0.21
Nodes (17): app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), luuLogDuPhong(), logParserWorker, ENV_ALIASES, generateLogHashId() (+9 more)

### Community 27 - "e2e_and_fault_benchmark.js"
Cohesion: 0.09
Nodes (14): calcStats(), __dirname, runE2EAndFaultBenchmark(), testDbPath, __dirname, tempDbPath, TEST_CASES, children (+6 more)

### Community 28 - "aiService.js"
Cohesion: 0.23
Nodes (14): maskSensitiveData(), buildLiveIncidentAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS (+6 more)

### Community 29 - "statistical/detector.js"
Cohesion: 0.50
Nodes (7): buildTimeSeries(), createErrorRateTracker(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 30 - "opensearch.js"
Cohesion: 0.46
Nodes (7): danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo(), bulkIndexLogs(), getDailyIndexName(), indexLogDocument(), opensearchClient, replayPendingFallbackLogs()

### Community 31 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 32 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 241 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dotenv` connect `e2e_and_fault_benchmark.js` to `BE/package.json`, `authService.js`, `search-api/index.js`, `pushService.js`, `cronService.js`, `alertService.js`, `parser/index.js`, `anomaly-engine/index.js`, `normalizer.js`, `aiService.js`, `opensearch.js`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.05420781451266638 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `App.jsx` to `FE/package.json`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05272895467160037 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0707070707070707 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06588881262868909 - nodes in this community are weakly interconnected._