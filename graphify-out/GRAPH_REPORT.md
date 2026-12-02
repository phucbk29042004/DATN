# Graph Report - DATN  (2026-12-02)

## Corpus Check
- 102 files · ~122,032 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 729 nodes · 1728 edges · 27 communities (25 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d1d469d9`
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
- cronService.js
- expo
- anomaly-engine/index.js
- sqlite.js
- ref_fs
- opensearchQueries.js
- alertService.js
- full_evaluation.js
- DrainParser
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- ref_path
- statistical/detector.js
- log_generator.js
- stream_real_hdfs.js

## God Nodes (most connected - your core abstractions)
1. `react` - 45 edges
2. `useTheme()` - 41 edges
3. `App()` - 29 edges
4. `apiClient()` - 28 edges
5. `useAuth()` - 28 edges
6. `react-native` - 24 edges
7. `lucide-react-native` - 19 edges
8. `useToast()` - 17 edges
9. `react-native-safe-area-context` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `updateIncidentStatus()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `addIncidentNote()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `assignIncident()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `broadcastNewLog()` --calls--> `dispatchAlerts()`  [EXTRACTED]
  BE/search-api/index.js → BE/search-api/alertService.js
- `App()` --calls--> `PasswordChangeModal()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/PasswordChangeModal.jsx

## Import Cycles
- None detected.

## Communities (27 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.05
Nodes (97): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+89 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (46): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, ioredis@^5.3.2 (+38 more)

### Community 2 - "authService.js"
Cohesion: 0.22
Nodes (15): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+7 more)

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.07
Nodes (72): App(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast(), AdminSettingsModal() (+64 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (38): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+30 more)

### Community 6 - "FE/package.json"
Cohesion: 0.08
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "parser/index.js"
Cohesion: 0.05
Nodes (44): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectRuleBased(), getEffectiveKeywords(), refreshDynamicKeywords(), calculatePercentiles() (+36 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.08
Nodes (29): aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, broadcastNewLog(), corsOptions, currentFile (+21 more)

### Community 9 - "pushService.js"
Cohesion: 0.29
Nodes (11): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), loadFirebaseCredentials() (+3 more)

### Community 10 - "cronService.js"
Cohesion: 0.35
Nodes (10): ghiLichSuCron(), cronConfig, generate24hDigestData(), initCronJobs(), reloadCronJobs(), runLogRetentionCleanup(), sendDailyDigestReport(), sendDiscordDigest() (+2 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "anomaly-engine/index.js"
Cohesion: 0.17
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 13 - "sqlite.js"
Cohesion: 0.16
Nodes (12): DATA_DIR, db, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo() (+4 more)

### Community 14 - "ref_fs"
Cohesion: 0.28
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 15 - "opensearchQueries.js"
Cohesion: 0.08
Nodes (46): buildLiveIncidentAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS, __dirname (+38 more)

### Community 18 - "alertService.js"
Cohesion: 0.24
Nodes (14): alertConfig, alertDeduplicationMap, buildAlertEmailHtml(), checkDeduplication(), dispatchAlerts(), escapeHtml(), getMaintenanceMode(), loadConfigFromSqlite() (+6 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.24
Nodes (10): BGL_LOG, calculateMetrics(), calculatePercentiles(), __dirname, generateMockLogs(), HDFS_LABEL, HDFS_LOG, RESULTS_BGL (+2 more)

### Community 21 - "DrainParser"
Cohesion: 0.23
Nodes (8): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain(), sequenceToVector(), vectorizeWithFrozenVocab()

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.24
Nodes (7): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.29
Nodes (8): __dirname, LABEL_FILE, LOG_FILE, OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels(), parseHdfsLogFile()

### Community 27 - "ref_path"
Cohesion: 0.15
Nodes (6): children, __dirname, __filename, services, __dirname, uploadAvatarToCloudinary()

### Community 28 - "statistical/detector.js"
Cohesion: 0.62
Nodes (6): buildTimeSeries(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 29 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 30 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 222 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `useTheme` to `App.jsx`, `Mobile/package.json`, `FE/package.json`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.05499507874015748 - nodes in this community are weakly interconnected._
- **Why does `dotenv` connect `parser/index.js` to `BE/package.json`, `authService.js`, `search-api/index.js`, `pushService.js`, `cronService.js`, `anomaly-engine/index.js`, `opensearchQueries.js`, `alertService.js`, `ref_path`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05272895467160037 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0654562828475872 - nodes in this community are weakly interconnected._