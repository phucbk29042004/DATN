# Graph Report - DATN  (2026-11-29)

## Corpus Check
- 98 files · ~98,685 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 17 file(s) not represented in the graph (top: .pkl 4, (none) 3, .example 2)

## Summary
- 660 nodes · 1500 edges · 31 communities (28 shown, 3 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ec23580c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useTheme
- BE/package.json
- DrainParser
- ml_api.py
- App.jsx
- Mobile/package.json
- FE/package.json
- parser/index.js
- search-api/index.js
- scripts
- authService.js
- expo
- aiService.js
- sqlite.js
- opensearch.js
- opensearchQueries.js
- cronService.js
- alertService.js
- anomaly-engine/index.js
- parser/index.js
- bgl/generate_vectors.js
- hdfs/generate_vectors.js
- full_evaluation.js
- vercel.json
- parseLog
- statistical/detector.js
- pushService.js
- parser/index.js
- dotenv
- api_security.test.js

## God Nodes (most connected - your core abstractions)
1. `useTheme()` - 39 edges
2. `apiClient()` - 26 edges
3. `react-native` - 23 edges
4. `App()` - 22 edges
5. `useAuth()` - 21 edges
6. `lucide-react-native` - 18 edges
7. `react-native-safe-area-context` - 17 edges
8. `scripts` - 17 edges
9. `lucide-react` - 16 edges
10. `useToast()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `vectorizeWithFrozenVocab()` --calls--> `DrainParser`  [EXTRACTED]
  BE/anomaly-engine/template-mining/vectorizer.js → BE/anomaly-engine/template-mining/drain.js
- `runFullEvaluation()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/full_evaluation.js → BE/anomaly-engine/template-mining/drain.js
- `runBenchmark()` --calls--> `DrainParser`  [EXTRACTED]
  BE/benchmark/pipeline_benchmark.js → BE/anomaly-engine/template-mining/drain.js
- `setMaintenanceMode()` --calls--> `ghiNhatKyHeThong()`  [EXTRACTED]
  BE/search-api/alertService.js → BE/database/sqlite.js
- `flushBuffer()` --calls--> `bulkIndexLogs()`  [EXTRACTED]
  BE/parser/index.js → BE/storage/opensearch.js

## Import Cycles
- None detected.

## Communities (31 total, 3 thin omitted)

### Community 0 - "useTheme"
Cohesion: 0.06
Nodes (85): App(), MainApp(), apiClient(), getAuthToken(), setAuthToken(), CURRENT_LAN_IP, DEFAULT_API_BASE, DEFAULT_COLLECTOR_BASE (+77 more)

### Community 1 - "BE/package.json"
Cohesion: 0.12
Nodes (22): dependencies, bcryptjs@^3.0.3, better-sqlite3@^13.2.0, cors@^2.8.5, ioredis@^5.3.2, jsonwebtoken@^9.0.3, node-cron@^4.6.0, nodemailer@^10.3.1 (+14 more)

### Community 2 - "DrainParser"
Cohesion: 0.24
Nodes (6): DrainParser, LogCluster, mergeTemplates(), similarity(), tokenize(), fitDrain()

### Community 3 - "ml_api.py"
Cohesion: 0.07
Nodes (12): health(), lifespan(), _load_models(), predict(), PredictRequest, PredictResponse, reload_model(), _build_report() (+4 more)

### Community 4 - "App.jsx"
Cohesion: 0.08
Nodes (44): App(), formatVnDateTime(), KpiSkeleton(), LEVEL_COLORS, Skeleton(), ToastContainer(), toLocalDatetimeInputString(), useToast() (+36 more)

### Community 5 - "Mobile/package.json"
Cohesion: 0.06
Nodes (41): dependencies, expo@^58.0.25, expo-image-picker@^58.0.10, expo-notifications@~58.1.10, expo-status-bar@~58.0.5, lucide-react-native@^1.73.0, react@19.3.0, react-native@0.88.1 (+33 more)

### Community 6 - "FE/package.json"
Cohesion: 0.09
Nodes (29): dependencies, lucide-react@^0.380.0, react@^18.3.1, react-dom@^18.3.1, recharts@^2.12.7, socket.io-client@^4.8.3, xlsx@^0.18.5, devDependencies (+21 more)

### Community 7 - "parser/index.js"
Cohesion: 0.28
Nodes (8): REDIS_HOST, REDIS_PORT, redisConnection, calculateAvgLatency(), calculateThroughput(), getPipelineHealth(), latencySamples, secondBuckets

### Community 8 - "search-api/index.js"
Cohesion: 0.11
Nodes (20): aiLimiter, allowedOrigins, app, authLimiter, broadcastNewLog(), corsOptions, currentFile, __dirname (+12 more)

### Community 9 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, benchmark, benchmark:full, generate:logs, generate:vectors-bgl, generate:vectors-hdfs, ml:train-bgl, ml:train-hdfs (+9 more)

### Community 10 - "authService.js"
Cohesion: 0.15
Nodes (20): db, ghiNhatKyHeThong(), authenticateToken(), changePassword(), createUser(), deleteUser(), JWT_SECRET, listChatDirectory() (+12 more)

### Community 11 - "expo"
Cohesion: 0.11
Nodes (17): backgroundColor, adaptiveIcon, googleServicesFile, package, expo, android, ios, name (+9 more)

### Community 12 - "aiService.js"
Cohesion: 0.07
Nodes (32): bglPath, __dirname, hdfsPath, outputPath, parseBglLine(), parseHdfsLine(), run(), __dirname (+24 more)

### Community 13 - "sqlite.js"
Cohesion: 0.18
Nodes (11): DATA_DIR, dbDir, __dirname, ensureSchemaMigrations(), __filename, initDatabase(), layDanhSachTinNhanNoiBo(), luuTinNhanNoiBo() (+3 more)

### Community 14 - "opensearch.js"
Cohesion: 0.39
Nodes (7): luuLogDuPhong(), @opensearch-project/opensearch@^2.6.0, bulkIndexLogs(), getDailyIndexName(), indexLogDocument(), opensearchClient, @opensearch-project/opensearch

### Community 15 - "opensearchQueries.js"
Cohesion: 0.19
Nodes (17): __dirname, extractDrainTemplate(), fallbackAnomalyAnalytics(), fallbackDrainTemplates(), fallbackKpiStats(), fallbackLogStats(), fallbackRecentAnomalies(), fallbackSearchLogs() (+9 more)

### Community 17 - "cronService.js"
Cohesion: 0.30
Nodes (11): ghiLichSuCron(), alertConfig, cronConfig, generate24hDigestData(), initCronJobs(), reloadCronJobs(), runLogRetentionCleanup(), sendDailyDigestReport() (+3 more)

### Community 18 - "alertService.js"
Cohesion: 0.26
Nodes (13): alertDeduplicationMap, buildAlertEmailHtml(), checkDeduplication(), dispatchAlerts(), escapeHtml(), getMaintenanceMode(), loadConfigFromSqlite(), renderOperationalEmailShell() (+5 more)

### Community 19 - "anomaly-engine/index.js"
Cohesion: 0.20
Nodes (13): callMlPredict(), __dirname, DRAIN_WORKER_PATH, exportVectorsForML(), __filename, FROZEN_VOCAB_PATH, loadFrozenVocab(), ML_API_TIMEOUT_MS (+5 more)

### Community 20 - "parser/index.js"
Cohesion: 0.26
Nodes (9): ALERT_LEVELS, cachedDynamicKeywords, checkLogLineSingle(), CRITICAL_KEYWORDS, detectRuleBased(), getEffectiveKeywords(), calculatePercentiles(), generateMockLogs() (+1 more)

### Community 21 - "bgl/generate_vectors.js"
Cohesion: 0.23
Nodes (8): buildBglTimeWindows(), loadBglDataset(), parseBglLogFile(), __dirname, LOG_FILE, main(), OUT_FILE, VOCAB_OUT_FILE

### Community 22 - "hdfs/generate_vectors.js"
Cohesion: 0.26
Nodes (9): __dirname, LABEL_FILE, LOG_FILE, main(), OUT_FILE, buildHdfsSequences(), loadHdfsDataset(), loadHdfsLabels() (+1 more)

### Community 23 - "full_evaluation.js"
Cohesion: 0.24
Nodes (10): BGL_LOG, calculateMetrics(), calculatePercentiles(), __dirname, generateMockLogs(), HDFS_LABEL, HDFS_LOG, RESULTS_BGL (+2 more)

### Community 25 - "parseLog"
Cohesion: 0.50
Nodes (6): generateLogHashId(), parseJsonLog(), parseLog(), parseNginxLog(), parseSyslog(), RFC-3164

### Community 26 - "statistical/detector.js"
Cohesion: 0.62
Nodes (6): buildTimeSeries(), detectMovingAverage(), detectStatistical(), detectZScore(), mean(), stdDev()

### Community 27 - "pushService.js"
Cohesion: 0.29
Nodes (11): getPushTokens(), removePushToken(), emitSreChatMessage(), base64UrlEncode(), __dirname, dispatchPushNotification(), getGoogleAccessToken(), loadFirebaseCredentials() (+3 more)

### Community 28 - "parser/index.js"
Cohesion: 0.17
Nodes (13): refreshDynamicKeywords(), bullmq@^5.1.0, addToBuffer(), flushBuffer(), logBuffer, logParserWorker, LOG_QUEUE_NAME, REALTIME_LOG_CHANNEL (+5 more)

### Community 29 - "dotenv"
Cohesion: 0.22
Nodes (7): app, VALID_LEVELS, dotenv@^16.4.5, express@^4.19.2, rawLogsQueue, dotenv, express

## Knowledge Gaps
- **1 isolated node(s):** `RFC-3164`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 208 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dotenv` connect `dotenv` to `BE/package.json`, `search-api/index.js`, `authService.js`, `aiService.js`, `opensearch.js`, `cronService.js`, `alertService.js`, `anomaly-engine/index.js`, `pushService.js`, `parser/index.js`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **What connects `RFC-3164` to the rest of the system?**
  _1 weakly-connected nodes found - possible missing edges._
- **Should `useTheme` be split into smaller, more focused modules?**
  _Cohesion score 0.0627763041556145 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `BE/package.json`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `BE/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.11857707509881422 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `App.jsx` to `FE/package.json`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `ml_api.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07419712070874862 - nodes in this community are weakly interconnected._