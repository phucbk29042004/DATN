import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Modal,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, RotateCcw, Radio, Clock, ShieldAlert, X, SlidersHorizontal, Activity, MessageSquare } from 'lucide-react-native';
import { useIsFocused } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import { onLogBatch } from '../../services/realtime';
import FilterSheetModal from '../../components/FilterSheetModal';

const TIME_RANGES = [
  { key: '1h', label: '1h qua' },
  { key: '24h', label: '24h qua' },
  { key: '7d', label: '7d qua' },
  { key: 'ALL', label: 'Tất cả' },
];

const LEVEL_LABELS_VI = {
  ALL: 'Tất cả',
  INFO: 'Thông tin',
  WARN: 'Chú ý',
  ERROR: 'Lỗi',
  FATAL: 'Nghiêm trọng',
};

// Log bất thường cùng sự cố có chung `id` (mã sự cố), nên nhận diện từng log bằng `hash_id`
const addUniqueLog = (list, log, max) => {
  const key = log?.hash_id || log?.id;
  if (key && list.some((item) => (item.hash_id || item.id) === key)) return list;
  return [log, ...list].slice(0, max);
};

export default function QuickActionScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('ALL');
  const [timeRange, setTimeRange] = useState('24h');
  const [logs, setLogs] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [isRealtime, setIsRealtime] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [rcaLoading, setRcaLoading] = useState(false);
  const [rcaResult, setRcaResult] = useState('');
  const [rcaError, setRcaError] = useState('');

  const initialSearchDone = useRef(false);
  const skipNextDebounceRef = useRef(false);
  const isFocused = useIsFocused();
  const logsRef = useRef(logs);
  logsRef.current = logs;

  // Tìm kiếm logs qua API
  const executeSearch = useCallback(async (isManual = false, overrides = null, { keepRealtime = false } = {}) => {
    const activeQuery = overrides && 'query' in overrides ? overrides.query : query;
    const activeLevel = overrides && 'level' in overrides ? overrides.level : level;
    const activeTimeRange = overrides && 'timeRange' in overrides ? overrides.timeRange : timeRange;

    setLoading(true);
    if (!keepRealtime) setIsRealtime(false);
    try {
      let endpoint = `/logs/search?size=40`;
      if (activeQuery.trim()) endpoint += `&q=${encodeURIComponent(activeQuery.trim())}`;
      if (activeLevel !== 'ALL') endpoint += `&level=${activeLevel}`;

      // Time range ("Tất cả" phải gửi mốc đầu rõ ràng, nếu không máy chủ mặc định chỉ lấy 24h)
      const msMap = { '1h': 3600000, '24h': 86400000, '7d': 7 * 86400000 };
      const fromIso = activeTimeRange === 'ALL'
        ? new Date(0).toISOString()
        : new Date(Date.now() - (msMap[activeTimeRange] || 86400000)).toISOString();
      const toIso = new Date().toISOString();
      endpoint += `&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`;

      const res = await apiClient(endpoint);
      setLogs(res.logs || []);
      setTotalCount(res.total || 0);

      if (isManual) {
        showToast(`Tìm thấy ${(res.total || 0).toLocaleString()} kết quả`, 'success');
      }
    } catch (err) {
      if (isManual) {
        showToast('Lỗi khi tra cứu log', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [query, level, timeRange, showToast]);

  // Initial load
  useEffect(() => {
    if (!initialSearchDone.current) {
      initialSearchDone.current = true;
      executeSearch(false);
    }
  }, [executeSearch]);

  // ── Debounce Live Search (320ms) ──
  useEffect(() => {
    if (!initialSearchDone.current) return;
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      executeSearch(false);
    }, 320);
    return () => clearTimeout(timer);
  }, [query, level, timeRange, executeSearch]);

  // Luồng realtime (chỉ khi bật Realtime và tab đang mở), nhận log theo lô từ kết nối dùng chung
  useEffect(() => {
    if (!isRealtime || !isFocused) return undefined;
    const activeLevel = level;
    const q = query.trim().toLowerCase();
    // Log realtime phải khớp bộ lọc đang chọn, nếu không danh sách lọc "Lỗi" sẽ lẫn INFO và tổng bị phồng
    const matchesFilter = (l) => {
      if (activeLevel !== 'ALL' && String(l?.level || '').toUpperCase() !== activeLevel) return false;
      if (q) {
        const hay = `${l?.message || ''} ${l?.service || l?.service_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    };
    return onLogBatch((batch) => {
      // Chỉ cộng tổng với log thật sự mới, so với danh sách đang hiển thị
      let next = logsRef.current;
      let added = 0;
      for (const newLog of batch) {
        if (!matchesFilter(newLog)) continue;
        const updated = addUniqueLog(next, newLog, 50);
        if (updated !== next) added += 1;
        next = updated;
      }
      if (added === 0) return;
      logsRef.current = next;
      setLogs(next);
      setTotalCount((c) => c + added);
    });
  }, [isRealtime, isFocused, level, query]);

  // Mở lại tab khi đang bật Realtime: tải lại để bù phần log bị bỏ qua lúc tab ẩn
  const wasFocusedRef = useRef(isFocused);
  useEffect(() => {
    if (isFocused && !wasFocusedRef.current && isRealtime) {
      executeSearch(false, null, { keepRealtime: true });
    }
    wasFocusedRef.current = isFocused;
  }, [isFocused, isRealtime, executeSearch]);

  const handleReset = () => {
    setQuery('');
    setLevel('ALL');
    setTimeRange('24h');
    setIsRealtime(false);
    showToast('Đã đặt lại bộ lọc tìm kiếm', 'info');
  };

  const toggleRealtime = () => {
    const next = !isRealtime;
    setIsRealtime(next);
    showToast(next ? 'Đã bật luồng log thời gian thực' : 'Đã tạm dừng thời gian thực', 'info');
  };

  const getLevelColor = (lvl) => {
    switch (lvl) {
      case 'FATAL':
        return '#dc2626';
      case 'ERROR':
        return '#ef4444';
      case 'WARN':
        return '#f59e0b';
      case 'INFO':
      default:
        return '#3b82f6';
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface }]}>
        <View style={styles.titleRow}>
          <Search size={18} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text }]}>Tra Cứu Log Trực Tuyến</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.realtimePill,
            { backgroundColor: isRealtime ? 'rgba(16, 185, 129, 0.15)' : colors.surfaceVariant, borderColor: isRealtime ? '#10b981' : colors.borderSubtle },
          ]}
          onPress={toggleRealtime}
          activeOpacity={0.7}
        >
          <Radio size={11} color={isRealtime ? '#10b981' : colors.textMuted} />
          <Text
            style={[
              styles.realtimeText,
              { color: isRealtime ? '#10b981' : colors.textMuted },
            ]}
          >
            {isRealtime ? 'Thời gian thực' : 'Tạm dừng'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Compact Search & Filter Bar */}
      <View style={[styles.searchBox, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.searchBarRow}>
          <View style={[styles.inputRow, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
            <Search size={15} color={colors.textMuted} />
            <TextInput
              style={[styles.input, { color: colors.text }]}
              placeholder="Tìm từ khóa, dịch vụ..."
              placeholderTextColor={colors.textMuted}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => executeSearch(true)}
              returnKeyType="search"
              autoCapitalize="none"
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery('')}>
                <X size={15} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {(() => {
            const activeCount = (timeRange !== '24h' ? 1 : 0) + (level !== 'ALL' ? 1 : 0);
            const activeBlue = colors.link || colors.primary;
            return (
              <TouchableOpacity
                onPress={() => setFilterOpen(true)}
                activeOpacity={0.75}
                style={[
                  styles.filterTriggerBtn,
                  {
                    backgroundColor: activeCount > 0 ? colors.primaryLight : colors.surfaceVariant,
                    borderColor: activeCount > 0 ? activeBlue : colors.border,
                  },
                ]}
              >
                <SlidersHorizontal size={14} color={activeCount > 0 ? activeBlue : colors.text} />
                <Text style={[styles.filterTriggerText, { color: activeCount > 0 ? activeBlue : colors.text }]}>
                  Bộ lọc{activeCount > 0 ? ` (${activeCount})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })()}
        </View>

        {/* Actions Summary Bar */}
        <View style={[styles.actionsBar, { borderTopColor: colors.borderSubtle }]}>
          <Text style={[styles.resultCountText, { color: colors.textSecondary }]} numberOfLines={1}>
            {loading
              ? 'Đang tìm kiếm...'
              : `${logs.length} / ${totalCount.toLocaleString('vi-VN')} log · ${TIME_RANGES.find(t => t.key === timeRange)?.label || timeRange} · ${LEVEL_LABELS_VI[level] || level}`}
          </Text>

          <View style={styles.actionButtonsRight}>
            {(query || level !== 'ALL' || timeRange !== '24h') && (
              <TouchableOpacity
                style={[styles.btnReset, { borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}
                onPress={handleReset}
                activeOpacity={0.7}
              >
                <RotateCcw size={12} color={colors.textSecondary} />
                <Text style={[styles.btnResetText, { color: colors.textSecondary }]}>Đặt lại</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      <FilterSheetModal
        visible={filterOpen}
        title="Bộ lọc Tra cứu Log"
        values={{ timeRange, level }}
        sections={[
          {
            key: 'timeRange',
            label: 'Khung thời gian',
            defaultValue: '24h',
            options: TIME_RANGES.map((t) => ({ value: t.key, label: t.label })),
          },
          {
            key: 'level',
            label: 'Mức độ nghiêm trọng',
            defaultValue: 'ALL',
            options: ['ALL', 'INFO', 'WARN', 'ERROR', 'FATAL'].map((lvl) => ({
              value: lvl,
              label: LEVEL_LABELS_VI[lvl] || lvl,
              color: lvl === 'ALL' ? undefined : getLevelColor(lvl),
            })),
          },
        ]}
        onReset={handleReset}
        onApply={(next) => {
          const nextTimeRange = next.timeRange || '24h';
          const nextLevel = next.level || 'ALL';
          skipNextDebounceRef.current = true;
          setTimeRange(nextTimeRange);
          setLevel(nextLevel);
          executeSearch(true, { timeRange: nextTimeRange, level: nextLevel });
        }}
        onClose={() => setFilterOpen(false)}
      />

      {/* Log Stream List */}
      {loading && logs.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.loadingLabel, { color: colors.textSecondary }]}>Đang truy vấn dữ liệu...</Text>
        </View>
      ) : logs.length === 0 ? (
        <View style={styles.centerBox}>
          <Clock size={36} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            {isRealtime ? 'Đang chờ luồng log thời gian thực...' : 'Không tìm thấy kết quả phù hợp'}
          </Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            {isRealtime
              ? 'Log mới từ máy chủ sẽ tự động hiển thị tại đây.'
              : 'Hãy thử đổi từ khóa, mở rộng khung giờ hoặc mức độ.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item, idx) => item.hash_id || item.id || `${item.timestamp}-${idx}`}
          contentContainerStyle={{ paddingVertical: 8, paddingBottom: 95 }}
          renderItem={({ item, index }) => {
            const lvl = (item.level || 'INFO').toUpperCase();
            const lvlColor = getLevelColor(lvl);
            const score = item.anomaly_score ?? 0;

            return (
              <TouchableOpacity
                style={[
                  styles.logRow,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => {
                  setRcaResult('');
                  setRcaError('');
                  setSelectedLog(item);
                }}
                activeOpacity={0.75}
              >
                <View style={styles.logMetaRow}>
                  <View style={[styles.badgePill, { backgroundColor: `${lvlColor}18`, borderColor: `${lvlColor}40` }]}>
                    <Text style={[styles.badgeText, { color: lvlColor }]}>{LEVEL_LABELS_VI[lvl] || lvl}</Text>
                  </View>
                  <Text style={[styles.logService, { color: colors.text }]} numberOfLines={1}>
                    {item.service_name || item.service || 'Không rõ'}
                  </Text>
                  {score >= 0.7 && (
                    <View style={[styles.scoreBadge, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
                      <ShieldAlert size={10} color="#ef4444" />
                      <Text style={styles.scoreText}>{(score * 100).toFixed(0)}%</Text>
                    </View>
                  )}
                  <Text style={[styles.logTime, { color: colors.textMuted }]}>
                    {item.timestamp ? new Date(item.timestamp).toLocaleTimeString('vi-VN') : ''}
                  </Text>
                </View>
                <Text style={[styles.logMessage, { color: colors.text }]} numberOfLines={2}>
                  {item.message || item.drain_template || '-'}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Modal Xem Chi Tiết Log */}
      <Modal visible={!!selectedLog} transparent animationType="fade" onRequestClose={() => setSelectedLog(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Chi Tiết Dòng Log</Text>
              <TouchableOpacity onPress={() => setSelectedLog(null)}>
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {selectedLog && (
              <ScrollView style={styles.modalBodyScroll} showsVerticalScrollIndicator={true}>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>Mức độ:</Text>
                  <Text style={[styles.detailVal, { color: getLevelColor(selectedLog.level), fontWeight: '700' }]}>
                    {LEVEL_LABELS_VI[String(selectedLog.level || 'INFO').toUpperCase()] || selectedLog.level}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>Dịch vụ:</Text>
                  <Text style={[styles.detailVal, { color: colors.text }]}>
                    {selectedLog.service_name || selectedLog.service || 'Không rõ'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>Thời gian:</Text>
                  <Text style={[styles.detailVal, { color: colors.text }]}>{selectedLog.timestamp}</Text>
                </View>
                {selectedLog.drain_template ? (
                  <View style={styles.detailBlock}>
                    <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>Mẫu log (Drain):</Text>
                    <Text style={[styles.detailCode, { backgroundColor: colors.surfaceVariant, color: colors.primary }]} selectable>
                      {selectedLog.drain_template}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.detailBlock}>
                  <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>Nội dung log:</Text>
                  <Text style={[styles.detailCode, { backgroundColor: colors.surfaceVariant, color: colors.text, borderColor: colors.borderSubtle, borderWidth: 1 }]} selectable>
                    {selectedLog.message}
                  </Text>
                </View>

                {/* Kết quả Phân tích nguyên nhân RCA */}
                {(rcaLoading || rcaResult || rcaError) && (
                  <View style={[styles.rcaResultBox, { backgroundColor: colors.surfaceVariant, borderColor: rcaError ? colors.danger : (colors.link || colors.primary) }]}>
                    <Text style={[styles.rcaBoxTitle, { color: rcaError ? colors.danger : (colors.link || colors.primary) }]}>
                      {rcaError ? 'Lỗi phân tích AI' : 'Kết quả phân tích nguyên nhân (RCA)'}
                    </Text>
                    {rcaLoading ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                        <ActivityIndicator size="small" color={colors.link || colors.primary} />
                        <Text style={{ fontSize: 12.5, color: colors.textSecondary }}>Đang phân tích log...</Text>
                      </View>
                    ) : (
                      <Text
                        selectable
                        style={{ fontSize: 13, lineHeight: 20, color: rcaError ? colors.danger : colors.text }}
                      >
                        {rcaError || rcaResult}
                      </Text>
                    )}
                  </View>
                )}
              </ScrollView>
            )}

            {/* 2 nút hành động: Phân tích nguyên nhân (RCA) & Trao đổi trong Chat SRE */}
            {selectedLog && (
              <View style={styles.detailActionsRow}>
                <TouchableOpacity
                  style={[styles.detailActionBtn, { backgroundColor: colors.primaryLight, borderColor: colors.link || colors.primary }]}
                  onPress={async () => {
                    if (rcaLoading) return;
                    setRcaLoading(true);
                    setRcaError('');
                    try {
                      const res = await apiClient('/ai/explain-log', {
                        method: 'POST',
                        body: JSON.stringify({ log: selectedLog }),
                      });
                      setRcaResult(res?.explanation || res?.reply || res?.analysis || 'Đã hoàn tất phân tích.');
                    } catch (err) {
                      setRcaError(err?.message || 'Không thể phân tích log lúc này');
                    } finally {
                      setRcaLoading(false);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Activity size={14} color={colors.link || colors.primary} />
                  <Text style={[styles.detailActionText, { color: colors.link || colors.primary }]} numberOfLines={1}>
                    Phân tích (RCA)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.detailActionBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
                  onPress={() => {
                    const logToShare = selectedLog;
                    setSelectedLog(null);
                    navigation?.navigate?.('SreChat', { taggedLog: logToShare });
                  }}
                  activeOpacity={0.8}
                >
                  <MessageSquare size={14} color={colors.text} />
                  <Text style={[styles.detailActionText, { color: colors.text }]} numberOfLines={1}>
                    Trao đổi Chat SRE
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={[styles.closeModalBtn, { backgroundColor: colors.primary, marginTop: 10 }]}
              onPress={() => setSelectedLog(null)}
            >
              <Text style={styles.closeModalBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  realtimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
    gap: 4,
  },
  realtimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  searchBox: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.2,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  inputRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 9999,
    borderWidth: 1.2,
    height: 40,
  },
  input: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    fontSize: 13,
  },
  filterTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  filterTriggerText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.06)',
  },
  resultCountText: {
    fontSize: 11.5,
    fontWeight: '400',
  },
  actionButtonsRight: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  btnReset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  btnResetText: {
    fontSize: 11.5,
    fontWeight: '400',
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  loadingLabel: {
    marginTop: 10,
    fontSize: 12.5,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },
  logRow: {
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.2,
  },
  logMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  badgePill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  logService: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  scoreText: {
    color: '#ef4444',
    fontSize: 9.5,
    fontWeight: '700',
  },
  logTime: {
    fontSize: 10.5,
  },
  logMessage: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: 'monospace',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    padding: 14,
  },
  modalContent: {
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 16,
    maxHeight: '88%',
  },
  modalBodyScroll: {
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rcaResultBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  rcaBoxTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  detailActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  detailActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 9999,
    borderWidth: 1.2,
    paddingHorizontal: 10,
  },
  detailActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  closeModalBtn: {
    height: 42,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeModalBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailVal: {
    fontSize: 12,
  },
  detailBlock: {
    marginTop: 8,
  },
  detailCode: {
    marginTop: 4,
    padding: 8,
    borderRadius: 6,
    fontSize: 11.5,
    fontFamily: 'monospace',
    lineHeight: 16,
  },
});
