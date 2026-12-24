# Graph Report - DATN  (2026-12-23)

## Corpus Check
- 111 files · ~719,122 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 666 nodes · 1589 edges · 22 communities
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 27 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `998eb7f0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- anomaly-engine/index.js
- ml_api.py
- authService.js
- parser/index.js
- App.jsx
- DrainParser
- incidentService.js
- hdfs/generate_vectors.js
- search-api/index.js
- opensearchQueries.js
- expo
- notificationService.js
- pushService.js
- sqlite.js
- bglLoader.js
- log_generator.js
- full_evaluation.js
- api_security.test.js
- rule-based/detector.js
- statistical/detector.js
- aiService.js
- AnomaliesScreen.js

## God Nodes (most connected - your core abstractions)
1. `App()` - 24 edges
2. `ghiNhatKyHeThong()` - 18 edges
3. `normalizeEnvironment()` - 17 edges
4. `parseLog()` - 14 edges
5. `CronTab()` - 14 edges
6. `DrainParser` - 13 edges
7. `runFullEvaluation()` - 13 edges
8. `useAuth()` - 13 edges
9. `expo` - 12 edges
10. `runAnomalyDetection()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `buildIncidentGroupKey()` --calls--> `normalizeEnvironment()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/parser/normalizer.js
- `serializeSnapshot()` --calls--> `normalizeEnvironment()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/parser/normalizer.js
- `updateIncidentStatus()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `addIncidentNote()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `assignIncident()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js

## Import Cycles
- None detected.

## Communities (22 total, 0 thin omitted)

### Community 0 - "anomaly-engine/index.js"
Cohesion: 0.20
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 1 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 2 - "authService.js"
Cohesion: 0.19
Nodes (17): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+9 more)

### Community 3 - "parser/index.js"
Cohesion: 0.08
Nodes (35): computeHybridAnomalyScore(), refreshDynamicKeywords(), danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo(), luuLogDuPhong(), createBatchBuffer(), add(), flush() (+27 more)

### Community 4 - "App.jsx"
Cohesion: 0.06
Nodes (53): App(), getServiceHealth(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+45 more)

### Community 5 - "DrainParser"
Cohesion: 0.19
Nodes (9): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), calculatePercentiles(), generateMockLogs() (+1 more)

### Community 6 - "incidentService.js"
Cohesion: 0.25
Nodes (16): addIncidentNote(), assignIncident(), backfillIncidentSnapshot(), buildIncidentGroupKey(), checkAndEscalateOverdueIncidents(), correlateAnomalyToIncident(), enrichAnomaliesWithIncidentState(), getIncidentState() (+8 more)

### Community 7 - "hdfs/generate_vectors.js"
Cohesion: 0.27
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.07
Nodes (26): getIncidentStatusCounts(), aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, broadcastNewLog(), corsOptions (+18 more)

### Community 9 - "opensearchQueries.js"
Cohesion: 0.17
Nodes (30): buildServerStatsAiContext(), buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats() (+22 more)

### Community 10 - "expo"
Cohesion: 0.09
Nodes (21): backgroundColor, adaptiveIcon, googleServicesFile, package, projectId, expo, android, extra (+13 more)

### Community 11 - "notificationService.js"
Cohesion: 0.22
Nodes (10): db, notifyChatRecipients(), clearAllNotifications(), createAndEmitNotifications(), deleteNotificationById(), formatNotificationRow(), getUsernamesByRole(), listNotificationsForUser() (+2 more)

### Community 12 - "pushService.js"
Cohesion: 0.05
Nodes (43): calcStats(), __dirname, runE2EAndFaultBenchmark(), testDbPath, __dirname, tempDbPath, TEST_CASES, getPushTokens() (+35 more)

### Community 13 - "sqlite.js"
Cohesion: 0.13
Nodes (17): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+9 more)

### Community 14 - "bglLoader.js"
Cohesion: 0.47
Nodes (4): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), main()

### Community 15 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 16 - "full_evaluation.js"
Cohesion: 0.17
Nodes (15): BGL_LOG, BGL_STRUCTURED, calculateMetrics(), calculatePercentiles(), __dirname, evaluateDrainQuality(), generateMockLogs(), HDFS_LABEL (+7 more)

### Community 17 - "api_security.test.js"
Cohesion: 0.08
Nodes (43): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), canSendFatalAlert(), checkDeduplication() (+35 more)

### Community 18 - "rule-based/detector.js"
Cohesion: 0.26
Nodes (11): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectMaliciousPayload(), detectRuleBased(), getEffectiveKeywords(), keywordRegexCache (+3 more)

### Community 19 - "statistical/detector.js"
Cohesion: 0.50
Nodes (7): buildTimeSeries(), createErrorRateTracker(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 20 - "aiService.js"
Cohesion: 0.11
Nodes (33): app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), logParserWorker, ENV_ALIASES, generateLogHashId(), LEVEL_ALIASES (+25 more)

### Community 37 - "AnomaliesScreen.js"
Cohesion: 0.05
Nodes (51): AnomalyCard(), LEVEL_LABELS_VI, styles, getCacheKey(), LEVEL_LABELS_VI, readThreadCache(), resolveThreadKey(), SreMessengerModal() (+43 more)

## Knowledge Gaps
- **2 isolated node(s):** `./database/sqlite.js`, `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 212 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `DrainParser` connect `DrainParser` to `anomaly-engine/index.js`, `full_evaluation.js`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **What connects `./database/sqlite.js`, `RFC-3164` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0707070707070707 - nodes in this community are weakly interconnected._
- **Why does `checkLogLineSingle()` connect `rule-based/detector.js` to `parser/index.js`, `DrainParser`, `full_evaluation.js`, `api_security.test.js`, `aiService.js`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **Should `parser/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07822410147991543 - nodes in this community are weakly interconnected._
- **Why does `normalizeEnvironment()` connect `aiService.js` to `search-api/index.js`, `opensearchQueries.js`, `incidentService.js`?**
  _High betweenness centrality (0.005) - this node is a cross-community bridge._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06327006327006326 - nodes in this community are weakly interconnected._