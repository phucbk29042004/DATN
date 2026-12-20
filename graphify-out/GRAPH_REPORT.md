# Graph Report - DATN  (2026-12-19)

## Corpus Check
- 111 files · ~707,234 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 20 file(s) not represented in the graph (top: .pkl 4, (none) 3, .log 3)

## Summary
- 831 nodes · 2099 edges · 37 communities (34 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 26 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `60a90278`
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
- stream_real_hdfs.js
- sqlite.js
- DrainParser
- opensearchQueries.js
- api_security.test.js
- notificationService.js
- full_evaluation.js
- parser/index.js
- anomaly-engine/index.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- vercel.json
- ref_fs
- log_generator.js
- e2e_and_fault_benchmark.js
- ref_react
- api/config.js
- SreMessengerModal.js
- statistical/detector.js
- cloudinaryService.js
- AnomaliesScreen.js
- RootNavigator.js
- apiClient
- ThemeContext.js

## God Nodes (most connected - your core abstractions)
1. `useTheme()` - 45 edges
2. `App()` - 32 edges
3. `apiClient()` - 28 edges
4. `useAuth()` - 28 edges
5. `react-native` - 27 edges
6. `lucide-react-native` - 20 edges
7. `useToast()` - 19 edges
8. `ghiNhatKyHeThong()` - 18 edges
9. `CronTab()` - 17 edges
10. `scripts` - 17 edges

## Surprising Connections (you probably didn't know these)
- `ChangePasswordModal()` --calls--> `useTheme()`  [EXTRACTED]
  Mobile/src/components/ChangePasswordModal.js → Mobile/src/theme/ThemeContext.js
- `FloatingAiAssistant()` --calls--> `apiClient()`  [EXTRACTED]
  Mobile/src/components/FloatingAiAssistant.js → Mobile/src/api/client.js
- `FloatingAiAssistant()` --calls--> `useAuth()`  [EXTRACTED]
  Mobile/src/components/FloatingAiAssistant.js → Mobile/src/context/AuthContext.js
- `FloatingAiAssistant()` --calls--> `useKeyboardHeight()`  [EXTRACTED]
  Mobile/src/components/FloatingAiAssistant.js → Mobile/src/hooks/useKeyboardHeight.js
- `FloatingAiAssistant()` --calls--> `useTheme()`  [EXTRACTED]
  Mobile/src/components/FloatingAiAssistant.js → Mobile/src/theme/ThemeContext.js

## Import Cycles
- None detected.

## Communities (37 total, 3 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.13
Nodes (28): FilterSheetModal(), styles, KpiCard(), styles, NotificationModal(), styles, PipelineHealthCard(), styles (+20 more)

### Community 1 - "BE/package.json"
Cohesion: 0.05
Nodes (45): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, bullmq@^5.1.0, cors@^2.8.5, express@^4.19.2, ioredis@^5.3.2, jsonwebtoken@^9.0.3 (+37 more)

### Community 2 - "authService.js"
Cohesion: 0.22
Nodes (14): ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), getUserProfileById(), JWT_SECRET, listChatDirectory() (+6 more)

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.07
Nodes (76): App(), getServiceHealth(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+68 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (41): dependencies, expo@^58.0.25, expo-constants@~58.0.16, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0 (+33 more)

### Community 6 - "FE/package.json"
Cohesion: 0.08
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "incidentService.js"
Cohesion: 0.28
Nodes (14): addIncidentNote(), assignIncident(), buildIncidentGroupKey(), checkAndEscalateOverdueIncidents(), correlateAnomalyToIncident(), enrichAnomaliesWithIncidentState(), getIncidentState(), getIncidentStmt (+6 more)

### Community 8 - "search-api/index.js"
Cohesion: 0.09
Nodes (21): aiLimiter, allowedOrigins, app, AUDIT_ACTION_TEXT_VI, authLimiter, broadcastNewLog(), corsOptions, currentFile (+13 more)

### Community 9 - "pushService.js"
Cohesion: 0.26
Nodes (13): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), isExpoPushToken() (+5 more)

### Community 10 - "rule-based/detector.js"
Cohesion: 0.26
Nodes (11): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectMaliciousPayload(), detectRuleBased(), getEffectiveKeywords(), MALICIOUS_PATTERNS (+3 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "stream_real_hdfs.js"
Cohesion: 0.48
Nodes (6): __dirname, main(), parseBglLine(), parseHdfsLine(), readLogFile(), sendBatch()

### Community 13 - "sqlite.js"
Cohesion: 0.14
Nodes (17): BACKUP_DIR, createDatabaseBackup(), DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase() (+9 more)

### Community 14 - "DrainParser"
Cohesion: 0.24
Nodes (6): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain()

### Community 15 - "opensearchQueries.js"
Cohesion: 0.11
Nodes (40): buildLiveIncidentAiContext(), callAI(), callGemini(), callGroq(), chatWithAI(), cleanOutput(), DEPRECATED_GEMINI_MODELS, __dirname (+32 more)

### Community 17 - "api_security.test.js"
Cohesion: 0.09
Nodes (38): ghiLichSuCron(), alertConfig, alertDeduplicationMap, alertThrottleState, buildAlertEmailHtml(), canSendChannelAlert(), checkDeduplication(), describeEscalated() (+30 more)

### Community 18 - "notificationService.js"
Cohesion: 0.22
Nodes (9): db, clearAllNotifications(), createAndEmitNotifications(), deleteNotificationById(), formatNotificationRow(), getUsernamesByRole(), listNotificationsForUser(), markAllNotificationsRead() (+1 more)

### Community 19 - "full_evaluation.js"
Cohesion: 0.17
Nodes (15): BGL_LOG, BGL_STRUCTURED, calculateMetrics(), calculatePercentiles(), __dirname, evaluateDrainQuality(), generateMockLogs(), HDFS_LABEL (+7 more)

### Community 20 - "parser/index.js"
Cohesion: 0.06
Nodes (53): computeHybridAnomalyScore(), refreshDynamicKeywords(), app, persistFallbackLogs(), VALID_LEVELS, validateLogPayload(), danhDauLogDuPhongDaDongBo(), layLogDuPhongChuaDongBo() (+45 more)

### Community 21 - "anomaly-engine/index.js"
Cohesion: 0.20
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 22 - "bgl/generate_vectors.js"
Cohesion: 0.25
Nodes (8): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, main(), OUT_FILE, VOCAB_OUT_FILE

### Community 23 - "hdfs/generate_vectors.js"
Cohesion: 0.27
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 25 - "ref_fs"
Cohesion: 0.28
Nodes (7): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run()

### Community 26 - "log_generator.js"
Cohesion: 0.33
Nodes (5): generateRandomBatch(), LEVELS, MESSAGES, sendLogsToCollector(), SERVICES

### Community 27 - "e2e_and_fault_benchmark.js"
Cohesion: 0.11
Nodes (11): calcStats(), __dirname, runE2EAndFaultBenchmark(), testDbPath, __dirname, tempDbPath, TEST_CASES, children (+3 more)

### Community 28 - "ref_react"
Cohesion: 0.16
Nodes (19): AnomalyCard(), LEVEL_LABELS_VI, styles, ChangePasswordModal(), styles, useAuth(), useToast(), useKeyboardHeight() (+11 more)

### Community 29 - "api/config.js"
Cohesion: 0.29
Nodes (5): CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE, LOCAL_API_BASE, NGROK_SERVER_URL

### Community 30 - "SreMessengerModal.js"
Cohesion: 0.31
Nodes (9): getCacheKey(), LEVEL_LABELS_VI, readThreadCache(), resolveThreadKey(), SreMessengerModal(), styles, writeThreadCache(), SreChatScreen() (+1 more)

### Community 31 - "statistical/detector.js"
Cohesion: 0.50
Nodes (7): buildTimeSeries(), createErrorRateTracker(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 35 - "AnomaliesScreen.js"
Cohesion: 0.15
Nodes (15): CustomTabBar(), styles, MainTabNavigator(), Tab, LEVEL_COLORS, LEVEL_NAMES_VI, STATUS_NAMES_VI, styles (+7 more)

### Community 37 - "RootNavigator.js"
Cohesion: 0.15
Nodes (21): getAuthToken(), getServerUrl(), FloatingAiAssistant(), AppStackNavigator(), Stack, AuthStackNavigator(), GlobalNotificationBridge(), RootNavigator() (+13 more)

### Community 39 - "apiClient"
Cohesion: 0.25
Nodes (13): apiClient(), setAuthToken(), setSessionExpiredHandler(), styles, AuthContext, AuthProvider(), AdminSettingsScreen(), styles (+5 more)

### Community 43 - "ThemeContext.js"
Cohesion: 0.39
Nodes (6): App(), MainApp(), styles, ToastContext, ToastProvider(), ThemeProvider()

## Knowledge Gaps
- **2 isolated node(s):** `./database/sqlite.js`, `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 249 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dotenv` connect `parser/index.js` to `cloudinaryService.js`, `BE/package.json`, `authService.js`, `search-api/index.js`, `pushService.js`, `opensearchQueries.js`, `api_security.test.js`, `anomaly-engine/index.js`, `e2e_and_fault_benchmark.js`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **What connects `./database/sqlite.js`, `RFC-3164` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.12685560053981107 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `App.jsx` to `FE/package.json`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05410628019323672 - nodes in this community are weakly interconnected._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.0707070707070707 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0668859649122807 - nodes in this community are weakly interconnected._