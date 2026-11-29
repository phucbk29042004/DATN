# Graph Report - DATN  (2026-11-29)

## Corpus Check
- 98 files · ~98,364 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 661 nodes · 1487 edges · 23 communities (21 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e3ad3ace`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useTheme
- BE/package.json
- ref_path
- ml_api.py
- App.jsx
- Mobile/package.json
- FE/package.json
- parser/index.js
- search-api/index.js
- ref_url
- authService.js
- expo
- aiService.js
- sqlite.js
- stream_real_hdfs.js
- opensearchQueries.js
- cronService.js
- alertService.js
- full_evaluation.js
- log_generator.js
- vercel.json
- pushService.js

## God Nodes (most connected - your core abstractions)
1. `react` - 43 edges
2. `useTheme()` - 39 edges
3. `apiClient()` - 26 edges
4. `react-native` - 23 edges
5. `App()` - 22 edges
6. `useAuth()` - 21 edges
7. `lucide-react-native` - 18 edges
8. `react-native-safe-area-context` - 17 edges
9. `scripts` - 17 edges
10. `lucide-react` - 16 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `CronJobsModal()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/CronJobsModal.jsx
- `App()` --calls--> `CustomDateTimePicker()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/CustomDateTimePicker.jsx
- `App()` --calls--> `PasswordChangeModal()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/PasswordChangeModal.jsx
- `App()` --calls--> `PipelineHealthWidget()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/PipelineHealthWidget.jsx
- `App()` --calls--> `TabHelpModal()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/TabHelpModal.jsx

## Import Cycles
- None detected.

## Communities (23 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (87): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+79 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (46): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, ioredis@^5.3.2 (+38 more)

### Community 2 - "ref_path"
Cohesion: 0.28
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.07
Nodes (47): App(), formatVnDateTime(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+39 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (39): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+31 more)

### Community 6 - "FE/package.json"
Cohesion: 0.09
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "parser/index.js"
Cohesion: 0.05
Nodes (44): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectRuleBased(), getEffectiveKeywords(), refreshDynamicKeywords(), calculatePercentiles() (+36 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.11
Nodes (20): aiLimiter, allowedOrigins, app, authLimiter, broadcastNewLog(), corsOptions, currentFile, __dirname (+12 more)

### Community 9 - "ref_url"
Cohesion: 0.25
Nodes (4): children, __dirname, __filename, services

### Community 10 - "authService.js"
Cohesion: 0.15
Nodes (20): db, ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), JWT_SECRET, listChatDirectory() (+12 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "aiService.js"
Cohesion: 0.27
Nodes (10): callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS, __dirname, explainLog() (+2 more)

### Community 13 - "sqlite.js"
Cohesion: 0.18
Nodes (11): DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo(), luuTinNhanNoiBo() (+3 more)

### Community 14 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 15 - "opensearchQueries.js"
Cohesion: 0.19
Nodes (17): __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies(), fallbackSearchLogs() (+9 more)

### Community 17 - "cronService.js"
Cohesion: 0.30
Nodes (11): ghiLichSuCron(), alertConfig, cronConfig, generate24hDigestData(), initCronJobs(), reloadCronJobs(), runLogRetentionCleanup(), sendDailyDigestReport() (+3 more)

### Community 18 - "alertService.js"
Cohesion: 0.26
Nodes (13): alertDeduplicationMap, buildAlertEmailHtml(), checkDeduplication(), dispatchAlerts(), escapeHtml(), getMaintenanceMode(), loadConfigFromSqlite(), renderOperationalEmailShell() (+5 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.05
Nodes (52): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+44 more)

### Community 20 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 27 - "pushService.js"
Cohesion: 0.29
Nodes (11): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), loadFirebaseCredentials() (+3 more)

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 209 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `useTheme` to `App.jsx`, `Mobile/package.json`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.0618921308576481 - nodes in this community are weakly interconnected._
- **Why does `dotenv` connect `parser/index.js` to `BE/package.json`, `search-api/index.js`, `authService.js`, `aiService.js`, `cronService.js`, `alertService.js`, `full_evaluation.js`, `pushService.js`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05272895467160037 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06804214223002635 - nodes in this community are weakly interconnected._