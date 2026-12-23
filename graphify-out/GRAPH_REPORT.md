# Graph Report - DATN  (2026-12-20)

## Corpus Check
- 111 files · ~716,352 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 500 nodes · 1201 edges · 18 communities (14 shown, 4 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `122d552f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- broadcastNewLog
- authService.js
- App.jsx
- incidentService.js
- search-api/index.js
- opensearchQueries.js
- expo
- restoreDatabaseFromBackup
- sqlite.js
- aiService.js
- api_security.test.js
- parser/index.js
- anomaly-engine/index.js
- AnomaliesScreen.js

## God Nodes (most connected - your core abstractions)
1. `App()` - 23 edges
2. `ghiNhatKyHeThong()` - 18 edges
3. `normalizeEnvironment()` - 16 edges
4. `CronTab()` - 15 edges
5. `expo` - 12 edges
6. `sendEmailAlert()` - 11 edges
7. `resolveEnvFilter()` - 11 edges
8. `CustomSelect()` - 11 edges
9. `UsersTab()` - 11 edges
10. `useAuth()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `saveBatch()` --calls--> `runAnomalyDetection()`  [EXTRACTED]
  BE/parser/index.js → BE/anomaly-engine/index.js
- `logParserWorker` --calls--> `checkLogLineSingle()`  [EXTRACTED]
  BE/parser/index.js → BE/anomaly-engine/rule-based/detector.js
- `persistFallbackLogs()` --calls--> `luuLogDuPhong()`  [EXTRACTED]
  BE/collector/index.js → BE/database/sqlite.js
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/alertService.js → BE/database/sqlite.js
- `changePassword()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/authService.js → BE/database/sqlite.js

## Import Cycles
- None detected.

## Communities (18 total, 4 thin omitted)

### Community 0 - "broadcastNewLog"
Cohesion: 0.40
Nodes (5): broadcastNewLog(), getRealLogsPool(), startCloudLogStreamer(), incrementDynamicTotalLogs(), recordRuntimeAnomaly()

### Community 2 - "authService.js"
Cohesion: 0.15
Nodes (17): db, authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+9 more)

### Community 4 - "App.jsx"
Cohesion: 0.07
Nodes (51): App(), getServiceHealth(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+43 more)

### Community 7 - "incidentService.js"
Cohesion: 0.28
Nodes (15): ghiNhatKyHeThong(), addIncidentNote(), assignIncident(), backfillIncidentSnapshot(), buildIncidentGroupKey(), correlateAnomalyToIncident(), enrichAnomaliesWithIncidentState(), getIncidentState() (+7 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.05
Nodes (15): aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, corsOptions, currentFile, __dirname (+7 more)

### Community 9 - "opensearchQueries.js"
Cohesion: 0.18
Nodes (28): buildTemplatesFromLogs(), __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies() (+20 more)

### Community 10 - "expo"
Cohesion: 0.09
Nodes (21): backgroundColor, adaptiveIcon, googleServicesFile, package, projectId, expo, android, extra (+13 more)

### Community 11 - "restoreDatabaseFromBackup"
Cohesion: 0.67
Nodes (3): createDatabaseBackup(), resolveBackupFilePath(), restoreDatabaseFromBackup()

### Community 13 - "sqlite.js"
Cohesion: 0.11
Nodes (24): BACKUP_DIR, danhDauLogDuPhongDaDongBo(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+16 more)

### Community 15 - "aiService.js"
Cohesion: 0.18
Nodes (19): maskSensitiveData(), sanitizeLogMessage(), buildLiveIncidentAiContext(), buildServerStatsAiContext(), callAI(), callGemini(), callGroq(), chatWithAI() (+11 more)

### Community 17 - "api_security.test.js"
Cohesion: 0.07
Nodes (44): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), canSendFatalAlert(), checkDeduplication() (+36 more)

### Community 20 - "parser/index.js"
Cohesion: 0.08
Nodes (35): computeHybridAnomalyScore(), refreshDynamicKeywords(), app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), errorRateTracker, logBuffer (+27 more)

### Community 31 - "anomaly-engine/index.js"
Cohesion: 0.08
Nodes (26): callMlPredict(), __dirname, DRAIN_WORKER_PATH, __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS, runAnomalyDetection() (+18 more)

### Community 37 - "AnomaliesScreen.js"
Cohesion: 0.05
Nodes (48): getCacheKey(), LEVEL_LABELS_VI, readThreadCache(), resolveThreadKey(), SreMessengerModal(), styles, writeThreadCache(), AuthContext (+40 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-3164`, `./database/sqlite.js`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 177 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `normalizeEnvironment()` connect `parser/index.js` to `broadcastNewLog`, `incidentService.js`, `search-api/index.js`, `opensearchQueries.js`, `aiService.js`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **What connects `RFC-3164`, `./database/sqlite.js` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `authService.js` be split into smaller, more focused modules?**
  _Cohesion score 0.14736842105263157 - nodes in this community are weakly interconnected._
- **Why does `runAnomalyDetection()` connect `anomaly-engine/index.js` to `api_security.test.js`, `parser/index.js`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06736842105263158 - nodes in this community are weakly interconnected._
- **Why does `luuLogDuPhong()` connect `sqlite.js` to `search-api/index.js`, `parser/index.js`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._
- **Should `search-api/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._