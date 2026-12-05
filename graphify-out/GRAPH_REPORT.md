# Graph Report - DATN  (2026-12-05)

## Corpus Check
- 104 files · ~126,290 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 747 nodes · 1817 edges · 25 communities (23 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a90efb80`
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
- export_real_dataset.js
- sqlite.js
- opensearchQueries.js
- incidentService.js
- alertService.js
- full_evaluation.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- ref_path
- stream_real_hdfs.js
- log_generator.js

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
- `logParserWorker` --calls--> `checkLogLineSingle()`  [EXTRACTED]
  BE/parser/index.js → BE/anomaly-engine/rule-based/detector.js
- `flushBuffer()` --calls--> `runAnomalyDetection()`  [EXTRACTED]
  BE/parser/index.js → BE/anomaly-engine/index.js
- `logParserWorker` --calls--> `parseLog()`  [EXTRACTED]
  BE/parser/index.js → BE/parser/normalizer.js
- `logParserWorker` --calls--> `sanitizeLogEntry()`  [EXTRACTED]
  BE/parser/index.js → BE/parser/normalizer.js
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/alertService.js → BE/database/sqlite.js

## Import Cycles
- None detected.

## Communities (25 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (100): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+92 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (45): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, ioredis@^5.3.2 (+37 more)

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
Cohesion: 0.07
Nodes (28): refreshDynamicKeywords(), app, VALID_LEVELS, luuLogDuPhong(), addToBuffer(), flushBuffer(), logBuffer, logParserWorker (+20 more)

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

### Community 12 - "export_real_dataset.js"
Cohesion: 0.32
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 13 - "sqlite.js"
Cohesion: 0.18
Nodes (11): DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo(), luuTinNhanNoiBo() (+3 more)

### Community 15 - "opensearchQueries.js"
Cohesion: 0.19
Nodes (23): buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies() (+15 more)

### Community 17 - "incidentService.js"
Cohesion: 0.29
Nodes (11): addIncidentNote(), assignIncident(), backfillIncidentSnapshot(), enrichAnomaliesWithIncidentState(), getIncidentState(), getIncidentStmt, getNotesStmt, getTrackedIncidentRecords() (+3 more)

### Community 18 - "alertService.js"
Cohesion: 0.12
Nodes (32): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), checkDeduplication(), dispatchAlerts() (+24 more)

### Community 21 - "full_evaluation.js"
Cohesion: 0.06
Nodes (55): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+47 more)

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.23
Nodes (8): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, main(), OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.26
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 27 - "ref_path"
Cohesion: 0.15
Nodes (6): children, __dirname, __filename, services, __dirname, uploadAvatarToCloudinary()

### Community 29 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 30 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 227 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `useTheme` to `App.jsx`, `Mobile/package.json`, `FE/package.json`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.056110425317023906 - nodes in this community are weakly interconnected._
- **Why does `dotenv` connect `alertService.js` to `BE/package.json`, `authService.js`, `parser/index.js`, `search-api/index.js`, `pushService.js`, `aiService.js`, `full_evaluation.js`, `ref_path`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05314009661835749 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06474988312295465 - nodes in this community are weakly interconnected._