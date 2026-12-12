# Graph Report - DATN  (2026-12-08)

## Corpus Check
- 108 files · ~701,685 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 789 nodes · 1981 edges · 32 communities (29 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f420a6d0`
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
- ref_fs
- sqlite.js
- DrainParser
- opensearchQueries.js
- incidentService.js
- alertService.js
- full_evaluation.js
- aiService.js
- anomaly-engine/index.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- normalizer.js
- parser/index.js
- e2e_and_fault_benchmark.js
- collector/index.js
- stream_real_hdfs.js
- opensearch.js
- api_security.test.js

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
- `validateLogPayload()` --calls--> `normalizeEnvironment()`  [EXTRACTED]
  BE/collector/index.js → BE/parser/normalizer.js
- `persistFallbackLogs()` --calls--> `parseLog()`  [EXTRACTED]
  BE/collector/index.js → BE/parser/normalizer.js
- `persistFallbackLogs()` --calls--> `sanitizeLogEntry()`  [EXTRACTED]
  BE/collector/index.js → BE/parser/normalizer.js
- `vectorizeWithFrozenVocab()` --calls--> `DrainParser`  [EXTRACTED]
  BE/anomaly-engine/template-mining/vectorizer.js → BE/anomaly-engine/template-mining/drain.js
- `evaluateDrainQuality()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/full_evaluation.js → BE/anomaly-engine/template-mining/drain.js

## Import Cycles
- None detected.

## Communities (32 total, 3 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (100): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+92 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (45): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, express@^4.19.2, ioredis@^5.3.2, jsonwebtoken@^9.0.3 (+37 more)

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
Cohesion: 0.09
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "queue/config.js"
Cohesion: 0.16
Nodes (13): rawLogsQueue, REDIS_HOST, REDIS_PORT, REDIS_URL, redisConnection, redisOptions, redisPub, redisSub (+5 more)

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

### Community 12 - "ref_fs"
Cohesion: 0.28
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 13 - "sqlite.js"
Cohesion: 0.14
Nodes (17): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+9 more)

### Community 14 - "DrainParser"
Cohesion: 0.20
Nodes (9): exportVectorsForML(), DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), sequenceToVector() (+1 more)

### Community 15 - "opensearchQueries.js"
Cohesion: 0.20
Nodes (25): buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies() (+17 more)

### Community 17 - "incidentService.js"
Cohesion: 0.28
Nodes (14): addIncidentNote(), assignIncident(), buildIncidentGroupKey(), checkAndEscalateOverdueIncidents(), correlateAnomalyToIncident(), enrichAnomaliesWithIncidentState(), getIncidentState(), getIncidentStmt (+6 more)

### Community 18 - "alertService.js"
Cohesion: 0.13
Nodes (33): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), checkDeduplication(), dispatchAlerts() (+25 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.17
Nodes (15): BGL_LOG, BGL_STRUCTURED, calculateMetrics(), calculatePercentiles(), __dirname, evaluateDrainQuality(), generateMockLogs(), HDFS_LABEL (+7 more)

### Community 20 - "aiService.js"
Cohesion: 0.22
Nodes (15): maskSensitiveData(), buildLiveIncidentAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS (+7 more)

### Community 21 - "anomaly-engine/index.js"
Cohesion: 0.18
Nodes (16): callMlPredict(), __dirname, DRAIN_WORKER_PATH, __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS, runAnomalyDetection() (+8 more)

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.25
Nodes (8): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, main(), OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.27
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 25 - "normalizer.js"
Cohesion: 0.36
Nodes (11): ENV_ALIASES, generateLogHashId(), normalizeEnvironment(), parseJsonLog(), parseLog(), parseNginxLog(), parseSyslog(), sanitizeAttributes() (+3 more)

### Community 26 - "parser/index.js"
Cohesion: 0.33
Nodes (8): computeHybridAnomalyScore(), refreshDynamicKeywords(), addToBuffer(), flushBuffer(), logBuffer, logParserWorker, LOG_QUEUE_NAME, REALTIME_LOG_CHANNEL

### Community 27 - "e2e_and_fault_benchmark.js"
Cohesion: 0.09
Nodes (13): calcStats(), __dirname, runE2EAndFaultBenchmark(), testDbPath, __dirname, tempDbPath, TEST_CASES, children (+5 more)

### Community 28 - "collector/index.js"
Cohesion: 0.25
Nodes (7): app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), luuLogDuPhong(), dotenv@^16.4.5, dotenv

### Community 29 - "stream_real_hdfs.js"
Cohesion: 0.20
Nodes (11): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch(), generateRandomBatch(), LEVELS (+3 more)

### Community 30 - "opensearch.js"
Cohesion: 0.46
Nodes (7): danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo(), bulkIndexLogs(), getDailyIndexName(), indexLogDocument(), opensearchClient, replayPendingFallbackLogs()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 238 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dotenv` connect `collector/index.js` to `BE/package.json`, `authService.js`, `queue/config.js`, `search-api/index.js`, `pushService.js`, `alertService.js`, `aiService.js`, `anomaly-engine/index.js`, `parser/index.js`, `e2e_and_fault_benchmark.js`, `opensearch.js`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.055119825708061 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `App.jsx` to `FE/package.json`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05410628019323672 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0696969696969697 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._