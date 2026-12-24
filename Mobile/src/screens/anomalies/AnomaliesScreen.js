import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import useKeyboardHeight from '../../hooks/useKeyboardHeight';
import {
  AlertTriangle,
  Filter,
  Plus,
  X,
  BarChart2,
  ListFilter,
  Database,
  ShieldAlert,
  Activity,
  Layers,
  Calendar,
  TrendingUp,
  RefreshCw,
  Clock,
  CheckCircle2,
  SlidersHorizontal,
  ChevronRight,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import { onLogBatch, onRealtime } from '../../services/realtime';
import AnomalyCard from '../../components/AnomalyCard';
import SvgLineChart from '../../components/SvgLineChart';
import FilterSheetModal from '../../components/FilterSheetModal';

const LEVEL_COLORS = {
  INFO: '#3b82f6',
  WARN: '#f59e0b',
  ERROR: '#ef4444',
  FATAL: '#dc2626',
};

const LEVEL_NAMES_VI = {
  INFO: 'Thông tin',
  WARN: 'Chú ý',
  ERROR: 'Lỗi',
  FATAL: 'Nghiêm trọng',
};

const STATUS_NAMES_VI = {
  NEW: 'MỚI',
  ACKNOWLEDGED: 'ĐÃ TIẾP NHẬN',
  RESOLVED: 'ĐÃ XỬ LÝ',
};

// Huy hiệu số sự cố cạnh nhãn bộ lọc (màu theo trạng thái, số 0 làm mờ)
const formatCount = (n) => String(Math.max(0, Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const CountBadge = React.memo(function CountBadge({ count, color, active }) {
  const isZero = !count;
  return (
    <View
      style={[
        styles.countPill,
        {
          backgroundColor: active ? color : 'transparent',
          borderColor: color,
          opacity: isZero && !active ? 0.45 : 1,
        },
      ]}
    >
      <Text style={[styles.countPillText, { color: active ? '#ffffff' : color }]} numberOfLines={1}>
        {formatCount(count)}
      </Text>
    </View>
  );
});

export default function AnomaliesScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { currentUser, isAdmin } = useAuth();
  const { showToast } = useToast();
  const isFocused = useIsFocused();
  const keyboardHeight = useKeyboardHeight();

  // Sub-Tab Switcher: 'list' | 'charts'
  const [subTab, setSubTab] = useState('list');

  // List State
  const [filter, setFilter] = useState('ALL');
  const [envFilter, setEnvFilter] = useState('ALL');
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);
  const [assignedListOnly, setAssignedListOnly] = useState(false);
  const [assignedUserFilter, setAssignedUserFilter] = useState('ALL');
  const [anomalies, setAnomalies] = useState([]);
  const [statusCounts, setStatusCounts] = useState(null);
  const [assigneeCounts, setAssigneeCounts] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadedCountRef = useRef(0);
  const lastQueryKeyRef = useRef('');
  const requestIdRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Note Modal State
  const [noteModalItem, setNoteModalItem] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);

  // Analytics Tab State
  const [analyticsTimeRange, setAnalyticsTimeRange] = useState('1h');
  const [analyticsService, setAnalyticsService] = useState('');
  const [analyticsLevel, setAnalyticsLevel] = useState('');
  const [analyticsFilterOpen, setAnalyticsFilterOpen] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [selectedHeatmapCell, setSelectedHeatmapCell] = useState(null);
  const [heatmapCellLogs, setHeatmapCellLogs] = useState([]);
  const [heatmapCellLoading, setHeatmapCellLoading] = useState(false);

  const openHeatmapCellDetail = async (date, hour, count) => {
    if (count <= 0) return;
    setSelectedHeatmapCell({ date, hour, count });
    setHeatmapCellLogs([]);
    setHeatmapCellLoading(true);
    try {
      const rangeMap = { '1h': 3600000, '6h': 21600000, '24h': 86400000, '7d': 604800000 };
      const ms = rangeMap[analyticsTimeRange] || 86400000;
      const fromIso = new Date(Date.now() - ms).toISOString();
      const toIso = new Date().toISOString();
      let endpoint = `/anomalies/heatmap/logs?date=${encodeURIComponent(date)}&hour=${hour}&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`;
      if (analyticsService) endpoint += `&service=${encodeURIComponent(analyticsService)}`;
      if (analyticsLevel) endpoint += `&level=${encodeURIComponent(analyticsLevel)}`;
      const res = await apiClient(endpoint);
      setHeatmapCellLogs(res?.logs || []);
    } catch {
      setHeatmapCellLogs([]);
    } finally {
      setHeatmapCellLoading(false);
    }
  };

  // ── Fetch Anomalies List ──
  // Danh sách lọc trên máy chủ (cùng nguồn với status_counts); append = tải trang kế tiếp khi cuộn
  const assignedQuery = assignedListOnly && isAdmin ? 'any' : (assignedToMeOnly && !isAdmin ? 'me' : '');
  const statusQuery = assignedQuery ? 'ALL' : filter;
  const fetchAnomalies = useCallback(async ({ append = false } = {}) => {
    const queryKey = `${statusQuery}|${assignedQuery}|${envFilter}`;
    const sameQuery = lastQueryKeyRef.current === queryKey;
    lastQueryKeyRef.current = queryKey;
    const offset = append && sameQuery ? loadedCountRef.current : 0;
    // Làm mới định kỳ giữ nguyên số dòng đã tải để danh sách không bị cắt khi đang cuộn
    const size = append ? 50 : (sameQuery ? Math.min(200, Math.max(50, loadedCountRef.current)) : 50);
    let qs = `?status=${encodeURIComponent(statusQuery)}&size=${size}&offset=${offset}`;
    if (assignedQuery) qs += `&assigned=${assignedQuery}`;
    if (envFilter && envFilter !== 'ALL') qs += `&environment=${encodeURIComponent(envFilter)}`;
    const reqId = ++requestIdRef.current;
    if (append) setLoadingMore(true);
    try {
      const data = await apiClient(`/anomalies${qs}`);
      if (reqId !== requestIdRef.current) return;
      const pageItems = data?.anomalies || [];
      if (append) {
        setAnomalies((prev) => {
          const seen = new Set(prev.map((a) => a.id || a.hash_id));
          return [...prev, ...pageItems.filter((a) => !seen.has(a.id || a.hash_id))];
        });
      } else {
        setAnomalies(pageItems);
      }
      loadedCountRef.current = offset + pageItems.length;
      setHasMore(Boolean(data?.has_more));
      setStatusCounts(data?.status_counts || null);
      setAssigneeCounts(data?.assignee_counts || null);
    } catch (err) {
      console.warn('Lỗi tải danh sách sự cố:', err);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [envFilter, statusQuery, assignedQuery]);

  // ── Fetch Analytics Data ──
  const fetchAnalytics = useCallback(async (isUserAction = false) => {
    setAnalyticsLoading(true);
    if (isUserAction) showToast('Đang làm mới biểu đồ phân tích...', 'info');
    try {
      const rangeMap = { '1h': 3600000, '6h': 21600000, '24h': 86400000, '7d': 604800000 };
      const ms = rangeMap[analyticsTimeRange] || 3600000;
      const from = new Date(Date.now() - ms).toISOString();
      const to = new Date().toISOString();
      let endpoint = `/anomalies/analytics?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      if (analyticsService) endpoint += `&service=${encodeURIComponent(analyticsService)}`;
      if (analyticsLevel) endpoint += `&level=${encodeURIComponent(analyticsLevel)}`;

      const data = await apiClient(endpoint);
      setAnalyticsData(data);
      if (isUserAction) showToast('Đã làm mới dữ liệu phân tích', 'success');
    } catch (err) {
      console.warn('Lỗi tải dữ liệu phân tích:', err);
      if (isUserAction) showToast('Lỗi khi tải dữ liệu phân tích', 'error');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [analyticsTimeRange, analyticsService, analyticsLevel, showToast]);

  useEffect(() => {
    fetchAnomalies();
    const unsubscribe = navigation?.addListener ? navigation.addListener('focus', () => {
      fetchAnomalies();
    }) : undefined;
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [navigation, fetchAnomalies]);

  useEffect(() => {
    if (subTab === 'charts') {
      fetchAnalytics(false);
    }
  }, [subTab, fetchAnalytics]);

  // Chỉ nhận realtime và tải lại theo chu kỳ khi tab đang mở; mở lại tab thì listener 'focus' ở trên tải lại
  useEffect(() => {
    if (!isFocused) return undefined;

    // Gộp nhiều sự kiện sự cố liên tiếp (vd. hàng trăm sự cố leo thang SLA cùng lúc) thành 1 lần tải lại
    let reloadTimer = null;
    const scheduleReload = () => {
      if (reloadTimer) return;
      reloadTimer = setTimeout(() => {
        reloadTimer = null;
        fetchAnomalies();
      }, 1500);
    };

    const unsubscribers = [
      onLogBatch((batch) => {
        const incoming = batch.filter((logEntry) =>
          // Cùng luật với REST và Web: bất thường hoặc điểm ≥ 0.75
          (logEntry.is_anomaly || (logEntry.anomaly_score ?? 0) >= 0.75) &&
          (envFilter === 'ALL' || logEntry.environment === envFilter)
        );
        if (incoming.length === 0) return;
        setAnomalies((prev) => {
          let next = prev;
          for (const logEntry of incoming) {
            const newId = logEntry.id || logEntry.hash_id;
            if (newId && next.some((item) => (item.id || item.hash_id) === newId)) continue;
            next = [{ ...logEntry, incident_status: logEntry.incident_status || 'NEW' }, ...next];
          }
          return next;
        });
      }),
      onRealtime('incident_updated', scheduleReload),
      onRealtime('incident_assigned', scheduleReload),
    ];

    const intervalId = setInterval(() => fetchAnomalies(), 10000);

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      clearInterval(intervalId);
      if (reloadTimer) clearTimeout(reloadTimer);
    };
  }, [isFocused, envFilter, fetchAnomalies]);

  const onRefreshList = () => {
    setRefreshing(true);
    showToast('Đang làm mới danh sách sự cố...', 'info');
    fetchAnomalies().then(() => {
      showToast('Đã cập nhật danh sách sự cố', 'success');
    });
  };

  const handleUpdateStatus = async (id, newStatus, itemObj = null) => {
    const isAssignedViewer = Boolean(
      currentUser?.username &&
      itemObj?.assigned_to &&
      String(itemObj.assigned_to).toLowerCase() === String(currentUser.username).toLowerCase()
    );
    const canViewerAck = isAssignedViewer && newStatus === 'ACKNOWLEDGED';
    if (!isAdmin && !canViewerAck) {
      Alert.alert('Không có quyền', 'Chỉ Quản trị viên hoặc người được phân công (khi tiếp nhận) mới được cập nhật trạng thái.');
      return;
    }
    if (newStatus === 'RESOLVED' && itemObj) {
      navigation.navigate('IncidentDetail', { anomaly: itemObj, openResolve: true });
      return;
    }
    try {
      await apiClient(`/anomalies/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          user: currentUser?.displayName || currentUser?.username || 'Người dùng',
          snapshot: itemObj ? {
            id: itemObj.id || itemObj.hash_id || null,
            timestamp: itemObj.timestamp || null,
            service: itemObj.service || itemObj.service_name || 'unknown-service',
            level: itemObj.level || 'ERROR',
            message: itemObj.message || itemObj.content || '',
            anomaly_score: itemObj.anomaly_score ?? 0.5,
          } : null,
        }),
      });

      setAnomalies((prev) =>
        prev.map((item) =>
          item.id === id || item.hash_id === id
            ? {
                ...item,
                incident_status: newStatus,
                ...(newStatus === 'RESOLVED' ? { resolved_by: currentUser?.displayName } : {}),
                ...(newStatus === 'ACKNOWLEDGED' ? { acknowledged_by: currentUser?.displayName } : {}),
              }
            : item
        )
      );
      Alert.alert('Thành công', `Đã cập nhật trạng thái sự cố sang: ${STATUS_NAMES_VI[newStatus] || newStatus}`);
      // Lấy lại số đếm theo trạng thái và vị trí sự cố trong bộ lọc từ máy chủ
      fetchAnomalies();
    } catch (err) {
      Alert.alert('Lỗi cập nhật', err.message);
    }
  };

  const handleAddNoteSubmit = async () => {
    if (!noteText.trim() || !noteModalItem) return;
    setSubmittingNote(true);
    try {
      const id = noteModalItem.id || noteModalItem.hash_id;
      await apiClient(`/anomalies/${id}/notes`, {
        method: 'POST',
        body: JSON.stringify({
          note: noteText.trim(),
          user: currentUser?.displayName || currentUser?.username || 'Người dùng',
        }),
      });

      Alert.alert('Thành công', 'Đã lưu ghi chú xử lý sự cố.');
      setNoteModalItem(null);
      setNoteText('');
      fetchAnomalies();
    } catch (err) {
      Alert.alert('Lỗi ghi chú', err.message);
    } finally {
      setSubmittingNote(false);
    }
  };

  const filteredList = anomalies.filter((a) => {
    if (envFilter !== 'ALL' && String(a.environment || 'production').toLowerCase() !== envFilter) {
      return false;
    }
    if (assignedListOnly && isAdmin) {
      if (!a.assigned_to) return false;
      if (assignedUserFilter !== 'ALL' && a.assigned_to !== assignedUserFilter) return false;
      return true;
    }
    if (filter !== 'ALL' && (a.incident_status || 'NEW') !== filter) return false;
    if (assignedToMeOnly && !isAdmin) {
      const me = String(currentUser?.username || '').toLowerCase();
      if (!me || !a.assigned_to || String(a.assigned_to).toLowerCase() !== me) return false;
    }
    return true;
  });

  // Mỗi lần bấm thông báo (params.ts) chỉ xử lý 1 lần, để làm mới danh sách không mở lại màn chi tiết
  const appliedDeepLinkTsRef = useRef(null);
  const deepLinkRefetchTsRef = useRef(null);
  const openedDeepLinkTsRef = useRef(null);
  useEffect(() => {
    const params = route?.params;
    if (!params) return;
    const linkTs = params.ts ?? 'no-ts';
    if (appliedDeepLinkTsRef.current !== linkTs) {
      appliedDeepLinkTsRef.current = linkTs;
      setSubTab('list');
      if (params.filterAssignedToMe && !isAdmin) {
        setAssignedToMeOnly(true);
        setAssignedListOnly(false);
        setFilter('ALL');
      }
    }
    if (params.openIncidentId && openedDeepLinkTsRef.current !== linkTs) {
      const target = anomalies.find((a) => (a.id || a.hash_id) === params.openIncidentId);
      if (target) {
        openedDeepLinkTsRef.current = linkTs;
        navigation.setParams({ openIncidentId: null, filterAssignedToMe: false });
        navigation.navigate('IncidentDetail', { anomaly: target });
      } else if (!loading && deepLinkRefetchTsRef.current !== linkTs) {
        // Chưa thấy: tải lại danh sách một lần (sự cố có thể vừa được tạo)
        deepLinkRefetchTsRef.current = linkTs;
        fetchAnomalies();
      } else if (!loading) {
        // Tải lại rồi vẫn không có: báo cho người dùng và bỏ tham số, tránh tự nhảy sang chi tiết về sau
        openedDeepLinkTsRef.current = linkTs;
        navigation.setParams({ openIncidentId: null, filterAssignedToMe: false });
        showToast('Sự cố này không còn trong danh sách hiện tại (có thể đã bị lọc hoặc đã quá hạn hiển thị)', 'info');
      }
    }
  }, [route?.params, anomalies, isAdmin, navigation, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Số thật từ máy chủ (status_counts); máy chủ bản cũ thì đếm trên danh sách đang tải
  const pickCount = (key, fallback) => (typeof statusCounts?.[key] === 'number' ? statusCounts[key] : fallback);
  const allCount = pickCount('ALL', anomalies.length);
  const newCount = pickCount('NEW', anomalies.filter((a) => (a.incident_status || 'NEW') === 'NEW').length);
  const ackCount = pickCount('ACKNOWLEDGED', anomalies.filter((a) => (a.incident_status || 'NEW') === 'ACKNOWLEDGED').length);
  const resolvedCount = pickCount('RESOLVED', anomalies.filter((a) => (a.incident_status || 'NEW') === 'RESOLVED').length);
  const totalAssignedCount = pickCount('assigned', anomalies.filter((a) => Boolean(a.assigned_to)).length);
  const assignedToMeCount = !isAdmin && currentUser?.username
    ? pickCount('assigned_to_me', anomalies.filter((a) => a.assigned_to && String(a.assigned_to).toLowerCase() === String(currentUser.username).toLowerCase() && (a.incident_status || 'NEW') !== 'RESOLVED').length)
    : 0;

  // Hàm truyền vào AnomalyCard phải cố định giữa các lần vẽ, để React.memo bỏ qua thẻ không đổi
  const handleUpdateStatusRef = useRef(handleUpdateStatus);
  handleUpdateStatusRef.current = handleUpdateStatus;
  const onCardUpdateStatus = useCallback((...args) => handleUpdateStatusRef.current(...args), []);
  const onCardAddNote = useCallback((item) => setNoteModalItem(item), []);
  const onCardPress = useCallback((item) => navigation.navigate('IncidentDetail', { anomaly: item }), [navigation]);
  const renderAnomalyItem = useCallback(({ item }) => (
    <AnomalyCard
      item={item}
      isAdmin={isAdmin}
      onUpdateStatus={onCardUpdateStatus}
      onAddNote={onCardAddNote}
      onPress={onCardPress}
    />
  ), [isAdmin, onCardUpdateStatus, onCardAddNote, onCardPress]);

  const filterButtons = [
    { key: 'ALL', label: 'Tất cả', count: allCount },
    { key: 'NEW', label: 'Mới', count: newCount },
    { key: 'ACKNOWLEDGED', label: 'Tiếp nhận', count: ackCount },
    { key: 'RESOLVED', label: 'Đã xử lý', count: resolvedCount },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface }]}>
        <View style={styles.titleRow}>
          <AlertTriangle size={20} color={colors.danger} />
          <Text style={[styles.title, { color: colors.text }]}>Sự Kiện Bất Thường</Text>
        </View>
        <Text style={[styles.countBadge, { color: colors.textSecondary }]}>
          {anomalies.length} sự kiện
        </Text>
      </View>

      {/* Sub-Tab Navigation Switcher */}
      <View style={[styles.subTabBarContainer, { backgroundColor: colors.surface, borderBottomColor: colors.borderSubtle }]}>
        <View style={[styles.subTabBarPill, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle }]}>
          <TouchableOpacity
            style={[
              styles.subTabButton,
              subTab === 'list' && { backgroundColor: colors.primary },
            ]}
            onPress={() => setSubTab('list')}
            activeOpacity={0.8}
          >
            <ListFilter size={14} color={subTab === 'list' ? '#ffffff' : colors.textSecondary} />
            <Text
              style={[
                styles.subTabText,
                { color: subTab === 'list' ? '#ffffff' : colors.textSecondary, fontWeight: subTab === 'list' ? '600' : '400' },
              ]}
              numberOfLines={1}
            >
              Danh Sách Sự Cố
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.subTabButton,
              subTab === 'charts' && { backgroundColor: colors.primary },
            ]}
            onPress={() => setSubTab('charts')}
            activeOpacity={0.8}
          >
            <BarChart2 size={14} color={subTab === 'charts' ? '#ffffff' : colors.textSecondary} />
            <Text
              style={[
                styles.subTabText,
                { color: subTab === 'charts' ? '#ffffff' : colors.textSecondary, fontWeight: subTab === 'charts' ? '600' : '400' },
              ]}
              numberOfLines={1}
            >
              Biểu Đồ Phân Tích
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── SUB-TAB 1: DANH SÁCH (LIST) ── */}
      {subTab === 'list' && (
        <>
          {/* Status Filter Buttons (Wrap Grid — không cắt chữ & hiện đủ số lượng) */}
          <View style={[styles.filterBar, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface }]}>
            {filterButtons.map((btn) => {
              const isSelected = filter === btn.key && !assignedToMeOnly && !assignedListOnly;
              const chipPalette = {
                ALL: { bg: colors.primaryLight, activeBg: 'rgba(2, 132, 199, 0.22)', border: 'rgba(2, 132, 199, 0.35)', text: colors.primary },
                NEW: { bg: 'rgba(239, 68, 68, 0.1)', activeBg: 'rgba(239, 68, 68, 0.22)', border: 'rgba(239, 68, 68, 0.35)', text: colors.danger },
                ACKNOWLEDGED: { bg: 'rgba(245, 158, 11, 0.1)', activeBg: 'rgba(245, 158, 11, 0.22)', border: 'rgba(245, 158, 11, 0.35)', text: colors.warning },
                RESOLVED: { bg: colors.successLight, activeBg: 'rgba(16, 185, 129, 0.22)', border: 'rgba(16, 185, 129, 0.35)', text: colors.success },
              }[btn.key] || { bg: colors.primaryLight, activeBg: colors.primaryLight, border: colors.primary, text: colors.primary };

              return (
                <TouchableOpacity
                  key={btn.key}
                  onPress={() => {
                    setFilter(btn.key);
                    setAssignedToMeOnly(false);
                    setAssignedListOnly(false);
                  }}
                  style={[
                    styles.filterTab,
                    styles.filterTabWithCount,
                    {
                      backgroundColor: isSelected ? chipPalette.activeBg : chipPalette.bg,
                      borderColor: isSelected ? chipPalette.text : chipPalette.border,
                      borderWidth: isSelected ? 1.5 : 1.2,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      {
                        color: chipPalette.text,
                        fontWeight: isSelected ? '700' : '600',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {btn.label}
                  </Text>
                  <CountBadge count={btn.count} color={chipPalette.text} active={isSelected} />
                </TouchableOpacity>
              );
            })}
            {isAdmin && (
              (() => {
                const totalAssigned = totalAssignedCount;
                return (
                  <TouchableOpacity
                    onPress={() => {
                      const next = !assignedListOnly;
                      setAssignedListOnly(next);
                      if (next) {
                        setFilter('ALL');
                        setAssignedUserFilter('ALL');
                      }
                    }}
                    style={[
                      styles.filterTab,
                      styles.filterTabWithCount,
                      {
                        backgroundColor: assignedListOnly ? 'rgba(2, 132, 199, 0.22)' : colors.primaryLight,
                        borderColor: assignedListOnly ? colors.primary : 'rgba(2, 132, 199, 0.35)',
                        borderWidth: assignedListOnly ? 1.5 : 1.2,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterTabText,
                        {
                          color: colors.primary,
                          fontWeight: assignedListOnly ? '700' : '600',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      Đã gán
                    </Text>
                    <CountBadge count={totalAssigned} color={colors.primary} active={assignedListOnly} />
                  </TouchableOpacity>
                );
              })()
            )}
            {!isAdmin && (
              <TouchableOpacity
                onPress={() => {
                  const next = !assignedToMeOnly;
                  setAssignedToMeOnly(next);
                  if (next) setFilter('ALL');
                }}
                style={[
                  styles.filterTab,
                  styles.filterTabWithCount,
                  {
                    backgroundColor: assignedToMeOnly ? 'rgba(2, 132, 199, 0.22)' : colors.primaryLight,
                    borderColor: assignedToMeOnly ? colors.primary : 'rgba(2, 132, 199, 0.35)',
                    borderWidth: assignedToMeOnly ? 1.5 : 1.2,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    {
                      color: colors.primary,
                      fontWeight: assignedToMeOnly ? '700' : '600',
                    },
                  ]}
                  numberOfLines={1}
                >
                  Giao cho tôi
                </Text>
                <CountBadge count={assignedToMeCount} color={colors.primary} active={assignedToMeOnly} />
              </TouchableOpacity>
            )}
          </View>

          {/* Environment Filter Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, flexShrink: 0 }}
            contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 4, gap: 6, alignItems: 'center' }}
          >
            {[
              { key: 'ALL', label: 'Môi trường: Tất cả' },
              { key: 'production', label: 'PROD' },
              { key: 'staging', label: 'STG' },
              { key: 'development', label: 'DEV' },
            ].map((eb) => {
              const active = envFilter === eb.key;
              return (
                <TouchableOpacity
                  key={eb.key}
                  onPress={() => setEnvFilter(eb.key)}
                  style={[
                    styles.filterTab,
                    {
                      paddingVertical: 4,
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.filterTabText, { fontSize: 11, color: active ? '#fff' : colors.textSecondary }]} numberOfLines={1}>
                    {eb.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {isAdmin && assignedListOnly && (
            (() => {
              const assignedUsers = assigneeCounts
                ? Object.keys(assigneeCounts)
                : [...new Set(anomalies.map((a) => a.assigned_to).filter(Boolean))];
              if (assignedUsers.length === 0) return null;
              return (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0, flexShrink: 0 }}
                  contentContainerStyle={[styles.filterBar, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surfaceVariant, paddingVertical: 6 }]}
                >
                  <TouchableOpacity
                    onPress={() => setAssignedUserFilter('ALL')}
                    style={[
                      styles.filterTab,
                      {
                        backgroundColor: assignedUserFilter === 'ALL' ? colors.primary : colors.surface,
                        borderColor: assignedUserFilter === 'ALL' ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.filterTabText, { color: assignedUserFilter === 'ALL' ? '#fff' : colors.text }]} numberOfLines={1}>
                      Tất cả nhân sự
                    </Text>
                  </TouchableOpacity>
                  {assignedUsers.map((u) => {
                    const cnt = assigneeCounts ? assigneeCounts[u] : anomalies.filter((a) => a.assigned_to === u).length;
                    const active = assignedUserFilter === u;
                    return (
                      <TouchableOpacity
                        key={u}
                        onPress={() => setAssignedUserFilter(u)}
                        style={[
                          styles.filterTab,
                          {
                            backgroundColor: active ? colors.primary : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.filterTabText, { color: active ? '#fff' : colors.text }]} numberOfLines={1}>
                          @{u} ({cnt})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              );
            })()
          )}

          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                Đang tải danh sách sự cố...
              </Text>
            </View>
          ) : filteredList.length === 0 ? (
            <View style={styles.centerContainer}>
              <AlertTriangle size={42} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Không có sự cố nào</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                {assignedListOnly
                  ? 'Hiện chưa có sự cố nào được phân công cho thành viên.'
                  : assignedToMeOnly
                    ? 'Hiện chưa có sự cố nào được phân công cho bạn.'
                    : `Bộ lọc "${filterButtons.find((b) => b.key === filter)?.label || filter}" hiện không có dữ liệu cần xử lý.`}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredList}
              keyExtractor={(item, index) => item.id || item.hash_id || index.toString()}
              renderItem={renderAnomalyItem}
              contentContainerStyle={{ paddingVertical: 8, paddingBottom: 110 }}
              refreshing={refreshing}
              onRefresh={onRefreshList}
              onEndReachedThreshold={0.4}
              onEndReached={() => {
                if (hasMore && !loadingMore && !loading) fetchAnomalies({ append: true });
              }}
              ListFooterComponent={loadingMore ? (
                <ActivityIndicator style={{ marginVertical: 12 }} color={colors.primary} />
              ) : null}
            />
          )}
        </>
      )}

      {/* ── SUB-TAB 2: BIỂU ĐỒ PHÂN TÍCH (ANALYTICS) ── */}
      {subTab === 'charts' && (
        <ScrollView
          style={styles.chartsScroll}
          contentContainerStyle={{ padding: 14, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        >
          {/* HÀNG 1: Thanh Bộ Lọc Tối Giản (Mở Bottom-Sheet) */}
          {(() => {
            const activeCount = (analyticsTimeRange !== '1h' ? 1 : 0) + (analyticsLevel ? 1 : 0) + (analyticsService ? 1 : 0);
            const rawServices = analyticsData?.topErrorServices || analyticsData?.top_services || [];
            const serviceOpts = [
              { value: '', label: 'Tất cả dịch vụ' },
              ...rawServices
                .map((s) => s.service || s.name || s.key)
                .filter(Boolean)
                .filter((v, idx, arr) => arr.indexOf(v) === idx)
                .map((s) => ({ value: s, label: s })),
            ];
            if (analyticsService && !serviceOpts.some((o) => o.value === analyticsService)) {
              serviceOpts.push({ value: analyticsService, label: analyticsService });
            }
            const levelSummary = analyticsLevel ? (LEVEL_NAMES_VI[analyticsLevel] || analyticsLevel) : 'Tất cả mức độ';
            return (
              <>
                <View style={[styles.compactFilterBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[styles.compactFilterLabel, { color: colors.textMuted }]}>Bộ lọc phân tích</Text>
                    <Text style={[styles.compactFilterSummary, { color: colors.text }]} numberOfLines={1}>
                      {analyticsTimeRange} · {levelSummary}{analyticsService ? ` · ${analyticsService}` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setAnalyticsFilterOpen(true)}
                    activeOpacity={0.75}
                    style={[
                      styles.filterTriggerBtn,
                      {
                        backgroundColor: activeCount > 0 ? colors.primaryLight : colors.surfaceVariant,
                        borderColor: activeCount > 0 ? (colors.link || colors.primary) : colors.border,
                      },
                    ]}
                  >
                    <SlidersHorizontal size={14} color={activeCount > 0 ? (colors.link || colors.primary) : colors.text} />
                    <Text style={[styles.filterTriggerText, { color: activeCount > 0 ? (colors.link || colors.primary) : colors.text }]}>
                      Bộ lọc{activeCount > 0 ? ` (${activeCount})` : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => fetchAnalytics(true)}
                    disabled={analyticsLoading}
                    style={[styles.smallRefreshBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
                  >
                    <RefreshCw size={14} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                <FilterSheetModal
                  visible={analyticsFilterOpen}
                  title="Bộ lọc Biểu đồ Phân tích"
                  values={{
                    timeRange: analyticsTimeRange,
                    level: analyticsLevel || 'ALL',
                    service: analyticsService || '',
                  }}
                  sections={[
                    {
                      key: 'timeRange',
                      label: 'Khung thời gian',
                      defaultValue: '1h',
                      options: [
                        { value: '1h', label: '1 giờ qua' },
                        { value: '6h', label: '6 giờ qua' },
                        { value: '24h', label: '24 giờ qua' },
                        { value: '7d', label: '7 ngày qua' },
                      ],
                    },
                    {
                      key: 'level',
                      label: 'Mức độ log',
                      defaultValue: 'ALL',
                      options: [
                        { value: 'ALL', label: 'Tất cả' },
                        { value: 'INFO', label: 'Thông tin', color: LEVEL_COLORS.INFO },
                        { value: 'WARN', label: 'Chú ý', color: LEVEL_COLORS.WARN },
                        { value: 'ERROR', label: 'Lỗi', color: LEVEL_COLORS.ERROR },
                        { value: 'FATAL', label: 'Nghiêm trọng', color: LEVEL_COLORS.FATAL },
                      ],
                    },
                    ...(serviceOpts.length > 1
                      ? [
                          {
                            key: 'service',
                            label: 'Dịch vụ',
                            defaultValue: '',
                            options: serviceOpts,
                          },
                        ]
                      : []),
                  ]}
                  onReset={() => {
                    setAnalyticsTimeRange('1h');
                    setAnalyticsLevel('');
                    setAnalyticsService('');
                  }}
                  onApply={(next) => {
                    setAnalyticsTimeRange(next.timeRange || '1h');
                    setAnalyticsLevel(!next.level || next.level === 'ALL' ? '' : next.level);
                    setAnalyticsService(next.service || '');
                  }}
                  onClose={() => setAnalyticsFilterOpen(false)}
                />
              </>
            );
          })()}

          {/* 4 THẺ KPI (Grid 2x2 chuẩn desgin.md) */}
          {(() => {
            const kpi = analyticsData?.kpi;
            const totalLogs = kpi?.total_logs ?? 0;
            const errorCount = kpi?.error_count ?? kpi?.error_fatal_count ?? 0;
            const anomalyCount = kpi?.anomaly_count ?? 0;
            const throughput = kpi?.throughput != null ? kpi.throughput.toFixed(1) : '0.0';
            const errorRate = totalLogs > 0 ? ((errorCount / totalLogs) * 100).toFixed(1) : '0.0';
            const activeBlue = colors.link || colors.primary;

            return (
              <View style={styles.kpiGrid}>
                {/* KPI 1: Tổng Log */}
                <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.kpiHeaderRow}>
                    <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>Tổng Số Log</Text>
                    <View style={[styles.kpiIconCircle, { backgroundColor: colors.primaryLight }]}>
                      <Database size={15} color={activeBlue} />
                    </View>
                  </View>
                  <Text style={[styles.kpiValue, { color: colors.text }]}>
                    {analyticsLoading ? '...' : totalLogs.toLocaleString('vi-VN')}
                  </Text>
                  <Text style={[styles.kpiSubText, { color: colors.textMuted }]} numberOfLines={1}>
                    Khung {analyticsTimeRange} gần nhất
                  </Text>
                </View>

                {/* KPI 2: Log Lỗi Nghiêm trọng */}
                <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.kpiHeaderRow}>
                    <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>Lỗi / Nghiêm trọng</Text>
                    <View style={[styles.kpiIconCircle, { backgroundColor: colors.dangerLight }]}>
                      <AlertTriangle size={15} color={colors.danger} />
                    </View>
                  </View>
                  <Text style={[styles.kpiValue, { color: errorCount > 0 ? colors.danger : colors.text }]}>
                    {analyticsLoading ? '...' : errorCount.toLocaleString('vi-VN')}
                  </Text>
                  <Text style={[styles.kpiSubText, { color: errorCount > 0 ? colors.danger : colors.textMuted }]} numberOfLines={1}>
                    {errorRate}% tổng số log
                  </Text>
                </View>

                {/* KPI 3: Sự Kiện Bất Thường */}
                <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.kpiHeaderRow}>
                    <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>Sự Kiện Bất Thường</Text>
                    <View style={[styles.kpiIconCircle, { backgroundColor: colors.dangerLight }]}>
                      <ShieldAlert size={15} color={colors.danger} />
                    </View>
                  </View>
                  <Text style={[styles.kpiValue, { color: anomalyCount > 0 ? colors.danger : colors.text }]}>
                    {analyticsLoading ? '...' : anomalyCount.toLocaleString('vi-VN')}
                  </Text>
                  <Text style={[styles.kpiSubText, { color: anomalyCount > 0 ? colors.danger : colors.textMuted }]} numberOfLines={1}>
                    {anomalyCount > 0 ? 'Ngưỡng cảnh báo' : 'Hệ thống ổn định'}
                  </Text>
                </View>

                {/* KPI 4: Thông Lượng Log/s */}
                <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.kpiHeaderRow}>
                    <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>Log / Giây</Text>
                    <View style={[styles.kpiIconCircle, { backgroundColor: colors.primaryLight }]}>
                      <TrendingUp size={15} color={activeBlue} />
                    </View>
                  </View>
                  <Text style={[styles.kpiValue, { color: activeBlue }]}>
                    {analyticsLoading ? '...' : throughput}
                  </Text>
                  <Text style={[styles.kpiSubText, { color: colors.textMuted }]} numberOfLines={1}>
                    Tốc độ trung bình
                  </Text>
                </View>
              </View>
            );
          })()}

          {/* HÀNG 2: Biểu Đồ Đường Log & Bất Thường Theo Thời Gian */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Activity size={16} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Lượng Log & Bất Thường Theo Thời Gian</Text>
            </View>
            <View style={styles.chartLegendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Tổng log</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Bất thường</Text>
              </View>
            </View>
            {analyticsLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 25 }} />
            ) : analyticsData?.timeline && analyticsData.timeline.length > 0 ? (
              <SvgLineChart
                data={analyticsData.timeline.map((point) => ({
                  label: point.time || '',
                  total: point.total || 0,
                  anomalies: point.anomaly_count || 0,
                }))}
                valueKey="total"
                valueKey2="anomalies"
                color={colors.primary}
                color2={colors.danger}
                height={185}
              />
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Chưa có dữ liệu dòng thời gian trong khung giờ này</Text>
            )}
          </View>

          {/* HÀNG 3a: Phân Bố Theo Mức Độ */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <ShieldAlert size={16} color={colors.danger} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Phân Bố Mức Độ Nghiêm Trọng</Text>
            </View>
            {analyticsLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
            ) : (analyticsData?.levelDistribution || analyticsData?.level_distribution || []).length > 0 ? (
              <View style={{ marginTop: 8 }}>
                {(analyticsData?.levelDistribution || analyticsData?.level_distribution || []).map((item, idx) => {
                  const total = (analyticsData?.levelDistribution || analyticsData?.level_distribution || []).reduce((acc, cur) => acc + (cur.value || 0), 0) || 1;
                  const pct = ((item.value / total) * 100).toFixed(1);
                  const color = LEVEL_COLORS[item.name] || colors.primary;

                  return (
                    <View key={idx} style={styles.levelProgressRow}>
                      <View style={styles.levelLabelGroup}>
                        <View style={[styles.levelColorDot, { backgroundColor: color }]} />
                        <Text style={[styles.levelName, { color: colors.text }]}>{LEVEL_NAMES_VI[item.name] || item.name}</Text>
                      </View>
                      <View style={[styles.levelBarTrack, { backgroundColor: colors.surfaceVariant }]}>
                        <View style={[styles.levelBarFill, { width: `${pct}%`, backgroundColor: color }]} />
                      </View>
                      <Text style={[styles.levelValue, { color: colors.textSecondary }]}>{item.value} ({pct}%)</Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Chưa có phân bố log</Text>
            )}
          </View>

          {/* HÀNG 3b: Top Dịch Vụ Nhiều Lỗi Nhất (Click để lọc chéo) */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Database size={16} color={colors.secondary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Dịch Vụ Lỗi Nhiều Nhất</Text>
            </View>
            {analyticsLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
            ) : (analyticsData?.topErrorServices || analyticsData?.top_services || []).length > 0 ? (
              <View style={{ marginTop: 8 }}>
                {(analyticsData?.topErrorServices || analyticsData?.top_services || []).slice(0, 5).map((svc, idx) => {
                  const maxCount = Math.max(...(analyticsData?.topErrorServices || analyticsData?.top_services || []).map((s) => s.count || 1), 1);
                  const pct = ((svc.count / maxCount) * 100).toFixed(0);

                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[styles.serviceRow, analyticsService === svc.service && { backgroundColor: colors.primaryLight, borderRadius: 8 }]}
                      onPress={() => setAnalyticsService(analyticsService === svc.service ? '' : svc.service)}
                    >
                      <Text style={[styles.serviceName, { color: colors.text }]}>{svc.service}</Text>
                      <View style={[styles.serviceBarTrack, { backgroundColor: colors.surfaceVariant }]}>
                        <View style={[styles.serviceBarFill, { width: `${pct}%`, backgroundColor: colors.danger }]} />
                      </View>
                      <Text style={[styles.serviceCount, { color: colors.danger }]}>{svc.count}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Không có dịch vụ nào phát sinh lỗi</Text>
            )}
          </View>

          {/* HÀNG 3c: Biểu Đồ Đường Diễn Biến Điểm Bất Thường */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, overflow: 'hidden' }]}>
            <View style={styles.cardHeader}>
              <TrendingUp size={16} color="#f59e0b" />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Điểm Bất Thường Theo Thời Gian</Text>
            </View>
            <View style={styles.chartLegendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Điểm số (0 - 1.0)</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDashedLine, { borderColor: '#ef4444' }]} />
                <Text style={[styles.legendText, { color: colors.danger }]}>Ngưỡng sự cố (0.7)</Text>
              </View>
            </View>
            {analyticsLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 25 }} />
            ) : (analyticsData?.anomalyScores || analyticsData?.score_timeline || []).length > 0 ? (
              <SvgLineChart
                data={(analyticsData?.anomalyScores || analyticsData?.score_timeline || []).map((item) => {
                  const fallbackLabel = item.timestamp
                    ? (analyticsTimeRange === '24h' || analyticsTimeRange === '7d'
                        ? `${new Date(item.timestamp).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} ${new Date(item.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                        : item.timestamp.slice(11, 16))
                    : '';
                  return {
                    label: item.time || fallbackLabel,
                    score: item.score ?? item.anomaly_score ?? 0,
                  };
                })}
                valueKey="score"
                color="#f59e0b"
                height={185}
                showThreshold={true}
                thresholdValue={0.7}
                yDomain={[0, 1]}
              />
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Không có điểm bất thường nào ghi nhận</Text>
            )}
          </View>

          {/* HÀNG 4a: Bản Đồ Nhiệt Giờ × Ngày */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Calendar size={16} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Bản Đồ Nhiệt Mật Độ Lỗi</Text>
            </View>
            {analyticsLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
            ) : analyticsData?.heatmap && analyticsData.heatmap.length > 0 ? (
              (() => {
                const dates = [...new Set(analyticsData.heatmap.map((h) => h.date))].sort().reverse();
                const hours = Array.from({ length: 24 }, (_, i) => i);
                const heatmapMap = {};
                let maxCount = 1;
                analyticsData.heatmap.forEach((h) => {
                  const key = `${h.date}-${h.hour}`;
                  heatmapMap[key] = h.count;
                  if (h.count > maxCount) maxCount = h.count;
                });

                return (
                  <ScrollView horizontal showsHorizontalScrollIndicator={true} style={{ marginTop: 8 }}>
                    <View style={{ minWidth: 640 }}>
                      {/* Hours header row */}
                      <View style={{ flexDirection: 'row', gap: 3, marginBottom: 4, alignItems: 'center' }}>
                        <Text style={{ width: 56, fontSize: 10, fontWeight: '600', color: colors.textMuted }}>
                          Ngày \ Giờ
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 3 }}>
                          {hours.map((h) => (
                            <Text key={h} style={{ width: 22, textAlign: 'center', fontSize: 9, color: colors.textMuted }}>
                              {String(h).padStart(2, '0')}
                            </Text>
                          ))}
                        </View>
                      </View>

                      {/* Date rows */}
                      {dates.map((date) => (
                        <View key={date} style={{ flexDirection: 'row', gap: 3, alignItems: 'center', marginBottom: 4 }}>
                          <Text style={{ width: 56, fontSize: 10, fontWeight: '600', color: colors.textSecondary }}>
                            {date}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 3 }}>
                            {hours.map((h) => {
                              const count = heatmapMap[`${date}-${h}`] || 0;
                              const intensity = count / maxCount;
                              let bg = colors.surfaceVariant;
                              if (count > 0) {
                                if (intensity < 0.25) bg = 'rgba(245,158,11,0.25)';
                                else if (intensity < 0.5) bg = 'rgba(245,158,11,0.5)';
                                else if (intensity < 0.75) bg = 'rgba(239,68,68,0.55)';
                                else bg = 'rgba(220,38,38,0.85)';
                              }
                              return (
                                <TouchableOpacity
                                  key={h}
                                  style={[styles.heatmapCellCompact, { backgroundColor: bg }]}
                                  onPress={() => openHeatmapCellDetail(date, h, count)}
                                  disabled={count === 0}
                                  activeOpacity={0.7}
                                >
                                  <Text style={{ fontSize: 8, fontWeight: '700', color: count > 0 ? '#ffffff' : colors.textMuted }}>
                                    {count > 0 ? count : ''}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      ))}

                      {/* Legend footer */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 }}>
                        <Text style={{ fontSize: 9, color: colors.textMuted }}>Ít lỗi</Text>
                        <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.surfaceVariant }} />
                        <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: 'rgba(245,158,11,0.3)' }} />
                        <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: 'rgba(239,68,68,0.55)' }} />
                        <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: 'rgba(220,38,38,0.85)' }} />
                        <Text style={{ fontSize: 9, color: colors.textMuted }}>Nhiều lỗi</Text>
                      </View>
                    </View>
                  </ScrollView>
                );
              })()
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Chưa có dữ liệu bản đồ nhiệt khung giờ</Text>
            )}
          </View>

          {/* HÀNG 4b: Top Mẫu Log (Khai Phá Drain) */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Layers size={16} color={colors.success} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Top Mẫu Log (Khai Phá Drain)</Text>
            </View>
            {analyticsLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
            ) : (analyticsData?.topTemplates || analyticsData?.top_templates || []).length > 0 ? (
              <View style={{ marginTop: 8 }}>
                {(analyticsData?.topTemplates || analyticsData?.top_templates || []).map((tpl, idx) => (
                  <View key={idx} style={[styles.templateCard, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle }]}>
                    <View style={styles.templateHeader}>
                      <Text style={[styles.templateId, { color: colors.primary }]}>{tpl.template_id || `T${idx + 1}`}</Text>
                      <View style={[styles.templateBadge, { backgroundColor: LEVEL_COLORS[tpl.level] || colors.primary }]}>
                        <Text style={styles.templateBadgeText}>
                          {LEVEL_NAMES_VI[(tpl.level || 'INFO').toUpperCase()] || tpl.level || 'Thông tin'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.templateText, { color: colors.text }]} numberOfLines={2}>
                      {tpl.template}
                    </Text>
                    <Text style={[styles.templateCount, { color: colors.textSecondary }]}>
                      Xuất hiện: <Text style={{ fontWeight: '700', color: colors.text }}>{(tpl.count || 0).toLocaleString('vi-VN')}</Text> lần
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Chưa có dữ liệu khai phá mẫu log</Text>
            )}
            <TouchableOpacity
              style={[styles.viewAllTemplatesBtn, { borderColor: colors.border }]}
              onPress={() => navigation.navigate('Templates')}
              activeOpacity={0.75}
            >
              <Text style={[styles.viewAllTemplatesText, { color: colors.link || colors.primary }]}>Xem tất cả mẫu log</Text>
              <ChevronRight size={15} color={colors.link || colors.primary} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* Note Modal */}
      <Modal visible={!!noteModalItem} transparent animationType="fade" onRequestClose={() => setNoteModalItem(null)}>
        <View style={[styles.modalBackdrop, { paddingBottom: 20 + keyboardHeight }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Thêm Ghi Chú Xử Lý</Text>
              <TouchableOpacity onPress={() => setNoteModalItem(null)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.noteInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="Nhập nội dung biên bản xử lý, nguyên nhân hoặc hành động khắc phục..."
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={4}
              value={noteText}
              onChangeText={setNoteText}
            />

            <TouchableOpacity
              style={[styles.btnSubmitNote, { backgroundColor: colors.primary }]}
              onPress={handleAddNoteSubmit}
              disabled={submittingNote || !noteText.trim()}
            >
              {submittingNote ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.btnSubmitNoteText}>Lưu Ghi Chú</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal Chi Tiết Khung Giờ Heatmap */}
      <Modal visible={!!selectedHeatmapCell} transparent animationType="fade" onRequestClose={() => setSelectedHeatmapCell(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '80%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Clock size={16} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {selectedHeatmapCell ? `${selectedHeatmapCell.date} (${String(selectedHeatmapCell.hour).padStart(2, '0')}:00 - ${String(selectedHeatmapCell.hour).padStart(2, '0')}:59)` : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedHeatmapCell(null)} style={{ padding: 4 }}>
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ paddingVertical: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                <View style={[styles.roleBadgeSmall, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
                  <Text style={{ color: '#ef4444', fontWeight: '800', fontSize: 11 }}>
                    {selectedHeatmapCell?.count || 0} Sự Cố / Lỗi
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: colors.textMuted }}>ghi nhận trong khung giờ này</Text>
              </View>

              <ScrollView style={{ maxHeight: 300 }}>
                {heatmapCellLoading ? (
                  <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />
                ) : (() => {
                  if (!selectedHeatmapCell) return null;
                  const matchingAnomalies = heatmapCellLogs.length > 0
                    ? heatmapCellLogs
                    : anomalies.filter(a => {
                        if (!a.timestamp) return false;
                        const d = new Date(a.timestamp);
                        const pad = n => String(n).padStart(2, '0');
                        const dateShort = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
                        const dateFull = `${dateShort}/${d.getFullYear()}`;
                        const dateIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                        const target = selectedHeatmapCell.date;
                        return (dateShort === target || dateFull === target || dateIso === target) && d.getHours() === selectedHeatmapCell.hour;
                      });

                  if (matchingAnomalies.length === 0) {
                    return (
                      <View style={{ padding: 16, alignItems: 'center' }}>
                        <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>
                          Cụm OpenSearch ghi nhận {selectedHeatmapCell.count} lỗi trong khung giờ này.
                        </Text>
                      </View>
                    );
                  }

                  return matchingAnomalies.map((anom, idx) => (
                    <View key={idx} style={{ padding: 10, borderRadius: 8, backgroundColor: colors.surfaceVariant, marginBottom: 8, borderWidth: 1, borderColor: colors.borderSubtle }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>{anom.service || 'Hệ thống'}</Text>
                        <View style={{ paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: '#ef4444' }}>
                          <Text style={{ fontSize: 9, fontWeight: '800', color: '#fff' }}>
                            {LEVEL_NAMES_VI[(anom.level || 'ERROR').toUpperCase()] || anom.level || 'Lỗi'}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 11, color: colors.text, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }} numberOfLines={2}>
                        {anom.message || anom.template}
                      </Text>
                    </View>
                  ));
                })()}
              </ScrollView>
            </View>

            <TouchableOpacity
              style={[styles.btnSubmitNote, { backgroundColor: colors.primary, marginTop: 10 }]}
              onPress={() => setSelectedHeatmapCell(null)}
            >
              <Text style={styles.btnSubmitNoteText}>Đóng</Text>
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
    fontWeight: '700',
  },
  countBadge: {
    fontSize: 12,
  },
  subTabBar: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
  },
  subTabBarContainer: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  subTabBarPill: {
    flexDirection: 'row',
    borderRadius: 9999,
    padding: 4,
    borderWidth: 1,
    gap: 6,
  },
  subTabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9999,
    backgroundColor: 'transparent',
  },
  subTabText: {
    fontSize: 12,
    flexShrink: 1,
  },
  filterBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1.2,
  },
  filterTab: {
    flexShrink: 0,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 9999,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabWithCount: {
    flexDirection: 'row',
    paddingLeft: 12,
    paddingRight: 5,
    paddingVertical: 4.5,
    gap: 6,
  },
  filterTabText: {
    fontSize: 12,
  },
  countPill: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  compactFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  compactFilterLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  compactFilterSummary: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  filterTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  filterTriggerText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  chartsScroll: {
    flex: 1,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  filterSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  smallRefreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 9999,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  timePill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  timePillText: {
    fontSize: 11,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
  },
  activeFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  filterSubLabel: {
    fontSize: 11,
  },
  serviceFilterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
  },
  serviceFilterText: {
    fontSize: 11,
    fontWeight: '600',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 14,
  },
  kpiCard: {
    width: '48.5%',
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 14,
  },
  kpiHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  kpiIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  kpiSubText: {
    fontSize: 10,
    marginTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  timelineTime: {
    fontSize: 11,
    width: 44,
  },
  timelineBarTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  timelineBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  timelineTotal: {
    fontSize: 11,
    width: 35,
    textAlign: 'right',
  },
  anomalyDotBadge: {
    backgroundColor: 'rgba(239,68,68,0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  anomalyDotText: {
    fontSize: 9,
    color: '#ef4444',
    fontWeight: '700',
  },
  levelProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  levelLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: 65,
  },
  levelColorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  levelName: {
    fontSize: 11,
    fontWeight: '600',
  },
  levelBarTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  levelBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  levelValue: {
    fontSize: 11,
    width: 75,
    textAlign: 'right',
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  serviceName: {
    fontSize: 11,
    width: 85,
  },
  serviceBarTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  serviceBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  serviceCount: {
    fontSize: 11,
    fontWeight: '700',
    width: 30,
    textAlign: 'right',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  scoreTime: {
    fontSize: 10,
    width: 40,
  },
  scoreService: {
    fontSize: 11,
    width: 75,
  },
  scoreTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    position: 'relative',
    overflow: 'hidden',
  },
  scoreFill: {
    height: '100%',
    borderRadius: 4,
  },
  thresholdMarker: {
    position: 'absolute',
    left: '70%',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#ef4444',
  },
  scoreText: {
    fontSize: 11,
    fontWeight: '700',
    width: 35,
    textAlign: 'right',
  },
  heatmapHourRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  heatmapHourLabel: {
    fontSize: 10,
    width: 40,
  },
  heatmapCellsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  heatmapCell: {
    width: 26,
    height: 22,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatmapCellText: {
    fontSize: 9,
    fontWeight: '700',
  },
  templateCard: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  templateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  templateId: {
    fontSize: 11,
    fontWeight: '700',
  },
  templateBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  templateBadgeText: {
    fontSize: 9,
    color: '#ffffff',
    fontWeight: '700',
  },
  templateText: {
    fontSize: 12,
    marginBottom: 4,
  },
  templateCount: {
    fontSize: 11,
  },
  viewAllTemplatesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  viewAllTemplatesText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  emptyHint: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 12,
  },
  chartLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendDashedLine: {
    width: 14,
    height: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
  },
  legendText: {
    fontSize: 11,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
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
  noteInput: {
    height: 90,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  btnSubmitNote: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnSubmitNoteText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
