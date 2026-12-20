# Graph Report - DATN  (2026-12-20)

## Corpus Check
- 111 files · ~716,352 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 412 nodes · 909 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0bbd6bdf`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- broadcastNewLog
- authService.js
- App.jsx
- incidentService.js
- search-api/index.js
- sqlite.js
- aiService.js
- api_security.test.js
- parser/index.js
- statistical/detector.js
- AnomaliesScreen.js

## God Nodes (most connected - your core abstractions)
1. `ghiNhatKyHeThong()` - 18 edges
2. `normalizeEnvironment()` - 13 edges
3. `sendEmailAlert()` - 11 edges
4. `App()` - 11 edges
5. `useAuth()` - 11 edges
6. `parseLog()` - 10 edges
7. `sendDiscordAlert()` - 10 edges
8. `initCronJobs()` - 10 edges
9. `CronTab()` - 10 edges
10. `SreMessengerModal()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  search-api/alertService.js → database/sqlite.js
- `changePassword()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  search-api/authService.js → database/sqlite.js
- `createUser()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  search-api/authService.js → database/sqlite.js
- `deleteUser()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  search-api/authService.js → database/sqlite.js
- `loginUser()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  search-api/authService.js → database/sqlite.js

## Import Cycles
- None detected.

## Communities (15 total, 4 thin omitted)

### Community 0 - "broadcastNewLog"
Cohesion: 0.67
Nodes (3): broadcastNewLog(), getRealLogsPool(), startCloudLogStreamer()

### Community 2 - "authService.js"
Cohesion: 0.16
Nodes (16): authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory(), listUsers() (+8 more)

### Community 4 - "App.jsx"
Cohesion: 0.05
Nodes (32): App(), getServiceHealth(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+24 more)

### Community 7 - "incidentService.js"
Cohesion: 0.26
Nodes (16): db, ghiNhatKyHeThong(), addIncidentNote(), assignIncident(), buildIncidentGroupKey(), checkAndEscalateOverdueIncidents(), correlateAnomalyToIncident(), enrichAnomaliesWithIncidentState() (+8 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.04
Nodes (15): aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, corsOptions, currentFile, __dirname (+7 more)

### Community 13 - "sqlite.js"
Cohesion: 0.11
Nodes (18): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+10 more)

### Community 15 - "aiService.js"
Cohesion: 0.14
Nodes (15): buildLiveIncidentAiContext(), buildServerStatsAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS (+7 more)

### Community 17 - "api_security.test.js"
Cohesion: 0.07
Nodes (43): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), canSendFatalAlert(), checkDeduplication() (+35 more)

### Community 20 - "parser/index.js"
Cohesion: 0.07
Nodes (33): app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo(), luuLogDuPhong(), errorRateTracker (+25 more)

### Community 31 - "statistical/detector.js"
Cohesion: 0.50
Nodes (7): buildTimeSeries(), createErrorRateTracker(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 37 - "AnomaliesScreen.js"
Cohesion: 0.06
Nodes (42): getCacheKey(), LEVEL_LABELS_VI, readThreadCache(), resolveThreadKey(), SreMessengerModal(), styles, writeThreadCache(), AuthContext (+34 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-3164`, `./database/sqlite.js`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 161 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `luuLogDuPhong()` connect `parser/index.js` to `search-api/index.js`, `sqlite.js`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **What connects `RFC-3164`, `./database/sqlite.js` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.054244306418219465 - nodes in this community are weakly interconnected._
- **Why does `normalizeEnvironment()` connect `parser/index.js` to `search-api/index.js`, `broadcastNewLog`, `aiService.js`, `incidentService.js`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **Should `search-api/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.04 - nodes in this community are weakly interconnected._
- **Why does `sendEmailAlert()` connect `api_security.test.js` to `search-api/index.js`?**
  _High betweenness centrality (0.003) - this node is a cross-community bridge._
- **Should `sqlite.js` be split into smaller, more focused modules?**
  _Cohesion score 0.11255411255411256 - nodes in this community are weakly interconnected._