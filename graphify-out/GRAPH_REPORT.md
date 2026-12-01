# Graph Report - DATN  (2026-12-01)

## Corpus Check
- 100 files · ~110,081 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 689 nodes · 1578 edges · 30 communities (28 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4ce89bc4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useTheme
- BE/package.json
- bgl/generate_vectors.js
- ml_api.py
- App.jsx
- Mobile/package.json
- FE/package.json
- queue/config.js
- search-api/index.js
- aiService.js
- authService.js
- expo
- ref_path
- sqlite.js
- anomaly-engine/index.js
- opensearchQueries.js
- cronService.js
- alertService.js
- DrainParser
- full_evaluation.js
- rule-based/detector.js
- pushService.js
- statistical/detector.js
- vercel.json
- stream_real_hdfs.js
- incidentService.js
- ref_path
- parseLog
- export_real_dataset.js

## God Nodes (most connected - your core abstractions)
1. `react` - 44 edges
2. `useTheme()` - 39 edges
3. `apiClient()` - 28 edges
4. `react-native` - 23 edges
5. `App()` - 22 edges
6. `useAuth()` - 21 edges
7. `lucide-react-native` - 18 edges
8. `useToast()` - 17 edges
9. `react-native-safe-area-context` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `runFullEvaluation()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/full_evaluation.js → BE/anomaly-engine/template-mining/drain.js
- `runBenchmark()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/pipeline_benchmark.js → BE/anomaly-engine/template-mining/drain.js
- `RootNavigator()` --calls--> `AuthStackNavigator()`  [EXTRACTED]
  Mobile/src/navigation/RootNavigator.js → Mobile/src/navigation/AuthStackNavigator.js
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/alertService.js → BE/database/sqlite.js
- `addIncidentNote()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js

## Import Cycles
- None detected.

## Communities (30 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (89): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+81 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (46): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, ioredis@^5.3.2 (+38 more)

### Community 2 - "bgl/generate_vectors.js"
Cohesion: 0.24
Nodes (7): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, OUT_FILE, VOCAB_OUT_FILE

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.06
Nodes (60): App(), formatVnDateTime(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+52 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (38): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+30 more)

### Community 6 - "FE/package.json"
Cohesion: 0.09
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "queue/config.js"
Cohesion: 0.07
Nodes (29): refreshDynamicKeywords(), app, VALID_LEVELS, luuLogDuPhong(), addToBuffer(), flushBuffer(), logBuffer, logParserWorker (+21 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.10
Nodes (20): aiLimiter, allowedOrigins, app, authLimiter, broadcastNewLog(), corsOptions, currentFile, __dirname (+12 more)

### Community 9 - "aiService.js"
Cohesion: 0.27
Nodes (10): callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS, __dirname, explainLog() (+2 more)

### Community 10 - "authService.js"
Cohesion: 0.22
Nodes (15): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+7 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "ref_path"
Cohesion: 0.27
Nodes (8): __dirname, LABEL_FILE, LOG_FILE, OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels(), parseHdfsLogFile()

### Community 13 - "sqlite.js"
Cohesion: 0.18
Nodes (11): DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo(), luuTinNhanNoiBo() (+3 more)

### Community 14 - "anomaly-engine/index.js"
Cohesion: 0.17
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 15 - "opensearchQueries.js"
Cohesion: 0.21
Nodes (21): buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies() (+13 more)

### Community 17 - "cronService.js"
Cohesion: 0.29
Nodes (13): ghiLichSuCron(), escapeHtml(), renderOperationalEmailShell(), buildDailyDigestEmailHtml(), cronConfig, generate24hDigestData(), initCronJobs(), reloadCronJobs() (+5 more)

### Community 18 - "alertService.js"
Cohesion: 0.27
Nodes (11): alertConfig, alertDeduplicationMap, buildAlertEmailHtml(), checkDeduplication(), dispatchAlerts(), getMaintenanceMode(), loadConfigFromSqlite(), saveConfigToSqlite() (+3 more)

### Community 19 - "DrainParser"
Cohesion: 0.23
Nodes (8): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), sequenceToVector(), vectorizeWithFrozenVocab()

### Community 20 - "full_evaluation.js"
Cohesion: 0.24
Nodes (10): BGL_LOG, calculateMetrics(), calculatePercentiles(), __dirname, generateMockLogs(), HDFS_LABEL, HDFS_LOG, RESULTS_BGL (+2 more)

### Community 21 - "rule-based/detector.js"
Cohesion: 0.26
Nodes (9): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectRuleBased(), getEffectiveKeywords(), calculatePercentiles(), generateMockLogs() (+1 more)

### Community 22 - "pushService.js"
Cohesion: 0.29
Nodes (11): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), loadFirebaseCredentials() (+3 more)

### Community 23 - "statistical/detector.js"
Cohesion: 0.62
Nodes (6): buildTimeSeries(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 25 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 26 - "incidentService.js"
Cohesion: 0.31
Nodes (8): db, addIncidentNote(), assignIncident(), enrichAnomaliesWithIncidentState(), getIncidentState(), getIncidentStmt, getNotesStmt, updateIncidentStatus()

### Community 27 - "ref_path"
Cohesion: 0.15
Nodes (6): children, __dirname, __filename, services, __dirname, uploadAvatarToCloudinary()

### Community 28 - "parseLog"
Cohesion: 0.62
Nodes (6): generateLogHashId(), parseJsonLog(), parseLog(), parseNginxLog(), parseSyslog(), RFC-3164

### Community 29 - "export_real_dataset.js"
Cohesion: 0.15
Nodes (12): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run(), generateRandomBatch() (+4 more)

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 213 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `useTheme` to `App.jsx`, `Mobile/package.json`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.06124483691781797 - nodes in this community are weakly interconnected._
- **Why does `dotenv` connect `queue/config.js` to `BE/package.json`, `search-api/index.js`, `aiService.js`, `authService.js`, `anomaly-engine/index.js`, `cronService.js`, `alertService.js`, `pushService.js`, `ref_path`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05272895467160037 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05700852189244784 - nodes in this community are weakly interconnected._