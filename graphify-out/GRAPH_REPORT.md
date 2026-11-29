# Graph Report - DATN  (2026-11-29)

## Corpus Check
- 100 files · ~105,425 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 679 nodes · 1539 edges · 21 communities (19 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3739d2be`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useTheme
- BE/package.json
- incidentService.js
- ml_api.py
- App.jsx
- Mobile/package.json
- FE/package.json
- queue/config.js
- search-api/index.js
- authService.js
- expo
- aiService.js
- sqlite.js
- opensearchQueries.js
- cronService.js
- alertService.js
- full_evaluation.js
- log_generator.js
- vercel.json
- pushService.js

## God Nodes (most connected - your core abstractions)
1. `react` - 44 edges
2. `useTheme()` - 39 edges
3. `apiClient()` - 28 edges
4. `react-native` - 23 edges
5. `App()` - 21 edges
6. `useAuth()` - 21 edges
7. `lucide-react-native` - 18 edges
8. `useToast()` - 17 edges
9. `react-native-safe-area-context` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/alertService.js → BE/database/sqlite.js
- `assignIncident()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `updateIncidentStatus()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/incidentService.js → BE/database/sqlite.js
- `broadcastNewLog()` --calls--> `dispatchAlerts()`  [EXTRACTED]
  BE/search-api/index.js → BE/search-api/alertService.js
- `App()` --calls--> `CustomDateTimePicker()`  [EXTRACTED]
  FE/src/App.jsx → FE/src/components/CustomDateTimePicker.jsx

## Import Cycles
- None detected.

## Communities (21 total, 2 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (89): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+81 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (46): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, ioredis@^5.3.2 (+38 more)

### Community 2 - "incidentService.js"
Cohesion: 0.36
Nodes (7): db, assignIncident(), enrichAnomaliesWithIncidentState(), getIncidentState(), getIncidentStmt, getNotesStmt, updateIncidentStatus()

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.06
Nodes (54): App(), formatVnDateTime(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+46 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (38): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+30 more)

### Community 6 - "FE/package.json"
Cohesion: 0.09
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "queue/config.js"
Cohesion: 0.09
Nodes (15): app, VALID_LEVELS, rawLogsQueue, REDIS_HOST, REDIS_PORT, REDIS_URL, redisConnection, redisOptions (+7 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.10
Nodes (20): aiLimiter, allowedOrigins, app, authLimiter, broadcastNewLog(), corsOptions, currentFile, __dirname (+12 more)

### Community 10 - "authService.js"
Cohesion: 0.20
Nodes (16): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+8 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "aiService.js"
Cohesion: 0.05
Nodes (44): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, main(), OUT_FILE, VOCAB_OUT_FILE (+36 more)

### Community 13 - "sqlite.js"
Cohesion: 0.18
Nodes (11): DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo(), luuTinNhanNoiBo() (+3 more)

### Community 15 - "opensearchQueries.js"
Cohesion: 0.19
Nodes (17): __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies(), fallbackSearchLogs() (+9 more)

### Community 17 - "cronService.js"
Cohesion: 0.29
Nodes (13): ghiLichSuCron(), escapeHtml(), renderOperationalEmailShell(), buildDailyDigestEmailHtml(), cronConfig, generate24hDigestData(), initCronJobs(), reloadCronJobs() (+5 more)

### Community 18 - "alertService.js"
Cohesion: 0.27
Nodes (11): alertConfig, alertDeduplicationMap, buildAlertEmailHtml(), checkDeduplication(), dispatchAlerts(), getMaintenanceMode(), loadConfigFromSqlite(), saveConfigToSqlite() (+3 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.05
Nodes (63): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+55 more)

### Community 20 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 27 - "pushService.js"
Cohesion: 0.17
Nodes (14): getPushTokens(), removePushToken(), __dirname, uploadAvatarToCloudinary(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification() (+6 more)

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 213 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `useTheme` to `App.jsx`, `Mobile/package.json`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.06138726677111522 - nodes in this community are weakly interconnected._
- **Why does `dotenv` connect `pushService.js` to `BE/package.json`, `queue/config.js`, `search-api/index.js`, `authService.js`, `aiService.js`, `cronService.js`, `alertService.js`, `full_evaluation.js`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05272895467160037 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06015037593984962 - nodes in this community are weakly interconnected._