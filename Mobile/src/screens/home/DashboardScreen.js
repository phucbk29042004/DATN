import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Database,
  AlertTriangle,
  Layers,
  TrendingUp,
  RefreshCw,
  Activity,
  X,
  FileText,
  Clock,
  MessageSquare,
  Bell,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import io from 'socket.io-client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient, getAuthToken } from '../../api/client';
import { getServerUrl } from '../../api/config';
import KpiCard from '../../components/KpiCard';
import PipelineHealthCard from '../../components/PipelineHealthCard';
import NotificationModal from '../../components/NotificationModal';
import UserAvatar from '../../components/UserAvatar';

const LEVEL_LABELS_VI = {
  INFO: 'Thông tin',
  WARN: 'Chú ý',
  ERROR: 'Lỗi',
  FATAL: 'Nghiêm trọng',
};

const HEALTH_LABELS_VI = {
  HEALTHY: 'Ổn định',
  WARNING: 'Chú ý',
  DEGRADED: 'Suy giảm',
  UNHEALTHY: 'Mất kết nối',
};

export default function DashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { currentUser, totalUnreadChat, unreadNotifCount } = useAuth();
  const { showToast } = useToast();
  const scrollViewRef = useRef(null);

  const [refreshing, setRefreshing] = useState(false);
  const [kpi, setKpi] = useState(null);
  const [stats, setStats] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const lastSyncRef = useRef(0);
  const syncTimerRef = useRef(null);

  const fetchDashboardData = useCallback(async (isUserAction = false) => {
    try {
      if (isUserAction) {
        showToast('Đang làm mới dữ liệu hệ thống...', 'info');
      }

      const [kpiRes, statsRes, healthRes, logsRes] = await Promise.all([
        apiClient('/stats/kpi').catch(() => null),
        apiClient('/logs/stats').catch(() => null),
        apiClient('/pipeline/health').catch(() => null),
        apiClient('/logs/search?size=15').catch(() => null),
      ]);

      if (kpiRes) setKpi(kpiRes);
      if (statsRes) setStats(statsRes);
      setHealthData(healthRes);
      if (logsRes?.logs) setRecentLogs(logsRes.logs);

      if (isUserAction) {
        showToast('Đã làm mới dữ liệu thành công', 'success');
      }
    } catch (err) {
      if (isUserAction) {
        showToast('Lỗi khi tải dữ liệu từ máy chủ', 'error');
      }
    }
  }, [showToast]);

  useEffect(() => {
    fetchDashboardData(false);
    const unsubFocus = navigation?.addListener
      ? navigation.addListener('focus', () => fetchDashboardData(false))
      : undefined;
    return () => {
      if (unsubFocus) unsubFocus();
    };
  }, [navigation, fetchDashboardData]);

  useEffect(() => {
    let active = true;
    let socket = null;

    const connectRealtime = async () => {
      try {
        const [serverUrl, token] = await Promise.all([getServerUrl(), getAuthToken()]);
        if (!active || !serverUrl) return;

        socket = io(serverUrl, {
          transports: ['websocket', 'polling'],
          extraHeaders: { 'ngrok-skip-browser-warning': 'true' },
          auth: token ? { token } : undefined,
        });

        socket.on('new_log', (logEntry) => {
          if (!active || !logEntry) return;
          setRecentLogs((prev) => [logEntry, ...prev].slice(0, 15));

          const lvl = String(logEntry.level || 'INFO').toUpperCase();
          const isAnomaly = Boolean(logEntry.is_anomaly || (logEntry.anomaly_score ?? 0) >= 0.7);
          setKpi((prev) =>
            prev
              ? {
                  ...prev,
                  total_logs_24h: (prev.total_logs_24h ?? 0) + 1,
                  anomaly_count_1h: isAnomaly ? (prev.anomaly_count_1h ?? 0) + 1 : prev.anomaly_count_1h,
                  fatal_count_1h: lvl === 'FATAL' ? (prev.fatal_count_1h ?? 0) + 1 : prev.fatal_count_1h,
                }
              : prev
          );
          setStats((prev) => {
            if (!prev || !Array.isArray(prev.by_level)) return prev;
            let matched = false;
            const nextLevels = prev.by_level.map((b) => {
              if (b.level === lvl) {
                matched = true;
                return { ...b, count: (b.count || 0) + 1 };
              }
              return b;
            });
            if (!matched) nextLevels.push({ level: lvl, count: 1 });
            return { ...prev, by_level: nextLevels };
          });

          const now = Date.now();
          if (now - lastSyncRef.current >= 5000) {
            lastSyncRef.current = now;
            fetchDashboardData(false);
          } else if (!syncTimerRef.current) {
            syncTimerRef.current = setTimeout(() => {
              syncTimerRef.current = null;
              lastSyncRef.current = Date.now();
              if (active) fetchDashboardData(false);
            }, 5000);
          }
        });
      } catch {}
    };

    connectRealtime();
    const intervalId = setInterval(() => {
      if (active) fetchDashboardData(false);
    }, 10000);

    return () => {
      active = false;
      clearInterval(intervalId);
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (socket) socket.disconnect();
    };
  }, [fetchDashboardData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDashboardData(true);
    setRefreshing(false);
  };

  const getServiceColor = (service) =>
    service?.status === 'OK' ? colors.success : service?.status === 'DOWN' ? colors.danger : colors.textMuted;

  // Tính throughput logs/phút từ over_time hoặc kpi
  const getLogsPerMinute = () => {
    if (stats?.over_time && stats.over_time.length > 0) {
      const lastPoint = stats.over_time[stats.over_time.length - 1];
      return `${lastPoint.logs}`;
    }
    if (kpi?.total_logs_24h) {
      const avg = Math.round(kpi.total_logs_24h / (24 * 60));
      return `${avg}`;
    }
    return '0';
  };

  const getLevelColor = (level) => {
    switch (level) {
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

  const formatLogTime = (ts) => {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={[styles.topHeader, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={styles.headerLeft}>
          <UserAvatar
            avatarUrl={currentUser?.avatarUrl}
            displayName={currentUser?.displayName}
            username={currentUser?.username}
            role={currentUser?.role}
            size={38}
          />
          <View style={styles.headerUserText}>
            <Text style={[styles.greetingText, { color: colors.text }]} numberOfLines={1}>
              {currentUser?.displayName || currentUser?.username || 'Quản trị viên'}
            </Text>
            <Text style={[styles.roleBadge, { color: colors.link || colors.primary }]} numberOfLines={1}>
              {currentUser?.role === 'admin' ? 'Quản trị viên' : 'Người xem'} · @{currentUser?.username || 'sre'}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            style={[styles.reloadBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, position: 'relative' }]}
            onPress={() => setNotifModalOpen(true)}
            activeOpacity={0.7}
          >
            <Bell size={16} color={colors.text} />
            {unreadNotifCount > 0 && (
              <View style={styles.chatBadge}>
                <Text style={styles.chatBadgeText}>
                  {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.reloadBtn, { backgroundColor: colors.primaryLight, borderColor: colors.border, position: 'relative' }]}
            onPress={() => navigation.navigate('SreChat')}
            activeOpacity={0.7}
          >
            <MessageSquare size={16} color={colors.link || colors.primary} />
            {totalUnreadChat > 0 && (
              <View style={styles.chatBadge}>
                <Text style={styles.chatBadgeText}>
                  {totalUnreadChat > 99 ? '99+' : totalUnreadChat}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.reloadBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
            onPress={() => fetchDashboardData(true)}
            activeOpacity={0.7}
          >
            <RefreshCw size={15} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollContent}
        contentContainerStyle={styles.scrollContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {kpi?.data_source === 'fallback' && (
          <View style={[styles.sampleNotice, { backgroundColor: colors.warningLight, borderColor: colors.warning }]}>
            <AlertTriangle size={14} color={colors.warning} />
            <Text style={[styles.sampleNoticeText, { color: colors.text }]}>
              OpenSearch đang ngắt, đang xem dữ liệu mẫu
            </Text>
          </View>
        )}

        {/* KPI Grid (4 ô tinh gọn chuẩn desgin.md) */}
        <View style={styles.kpiRow}>
          <KpiCard
            title="Tổng số log (24h)"
            value={kpi?.total_logs_24h !== undefined ? kpi.total_logs_24h.toLocaleString('vi-VN') : '0'}
            icon={Database}
            color={colors.link || colors.primary}
            subtitle="Chạm để tra cứu"
            onPress={() => navigation.navigate('QuickAction')}
          />
          <KpiCard
            title="Sự cố bất thường"
            value={kpi?.anomaly_count_1h !== undefined ? kpi.anomaly_count_1h.toString() : '0'}
            icon={AlertTriangle}
            color={colors.danger}
            subtitle="1 giờ qua"
            onPress={() => navigation.navigate('Anomalies')}
          />
        </View>

        <View style={styles.kpiRow}>
          <KpiCard
            title="Mẫu Drain"
            value={kpi?.template_count !== undefined ? kpi.template_count.toString() : '0'}
            icon={Layers}
            color={colors.link || colors.primary}
            subtitle="Xem tất cả mẫu"
            onPress={() => navigation.navigate('Templates')}
          />
          <KpiCard
            title="Tốc độ pipeline"
            value={`${getLogsPerMinute()}/ph`}
            icon={TrendingUp}
            color={colors.link || colors.primary}
            subtitle="Luồng realtime"
            onPress={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          />
        </View>

        {/* Pipeline Health Card */}
        <View style={styles.sectionMargin}>
          <PipelineHealthCard
            healthData={healthData}
            onOpenDetails={() => setHealthModalOpen(true)}
          />
        </View>

        {/* Level Distribution Summary */}
        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Phân Phối Mức Độ (24h)</Text>
          <View style={styles.levelsRow}>
            {['INFO', 'WARN', 'ERROR', 'FATAL'].map((lvl) => {
              const count =
                stats?.by_level?.find((b) => b.level === lvl)?.count ||
                (lvl === 'FATAL' && kpi?.fatal_count_1h ? kpi.fatal_count_1h : 0);
              const lvlColor = getLevelColor(lvl);

              return (
                <View
                  key={lvl}
                  style={[
                    styles.levelBox,
                    { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle },
                  ]}
                >
                  <Text style={[styles.levelLabel, { color: lvlColor }]}>{LEVEL_LABELS_VI[lvl] || lvl}</Text>
                  <Text style={[styles.levelCount, { color: colors.text }]}>
                    {count.toLocaleString('vi-VN')}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Bảng Danh Sách Luồng Log Thời Gian Thực (Tối giản 6 dòng mới nhất) */}
        <View style={[styles.logStreamCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.logStreamHeader, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.titleWithIcon}>
              <FileText size={16} color={colors.link || colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                Luồng Log Gần Nhất
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('QuickAction')}
              activeOpacity={0.7}
              style={[styles.viewAllBadge, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
            >
              <Text style={[styles.viewAllText, { color: colors.link || colors.primary }]}>Xem tất cả →</Text>
            </TouchableOpacity>
          </View>

          {recentLogs.length === 0 ? (
            <View style={styles.emptyLogsBox}>
              <Text style={[styles.emptyLogsText, { color: colors.textSecondary }]}>
                Chưa có log mới nào được ghi nhận.
              </Text>
            </View>
          ) : (
            <View style={styles.logsTable}>
              {recentLogs.slice(0, 6).map((log, index) => {
                const lvlColor = getLevelColor(log.level);
                return (
                  <TouchableOpacity
                    key={log.id || `log-${index}`}
                    style={[
                      styles.logRow,
                      {
                        borderBottomColor: colors.borderSubtle,
                        backgroundColor: index % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)'),
                      },
                    ]}
                    onPress={() => setSelectedLog(log)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.logRowTop}>
                      <View style={[styles.badgePill, { backgroundColor: `${lvlColor}18`, borderColor: `${lvlColor}40` }]}>
                        <Text style={[styles.badgeText, { color: lvlColor }]}>
                          {LEVEL_LABELS_VI[String(log.level || 'INFO').toUpperCase()] || log.level || 'Thông tin'}
                        </Text>
                      </View>
                      <Text style={[styles.serviceNameText, { color: colors.textSecondary }]} numberOfLines={1}>
                        {log.service_name || log.service || 'Không rõ'}
                      </Text>
                      <View style={styles.timeWrapper}>
                        <Clock size={11} color={colors.textMuted} />
                        <Text style={[styles.timeText, { color: colors.textMuted }]}>
                          {formatLogTime(log.timestamp)}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.logMessage, { color: colors.text }]} numberOfLines={2}>
                      {log.message || log.drain_template || '(Trống)'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modal Chi Tiết Một Log */}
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
              <ScrollView style={{ maxHeight: 360 }}>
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
                    <Text style={[styles.detailCode, { backgroundColor: colors.surfaceVariant, color: colors.primary }]}>
                      {selectedLog.drain_template}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.detailBlock}>
                  <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>Nội dung log:</Text>
                  <Text style={[styles.detailCode, { backgroundColor: colors.surfaceVariant, color: colors.text }]}>
                    {selectedLog.message}
                  </Text>
                </View>
              </ScrollView>
            )}
            <TouchableOpacity
              style={[styles.closeModalBtn, { backgroundColor: colors.primary, marginTop: 14 }]}
              onPress={() => setSelectedLog(null)}
            >
              <Text style={styles.closeModalBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal Sức Khỏe Pipeline Chi Tiết */}
      <Modal visible={healthModalOpen} transparent animationType="fade" onRequestClose={() => setHealthModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <View style={styles.modalTitleRow}>
                <Activity size={18} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Sức Khỏe Pipeline</Text>
              </View>
              <TouchableOpacity onPress={() => setHealthModalOpen(false)}>
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={[styles.healthItem, { borderColor: colors.borderSubtle }]}>
                <Text style={[styles.healthItemTitle, { color: colors.text }]}>1. Trạng Thái Hệ Thống Tổng Thể</Text>
                <Text style={[styles.healthItemStatus, { color: healthData?.status === 'DEGRADED' ? colors.danger : healthData?.status === 'WARNING' ? colors.warning : colors.success }]}>
                  • {healthData?.status ? `Trạng thái: ${HEALTH_LABELS_VI[healthData.status] || healthData.status} | Thông lượng: ${healthData.throughput?.currentLogsPerSec ?? 0} log/s | Độ trễ: ${healthData.latency?.avgLatencyMs ?? 0} ms` : 'Đang chờ dữ liệu từ máy chủ...'}
                </Text>
              </View>

              <View style={[styles.healthItem, { borderColor: colors.borderSubtle }]}>
                <Text style={[styles.healthItemTitle, { color: colors.text }]}>2. Parser Worker (BullMQ + Redis)</Text>
                <Text style={[styles.healthItemStatus, { color: getServiceColor(healthData?.parser) }]}>
                  • {!healthData ? 'Đang chờ dữ liệu từ máy chủ...' : healthData.redis?.status !== 'connected' ? 'Chưa kết nối được hàng đợi Redis' : healthData.parser?.status === 'DOWN' ? `Parser Worker đang ngừng | Chờ: ${healthData.queue?.waiting ?? 0}` : `Chờ: ${healthData.queue.waiting ?? 0} | Đang xử lý: ${healthData.queue.active ?? 0} | Hoàn tất: ${healthData.queue.completed ?? 0} | Lỗi: ${healthData.queue.failed ?? 0}`}
                </Text>
              </View>

              <View style={[styles.healthItem, { borderColor: colors.borderSubtle }]}>
                <Text style={[styles.healthItemTitle, { color: colors.text }]}>3. OpenSearch & Bộ Đệm Dự Phòng SQLite</Text>
                <Text style={[styles.healthItemStatus, { color: getServiceColor(healthData?.opensearch) }]}>
                  • {!healthData?.opensearch ? 'Đang chờ dữ liệu từ máy chủ...' : healthData.opensearch.status === 'OK' ? 'Cụm OpenSearch đang trực tuyến (cổng 9200)' : 'OpenSearch ngoại tuyến — Đang dùng bộ đệm dự phòng'}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.closeModalBtn, { backgroundColor: colors.primary }]}
              onPress={() => setHealthModalOpen(false)}
            >
              <Text style={styles.closeModalBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <NotificationModal
        visible={notifModalOpen}
        onClose={() => setNotifModalOpen(false)}
        navigation={navigation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1.2,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 8,
  },
  headerUserText: {
    flex: 1,
  },
  greetingText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  roleBadge: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 1,
  },
  reloadBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flex: 1,
  },
  scrollContainer: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 105,
  },
  sampleNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 8,
  },
  sampleNoticeText: {
    flex: 1,
    fontSize: 12.5,
  },
  kpiRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  sectionMargin: {
    marginVertical: 6,
  },
  summaryCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.2,
    marginTop: 6,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.22,
    marginBottom: 12,
  },
  levelsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  levelBox: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1.2,
    alignItems: 'center',
  },
  levelLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    marginBottom: 3,
  },
  levelCount: {
    fontSize: 14,
    fontWeight: '700',
  },
  logStreamCard: {
    borderRadius: 18,
    borderWidth: 1.2,
    marginTop: 12,
    overflow: 'hidden',
  },
  logStreamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.06)',
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewAllBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
  },
  viewAllText: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyLogsBox: {
    padding: 24,
    alignItems: 'center',
  },
  emptyLogsText: {
    fontSize: 12.5,
  },
  logsTable: {
    width: '100%',
  },
  logRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  logRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  badgePill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  serviceNameText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  timeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 10.5,
  },
  logMessage: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'monospace',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    padding: 16,
  },
  modalContent: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  modalBody: {
    gap: 10,
    marginBottom: 16,
  },
  healthItem: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  healthItemTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 3,
  },
  healthItemStatus: {
    fontSize: 11.5,
  },
  closeModalBtn: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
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
  chatBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#ef4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  chatBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 11,
  },
});
