import React, { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import * as XLSX from 'xlsx';
import {
  Activity, AlertTriangle, Database, Layers, Search,
  BarChart2, ShieldAlert, CheckCircle, Clock, Zap,
  Filter, Sun, Moon, Globe, Cpu, Menu, X,
  ChevronRight, ChevronDown, Home, TrendingUp, TrendingDown, RefreshCw, Calendar,
  Settings, Send, FileText, Eye, Shield, LogIn, LogOut,
  Bell, BellOff, Plus, Trash2, Check, CheckCheck, KeyRound, ListFilter,
  CheckCircle2, XCircle, AlertCircle, RotateCcw, HelpCircle, Play, Pause, FileSpreadsheet,
  BarChart3, CalendarClock, Server, MessageSquare, User, Users, UserCheck
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
  BarChart, Bar, ComposedChart, Line, ReferenceLine
} from 'recharts';
import {
  translations,
  LEVEL_MAP,
  getLocaleCode,
  formatDateTimeByLang,
  formatNumberByLang,
  mapLevelLabel,
  mapRoleLabel,
  mapIncidentStatus,
  getPriorityTooltip,
  mapHealthStatus,
  mapDetectionMethod
} from './i18n.js';
import AiAssistant, { AiExplainButton } from './components/AiAssistant.jsx';
import LoginModal from './components/LoginModal.jsx';
import AdminSettingsModal from './components/AdminSettingsModal.jsx';
import PasswordChangeModal from './components/PasswordChangeModal.jsx';
import PipelineHealthWidget from './components/PipelineHealthWidget.jsx';
import IncidentNoteModal from './components/IncidentNoteModal.jsx';
import CustomDateTimePicker from './components/CustomDateTimePicker.jsx';
import TabHelpModal from './components/TabHelpModal.jsx';
import CronTab from './components/CronTab.jsx';
import CustomSelect from './components/CustomSelect.jsx';
import SreMessengerModal from './components/SreMessengerModal.jsx';
import UsersTab from './components/UsersTab.jsx';
import { API_BASE, SOCKET_URL, safeParseJson, authHeaders } from './config.js';

// ── Constants ─────────────────────────────────────────────────────────────────
const LEVEL_COLORS = {
  INFO: '#3b82f6', WARN: '#f59e0b', ERROR: '#ef4444', FATAL: '#dc2626'
};

// Trạng thái thật của từng thành phần từ /pipeline/health: xanh = chạy, đỏ = ngừng, xám = chưa có dữ liệu
function getServiceHealth(service, okDesc, isVi) {
  if (service?.status === 'OK') return { status: 'OK', color: '#10b981', desc: okDesc };
  if (service?.status === 'DOWN') return { status: 'DOWN', color: '#ef4444', desc: isVi ? 'Ngừng hoạt động' : 'Stopped' };
  if (service?.status === 'IDLE') return { status: 'IDLE', color: '#9ca3af', desc: isVi ? 'Chưa có log mới' : 'No recent logs' };
  return { status: 'UNKNOWN', color: '#9ca3af', desc: isVi ? 'Chưa có dữ liệu' : 'No data' };
}

// ── Vietnamese DateTime Helpers ───────────────────────────────────────────────
function formatVnDateTime(timestamp) {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return String(timestamp);
  const dateStr = d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timeStr = d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  return `${dateStr} ${timeStr}`;
}

function toLocalDatetimeInputString(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}


// ── Toast System ──────────────────────────────────────────────────────────────
function ToastContainer({ toasts, onRemove, lang = 'vi' }) {
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast toast-${t.type}`}>
          <span className="toast-icon">
            {t.type === 'success' ? (
              <CheckCircle2 size={16} style={{ color: '#10b981' }} />
            ) : t.type === 'error' ? (
              <XCircle size={16} style={{ color: '#ef4444' }} />
            ) : (
              <AlertTriangle size={16} style={{ color: '#f59e0b' }} />
            )}
          </span>
          <span className="toast-message">{t.message}</span>
          <button
            className="toast-close"
            onClick={() => onRemove(t.id)}
            aria-label={lang === 'vi' ? 'Đóng thông báo' : 'Close notification'}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

function useToast() {
  const [toasts, setToasts] = useState([]);
  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);
  const removeToast = useCallback((id) => setToasts(prev => prev.filter(t => t.id !== id)), []);
  return { toasts, addToast, removeToast };
}

// ── Skeleton Loader ───────────────────────────────────────────────────────────
function Skeleton({ width = '100%', height = '1.2rem', style = {} }) {
  return <div className="skeleton" style={{ width, height, ...style }} />;
}

function KpiSkeleton() {
  return (
    <div className="kpi-grid">
      {[1, 2, 3, 4].map(i => (
        <div key={i} className="card kpi-card">
          <Skeleton height="0.9rem" width="60%" />
          <Skeleton height="2rem" width="50%" style={{ margin: '0.5rem 0' }} />
          <Skeleton height="0.8rem" width="70%" />
        </div>
      ))}
    </div>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return sessionStorage.getItem('logpulse_active_tab') || 'overview';
    } catch {
      return 'overview';
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('logpulse_active_tab', activeTab);
    } catch {}
  }, [activeTab]);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('logpulse_theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('logpulse_lang') || 'vi';
    } catch {
      return 'vi';
    }
  });
  const t = translations[lang];
  const isVi = lang === 'vi';
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isReportMenuOpen, setIsReportMenuOpen] = useState(true);
  const [visibleRealtimeCount, setVisibleRealtimeCount] = useState(10);
  const { toasts, addToast, removeToast } = useToast();

  // ── Connection State ──
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const socketRef = useRef(null);

  // ── Overview Data ──
  const [kpiStats, setKpiStats] = useState(null);
  const [kpiLoading, setKpiLoading] = useState(true);
  const [timeSeriesData, setTimeSeriesData] = useState([]);
  const [levelDistribution, setLevelDistribution] = useState([]);
  const [statsLoading, setStatsLoading] = useState(true);

  // ── Log Table (Realtime via Socket.IO) ──
  const [realtimeLogs, setRealtimeLogs] = useState([]);
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('ALL');

  // ── Search Tab ──
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFrom, setSearchFrom] = useState('');
  const [searchTo, setSearchTo] = useState('');
  const [searchLevel, setSearchLevel] = useState('ALL');
  const [searchEnv, setSearchEnv] = useState('ALL');
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);

  // ── Anomalies Tab & Realtime Pause ──
  const [anomalies, setAnomalies] = useState(null);
  const [anomalyLoading, setAnomalyLoading] = useState(false);
  const [isStreamPaused, setIsStreamPaused] = useState(false);
  const [pausedLogsCount, setPausedLogsCount] = useState(0);
  const isStreamPausedRef = useRef(false);
  const pausedLogsBufferRef = useRef([]);
  const [isAnomalyStreamPaused, setIsAnomalyStreamPaused] = useState(false);
  const [pausedAnomaliesCount, setPausedAnomaliesCount] = useState(0);
  const isAnomalyStreamPausedRef = useRef(false);
  const pausedAnomaliesBufferRef = useRef([]);

  // ── Anomaly Analytics Sub-Tab ──
  const [anomalySubTab, setAnomalySubTab] = useState('list');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsTimeRange, setAnalyticsTimeRange] = useState('1h');
  const [analyticsServiceFilter, setAnalyticsServiceFilter] = useState('');
  const [analyticsLevelFilter, setAnalyticsLevelFilter] = useState('');

  // ── Templates Tab ──
  const [templates, setTemplates] = useState(null);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [displayedTemplatesCount, setDisplayedTemplatesCount] = useState(20);

  // ── SRE Messenger & Tagged Log ──
  const [unreadSreByPeer, setUnreadSreByPeer] = useState({});
  const unreadSreCount = Object.values(unreadSreByPeer).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const [taggedLogForChat, setTaggedLogForChat] = useState(null);
  const activeTabRef = useRef(activeTab);
  const activeSrePeerRef = useRef(null);
  useEffect(() => {
    activeTabRef.current = activeTab;
    if (activeTab !== 'sre-chat') {
      activeSrePeerRef.current = null;
    }
  }, [activeTab]);

  const markSrePeerRead = useCallback((peerKey) => {
    if (!peerKey) return;
    setUnreadSreByPeer(prev => {
      const matchKey = Object.keys(prev).find(k => k.toLowerCase() === peerKey.toLowerCase());
      if (!matchKey) return prev;
      const next = { ...prev };
      delete next[matchKey];
      return next;
    });
  }, []);
  const defaultSearchRef = useRef(true);
  useEffect(() => {
    defaultSearchRef.current = !searchQuery && searchLevel === 'ALL' && searchEnv === 'ALL' && !searchFrom && !searchTo;
  }, [searchQuery, searchLevel, searchEnv, searchFrom, searchTo]);

  // ── Heatmap Modal & Selection ──
  const [selectedHeatmapCell, setSelectedHeatmapCell] = useState(null);
  const [heatmapCellLogs, setHeatmapCellLogs] = useState([]);
  const [heatmapCellLoading, setHeatmapCellLoading] = useState(false);
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);
  const [assignedListOnly, setAssignedListOnly] = useState(false);
  const [assignedUserFilter, setAssignedUserFilter] = useState('ALL');

  const buildIncidentSnapshot = useCallback((item) => {
    if (!item) return null;
    return {
      id: item.id || item.hash_id || null,
      timestamp: item.timestamp || null,
      service: item.service || item.service_name || 'unknown-service',
      level: item.level || 'ERROR',
      message: item.message || item.content || '',
      anomaly_score: item.anomaly_score ?? 0.5,
      detection_method: item.detection_method || null
    };
  }, []);

  // ── Selected Log for Modal Inspection ──
  const [selectedLog, setSelectedLog] = useState(null);
  const [showRawLogJson, setShowRawLogJson] = useState(false);

  // ── Authentication & User State ──
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      // Dọn dẹp dữ liệu lưu cũ ở localStorage để đảm bảo khi khởi động dự án luôn vào trang Login trước
      localStorage.removeItem('logpulse_auth_token');
      localStorage.removeItem('logpulse_auth_user');
      const token = sessionStorage.getItem('logpulse_auth_token');
      const saved = sessionStorage.getItem('logpulse_auth_user');
      if (token && saved) return JSON.parse(saved);
      return null;
    } catch {
      return null;
    }
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isAdminDropdownOpen, setIsAdminDropdownOpen] = useState(false);
  const [isAdminSettingsOpen, setIsAdminSettingsOpen] = useState(false);
  const [usersRefreshKey, setUsersRefreshKey] = useState(0);
  const [isPasswordChangeOpen, setIsPasswordChangeOpen] = useState(false);
  const adminDropdownRef = useRef(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const [initialChatPeer, setInitialChatPeer] = useState(null);
  const notifDropdownRef = useRef(null);
  const [isHealthModalOpen, setIsHealthModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isGeneratingLogs, setIsGeneratingLogs] = useState(false);
  const [visibleAnomalyCount, setVisibleAnomalyCount] = useState(10);

  const [pipelineHealth, setPipelineHealth] = useState(null);
  const [pipelineHealthLoading, setPipelineHealthLoading] = useState(false);

  const collectorHealth = getServiceHealth(pipelineHealth?.collector, `${pipelineHealth?.throughput?.currentLogsPerSec || 0} log/s`, isVi);
  const parserHealth = getServiceHealth(pipelineHealth?.parser, `~${pipelineHealth?.latency?.avgLatencyMs || 0}ms`, isVi);

  const sourceHealth = getServiceHealth(pipelineHealth?.sources, isVi ? 'Hoạt động' : 'Active', isVi);
  const redisHealth = getServiceHealth(
    pipelineHealth?.redis && { status: pipelineHealth.redis.status === 'connected' ? 'OK' : 'DOWN' },
    `${pipelineHealth?.queue?.active || 0} ${isVi ? 'đang xử lý' : 'active'}`,
    isVi
  );
  const storageHealth = getServiceHealth(pipelineHealth?.opensearch, isVi ? 'Sẵn sàng' : 'Ready', isVi);

  const fetchPipelineHealth = useCallback(async (showToast = false) => {
    setPipelineHealthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/pipeline/health`, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        setPipelineHealth(json);
        if (showToast) {
          addToast(isVi ? 'Đã cập nhật trạng thái pipeline thành công' : 'Pipeline status refreshed successfully', 'success');
        }
      } else {
        throw new Error(isVi ? 'Không thể tải trạng thái pipeline' : 'Unable to load pipeline status');
      }
    } catch (err) {
      setPipelineHealth(null);
      if (showToast) {
        addToast(err.message || (isVi ? 'Lỗi khi cập nhật trạng thái pipeline' : 'Failed to refresh pipeline status'), 'error');
      }
    } finally {
      setPipelineHealthLoading(false);
    }
  }, [addToast, isVi]);

  // ── Incident Lifecycle & Maintenance State ──
  const [anomalyStatusFilter, setAnomalyStatusFilter] = useState('ALL');
  const [anomalyLoadingMore, setAnomalyLoadingMore] = useState(false);
  const anomalyQuery = {
    status: (assignedListOnly || assignedToMeOnly) ? 'ALL' : anomalyStatusFilter,
    assigned: assignedListOnly ? 'any' : (assignedToMeOnly ? 'me' : null)
  };
  const anomalyQueryRef = useRef(anomalyQuery);
  anomalyQueryRef.current = anomalyQuery;
  const anomalyNextOffsetRef = useRef(0);
  const anomalyRequestIdRef = useRef(0);
  const [noteModalAnomaly, setNoteModalAnomaly] = useState(null);
  const [maintenanceState, setMaintenanceState] = useState({ enabled: false, until: null, reason: '' });
  const [newKeywordInput, setNewKeywordInput] = useState('');

  const fetchMaintenance = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/alerts/maintenance`, { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        setMaintenanceState(json);
      }
    } catch {
      // Backend offline
    }
  }, []);

  // Đóng dropdown admin & popover thông báo khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (adminDropdownRef.current && !adminDropdownRef.current.contains(e.target)) {
        setIsAdminDropdownOpen(false);
      }
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getAuthToken = () =>
    sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');

  const fetchNotifications = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setNotifications([]);
      setUnreadNotifCount(0);
      return;
    }
    setNotifLoading(true);
    try {
      const res = await fetch(`${API_BASE}/notifications?limit=40`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await safeParseJson(res);
        setNotifications(data?.notifications || []);
        setUnreadNotifCount(data?.unreadCount || 0);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    } finally {
      setNotifLoading(false);
    }
  }, []);

  const handleMarkNotifRead = async (notifId) => {
    const token = getAuthToken();
    setNotifications(prev => {
      const target = prev.find(n => n.id === notifId);
      if (target && !target.read) {
        setUnreadNotifCount(c => Math.max(0, c - 1));
      }
      return prev.map(n => (n.id === notifId ? { ...n, read: true } : n));
    });
    if (!token) return;
    try {
      await fetch(`${API_BASE}/notifications/${notifId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {}
  };

  const handleMarkAllNotifsRead = async () => {
    const token = getAuthToken();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadNotifCount(0);
    if (!token) return;
    try {
      await fetch(`${API_BASE}/notifications/read-all`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {}
  };

  const handleDeleteNotif = async (notifId) => {
    const token = getAuthToken();
    setNotifications(prev => {
      const target = prev.find(n => n.id === notifId);
      if (target && !target.read) {
        setUnreadNotifCount(c => Math.max(0, c - 1));
      }
      return prev.filter(n => n.id !== notifId);
    });
    if (!token) return;
    try {
      await fetch(`${API_BASE}/notifications/${notifId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {}
  };

  const handleClearAllNotifs = async () => {
    const token = getAuthToken();
    setNotifications([]);
    setUnreadNotifCount(0);
    if (!token) return;
    try {
      await fetch(`${API_BASE}/notifications`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {}
  };

  const handleOpenNotification = async (notif) => {
    if (!notif) return;
    if (!notif.read) {
      handleMarkNotifRead(notif.id);
    }
    setIsNotifOpen(false);
    const meta = notif.metadata || {};

    if (notif.type === 'SRE_CHAT' || notif.targetTab === 'sre-chat') {
      setInitialChatPeer(meta.peer || 'ALL');
      setActiveTab('sre-chat');
      return;
    }

    if (notif.targetTab === 'anomalies' || meta.incidentId) {
      setActiveTab('anomalies');
      setAnomalySubTab('list');
      if (meta.filterAssignedToMe && currentUser?.role === 'viewer') {
        setAssignedToMeOnly(true);
        setAnomalyStatusFilter('ALL');
      } else {
        setAssignedToMeOnly(false);
        setAnomalyStatusFilter('ALL');
      }
      const list = anomalies?.anomalies || [];
      const found = list.find(a => (a.id || a.hash_id) === meta.incidentId);
      if (found) {
        setNoteModalAnomaly(found);
      } else {
        const refreshed = await fetchAnomalies({
          query: { status: 'ALL', assigned: meta.filterAssignedToMe && currentUser?.role === 'viewer' ? 'me' : null }
        });
        const foundLater = (refreshed?.anomalies || []).find(a => (a.id || a.hash_id) === meta.incidentId);
        if (foundLater) {
          setNoteModalAnomaly(foundLater);
        } else if (meta.incidentId) {
          addToast(
            isVi
              ? 'Sự cố này không còn trong danh sách hiện tại (đã ngoài khung 1 giờ hoặc đã được đóng).'
              : 'This incident is no longer in the current list (outside the 1-hour window or already closed).',
            'info'
          );
        }
      }
    }
  };

  const handleToggleMaintenance = async (enabled, minutes = 30) => {
    if (currentUser?.role !== 'admin') {
      addToast(isVi ? 'Chỉ Quản trị viên mới có quyền bật/tắt tạm ngừng cảnh báo' : 'Only Admins can toggle maintenance mode', 'error');
      return;
    }
    const token = getAuthToken();
    try {
      const res = await fetch(`${API_BASE}/alerts/maintenance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ enabled, minutes, reason: isVi ? 'Bảo trì hệ thống' : 'System maintenance' })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể cập nhật tạm ngừng cảnh báo' : 'Failed to update maintenance mode');
      if (res.ok) {
        setMaintenanceState(data.maintenance);
        addToast(
          enabled
            ? (isVi ? `Đã kích hoạt tạm ngừng cảnh báo (${minutes} phút)` : `Maintenance mode enabled (${minutes} min)`)
            : (isVi ? 'Đã tắt chế độ tạm ngừng cảnh báo' : 'Maintenance mode disabled'),
          'success'
        );
      } else {
        throw new Error(data.error || (isVi ? 'Lỗi thao tác bảo trì' : 'Maintenance toggle failed'));
      }
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleUpdateAnomalyStatus = async (anomalyId, newStatus, meta = {}) => {
    const token = getAuthToken();
    const targetItem =
      (anomalies?.anomalies || []).find(a => (a.id || a.hash_id) === anomalyId) ||
      (noteModalAnomaly && (noteModalAnomaly.id || noteModalAnomaly.hash_id) === anomalyId ? noteModalAnomaly : null);
    try {
      const res = await fetch(`${API_BASE}/anomalies/${anomalyId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          status: newStatus,
          note: meta.note,
          priority: meta.priority,
          root_cause: meta.root_cause,
          action_taken: meta.action_taken,
          snapshot: buildIncidentSnapshot(targetItem)
        })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể cập nhật trạng thái sự cố' : 'Failed to update incident status');
      if (res.ok) {
        // Cập nhật state anomalies cục bộ để UI nhảy ngay lập tức
        setAnomalies(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            anomalies: prev.anomalies.map(a => {
              if ((a.id || a.hash_id) === anomalyId) {
                return {
                  ...a,
                  incident_status: newStatus,
                  incident_priority: data.incident?.priority || a.incident_priority,
                  root_cause: data.incident?.root_cause || a.root_cause,
                  action_taken: data.incident?.action_taken || a.action_taken,
                  acknowledged_by: data.incident?.acknowledgedBy,
                  acknowledged_at: data.incident?.acknowledgedAt,
                  resolved_by: data.incident?.resolvedBy,
                  resolved_at: data.incident?.resolvedAt,
                  incident_notes: data.incident?.notes || a.incident_notes
                };
              }
              return a;
            })
          };
        });
        if (noteModalAnomaly && (noteModalAnomaly.id || noteModalAnomaly.hash_id) === anomalyId) {
          setNoteModalAnomaly(prev => ({
            ...prev,
            incident_status: newStatus,
            incident_priority: data.incident?.priority || prev.incident_priority,
            root_cause: data.incident?.root_cause || prev.root_cause,
            action_taken: data.incident?.action_taken || prev.action_taken,
            acknowledged_by: data.incident?.acknowledgedBy,
            acknowledged_at: data.incident?.acknowledgedAt,
            resolved_by: data.incident?.resolvedBy,
            resolved_at: data.incident?.resolvedAt,
            incident_notes: data.incident?.notes || prev.incident_notes
          }));
        }
        addToast(
          newStatus === 'RESOLVED'
            ? (isVi ? 'Đã nghiệm thu và đóng sự cố' : 'Incident resolved and closed')
            : (isVi ? 'Đã tiếp nhận xử lý sự cố' : 'Incident acknowledged'),
          'success'
        );
        // Số đếm theo trạng thái và vị trí sự cố trong bộ lọc lấy lại từ máy chủ
        fetchAnomalies();
        return true;
      } else {
        throw new Error(data.error || (isVi ? 'Không thể cập nhật trạng thái' : 'Failed to update status'));
      }
    } catch (err) {
      addToast(err.message, 'error');
      // Báo thất bại để modal giữ nguyên nội dung người dùng đã nhập
      return false;
    }
  };

  const handleAssignIncident = async (anomalyId, assignee, itemOverride = null) => {
    const token = getAuthToken();
    const targetItem =
      itemOverride ||
      (anomalies?.anomalies || []).find(a => (a.id || a.hash_id) === anomalyId) ||
      (noteModalAnomaly && (noteModalAnomaly.id || noteModalAnomaly.hash_id) === anomalyId ? noteModalAnomaly : null);
    try {
      const res = await fetch(`${API_BASE}/anomalies/${anomalyId}/assignee`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          assignee,
          snapshot: buildIncidentSnapshot(targetItem)
        })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể giao xử lý sự cố' : 'Failed to assign incident');
      if (!res.ok) {
        throw new Error(data.error || (isVi ? 'Không thể giao xử lý sự cố' : 'Failed to assign incident'));
      }
      const nextAssigned = data.incident?.assignedTo || null;
      const nextNotes = data.incident?.notes;
      setAnomalies(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          anomalies: prev.anomalies.map(a =>
            (a.id || a.hash_id) === anomalyId
              ? { ...a, assigned_to: nextAssigned, incident_notes: nextNotes || a.incident_notes }
              : a
          )
        };
      });
      if (noteModalAnomaly && (noteModalAnomaly.id || noteModalAnomaly.hash_id) === anomalyId) {
        setNoteModalAnomaly(prev => ({
          ...prev,
          assigned_to: nextAssigned,
          incident_notes: nextNotes || prev.incident_notes
        }));
      }
      addToast(
        nextAssigned
          ? (isVi ? `Đã giao sự cố cho @${nextAssigned}` : `Assigned incident to @${nextAssigned}`)
          : (isVi ? 'Đã gỡ phân công sự cố' : 'Incident unassigned'),
        'success'
      );
      fetchAnomalies();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddIncidentNote = async (anomalyId, noteText, noteType = 'NOTE') => {
    const token = getAuthToken();
    const targetItem =
      (anomalies?.anomalies || []).find(a => (a.id || a.hash_id) === anomalyId) ||
      (noteModalAnomaly && (noteModalAnomaly.id || noteModalAnomaly.hash_id) === anomalyId ? noteModalAnomaly : null);
    try {
      const res = await fetch(`${API_BASE}/anomalies/${anomalyId}/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          note: noteText,
          type: noteType,
          snapshot: buildIncidentSnapshot(targetItem)
        })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể lưu ghi chú' : 'Failed to save note');
      if (res.ok) {
        const mergeNotes = (prevNotes = []) => {
          if (Array.isArray(data.incident?.notes)) return data.incident.notes;
          if (!data.note) return prevNotes;
          if (data.note.id && prevNotes.some(n => n?.id === data.note.id)) return prevNotes;
          return [...prevNotes, data.note];
        };
        setAnomalies(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            anomalies: prev.anomalies.map(a =>
              (a.id || a.hash_id) === anomalyId
                ? { ...a, incident_notes: mergeNotes(a.incident_notes || []) }
                : a
            )
          };
        });
        setNoteModalAnomaly(prev => (
          prev && (prev.id || prev.hash_id) === anomalyId
            ? { ...prev, incident_notes: mergeNotes(prev.incident_notes || []) }
            : prev
        ));
        addToast(isVi ? 'Đã thêm ghi chú điều tra sự cố' : 'Added incident investigation note', 'success');
        return true;
      } else {
        throw new Error(data.error || (isVi ? 'Không thể lưu ghi chú' : 'Failed to save note'));
      }
    } catch (err) {
      addToast(err.message, 'error');
      return false;
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('logpulse_auth_token');
    sessionStorage.removeItem('logpulse_auth_user');
    localStorage.removeItem('logpulse_auth_token');
    localStorage.removeItem('logpulse_auth_user');
    setCurrentUser(null);
    setActiveTab('overview');
    setIsReportMenuOpen(true);
    setUnreadSreByPeer({});
    setIsAdminDropdownOpen(false);
    configLoadedRef.current = false;
    addToast(isVi ? 'Đã đăng xuất tài khoản' : 'Signed out successfully', 'info');
  };

  // ── System Configuration State (Multi-Channel Alerts, Digest & Retention) ──
  const [configState, setConfigState] = useState({
    anomalyThreshold: 0.5,
    discordEnabled: true,
    discordWebhookUrl: '',
    discordCooldownSeconds: 60,
    emailEnabled: false,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpUser: '',
    smtpPass: '',
    receiverEmail: '',
    emailCooldownSeconds: 300,
    emailFatalOnly: false,
    correlationWindowMinutes: 30,
    slaEscalationEnabled: true,
    slaEscalationMinutes: 15,
    alertKeywords: ['FATAL', 'Out of Memory', 'Connection refused'],
    dailyDigestEnabled: true,
    retentionDays: 30,
    autoCleanupEnabled: true
  });
  const [isTriggeringDigest, setIsTriggeringDigest] = useState(false);
  const [isCleaningRetention, setIsCleaningRetention] = useState(false);
  const [backupsList, setBackupsList] = useState([]);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState('');

  const handleTriggerDailyDigest = async () => {
    setIsTriggeringDigest(true);
    const token = getAuthToken();
    try {
      const res = await fetch(`${API_BASE}/reports/digest/trigger`, {
        method: 'POST',
        headers: {
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      const data = await safeParseJson(res, isVi ? 'Không thể gửi báo cáo tổng hợp hằng ngày' : 'Failed to trigger Daily Digest');
      if (res.ok) {
        addToast(data.message || (isVi ? 'Đã gửi báo cáo tổng hợp hằng ngày thành công!' : 'Daily Digest report sent successfully!'), 'success');
      } else {
        throw new Error(data.error || (isVi ? 'Lỗi gửi báo cáo' : 'Failed to send report'));
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setIsTriggeringDigest(false);
    }
  };

  const fetchBackups = useCallback(async () => {
    if (currentUser?.role !== 'admin') return;
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/admin/backups`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await safeParseJson(res);
        setBackupsList(Array.isArray(data?.backups) ? data.backups : []);
      }
    } catch {
      // Backend offline
    }
  }, [currentUser?.role]);

  useEffect(() => {
    if (isAdminSettingsOpen && currentUser?.role === 'admin') {
      fetchBackups();
    }
  }, [isAdminSettingsOpen, currentUser?.role, fetchBackups]);

  const handleCreateBackup = async () => {
    if (currentUser?.role !== 'admin') return;
    setIsBackingUp(true);
    const token = getAuthToken();
    try {
      const res = await fetch(`${API_BASE}/admin/backups`, {
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      const data = await safeParseJson(res, isVi ? 'Không thể tạo bản sao lưu' : 'Failed to create backup');
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      addToast(isVi ? `Đã tạo bản sao lưu: ${data.backup?.filename}` : `Created backup: ${data.backup?.filename}`, 'success');
      fetchBackups();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDownloadBackup = async (filename) => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/admin/backups/${encodeURIComponent(filename)}/download`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast(err.message || (isVi ? 'Không thể tải bản sao lưu' : 'Failed to download backup'), 'error');
    }
  };

  const handleRestoreBackup = async (filename) => {
    if (currentUser?.role !== 'admin') return;
    const ok = window.confirm(
      isVi
        ? `Phục hồi dữ liệu SQLite từ "${filename}"? Hệ thống sẽ tự tạo bản dự phòng trước khi ghi đè.`
        : `Restore SQLite data from "${filename}"? A pre-restore snapshot will be created automatically.`
    );
    if (!ok) return;
    setIsRestoringBackup(filename);
    const token = getAuthToken();
    try {
      const res = await fetch(`${API_BASE}/admin/backups/${encodeURIComponent(filename)}/restore`, {
        method: 'POST',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      const data = await safeParseJson(res, isVi ? 'Không thể phục hồi CSDL' : 'Failed to restore database');
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      addToast(isVi ? `Đã phục hồi dữ liệu từ ${filename}` : `Restored from ${filename}`, 'success');
      fetchBackups();
      fetchAnomalies();
      fetchConfig();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setIsRestoringBackup('');
    }
  };

  const handleRunRetentionCleanup = async () => {
    if (currentUser?.role !== 'admin') {
      addToast(isVi ? 'Chỉ Quản trị viên mới có quyền dọn dẹp log lưu trữ' : 'Only Admins can run retention cleanup', 'error');
      return;
    }
    const days = configState.retentionDays || 30;
    const confirmMsg = isVi
      ? `Bạn có chắc chắn muốn dọn dẹp tất cả log cũ hơn ${days} ngày trên OpenSearch không?`
      : `Are you sure you want to delete all logs older than ${days} days from OpenSearch?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setIsCleaningRetention(true);
    const token = getAuthToken();
    try {
      const res = await fetch(`${API_BASE}/storage/retention/cleanup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ days })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể dọn dẹp log lưu trữ' : 'Failed to run retention cleanup');
      if (res.ok) {
        addToast(
          isVi
            ? `Dọn dẹp thành công! Đã xóa ${formatNumberByLang(data.deletedCount, lang)} log cũ hơn ${days} ngày.`
            : `Cleanup completed! Deleted ${formatNumberByLang(data.deletedCount, lang)} logs older than ${days} days.`,
          'success'
        );
      } else {
        throw new Error(data.error || (isVi ? 'Lỗi khi dọn dẹp log' : 'Retention cleanup failed'));
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setIsCleaningRetention(false);
    }
  };

  // Chưa tải được /config thì không cho lưu: lưu bộ mặc định sẽ xóa webhook / mật khẩu SMTP trên máy chủ
  const configLoadedRef = useRef(false);
  const fetchConfig = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/config`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        const data = await safeParseJson(res, isVi ? 'Không thể tải cấu hình hệ thống' : 'Failed to fetch configuration');
        setConfigState(data);
        configLoadedRef.current = true;
      }
    } catch {
      // Backend offline
    }
  }, [isVi]);

  const saveConfig = async (overrideConfig = null) => {
    if (currentUser?.role === 'viewer') {
      addToast(t.viewerNotice, 'error');
      return false;
    }
    if (!configLoadedRef.current) {
      addToast(isVi ? 'Chưa tải được cấu hình từ máy chủ, đang tải lại. Vui lòng thử lưu lại sau.' : 'Configuration not loaded yet, reloading. Please try again.', 'error');
      fetchConfig();
      return false;
    }
    const payload =
      overrideConfig &&
      typeof overrideConfig === 'object' &&
      !overrideConfig.nativeEvent &&
      'alertKeywords' in overrideConfig
        ? overrideConfig
        : configState;
    const token = getAuthToken();
    try {
      const res = await fetch(`${API_BASE}/config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        addToast(isVi ? 'Lưu cấu hình hệ thống thành công!' : 'Configuration saved successfully!', 'success');
        return true;
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || (isVi ? 'Lỗi máy chủ khi lưu cấu hình' : 'Server error while saving configuration'));
      }
    } catch (err) {
      addToast(err.message || (isVi ? 'Không thể lưu cấu hình — Máy chủ không phản hồi' : 'Unable to save configuration — Server unreachable'), 'error');
      return false;
    }
  };

  const handleExportExcel = (type = 'anomalies') => {
    try {
      let data = [];
      let fileName = '';

      if (type === 'logs') {
        const logsToExport = (searchResults?.logs && searchResults.logs.length > 0)
          ? searchResults.logs
          : realtimeLogs;

        if (!logsToExport || logsToExport.length === 0) {
          addToast(isVi ? 'Không có dữ liệu log để xuất Excel' : 'No logs to export to Excel', 'warn');
          return;
        }

        data = logsToExport.map(l => ({
          [t.colTime]: formatDateTimeByLang(l.timestamp, lang),
          [t.colService]: l.service_name || l.service || '—',
          [t.colLevel]: mapLevelLabel(l.level || 'INFO', lang),
          [t.colMessage]: l.message || '',
          [t.colScore]: l.anomaly_score ? `${(l.anomaly_score * 100).toFixed(0)}%` : '0%'
        }));
        fileName = `${isVi ? 'Bao_Cao_Logs' : 'LogPulse_Logs'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      } else {
        // Lọc theo trạng thái đang hiển thị (nếu không phải ALL thì chỉ xuất đúng filter)
        const allAnomalies = anomalies?.anomalies || [];
        const anomaliesToExport = anomalyStatusFilter === 'ALL'
          ? allAnomalies
          : allAnomalies.filter(a => (a.incident_status || 'NEW') === anomalyStatusFilter);
        if (anomaliesToExport.length === 0) {
          addToast(isVi ? 'Không có sự cố bất thường để xuất Excel' : 'No anomalies to export to Excel', 'warn');
          return;
        }

        data = anomaliesToExport.map(a => ({
          [t.colTime]: formatDateTimeByLang(a.timestamp, lang),
          [t.colService]: a.service_name || a.service || '—',
          [t.colLevel]: mapLevelLabel(a.level || 'ERROR', lang),
          [t.colMessage]: a.message || '',
          [isVi ? 'Phương Pháp Phát Hiện' : 'Detection Method']: mapDetectionMethod(a.method || 'Rule-based', lang),
          [t.colScore]: a.anomaly_score ? `${(a.anomaly_score * 100).toFixed(0)}%` : '100%',
          [isVi ? 'Trạng Thái' : 'Status']: mapIncidentStatus(a.incident_status || 'NEW', lang)
        }));
        fileName = `${isVi ? 'Bao_Cao_Su_Kien_Bat_Thuong' : 'LogPulse_Anomalies'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      }

      const ws = XLSX.utils.json_to_sheet(data);

      // Tự động căn chỉnh độ rộng cột
      const colWidths = Object.keys(data[0] || {}).map(key => {
        const maxLen = Math.max(
          key.length,
          ...data.map(row => String(row[key] || '').length)
        );
        return { wch: Math.min(Math.max(maxLen + 3, 14), 70) };
      });
      ws['!cols'] = colWidths;

      // Bật tính năng Auto-Filter trên tất cả các cột
      if (data.length > 0) {
        const range = XLSX.utils.decode_range(ws['!ref']);
        ws['!autofilter'] = { ref: XLSX.utils.encode_range(range) };
      }

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, isVi ? 'Báo Cáo Log' : 'Log Report');
      XLSX.writeFile(wb, fileName);

      addToast(isVi ? `Đã xuất thành công ${fileName}` : `Exported ${fileName} successfully`, 'success');
    } catch (err) {
      console.error('[Export Excel Error]:', err);
      addToast(isVi ? 'Lỗi khi xuất tệp Excel' : 'Failed to export Excel', 'error');
    }
  };

  const handleGenerateSampleLogs = async () => {
    setIsGeneratingLogs(true);
    addToast(isVi ? 'Đang phát sinh 35 log mẫu vào pipeline...' : 'Pumping 35 sample logs to pipeline...', 'info');
    try {
      const res = await fetch(`${API_BASE}/simulator/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ count: 35 })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể phát sinh log mẫu' : 'Failed to generate sample logs');
      if (!res.ok) throw new Error(data.error || (isVi ? 'Lỗi phát sinh log' : 'Failed to generate logs'));

      addToast(isVi ? `Đã nạp thành công ${data.count} log mẫu vào hệ thống!` : `Pushed ${data.count} sample logs successfully!`, 'success');

      setTimeout(() => {
        fetchStats();
        fetchTemplates();
        fetchAnomalies();
      }, 1200);
    } catch (err) {
      console.error('[Generate Sample Logs Error]:', err);
      addToast(err.message || (isVi ? 'Không thể phát sinh log' : 'Unable to generate sample logs'), 'error');
    } finally {
      setIsGeneratingLogs(false);
    }
  };

  const handleRefreshData = async (type) => {
    if (type === 'anomalies') {
      addToast(isVi ? 'Đang cập nhật danh sách sự kiện bất thường...' : 'Refreshing anomaly events...', 'info');
      await fetchAnomalies();
      addToast(isVi ? 'Đã làm mới danh sách sự kiện bất thường' : 'Anomaly events refreshed', 'success');
    } else if (type === 'templates') {
      addToast(isVi ? 'Đang tải lại danh sách mẫu log Drain...' : 'Refreshing Drain templates...', 'info');
      await fetchTemplates();
      addToast(isVi ? 'Đã cập nhật danh sách mẫu log Drain' : 'Drain templates refreshed', 'success');
    } else if (type === 'stats') {
      addToast(isVi ? 'Đang cập nhật chỉ số hệ thống...' : 'Refreshing system stats...', 'info');
      await Promise.all([fetchKpiStats(), fetchStats()]);
      addToast(isVi ? 'Đã cập nhật chỉ số mới nhất' : 'Stats refreshed', 'success');
    }
  };

  // ── Theme ──
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // ── Socket.IO Connection ──────────────────────────────────────────────────
  useEffect(() => {
    if (!SOCKET_URL) {
      console.warn('[Socket.IO] Chưa cấu hình URL Backend, tạm dừng kết nối WebSocket.');
      return;
    }

    const token = getAuthToken();
    if (!currentUser || !token) return; // Backend chỉ nhận kết nối đã đăng nhập
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      timeout: 5000,
      // Đọc token mỗi lần bắt tay, để sau khi đổi mật khẩu kết nối lại bằng token mới
      auth: (cb) => cb({ token: getAuthToken() })
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsSocketConnected(true);
      fetchNotifications();
      addToast(isVi ? 'Kết nối thời gian thực thành công' : 'Realtime connection established', 'success');
    });

    socket.on('disconnect', (reason) => {
      setIsSocketConnected(false);
      if (reason === 'io server disconnect') {
        // Máy chủ chủ động ngắt (đổi mật khẩu): thử lại một lần; token đã bị thu hồi thì bắt tay sẽ thất bại
        setTimeout(() => {
          if (socketRef.current === socket && !socket.connected) socket.connect();
        }, 1500);
        return;
      }
      addToast(isVi ? 'Mất kết nối thời gian thực' : 'Realtime connection lost', 'error');
    });

    socket.on('connect_error', () => {
      setIsSocketConnected(false);
    });

    // Nhận buffer log khi mới kết nối
    socket.on('log_buffer', (logs) => {
      if (Array.isArray(logs) && logs.length > 0) {
        setRealtimeLogs(logs);
      } else {
        // Tự động nạp log gần nhất từ OpenSearch khi buffer rỗng
        fetch(`${API_BASE}/logs/search?size=50`, { headers: authHeaders() })
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (data?.logs?.length > 0) {
              setRealtimeLogs(data.logs);
            }
          })
          .catch(() => {});
      }
    });

    // Nhận log mới realtime
    socket.on('new_log', (log) => {
      if (isStreamPausedRef.current) {
        pausedLogsBufferRef.current = [log, ...pausedLogsBufferRef.current].slice(0, 200);
        setPausedLogsCount(pausedLogsBufferRef.current.length);
      } else {
        setRealtimeLogs(prev => [log, ...prev].slice(0, 200));
      }

      // Cùng ngưỡng tạo sự cố (0.75 = ít nhất 1 tầng đã xác nhận): log điểm thấp không vào danh sách sự cố
      const logScore = Number(log.anomaly_score ?? log.anomalyScore ?? 0) || 0;
      const isAnomaly = Boolean(log.is_anomaly) || logScore >= 0.75;
      // KPI "bất thường 1h" của máy chủ đếm điểm ≥ 0.7
      const countsAsKpiAnomaly = logScore >= 0.7;
      const isFatal = log.level === 'FATAL';

      // Tự động đẩy anomaly vào bảng Danh Sách Anomaly Events để số liệu khớp hoàn toàn với KPI và Chatbot
      if (isAnomaly) {
        if (isAnomalyStreamPausedRef.current) {
          pausedAnomaliesBufferRef.current = [log, ...pausedAnomaliesBufferRef.current].slice(0, 100);
          setPausedAnomaliesCount(pausedAnomaliesBufferRef.current.length);
        } else {
          setAnomalies(prev => {
            if (!prev) return { total: 1, anomalies: [log] };
            const existingIdx = prev.anomalies.findIndex(a => (a.id && a.id === log.id) || (a.timestamp === log.timestamp && a.message === log.message));
            if (existingIdx >= 0) {
              // Log mới gom vào sự cố đã có: cập nhật số lần lặp (xN) và danh sách log liên quan
              const current = prev.anomalies[existingIdx];
              if (log.occurrence_count === undefined && log.related_log_ids === undefined) return prev;
              const merged = {
                ...current,
                occurrence_count: log.occurrence_count ?? current.occurrence_count,
                last_seen: log.timestamp || current.last_seen,
                related_log_ids: Array.isArray(log.related_log_ids) ? log.related_log_ids : current.related_log_ids,
                incident_priority: log.incident_priority || current.incident_priority
              };
              const nextList = [...prev.anomalies];
              nextList[existingIdx] = merged;
              return { ...prev, anomalies: nextList };
            }
            const isTracked = a => Boolean(a.assigned_to || (a.incident_status && a.incident_status !== 'NEW') || (a.incident_notes && a.incident_notes.length > 0));
            const tracked = prev.anomalies.filter(isTracked);
            const freshUntracked = [log, ...prev.anomalies.filter(a => !isTracked(a))].slice(0, 100);
            return {
              ...prev,
              total: (prev.total || 0) + 1,
              anomalies: [...tracked, ...freshUntracked]
            };
          });
        }
      }

      // Tự động cộng dồn số lượng log trên thẻ KPI Realtime
      setKpiStats(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          total_logs_24h: (prev.total_logs_24h || 0) + 1,
          anomaly_count_1h: countsAsKpiAnomaly ? (prev.anomaly_count_1h || 0) + 1 : prev.anomaly_count_1h,
          fatal_count_1h: isFatal ? (prev.fatal_count_1h || 0) + 1 : prev.fatal_count_1h
        };
      });

      // Đồng bộ tổng số kết quả ở tab Tìm Kiếm Log khi đang xem chế độ mặc định chưa lọc hẹp
      setSearchResults(prev => {
        if (!prev || !defaultSearchRef.current) return prev;
        return {
          ...prev,
          total: (prev.total || 0) + 1
        };
      });
    });

    // Lắng nghe tin nhắn mới từ Kênh Trao Đổi SRE để hiển thị badge thông báo số tin chưa đọc theo từng người gửi/kênh
    socket.on('sre_chat_message', (msg) => {
      const sender = String(msg?.nguoi_gui || '').trim();
      const me = String(currentUser?.username || '').trim();
      if (me && sender.toLowerCase() === me.toLowerCase()) return;

      const recipient = String(msg?.nguoi_nhan || 'ALL').trim();
      const isDm = recipient.toUpperCase() !== 'ALL';
      if (isDm && me && recipient.toLowerCase() !== me.toLowerCase()) return;

      const threadKey = isDm ? (sender || recipient) : 'ALL';
      const isViewingThisThread =
        activeTabRef.current === 'sre-chat' &&
        activeSrePeerRef.current &&
        activeSrePeerRef.current.toLowerCase() === threadKey.toLowerCase();

      if (!isViewingThisThread) {
        setUnreadSreByPeer(prev => {
          const existingKey = Object.keys(prev).find(k => k.toLowerCase() === threadKey.toLowerCase()) || threadKey;
          return { ...prev, [existingKey]: (prev[existingKey] || 0) + 1 };
        });
      }
    });

    socket.on('incident_updated', (payload) => {
      const incId = payload?.incidentId;
      const inc = payload?.incident;
      if (!incId || !inc) return;
      const patchIncident = (item) => ({
        ...item,
        incident_status: inc.status || item.incident_status,
        incident_priority: inc.priority || item.incident_priority,
        assigned_to: inc.assignedTo !== undefined ? inc.assignedTo : item.assigned_to,
        root_cause: inc.root_cause !== undefined ? inc.root_cause : item.root_cause,
        action_taken: inc.action_taken !== undefined ? inc.action_taken : item.action_taken,
        acknowledged_by: inc.acknowledgedBy !== undefined ? inc.acknowledgedBy : item.acknowledged_by,
        acknowledged_at: inc.acknowledgedAt !== undefined ? inc.acknowledgedAt : item.acknowledged_at,
        resolved_by: inc.resolvedBy !== undefined ? inc.resolvedBy : item.resolved_by,
        resolved_at: inc.resolvedAt !== undefined ? inc.resolvedAt : item.resolved_at,
        incident_notes: Array.isArray(inc.notes) ? inc.notes : item.incident_notes,
        occurrence_count: inc.occurrence_count !== undefined ? inc.occurrence_count : item.occurrence_count,
        related_log_ids: Array.isArray(inc.related_log_ids) ? inc.related_log_ids : item.related_log_ids,
        escalated: inc.escalated !== undefined ? inc.escalated : item.escalated,
        escalated_at: inc.escalated_at !== undefined ? inc.escalated_at : item.escalated_at
      });

      setAnomalies(prev => {
        if (!prev?.anomalies) return prev;
        return {
          ...prev,
          anomalies: prev.anomalies.map(a => ((a.id || a.hash_id) === incId ? patchIncident(a) : a))
        };
      });
      setNoteModalAnomaly(prev => (prev && (prev.id || prev.hash_id) === incId ? patchIncident(prev) : prev));

      const me = String(currentUser?.username || '').toLowerCase();
      const actorU = String(payload?.actorUsername || '').toLowerCase();
      if (payload?.action === 'NOTE' && payload?.note && actorU && actorU !== me) {
        addToast(
          isVi
            ? `${payload.actor || actorU} vừa thêm ghi chú sự cố`
            : `${payload.actor || actorU} added an incident note`,
          'info'
        );
      }
    });

    socket.on('incident_assigned', (payload) => {
      const me = String(currentUser?.username || '').toLowerCase();
      if (!payload?.assignee || !me || String(payload.assignee).toLowerCase() !== me) return;
      addToast(
        isVi
          ? `Bạn được ${payload.assignedBy || 'Quản trị viên'} giao phụ trách sự cố${payload.service ? ` [${payload.service}]` : ''}`
          : `Assigned incident${payload.service ? ` [${payload.service}]` : ''} by ${payload.assignedBy || 'Admin'}`,
        'warning'
      );
      fetchAnomalies();
      fetchNotifications();
    });

    socket.on('new_notification', (notif) => {
      if (!notif?.id) return;
      setNotifications(prev => [notif, ...prev.filter(n => n.id !== notif.id)].slice(0, 40));
      setUnreadNotifCount(c => c + 1);
    });

    return () => socket.disconnect();
  }, [currentUser?.username]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đồng bộ dữ liệu thông báo & sự cố khi chuyển/đăng nhập user
  useEffect(() => {
    setAssignedToMeOnly(false);
    setAssignedListOnly(false);
    setAssignedUserFilter('ALL');
    fetchNotifications();
    if (currentUser?.username) {
      fetchAnomalies();
    }
  }, [currentUser?.username, fetchNotifications]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nạp trước 50 log gần nhất từ OpenSearch ngay khi đăng nhập
  useEffect(() => {
    if (!currentUser?.username) return;
    fetch(`${API_BASE}/logs/search?size=50`, { headers: authHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.logs?.length > 0) {
          setRealtimeLogs(prev => prev.length === 0 ? data.logs : prev);
        }
      })
      .catch(() => {});
  }, [currentUser?.username]);

  // ── Fetch KPI Stats ──────────────────────────────────────────────────────
  const fetchKpiStats = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/stats/kpi`, { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        // Dọn giống handleLogout: người đăng nhập sau trên cùng tab không thấy dữ liệu của người trước
        sessionStorage.removeItem('logpulse_auth_token');
        sessionStorage.removeItem('logpulse_auth_user');
        localStorage.removeItem('logpulse_auth_token');
        localStorage.removeItem('logpulse_auth_user');
        setCurrentUser(null);
        setActiveTab('overview');
        setUnreadSreByPeer({});
        setIsAdminDropdownOpen(false);
        configLoadedRef.current = false;
        addToast(isVi ? 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại' : 'Session expired, please sign in again', 'error');
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await safeParseJson(res, isVi ? 'Không thể tải chỉ số KPI' : 'Failed to load KPI stats');
      // Mỗi lần làm mới dùng thẳng số máy chủ: số realtime chỉ là tạm tính, phải được kéo về đúng (kể cả giảm)
      setKpiStats(data);
    } catch {
      // Backend offline — giữ null state, hiển thị skeleton
    } finally {
      setKpiLoading(false);
    }
  }, [addToast, isVi]);

  // ── Fetch Stats (chart data) ─────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    try {
      setStatsLoading(true);
      const from = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const to = new Date().toISOString();
      const res = await fetch(`${API_BASE}/logs/stats?from=${from}&to=${to}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await safeParseJson(res, isVi ? 'Không thể tải thống kê log' : 'Failed to load log stats');

      // Time series for AreaChart
      setTimeSeriesData(data.over_time || []);

      // Level distribution for PieChart
      const levelMap = data.by_level || [];
      setLevelDistribution(levelMap.map(l => ({
        name: l.level,
        value: l.count,
        color: LEVEL_COLORS[l.level] || '#6b7280'
      })));
    } catch {
      // Backend offline — giữ empty arrays
    } finally {
      setStatsLoading(false);
    }
  }, [isVi]);

  // ── Initial load + periodic refresh KPI ─────────────────────────────────
  useEffect(() => {
    if (!currentUser?.username) return;
    fetchKpiStats();
    fetchStats();
    fetchMaintenance();
    fetchPipelineHealth();
    const interval = setInterval(() => {
      fetchKpiStats();
      fetchStats();
      fetchMaintenance();
      fetchPipelineHealth();
    }, 15000); // Refresh mỗi 15s
    return () => clearInterval(interval);
  }, [currentUser?.username, fetchKpiStats, fetchStats, fetchMaintenance, fetchPipelineHealth]);

  // ── Fetch Anomalies (khi chuyển tab) ────────────────────────────────────
  // Danh sách lọc ngay trên máy chủ (cùng nguồn với status_counts); append = tải trang kế tiếp
  const fetchAnomalies = useCallback(async ({ query, append = false } = {}) => {
    const q = query || anomalyQueryRef.current;
    const offset = append ? anomalyNextOffsetRef.current : 0;
    const reqId = ++anomalyRequestIdRef.current;
    if (append) setAnomalyLoadingMore(true); else setAnomalyLoading(true);
    try {
      const params = new URLSearchParams({ status: q.status || 'ALL', size: '50', offset: String(offset) });
      if (q.assigned) params.set('assigned', q.assigned);
      const res = await fetch(`${API_BASE}/anomalies?${params.toString()}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await safeParseJson(res, isVi ? 'Không thể tải dữ liệu sự kiện bất thường' : 'Failed to load anomaly events');
      if (reqId !== anomalyRequestIdRef.current) return data;
      const pageItems = Array.isArray(data?.anomalies) ? data.anomalies : [];
      anomalyNextOffsetRef.current = offset + pageItems.length;
      if (append) {
        setAnomalies(prev => {
          const existing = prev?.anomalies || [];
          const seen = new Set(existing.map(a => a.id || a.hash_id));
          return { ...data, anomalies: [...existing, ...pageItems.filter(a => !seen.has(a.id || a.hash_id))] };
        });
      } else {
        setAnomalies(data);
      }
      return data;
    } catch (err) {
      if (reqId !== anomalyRequestIdRef.current) return null;
      addToast(isVi ? 'Không thể tải dữ liệu sự kiện bất thường' : 'Unable to load anomaly events', 'error');
      if (!append) setAnomalies({ total: 0, anomalies: [] });
      return null;
    } finally {
      if (reqId === anomalyRequestIdRef.current) {
        setAnomalyLoading(false);
        setAnomalyLoadingMore(false);
      }
    }
  }, [addToast, isVi]);

  // Đổi bộ lọc thì tải lại trang đầu từ máy chủ
  const anomalyFilterKey = `${anomalyQuery.status}|${anomalyQuery.assigned || ''}`;
  const prevAnomalyFilterKeyRef = useRef(anomalyFilterKey);
  useEffect(() => {
    if (prevAnomalyFilterKeyRef.current === anomalyFilterKey) return;
    prevAnomalyFilterKeyRef.current = anomalyFilterKey;
    if (activeTab === 'anomalies') fetchAnomalies();
  }, [anomalyFilterKey, activeTab, fetchAnomalies]);

  // ── Fetch Analytics (cho sub-tab charts) ─────────────────────────────────
  const fetchAnalytics = useCallback(async (showToast = false) => {
    setAnalyticsLoading(true);
    try {
      const rangeMap = { '1h': 3600000, '6h': 21600000, '24h': 86400000, '7d': 604800000 };
      const ms = rangeMap[analyticsTimeRange] || 3600000;
      const from = new Date(Date.now() - ms).toISOString();
      const to = new Date().toISOString();
      let url = `${API_BASE}/anomalies/analytics?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      if (analyticsServiceFilter) url += `&service=${encodeURIComponent(analyticsServiceFilter)}`;
      if (analyticsLevelFilter) url += `&level=${encodeURIComponent(analyticsLevelFilter)}`;
      const res = await fetch(url, { headers: authHeaders() });
      if (res.ok) {
        const data = await safeParseJson(res, isVi ? 'Không thể tải dữ liệu phân tích' : 'Failed to load analytics data');
        setAnalyticsData(data);
        if (showToast) {
          addToast(isVi ? 'Đã làm mới dữ liệu phân tích sự cố' : 'Analytics refreshed', 'success');
        }
      } else if (showToast) {
        addToast(isVi ? 'Không thể làm mới dữ liệu phân tích' : 'Unable to refresh analytics', 'error');
      }
    } catch (err) {
      console.warn('[Analytics fetch error]:', err.message);
      if (showToast) addToast(isVi ? 'Lỗi kết nối khi tải dữ liệu phân tích' : 'Connection error loading analytics', 'error');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [analyticsTimeRange, analyticsServiceFilter, analyticsLevelFilter, addToast, isVi]);

  useEffect(() => {
    if (activeTab === 'anomalies' && anomalySubTab === 'charts') {
      fetchAnalytics();
    }
  }, [activeTab, anomalySubTab, fetchAnalytics]);

  // ── Fetch Templates (khi chuyển tab) ────────────────────────────────────
  const fetchTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    try {
      const res = await fetch(`${API_BASE}/templates?size=100`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await safeParseJson(res, isVi ? 'Không thể tải mẫu log Drain' : 'Failed to load Drain templates');
      setTemplates(data);
    } catch (err) {
      addToast(isVi ? 'Không thể tải mẫu log Drain' : 'Unable to load Drain templates', 'error');
      setTemplates({ total: 0, templates: [] });
    } finally {
      setTemplatesLoading(false);
    }
  }, [addToast, isVi]);

  // ── Search Tab: Execute Search (Support Infinite Scroll / Load More) ──────
  const [searchPage, setSearchPage] = useState(1);
  const searchPageRef = useRef(1);
  const [hasMoreSearch, setHasMoreSearch] = useState(false);

  // Mỗi lần tìm có mã riêng: phản hồi cũ về sau không được ghi đè kết quả mới
  const searchReqIdRef = useRef(0);
  const searchInFlightRef = useRef(false);

  const handleSearch = useCallback(async (isLoadMore = false, isDebounce = false, overrides = null) => {
    const reqId = ++searchReqIdRef.current;
    searchInFlightRef.current = true;
    setSearchLoading(true);
    // overrides: bộ lọc truyền thẳng (vd. vừa bấm Đặt lại) vì state mới chưa kịp cập nhật trong lần render này
    const f = {
      query: overrides?.query ?? searchQuery,
      level: overrides?.level ?? searchLevel,
      env: overrides?.env ?? searchEnv,
      from: overrides?.from ?? searchFrom,
      to: overrides?.to ?? searchTo
    };
    const nextPage = isLoadMore ? searchPageRef.current + 1 : 1;
    searchPageRef.current = nextPage;
    setSearchPage(nextPage);

    if (!isLoadMore) {
      if (!isDebounce) setSearchResults(null);
    }
    try {
      const params = new URLSearchParams({ size: 10, page: nextPage });
      if (f.query) params.set('q', f.query);
      if (f.level !== 'ALL') params.set('level', f.level);
      if (f.env !== 'ALL') params.set('environment', f.env);
      if (f.from) params.set('from', new Date(f.from).toISOString());
      if (f.to) params.set('to', new Date(f.to).toISOString());

      const res = await fetch(`${API_BASE}/logs/search?${params}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await safeParseJson(res, isVi ? 'Không thể tìm kiếm log' : 'Failed to search logs');
      if (reqId !== searchReqIdRef.current) return;

      if (isLoadMore) {
        setSearchResults(prev => ({
          ...data,
          logs: prev?.logs ? [...prev.logs, ...data.logs] : data.logs
        }));
      } else {
        setSearchResults(data);
      }
      setHasMoreSearch(data.logs.length === 10 && (nextPage * 10) < data.total);
      if (!isLoadMore && !isDebounce) {
        addToast(
          isVi
            ? `Tìm thấy ${formatNumberByLang(data.total, lang)} kết quả`
            : `Found ${formatNumberByLang(data.total, lang)} results`,
          'success'
        );
      }
    } catch (err) {
      if (reqId !== searchReqIdRef.current) return;
      if (!isDebounce) addToast(isVi ? 'Tìm kiếm thất bại — Máy chủ chưa sẵn sàng' : 'Search failed — Backend not ready', 'error');
      if (!isLoadMore) setSearchResults({ total: 0, logs: [] });
    } finally {
      if (reqId === searchReqIdRef.current) {
        setSearchLoading(false);
        searchInFlightRef.current = false;
      }
    }
  }, [searchQuery, searchLevel, searchEnv, searchFrom, searchTo, addToast, isVi, lang]);

  const handleSearchRef = useRef();
  handleSearchRef.current = handleSearch;

  useEffect(() => {
    if (activeTab === 'anomalies' && anomalies === null) fetchAnomalies();
    if (activeTab === 'templates' && templates === null) fetchTemplates();
    // Chỉ tự tải khi chưa có kết quả và không có lượt tìm nào đang chạy (tránh gửi 2 request mỗi lần bấm Tìm)
    if (activeTab === 'search' && searchResults === null && !searchInFlightRef.current) handleSearch(false);
    if (activeTab === 'pipeline') fetchPipelineHealth();
  }, [activeTab, anomalies, templates, searchResults, fetchAnomalies, fetchTemplates, handleSearch, fetchPipelineHealth]);

  useEffect(() => {
    if (activeTab === 'search' && searchResults !== null && defaultSearchRef.current && searchPageRef.current === 1) {
      handleSearchRef.current?.(false, true);
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isAdminSettingsOpen || activeTab === 'cron') {
      fetchConfig();
    }
  }, [isAdminSettingsOpen, activeTab, fetchConfig]);

  // ── Filtered Logs (Table) ────────────────────────────────────────────────
  const filteredLogs = realtimeLogs.filter(log => {
    const msg = (log.message || '').toLowerCase();
    const svc = (log.service || log.service_name || '').toLowerCase();
    const q = tableSearchQuery.toLowerCase();
    const matchSearch = !q || msg.includes(q) || svc.includes(q);
    const matchLevel = levelFilter === 'ALL' || log.level === levelFilter;
    return matchSearch && matchLevel;
  });

  const overviewNavItem = { id: 'overview', icon: Activity, label: isVi ? 'Tổng quan' : 'Overview' };

  const reportChildItems = [
    ...(currentUser?.role === 'admin'
      ? [{ id: 'users', icon: Users, label: isVi ? 'Quản lý tài khoản' : 'User Management' }]
      : []),
    { id: 'anomalies', icon: AlertTriangle, label: t.navAnomalies },
    { id: 'search', icon: Search, label: t.navSearch },
    { id: 'templates', icon: Layers, label: t.navTemplates },
    { id: 'pipeline', icon: Cpu, label: isVi ? 'Sức khỏe Pipeline' : 'Pipeline Health' },
    { id: 'sre-chat', icon: MessageSquare, label: isVi ? 'Kênh trao đổi SRE' : 'SRE Messenger', badge: unreadSreCount },
    ...(currentUser?.role === 'admin'
      ? [{ id: 'cron', icon: CalendarClock, label: isVi ? 'Quản lý Tác vụ định kỳ' : 'Cron Jobs' }]
      : []),
  ];

  const activeTabLabel =
    activeTab === 'overview'
      ? t.headerTitleOverview
      : (reportChildItems.find(item => item.id === activeTab)?.label || t.headerTitleOverview);

  // Chế độ di động chỉ giữ 5 tab cốt lõi giống Mobile App (Templates & Pipeline truy cập từ Card trên Tổng quan)
  const mobileBottomNavItems = [
    { id: 'overview', icon: Activity, label: isVi ? 'Tổng quan' : 'Overview' },
    { id: 'anomalies', icon: AlertTriangle, label: isVi ? 'Sự cố' : 'Alerts' },
    { id: 'search', icon: Search, label: isVi ? 'Tra cứu' : 'Search' },
    { id: 'sre-chat', icon: MessageSquare, label: isVi ? 'Trao đổi' : 'Chat', badge: unreadSreCount },
    { id: 'account', icon: User, label: isVi ? 'Tài khoản' : 'Account' },
  ];

  const handleNavClick = (id) => {
    if (id === 'account') {
      setSidebarOpen(false);
      setIsAdminDropdownOpen(prev => !prev);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveTab(id);
    if (id !== 'overview') {
      setIsReportMenuOpen(true);
    }
    setSidebarOpen(false);
  };

  // ── Auth Gate: Bắt buộc đăng nhập trước khi vào Dashboard ──
  if (!currentUser) {
    return (
      <div className="app-layout" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <ToastContainer toasts={toasts} onRemove={removeToast} lang={lang} />
        <LoginModal
          isOpen={true}
          onClose={() => {}}
          onLoginSuccess={(user) => {
            setCurrentUser(user);
            setActiveTab('overview');
            setIsReportMenuOpen(true);
            setUnreadSreByPeer({});
            addToast(
              isVi
                ? `Đăng nhập thành công! Xin chào ${user.displayName}`
                : `Signed in! Welcome ${user.displayName}`,
              'success'
            );
          }}
          lang={lang}
        />
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="app-layout">
      <ToastContainer toasts={toasts} onRemove={removeToast} lang={lang} />

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      )}

      {/* Navigation Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''} ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <div className="brand">
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setIsSidebarCollapsed(prev => !prev)}
            title={isSidebarCollapsed ? (isVi ? 'Mở rộng thanh menu' : 'Expand menu') : (isVi ? 'Thu gọn thanh menu' : 'Collapse menu')}
            aria-label={isSidebarCollapsed ? (isVi ? 'Mở rộng thanh menu' : 'Expand menu') : (isSidebarCollapsed ? '' : (isVi ? 'Thu gọn thanh menu' : 'Collapse menu'))}
          >
            <Menu size={18} />
          </button>
          {!isSidebarCollapsed && (
            <div style={{ overflow: 'hidden', minWidth: 0 }}>
              <span style={{ fontWeight: 700, fontSize: '0.96rem', letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-primary)' }}>
                {t.brand}
              </span>
            </div>
          )}
          <button
            className="sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label={isVi ? 'Đóng menu' : 'Close menu'}
          >
            <X size={18} />
          </button>
        </div>

        <ul className="nav-menu" role="navigation" aria-label={isVi ? 'Menu chính' : 'Main menu'}>
          {/* 1. Tab Tổng Quan nằm bên ngoài */}
          <li
            key={overviewNavItem.id}
            className={`nav-item ${activeTab === overviewNavItem.id ? 'active' : ''}`}
            onClick={() => handleNavClick(overviewNavItem.id)}
            role="button"
            tabIndex={0}
            onKeyDown={e => e.key === 'Enter' && handleNavClick(overviewNavItem.id)}
            aria-current={activeTab === overviewNavItem.id ? 'page' : undefined}
            data-tooltip={overviewNavItem.label}
            title={isSidebarCollapsed ? overviewNavItem.label : undefined}
          >
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              <overviewNavItem.icon size={18} />
            </div>
            {!isSidebarCollapsed && (
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {overviewNavItem.label}
              </span>
            )}
          </li>

          {/* 2. Nhóm Tab Báo Cáo (Click mở/đóng, mũi tên chỉa xuống khi mở) */}
          <li
            className="nav-item"
            onClick={() => setIsReportMenuOpen(prev => !prev)}
            role="button"
            tabIndex={0}
            onKeyDown={e => e.key === 'Enter' && setIsReportMenuOpen(prev => !prev)}
            aria-expanded={isReportMenuOpen}
            data-tooltip={isVi ? 'Báo cáo' : 'Reports'}
            title={isSidebarCollapsed ? (isVi ? 'Báo cáo' : 'Reports') : undefined}
          >
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              <BarChart3 size={18} />
              {isSidebarCollapsed && !isReportMenuOpen && unreadSreCount > 0 && (
                <span className="sidebar-collapsed-badge">{unreadSreCount > 99 ? '99+' : unreadSreCount}</span>
              )}
            </div>
            {!isSidebarCollapsed && (
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {isVi ? 'Báo cáo' : 'Reports'}
              </span>
            )}
            {!isSidebarCollapsed && !isReportMenuOpen && unreadSreCount > 0 && (
              <span className="nav-badge-unread">{unreadSreCount > 99 ? '99+' : unreadSreCount}</span>
            )}
            {!isSidebarCollapsed && (
              isReportMenuOpen
                ? <ChevronDown size={15} style={{ marginLeft: 'auto', flexShrink: 0 }} />
                : <ChevronRight size={15} style={{ marginLeft: 'auto', flexShrink: 0 }} />
            )}
          </li>

          {/* 3. Các tab con thuộc Báo cáo (Quản lý tài khoản nằm đầu tiên) */}
          {isReportMenuOpen && (
            <div className="nav-sublist">
              {reportChildItems.map(({ id, icon: Icon, label, badge }) => (
                <li
                  key={id}
                  className={`nav-item nav-subitem ${activeTab === id ? 'active' : ''}`}
                  onClick={() => handleNavClick(id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => e.key === 'Enter' && handleNavClick(id)}
                  aria-current={activeTab === id ? 'page' : undefined}
                  data-tooltip={label}
                  title={isSidebarCollapsed ? label : undefined}
                >
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                    <Icon size={17} />
                    {isSidebarCollapsed && badge > 0 && (
                      <span className="sidebar-collapsed-badge">{badge > 99 ? '99+' : badge}</span>
                    )}
                  </div>
                  {!isSidebarCollapsed && (
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {label}
                    </span>
                  )}
                  {!isSidebarCollapsed && badge > 0 && (
                    <span className="nav-badge-unread">{badge > 99 ? '99+' : badge}</span>
                  )}
                </li>
              ))}
            </div>
          )}
        </ul>

        {/* Sidebar Footer — Nút Đăng Xuất Trực Tiếp (Hình 4) */}
        {currentUser && (
          <div className="sidebar-footer">
            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: isSidebarCollapsed ? '0.6rem 0' : '0.65rem 0.85rem',
                justifyContent: isSidebarCollapsed ? 'center' : 'flex-start',
                background: 'transparent',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: 'var(--radius-md)',
                color: '#ef4444',
                cursor: 'pointer',
                fontSize: '0.84rem',
                fontWeight: 600,
                transition: 'background-color 0.18s ease',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              title={isSidebarCollapsed ? (t.btnLogout || 'Đăng Xuất') : undefined}
              data-tooltip={t.btnLogout || 'Đăng Xuất'}
            >
              <LogOut size={16} color="#ef4444" style={{ flexShrink: 0 }} />
              {!isSidebarCollapsed && <span>{t.btnLogout || 'Đăng Xuất'}</span>}
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className={`main-content ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        {/* Header */}
        <header className="header">
          <div className="header-left">
            <button
              className="hamburger-btn"
              onClick={() => setSidebarOpen(prev => !prev)}
              aria-label={isVi ? 'Mở menu' : 'Open menu'}
              aria-expanded={sidebarOpen}
            >
              <Menu size={22} />
            </button>
            <nav className="header-breadcrumb" aria-label={isVi ? 'Đường dẫn điều hướng' : 'Breadcrumb'}>
              <button
                type="button"
                className="crumb-link"
                onClick={() => handleNavClick('overview')}
              >
                <Home size={14} />
                <span>{isVi ? 'Trang chủ' : 'Home'}</span>
              </button>
              <ChevronRight size={14} className="crumb-sep" />
              {activeTab !== 'overview' && (
                <>
                  <span className="crumb-group">{isVi ? 'Báo cáo' : 'Reports'}</span>
                  <ChevronRight size={14} className="crumb-sep" />
                </>
              )}
              <span className="crumb-current">{activeTabLabel}</span>
            </nav>
            <button
              type="button"
              className="tab-help-icon-btn"
              onClick={() => setIsHelpModalOpen(true)}
              title={isVi ? 'Xem hướng dẫn & nghiệp vụ mục này' : 'View documentation for this section'}
              aria-label={isVi ? 'Hướng dẫn mục này' : 'Section guide'}
            >
              <HelpCircle size={15} />
            </button>
          </div>

          <div className="header-actions">
            <div className="live-badge" style={{
              background: isSocketConnected ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
              borderColor: isSocketConnected ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)',
              color: isSocketConnected ? '#10b981' : '#f59e0b'
            }}>
              <span className="pulse-dot" style={{ backgroundColor: isSocketConnected ? '#10b981' : '#f59e0b' }} />
              {isSocketConnected ? (isVi ? 'Trực tuyến' : 'Online') : (isVi ? 'Ngoại tuyến' : 'Offline')}
            </div>

            <div className="controls-group">
              {/* Theme & Lang toggles */}
              <button
                id="btn-theme-toggle"
                className="toggle-btn"
                onClick={() => {
                  const next = theme === 'dark' ? 'light' : 'dark';
                  setTheme(next);
                  try { localStorage.setItem('logpulse_theme', next); } catch {}
                  addToast(
                    next === 'light'
                      ? (isVi ? 'Đã chuyển sang chế độ Sáng' : 'Switched to Light Mode')
                      : (isVi ? 'Đã chuyển sang chế độ Tối' : 'Switched to Dark Mode'),
                    'info'
                  );
                }}
                title={isVi ? 'Chuyển chế độ giao diện' : 'Toggle theme'}
                aria-label={isVi ? 'Chuyển giao diện' : 'Toggle theme'}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                <span className="btn-text">{theme === 'dark' ? t.themeLight : t.themeDark}</span>
              </button>
              {/* Bell Notification Center (thay vị trí nút chuyển ngôn ngữ) */}
              {currentUser && (
                <div className="notif-wrapper" ref={notifDropdownRef}>
                  <button
                    id="btn-notifications"
                    type="button"
                    className="notif-bell-btn"
                    onClick={() => {
                      const next = !isNotifOpen;
                      setIsNotifOpen(next);
                      if (next) fetchNotifications();
                    }}
                    title={isVi ? 'Trung tâm thông báo' : 'Notifications'}
                    aria-label={isVi ? 'Trung tâm thông báo' : 'Notifications'}
                  >
                    <Bell size={16} />
                    {unreadNotifCount > 0 && (
                      <span className="notif-badge">{unreadNotifCount > 99 ? '99+' : unreadNotifCount}</span>
                    )}
                  </button>

                  {isNotifOpen && (
                    <div className="notif-popover" role="dialog" aria-label={isVi ? 'Thông báo' : 'Notifications'}>
                      <div className="notif-popover-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Bell size={15} color="var(--accent-primary)" />
                          <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                            {isVi ? 'Thông Báo Hệ Thống' : 'Notifications'}
                          </span>
                          {unreadNotifCount > 0 && (
                            <span className="anomaly-mine-count">{unreadNotifCount}</span>
                          )}
                        </div>
                        <div className="notif-header-actions">
                          <button
                            type="button"
                            className="notif-mini-btn"
                            disabled={unreadNotifCount === 0}
                            onClick={handleMarkAllNotifsRead}
                            title={isVi ? 'Đánh dấu tất cả đã đọc' : 'Mark all as read'}
                          >
                            <CheckCheck size={13} />
                            <span>{isVi ? 'Đã đọc hết' : 'Read all'}</span>
                          </button>
                          <button
                            type="button"
                            className="notif-mini-btn danger"
                            disabled={notifications.length === 0}
                            onClick={handleClearAllNotifs}
                            title={isVi ? 'Xóa toàn bộ thông báo' : 'Clear all notifications'}
                          >
                            <Trash2 size={13} />
                            <span>{isVi ? 'Xóa hết' : 'Clear'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="notif-list">
                        {notifLoading && notifications.length === 0 ? (
                          <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            {isVi ? 'Đang tải thông báo...' : 'Loading notifications...'}
                          </div>
                        ) : notifications.length === 0 ? (
                          <div style={{ padding: '1.6rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            <BellOff size={24} style={{ margin: '0 auto 0.45rem', opacity: 0.55 }} />
                            <div>{isVi ? 'Chưa có thông báo nào' : 'No notifications yet'}</div>
                          </div>
                        ) : (
                          notifications.map((notif) => {
                            const isChat = notif.type === 'SRE_CHAT';
                            const isAssign = notif.type === 'INCIDENT_ASSIGNED';
                            const isResolved = notif.type === 'INCIDENT_RESOLVED';
                            const iconBg = isChat
                              ? 'rgba(99, 102, 241, 0.14)'
                              : isAssign
                                ? 'rgba(245, 158, 11, 0.16)'
                                : isResolved
                                  ? 'rgba(16, 185, 129, 0.15)'
                                  : 'rgba(14, 165, 233, 0.15)';
                            const iconColor = isChat
                              ? '#818cf8'
                              : isAssign
                                ? '#f59e0b'
                                : isResolved
                                  ? '#10b981'
                                  : '#38bdf8';

                            return (
                              <div
                                key={notif.id}
                                className={`notif-item ${!notif.read ? 'unread' : ''}`}
                                onClick={() => handleOpenNotification(notif)}
                              >
                                <div className="notif-icon-badge" style={{ background: iconBg, color: iconColor }}>
                                  {isChat ? <MessageSquare size={15} /> : isAssign ? <UserCheck size={15} /> : isResolved ? <CheckCircle2 size={15} /> : <FileText size={15} />}
                                </div>
                                <div className="notif-item-body">
                                  <div className="notif-item-title">
                                    {!notif.read && (
                                      <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#0ea5e9', marginRight: 6 }} />
                                    )}
                                    {notif.title}
                                  </div>
                                  <div className="notif-item-desc">{notif.body}</div>
                                  <div className="notif-item-meta">
                                    <span>{notif.createdAt ? formatDateTimeByLang(notif.createdAt, lang) : ''}</span>
                                    <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                                      {isVi ? 'Bấm để mở →' : 'Open →'}
                                    </span>
                                  </div>
                                </div>
                                <div className="notif-item-actions" onClick={e => e.stopPropagation()}>
                                  {!notif.read && (
                                    <button
                                      type="button"
                                      className="notif-row-btn"
                                      onClick={() => handleMarkNotifRead(notif.id)}
                                      title={isVi ? 'Đánh dấu đã đọc' : 'Mark as read'}
                                    >
                                      <Check size={13} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="notif-row-btn danger"
                                    onClick={() => handleDeleteNotif(notif.id)}
                                    title={isVi ? 'Xóa thông báo' : 'Delete notification'}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* User Profile & Admin Dropdown */}
              {currentUser && (
                <div style={{ position: 'relative' }} ref={adminDropdownRef}>
                  <button
                    className="toggle-btn header-admin-btn"
                    onClick={() => setIsAdminDropdownOpen(prev => !prev)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0 0.72rem',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      fontSize: '0.82rem',
                      fontWeight: 600
                    }}
                    title={isVi ? `Đang đăng nhập: ${currentUser.displayName} (${mapRoleLabel(currentUser.role, lang)})` : `Signed in: ${currentUser.displayName} (${mapRoleLabel(currentUser.role, lang)})`}
                  >
                    {currentUser.avatarUrl ? (
                      <img
                        src={currentUser.avatarUrl}
                        alt={currentUser.displayName || currentUser.username}
                        style={{ width: 20, height: 20, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                      />
                    ) : (
                      <Shield size={14} color={currentUser.role === 'admin' ? 'var(--accent-primary)' : '#38bdf8'} />
                    )}
                    <span>{mapRoleLabel(currentUser.role, lang)}</span>
                    <ChevronRight size={12} style={{ transform: isAdminDropdownOpen ? 'rotate(90deg)' : 'rotate(0)', transition: 'transform 0.2s', color: 'var(--text-muted)' }} />
                  </button>

                  {isAdminDropdownOpen && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      minWidth: '230px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '16px',
                      boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)',
                      padding: '0.5rem',
                      zIndex: 1000,
                      backdropFilter: 'blur(12px)',
                      animation: 'modalFadeIn 0.15s ease'
                    }}>
                      {/* User Info Header */}
                      <div style={{ padding: '0.6rem 0.8rem', borderBottom: '1px solid var(--border-color-subtle)', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        {currentUser.avatarUrl ? (
                          <img
                            src={currentUser.avatarUrl}
                            alt={currentUser.displayName || currentUser.username}
                            style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-color)', flexShrink: 0 }}
                          />
                        ) : (
                          <span className="user-avatar-circle" style={{ width: 34, height: 34, fontSize: '0.78rem', backgroundColor: 'var(--accent-primary)' }}>
                            {(currentUser.displayName || currentUser.username || 'U').slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentUser.displayName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            @{currentUser.username} · <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{mapRoleLabel(currentUser.role, lang)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Chuyển Ngôn Ngữ VN / ENG */}
                      <button
                        id="btn-lang-toggle"
                        data-lang={lang}
                        type="button"
                        onClick={() => {
                          const next = lang === 'vi' ? 'en' : 'vi';
                          setLang(next);
                          try { localStorage.setItem('logpulse_lang', next); } catch {}
                          addToast(next === 'vi' ? 'Đã chuyển ngôn ngữ: Tiếng Việt' : 'Language switched: English', 'info');
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.55rem 0.8rem',
                          background: 'none',
                          border: 'none',
                          borderRadius: '10px',
                          color: 'var(--text-primary)',
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.6rem',
                          transition: 'background 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-input)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <Globe size={15} color="#0ea5e9" />
                          {isVi ? 'Ngôn Ngữ Giao Diện' : 'Interface Language'}
                        </span>
                        <span style={{
                          padding: '0.12rem 0.45rem',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: 'rgba(14, 165, 233, 0.15)',
                          color: '#38bdf8',
                          border: '1px solid rgba(14, 165, 233, 0.35)'
                        }}>
                          {lang === 'vi' ? 'VN → ENG' : 'ENG → VN'}
                        </span>
                      </button>

                      {/* Đổi mật khẩu */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdminDropdownOpen(false);
                          setIsPasswordChangeOpen(true);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.55rem 0.8rem',
                          background: 'none',
                          border: 'none',
                          borderRadius: '10px',
                          color: 'var(--text-primary)',
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.6rem',
                          transition: 'background 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-input)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      >
                        <KeyRound size={15} color="var(--accent-primary)" />
                        {isVi ? 'Đổi Mật Khẩu' : 'Change Password'}
                      </button>

                      {/* Sức Khỏe Pipeline */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdminDropdownOpen(false);
                          setIsHealthModalOpen(true);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.55rem 0.8rem',
                          background: 'none',
                          border: 'none',
                          borderRadius: '10px',
                          color: 'var(--text-primary)',
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.6rem',
                          transition: 'background 0.15s'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-input)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      >
                        <Activity size={15} color="#06b6d4" />
                        {t.btnPipelineHealth || 'Sức Khỏe Pipeline'}
                      </button>

                      {/* Cấu hình & Báo cáo (Cho Admin) */}
                      {currentUser.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsAdminDropdownOpen(false);
                            setIsAdminSettingsOpen(true);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.55rem 0.8rem',
                            background: 'none',
                            border: 'none',
                            borderRadius: '10px',
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            transition: 'background 0.15s'
                          }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-input)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'none'}
                        >
                          <Settings size={15} color="var(--accent-primary)" />
                          {isVi ? 'Cấu Hình & Báo Cáo' : 'Settings & Reports'}
                        </button>
                      )}

                      {/* Đăng xuất */}
                      <div style={{ borderTop: '1px solid var(--border-color-subtle)', marginTop: '0.35rem', paddingTop: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAdminDropdownOpen(false);
                            handleLogout();
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.55rem 0.8rem',
                            background: 'none',
                            border: 'none',
                            borderRadius: '10px',
                            color: '#f87171',
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            transition: 'background 0.15s'
                          }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'none'}
                        >
                          <LogOut size={15} />
                          {t.btnLogout || (isVi ? 'Đăng Xuất' : 'Sign Out')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Maintenance Mode Banner */}
        {maintenanceState?.enabled && (
          <div style={{
            background: 'linear-gradient(90deg, rgba(245,158,11,0.18), rgba(245,158,11,0.08))',
            borderBottom: '1px solid rgba(245,158,11,0.4)',
            padding: '0.65rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: '#fbbf24',
            fontSize: '0.84rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
              <BellOff size={16} />
              <span>{t.maintenanceBanner}</span>
              {maintenanceState.until && (
                <span style={{ fontSize: '0.78rem', color: '#fef08a' }}>
                  ({isVi ? 'Đến' : 'Until'}: {formatDateTimeByLang(maintenanceState.until, lang)})
                </span>
              )}
            </div>
            {currentUser?.role === 'admin' && (
              <button
                className="toggle-btn"
                style={{ padding: '0.2rem 0.65rem', fontSize: '0.75rem', borderColor: '#f59e0b', color: '#fbbf24' }}
                onClick={() => handleToggleMaintenance(false)}
              >
                {isVi ? 'Tắt tạm ngừng ngay' : 'Disable maintenance'}
              </button>
            )}
          </div>
        )}

        {kpiStats?.data_source === 'fallback' && (
          <div
            role="status"
            style={{
              background: 'rgba(245,158,11,0.1)',
              borderBottom: '1px solid rgba(245,158,11,0.4)',
              padding: '0.65rem 1.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: 'var(--text-primary)',
              fontSize: '0.84rem'
            }}
          >
            <AlertTriangle size={16} color="#f59e0b" />
            <span>{isVi ? 'OpenSearch đang ngắt, đang xem dữ liệu mẫu' : 'OpenSearch is offline, showing sample data'}</span>
          </div>
        )}

        {/* Dashboard Content */}
        <div className={`dashboard-container ${activeTab === 'sre-chat' ? 'is-chat-mode' : ''}`}>

          {/* ── TAB 1: OVERVIEW ────────────────────────────────────────────── */}
          {activeTab === 'overview' && (
            <>
              {/* KPI Cards */}
              {kpiLoading ? <KpiSkeleton /> : (
                <div className="kpi-grid">
                  <div
                    className="card kpi-card kpi-card-clickable"
                    onClick={() => setActiveTab('search')}
                    title={isVi ? 'Bấm để chuyển tới mục Tìm kiếm & Lọc log' : 'Go to Log Search'}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="kpi-header">
                      <span>{t.kpiTotalLogs}</span>
                      <Database size={18} color="var(--accent-primary)" />
                    </div>
                    <div className="kpi-value">
                      {kpiStats ? formatNumberByLang(kpiStats.total_logs_24h, lang) : '—'}
                    </div>
                    <div className="kpi-trend positive">
                      <TrendingUp size={14} /> {t.kpiLogsTrend}
                    </div>
                  </div>

                  <div
                    className="card kpi-card kpi-card-clickable"
                    onClick={() => setActiveTab('anomalies')}
                    title={isVi ? 'Bấm để chuyển tới mục Phát hiện Bất thường' : 'Go to Anomaly Detection'}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="kpi-header">
                      <span>{t.kpiAnomalies}</span>
                      <AlertTriangle size={18} color="var(--severity-error)" />
                    </div>
                    <div className="kpi-value" style={{ color: 'var(--severity-error)' }}>
                      {kpiStats ? formatNumberByLang(kpiStats.anomaly_count_1h, lang) : '—'}
                    </div>
                    <div className="kpi-trend negative">
                      <Clock size={14} />
                      {kpiStats ? `${formatNumberByLang(kpiStats.fatal_count_1h, lang)} ${t.kpiFatalAlerts}` : t.kpiFatalAlerts}
                    </div>
                  </div>

                  <div
                    className="card kpi-card kpi-card-clickable"
                    onClick={() => setActiveTab('templates')}
                    title={isVi ? 'Bấm để chuyển tới mục Khai phá Mẫu log Drain' : 'Go to Drain Templates'}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="kpi-header">
                      <span>{t.kpiTemplates}</span>
                      <Layers size={18} color="var(--accent-secondary)" />
                    </div>
                    <div className="kpi-value">
                      {kpiStats ? formatNumberByLang(kpiStats.template_count, lang) : '—'}
                    </div>
                    <div className="kpi-trend positive">
                      <CheckCircle size={14} /> {t.kpiDrainActive}
                    </div>
                  </div>

                  <div
                    className="card kpi-card kpi-card-clickable"
                    onClick={() => {
                      const el = document.getElementById('realtime-logs-card');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    title={isVi ? 'Bấm để cuộn xuống bảng Luồng Log Thời Gian Thực' : 'Scroll to Realtime Log Streams'}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="kpi-header">
                      <span>{t.kpiLogsPerMin}</span>
                      <Activity size={18} color="#10b981" />
                    </div>
                    <div className="kpi-value" style={{ color: '#10b981' }}>
                      {realtimeLogs.length > 0 ? formatNumberByLang(realtimeLogs.length, lang) : '—'}
                    </div>
                    <div className="kpi-trend positive">
                      <Zap size={14} /> {t.kpiRealtimeStream}
                    </div>
                  </div>
                </div>
              )}

              {/* Pipeline Health Quick Summary (Click card để mở Tab Pipeline Health) */}
              {kpiStats && (
                <div
                  className="card kpi-card-clickable"
                  style={{ padding: '1rem 1.25rem' }}
                  onClick={() => setActiveTab('pipeline')}
                  role="button"
                  tabIndex={0}
                  title={isVi ? 'Bấm để chuyển tới mục Sức Khỏe Pipeline' : 'Open Pipeline Health tab'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.95rem' }}>
                      <Activity size={18} color="#10b981" />
                      {t.btnPipelineHealth}
                    </span>
                    <button
                      type="button"
                      className="toggle-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsHealthModalOpen(true);
                      }}
                      style={{ fontSize: '0.76rem', padding: '0.2rem 0.6rem' }}
                    >
                      {isVi ? 'Chi tiết' : 'Details'}
                    </button>
                  </div>
                  <div className="pipeline-health-summary-grid">
                    {[
                      { label: 'Collector', ...getServiceHealth(pipelineHealth?.collector, isVi ? 'Cổng 4000' : 'Port 4000', isVi) },
                      { label: 'Parser Worker', ...getServiceHealth(pipelineHealth?.parser, isVi ? 'Hàng đợi BullMQ' : 'BullMQ Queue', isVi) },
                      { label: 'OpenSearch', status: kpiStats.total_logs_24h > 0 && kpiStats.data_source !== 'fallback' ? 'OK' : 'WARN', color: kpiStats.total_logs_24h > 0 && kpiStats.data_source !== 'fallback' ? '#10b981' : '#f59e0b', desc: `${formatNumberByLang(kpiStats.total_logs_24h, lang)} ${isVi ? 'log' : 'logs'}` },
                    ].map(({ label, status, color, desc }) => (
                      <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.65rem 0.85rem', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{label}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Charts */}
              <div className="charts-grid">
                <div className="card">
                  <div className="chart-card-title">
                    <BarChart2 size={18} color="var(--accent-primary)" /> {t.chartIngestionTitle}
                  </div>
                  {statsLoading ? (
                    <Skeleton height="260px" />
                  ) : timeSeriesData && timeSeriesData.length > 0 ? (
                    <div style={{ width: '100%', height: 260 }}>
                      <ResponsiveContainer>
                        <AreaChart data={timeSeriesData}>
                          <defs>
                            <linearGradient id="colorLogs" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                              <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(150,150,150,0.15)" />
                          <XAxis dataKey="time" stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                          <YAxis stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                          <Tooltip contentStyle={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)' }} itemStyle={{ color: 'var(--text-primary)' }} labelStyle={{ color: 'var(--text-primary)' }} />
                          <Area type="monotone" dataKey="logs" stroke="#6366f1" fillOpacity={1} fill="url(#colorLogs)" name={t.chartLogsIngested} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="empty-state" style={{ padding: '2rem 1rem' }}>
                      <Activity size={32} color="var(--text-muted)" style={{ opacity: 0.7 }} />
                      <p style={{ margin: '0.4rem 0 0.2rem', fontSize: '0.92rem' }}>
                        {isVi ? 'Chưa có log trong 1 giờ qua' : 'No logs in the last 1h'}
                      </p>
                      <span style={{ fontSize: '0.78rem' }}>
                        {isVi ? 'Hệ thống đang tự động tiếp nhận luồng dữ liệu log...' : 'System is listening for incoming log streams...'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="card">
                  <div className="chart-card-title">
                    <Filter size={18} color="var(--accent-secondary)" /> {t.chartSeverityTitle}
                  </div>
                  {statsLoading ? (
                    <Skeleton height="260px" />
                  ) : levelDistribution.length > 0 ? (
                    <div style={{ width: '100%', height: 260 }}>
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={levelDistribution}
                            innerRadius={60}
                            outerRadius={90}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {levelDistribution.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)' }} 
                            itemStyle={{ color: 'var(--text-primary)' }} 
                            labelStyle={{ color: 'var(--text-primary)' }} 
                            formatter={(value, name) => [value, LEVEL_MAP[lang]?.[name] || name]}
                          />
                          <Legend formatter={value => LEVEL_MAP[lang]?.[value] || value} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="empty-state" style={{ padding: '2rem 1rem' }}>
                      <Filter size={32} color="var(--text-muted)" style={{ opacity: 0.7 }} />
                      <p style={{ margin: '0.4rem 0 0.2rem', fontSize: '0.92rem' }}>
                        {isVi ? 'Chưa có phân bố mức độ log' : 'No severity distribution data'}
                      </p>
                      <span style={{ fontSize: '0.78rem' }}>
                        {isVi ? 'Đang lắng nghe phân loại mức độ từ pipeline...' : 'Waiting for severity classification from pipeline...'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Realtime Log Table */}
              <div className="card" id="realtime-logs-card">
                <div className="chart-card-title" style={{ justifyContent: 'space-between' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Activity size={18} color="var(--accent-primary)" /> {t.tableTitle}
                    {realtimeLogs.length > 0 && (
                      <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                        {realtimeLogs.length}
                      </span>
                    )}
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      id="btn-pause-realtime"
                      className={`users-action-pill ${isStreamPaused ? 'btn-tone-success' : 'btn-tone-filter'}`}
                      onClick={() => {
                        const nextPaused = !isStreamPausedRef.current;
                        isStreamPausedRef.current = nextPaused;
                        setIsStreamPaused(nextPaused);
                        if (!nextPaused && pausedLogsBufferRef.current.length > 0) {
                          const buffered = pausedLogsBufferRef.current;
                          pausedLogsBufferRef.current = [];
                          setPausedLogsCount(0);
                          setRealtimeLogs(prev => [...buffered, ...prev].slice(0, 200));
                        }
                        addToast(
                          nextPaused
                            ? (isVi ? 'Đã tạm dừng cuộn log thời gian thực' : 'Realtime log stream paused')
                            : (isVi ? 'Đã tiếp tục nhận log thời gian thực' : 'Realtime log stream resumed'),
                          'info'
                        );
                      }}
                      title={isStreamPaused ? (isVi ? 'Tiếp tục nhận log thời gian thực' : 'Resume live stream') : (isVi ? 'Tạm dừng bảng log để thao tác dễ hơn' : 'Pause stream')}
                    >
                      {isStreamPaused ? <Play size={14} /> : <Pause size={14} />}
                      <span>
                        {isStreamPaused
                          ? `${isVi ? 'Tiếp tục' : 'Resume'}${pausedLogsCount > 0 ? ` (+${pausedLogsCount})` : ''}`
                          : (isVi ? 'Tạm dừng' : 'Pause')}
                      </span>
                    </button>
                    <button
                      className="users-action-pill btn-tone-cyan"
                      onClick={() => handleRefreshData('stats')}
                      title={isVi ? 'Làm mới dữ liệu' : 'Refresh data'}
                      aria-label={isVi ? 'Làm mới' : 'Refresh'}
                    >
                      <RefreshCw size={14} />
                      <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                <div className="toolbar">
                  <div className="search-input-wrapper">
                    <Search className="search-icon" size={16} />
                    <input
                      id="table-search"
                      type="text"
                      className="search-input"
                      placeholder={t.searchPlaceholder}
                      value={tableSearchQuery}
                      onChange={e => setTableSearchQuery(e.target.value)}
                      aria-label={isVi ? 'Tìm kiếm log' : 'Search logs'}
                    />
                    {tableSearchQuery && (
                      <button
                        className="search-clear"
                        onClick={() => setTableSearchQuery('')}
                        aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <CustomSelect
                    id="level-filter"
                    lang={lang}
                    value={levelFilter}
                    onChange={e => setLevelFilter(e.target.value)}
                    aria-label={isVi ? 'Lọc theo mức độ' : 'Filter by severity'}
                    style={{ minWidth: '140px' }}
                    options={[
                      { value: 'ALL', label: t.filterAllLevels },
                      { value: 'INFO', label: LEVEL_MAP[lang]?.INFO || 'INFO' },
                      { value: 'WARN', label: LEVEL_MAP[lang]?.WARN || 'WARN' },
                      { value: 'ERROR', label: LEVEL_MAP[lang]?.ERROR || 'ERROR' },
                      { value: 'FATAL', label: LEVEL_MAP[lang]?.FATAL || 'FATAL' }
                    ]}
                  />
                </div>

                <div
                  className="table-container"
                  style={{ maxHeight: '460px', overflowY: 'auto' }}
                  onScroll={(e) => {
                    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                    if (scrollTop + clientHeight >= scrollHeight - 35) {
                      setVisibleRealtimeCount(prev => Math.min(prev + 10, filteredLogs.length));
                    }
                  }}
                >
                  {filteredLogs.length === 0 ? (
                    <div className="empty-state">
                      <Activity size={32} color="var(--text-muted)" />
                      <p>{isSocketConnected ? (isVi ? 'Đang chờ log mới...' : 'Waiting for new logs...') : (isVi ? 'Máy chủ chưa kết nối' : 'Backend disconnected')}</p>
                      <span>{isVi ? 'Khởi động dịch vụ Backend trong thư mục BE/ để bắt đầu nhận log' : 'Start the Backend server in BE/ to receive logs'}</span>
                    </div>
                  ) : (
                    <>
                      <table className="log-table" aria-label={isVi ? 'Bảng log thời gian thực' : 'Realtime log table'}>
                        <thead>
                          <tr>
                            <th>{t.colTime}</th>
                            <th>{t.colService}</th>
                            <th>{t.colLevel}</th>
                            <th>{t.colMessage}</th>
                            <th>{t.colScore}</th>
                            <th>{t.colRule}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredLogs.slice(0, visibleRealtimeCount).map((log, idx) => {
                          const score = log.anomaly_score ?? log.anomalyScore ?? 0;
                          const rule = log.rule_triggered ?? log.ruleTriggered ?? null;
                          const msg = log.message || log.content || '—';
                          const svc = log.service || log.service_name || '—';
                          const ts = log.timestamp || '—';
                          const level = log.level || 'INFO';
                          return (
                            <tr key={`rt-${log.id || log.hash_id || 'log'}-${idx}`} className="clickable-row" onClick={() => setSelectedLog(log)}>
                              <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                {formatDateTimeByLang(ts, lang)}
                              </td>
                              <td>
                                <span style={{ fontWeight: 600, color: 'var(--accent-secondary)' }}>{svc}</span>
                              </td>
                              <td>
                                <span className={`badge badge-${level.toLowerCase()}`}>
                                  {LEVEL_MAP[lang]?.[level.toUpperCase()] || level}
                                </span>
                              </td>
                              <td className="log-message">{msg}</td>
                              <td>
                                <span style={{
                                  fontWeight: 700,
                                  color: score > 0.7 ? 'var(--severity-error)' : score > 0.3 ? 'var(--severity-warn)' : 'var(--text-secondary)'
                                }}>
                                  {(score * 100).toFixed(0)}%
                                </span>
                              </td>
                              <td>
                                {rule ? (
                                  <span style={{ fontSize: '0.78rem', color: '#f59e0b', background: 'rgba(245,158,11,0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                                    {rule}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {visibleRealtimeCount < filteredLogs.length && (
                      <div style={{ textAlign: 'center', padding: '0.6rem', color: 'var(--text-muted)', fontSize: '0.78rem', borderTop: '1px solid var(--border-color-subtle)' }}>
                        {isVi
                          ? `Đang hiển thị ${Math.min(visibleRealtimeCount, filteredLogs.length)} / ${filteredLogs.length} log (Cuộn xuống để tải thêm)`
                          : `Showing ${Math.min(visibleRealtimeCount, filteredLogs.length)} / ${filteredLogs.length} logs (Scroll down to load more)`}
                      </div>
                    )}
                  </>
                )}
                </div>
              </div>
            </>
          )}

          {/* ── TAB 2: ANOMALIES ───────────────────────────────────────────── */}
          {activeTab === 'anomalies' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

              {/* Sub-Tab Navigation Pills */}
              <div className="anomaly-sub-tabs">
                <button
                  className={`anomaly-sub-tab ${anomalySubTab === 'list' ? 'active' : ''}`}
                  onClick={() => {
                    setAnomalySubTab('list');
                    addToast(isVi ? 'Đang xem Danh sách sự cố bất thường' : 'Viewing Anomaly Incident List', 'info');
                  }}
                >
                  <ListFilter size={14} /> {isVi ? 'Danh Sách Sự Cố' : 'Incident List'}
                </button>
                <button
                  className={`anomaly-sub-tab ${anomalySubTab === 'charts' ? 'active' : ''}`}
                  onClick={() => {
                    setAnomalySubTab('charts');
                    addToast(isVi ? 'Đang xem Biểu đồ phân tích sự cố' : 'Viewing Anomaly Analytics Charts', 'info');
                  }}
                >
                  <BarChart2 size={14} /> {isVi ? 'Biểu Đồ Phân Tích' : 'Analytics Charts'}
                </button>
              </div>

              {/* ── Sub-Tab Content: LIST (giữ nguyên nội dung cũ) ── */}
              {anomalySubTab === 'list' && (
              <div className="card">
                <div className="chart-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertTriangle size={18} color="var(--severity-error)" />
                    {isVi ? 'Danh Sách Sự Kiện Bất Thường (1h gần nhất)' : 'Anomaly Events (Last 1h)'}
                    {anomalies && (
                      <span className="badge badge-error" style={{ fontSize: '0.7rem' }}>{formatNumberByLang(anomalies.total, lang)}</span>
                    )}
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      id="btn-pause-anomalies"
                      className={`users-action-pill ${isAnomalyStreamPaused ? 'btn-tone-success' : 'btn-tone-filter'}`}
                      onClick={() => {
                        const nextPaused = !isAnomalyStreamPausedRef.current;
                        isAnomalyStreamPausedRef.current = nextPaused;
                        setIsAnomalyStreamPaused(nextPaused);
                        if (!nextPaused && pausedAnomaliesBufferRef.current.length > 0) {
                          const buffered = pausedAnomaliesBufferRef.current;
                          pausedAnomaliesBufferRef.current = [];
                          setPausedAnomaliesCount(0);
                          setAnomalies(prev => {
                            if (!prev) return { total: buffered.length, anomalies: buffered };
                            const isTracked = a => Boolean(a.assigned_to || (a.incident_status && a.incident_status !== 'NEW') || (a.incident_notes && a.incident_notes.length > 0));
                            const tracked = prev.anomalies.filter(isTracked);
                            const untrackedPool = [...buffered, ...prev.anomalies.filter(a => !isTracked(a))];
                            const dedupUntracked = [];
                            for (const item of untrackedPool) {
                              const dup = [...tracked, ...dedupUntracked].some(m => (m.id && m.id === item.id) || (m.timestamp === item.timestamp && m.message === item.message));
                              if (!dup) dedupUntracked.push(item);
                              if (dedupUntracked.length >= 100) break;
                            }
                            return {
                              ...prev,
                              total: (prev.total || 0) + buffered.length,
                              anomalies: [...tracked, ...dedupUntracked]
                            };
                          });
                        }
                        addToast(
                          nextPaused
                            ? (isVi ? 'Đã tạm dừng danh sách sự cố thời gian thực' : 'Incident stream paused')
                            : (isVi ? 'Đã tiếp tục cập nhật sự cố thời gian thực' : 'Incident stream resumed'),
                          'info'
                        );
                      }}
                      title={isAnomalyStreamPaused ? (isVi ? 'Tiếp tục cập nhật danh sách sự cố' : 'Resume incident stream') : (isVi ? 'Tạm dừng bảng sự cố để thao tác tiếp nhận/ghi chú' : 'Pause incident stream')}
                    >
                      {isAnomalyStreamPaused ? <Play size={14} /> : <Pause size={14} />}
                      <span>
                        {isAnomalyStreamPaused
                          ? `${isVi ? 'Tiếp tục' : 'Resume'}${pausedAnomaliesCount > 0 ? ` (+${pausedAnomaliesCount})` : ''}`
                          : (isVi ? 'Tạm dừng' : 'Pause')}
                      </span>
                    </button>
                    <button className="users-action-pill btn-tone-teal" onClick={() => handleExportExcel('anomalies')}>
                      <FileSpreadsheet size={14} /> {isVi ? 'Xuất Excel (.xlsx)' : 'Export Excel'}
                    </button>
                    <button
                      className="users-action-pill btn-tone-cyan"
                      onClick={() => handleRefreshData('anomalies')}
                      disabled={anomalyLoading}
                      aria-label={isVi ? 'Làm mới sự kiện bất thường' : 'Refresh anomaly events'}
                      title={isVi ? 'Tải lại danh sách sự kiện bất thường' : 'Refresh anomaly events'}
                    >
                      <RefreshCw size={14} className={anomalyLoading ? 'spin' : ''} />
                      <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {/* Status Filter Buttons */}
                <div className="anomaly-filter-bar">
                  {[
                    { id: 'ALL', label: t.filterStatusAll, icon: ListFilter, color: 'var(--text-secondary)' },
                    { id: 'NEW', label: t.incidentStatusNew, icon: AlertCircle, color: '#ef4444' },
                    { id: 'ACKNOWLEDGED', label: t.incidentStatusAck, icon: Clock, color: '#f59e0b' },
                    { id: 'RESOLVED', label: t.incidentStatusResolved, icon: CheckCircle2, color: '#10b981' }
                  ].map(btn => {
                    const Icon = btn.icon;
                    const isActive = anomalyStatusFilter === btn.id && !assignedToMeOnly && !assignedListOnly;
                    // Số thật từ máy chủ (status_counts); máy chủ bản cũ thì đếm trên danh sách đang tải
                    const serverCounts = anomalies?.status_counts;
                    const loadedList = anomalies?.anomalies || [];
                    const statusCount = serverCounts && typeof serverCounts[btn.id] === 'number'
                      ? serverCounts[btn.id]
                      : (btn.id === 'ALL' ? loadedList.length : loadedList.filter(a => (a.incident_status || 'NEW') === btn.id).length);
                    const isDark = theme === 'dark';
                    const solidStyles = {
                      ALL: isDark
                        ? { bg: 'rgba(99, 102, 241, 0.12)', activeBg: 'rgba(99, 102, 241, 0.25)', border: 'rgba(99, 102, 241, 0.35)', activeBorder: '#818cf8', text: '#a5b4fc' }
                        : { bg: 'rgba(79, 70, 229, 0.08)', activeBg: 'rgba(79, 70, 229, 0.16)', border: 'rgba(79, 70, 229, 0.28)', activeBorder: '#4f46e5', text: '#4338ca' },
                      NEW: isDark
                        ? { bg: 'rgba(239, 68, 68, 0.12)', activeBg: 'rgba(239, 68, 68, 0.25)', border: 'rgba(239, 68, 68, 0.35)', activeBorder: '#f87171', text: '#fca5a5' }
                        : { bg: 'rgba(239, 68, 68, 0.08)', activeBg: 'rgba(239, 68, 68, 0.16)', border: 'rgba(239, 68, 68, 0.3)', activeBorder: '#dc2626', text: '#dc2626' },
                      ACKNOWLEDGED: isDark
                        ? { bg: 'rgba(245, 158, 11, 0.12)', activeBg: 'rgba(245, 158, 11, 0.25)', border: 'rgba(245, 158, 11, 0.35)', activeBorder: '#fbbf24', text: '#fde68a' }
                        : { bg: 'rgba(245, 158, 11, 0.09)', activeBg: 'rgba(245, 158, 11, 0.18)', border: 'rgba(245, 158, 11, 0.32)', activeBorder: '#d97706', text: '#b45309' },
                      RESOLVED: isDark
                        ? { bg: 'rgba(16, 185, 129, 0.12)', activeBg: 'rgba(16, 185, 129, 0.25)', border: 'rgba(16, 185, 129, 0.35)', activeBorder: '#34d399', text: '#6ee7b7' }
                        : { bg: 'rgba(16, 185, 129, 0.08)', activeBg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.3)', activeBorder: '#059669', text: '#047857' }
                    }[btn.id] || { bg: 'rgba(99, 102, 241, 0.12)', activeBg: 'rgba(99, 102, 241, 0.22)', border: 'rgba(99, 102, 241, 0.3)', activeBorder: '#818cf8', text: '#a5b4fc' };

                    return (
                      <button
                        key={btn.id}
                        className="toggle-btn"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.3rem 0.8rem',
                          fontSize: '0.78rem',
                          fontWeight: isActive ? 700 : 600,
                          borderRadius: '999px',
                          borderColor: isActive ? solidStyles.activeBorder : solidStyles.border,
                          background: isActive ? solidStyles.activeBg : solidStyles.bg,
                          color: solidStyles.text,
                          boxShadow: isActive ? `0 0 0 1px ${solidStyles.activeBorder}` : 'none',
                          transition: 'background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease'
                        }}
                        onClick={() => {
                          setAnomalyStatusFilter(btn.id);
                          setAssignedToMeOnly(false);
                          setAssignedListOnly(false);
                          setVisibleAnomalyCount(10);
                          addToast(
                            isVi ? `Đang lọc sự cố: ${btn.label}` : `Filtered incidents: ${btn.label}`,
                            'info'
                          );
                        }}
                      >
                        <Icon size={13} style={{ color: 'currentColor', flexShrink: 0 }} />
                        <span>{btn.label}</span>
                        <span
                          className={`anomaly-status-count ${statusCount === 0 ? 'is-zero' : ''} ${isActive ? 'is-active' : ''}`}
                          style={{ '--status-count-color': solidStyles.activeBorder }}
                          aria-label={isVi ? `${statusCount} sự cố` : `${statusCount} incidents`}
                        >
                          {formatNumberByLang(statusCount, lang)}
                        </span>
                      </button>
                    );
                  })}
                  {currentUser?.role === 'admin' && (
                    (() => {
                      const totalAssigned = typeof anomalies?.status_counts?.assigned === 'number'
                        ? anomalies.status_counts.assigned
                        : (anomalies?.anomalies || []).filter(a => Boolean(a.assigned_to)).length;
                      return (
                        <button
                          type="button"
                          className={`anomaly-mine-pill ${assignedListOnly ? 'active' : ''}`}
                          onClick={() => {
                            const next = !assignedListOnly;
                            setAssignedListOnly(next);
                            if (next) {
                              setAnomalyStatusFilter('ALL');
                              setAssignedUserFilter('ALL');
                            }
                            setVisibleAnomalyCount(10);
                          }}
                          title={isVi ? 'Xem danh sách các log đã phân công và người phụ trách hiện tại' : 'View assigned logs and current owners'}
                        >
                          <Users size={13} />
                          <span>{isVi ? 'Danh sách log đã gán' : 'Assigned logs'}</span>
                          {totalAssigned > 0 && (
                            <span className="anomaly-mine-count">{totalAssigned}</span>
                          )}
                        </button>
                      );
                    })()
                  )}
                  {currentUser?.role === 'viewer' && currentUser?.username && (
                    (() => {
                      const myAssignedCount = typeof anomalies?.status_counts?.assigned_to_me === 'number'
                        ? anomalies.status_counts.assigned_to_me
                        : (anomalies?.anomalies || []).filter(
                          a => a.assigned_to && a.assigned_to.toLowerCase() === currentUser.username.toLowerCase() && (a.incident_status || 'NEW') !== 'RESOLVED'
                        ).length;
                      return (
                        <button
                          type="button"
                          className={`anomaly-mine-pill ${assignedToMeOnly ? 'active' : ''}`}
                          onClick={() => {
                            const next = !assignedToMeOnly;
                            setAssignedToMeOnly(next);
                            if (next) setAnomalyStatusFilter('ALL');
                            setVisibleAnomalyCount(10);
                          }}
                        >
                          <UserCheck size={13} />
                          <span>{isVi ? 'Giao cho tôi' : 'Assigned to me'}</span>
                          {myAssignedCount > 0 && (
                            <span className="anomaly-mine-count">{myAssignedCount}</span>
                          )}
                        </button>
                      );
                    })()
                  )}
                </div>

                {/* Thanh lọc phụ theo từng người phụ trách khi Admin đang mở Danh sách log đã gán */}
                {currentUser?.role === 'admin' && assignedListOnly && anomalies?.anomalies && (
                  (() => {
                    const serverAssigneeCounts = anomalies.assignee_counts && typeof anomalies.assignee_counts === 'object' ? anomalies.assignee_counts : null;
                    const assignedUsers = serverAssigneeCounts
                      ? Object.keys(serverAssigneeCounts)
                      : [...new Set(anomalies.anomalies.map(a => a.assigned_to).filter(Boolean))];
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                          {isVi ? 'Đang gán cho:' : 'Assigned to:'}
                        </span>
                        <button
                          type="button"
                          className={`anomaly-mine-pill ${assignedUserFilter === 'ALL' ? 'active' : ''}`}
                          onClick={() => setAssignedUserFilter('ALL')}
                        >
                          <span>{isVi ? 'Tất cả nhân sự' : 'All members'}</span>
                        </button>
                        {assignedUsers.map(u => {
                          const cnt = serverAssigneeCounts
                            ? serverAssigneeCounts[u]
                            : anomalies.anomalies.filter(a => a.assigned_to === u).length;
                          return (
                            <button
                              key={u}
                              type="button"
                              className={`anomaly-mine-pill ${assignedUserFilter === u ? 'active' : ''}`}
                              onClick={() => setAssignedUserFilter(u)}
                            >
                              <UserCheck size={12} />
                              <span>@{u}</span>
                              <span className="anomaly-mine-count">{cnt}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()
                )}

                {anomalyLoading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
                    {[1, 2, 3].map(i => <Skeleton key={i} height="3.5rem" />)}
                  </div>
                ) : anomalies && anomalies.anomalies.length > 0 ? (
                  (() => {
                    const filteredAnomalies = anomalies.anomalies.filter(a => {
                      if (assignedListOnly && currentUser?.role === 'admin') {
                        if (!a.assigned_to) return false;
                        if (assignedUserFilter !== 'ALL' && a.assigned_to !== assignedUserFilter) return false;
                        return true;
                      }
                      if (anomalyStatusFilter !== 'ALL' && (a.incident_status || 'NEW') !== anomalyStatusFilter) return false;
                      if (assignedToMeOnly) {
                        const me = String(currentUser?.username || '').toLowerCase();
                        if (!me || !a.assigned_to || a.assigned_to.toLowerCase() !== me) return false;
                      }
                      return true;
                    });
                    return (
                      <div
                        className="table-container"
                        style={{ maxHeight: '520px', overflowY: 'auto' }}
                        onScroll={(e) => {
                          const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                          if (scrollTop + clientHeight >= scrollHeight - 35) {
                            setVisibleAnomalyCount(prev => Math.min(prev + 10, filteredAnomalies.length));
                            // Đã hiện hết phần đang tải mà máy chủ còn dữ liệu thì tải trang kế
                            if (visibleAnomalyCount >= filteredAnomalies.length && anomalies?.has_more && !anomalyLoadingMore) {
                              setVisibleAnomalyCount(prev => prev + 50);
                              fetchAnomalies({ append: true });
                            }
                          }
                        }}
                      >
                        <table className="log-table">
                          <thead>
                            <tr>
                              <th>{t.colTime}</th>
                              <th>{t.colService}</th>
                              <th>{t.colLevel}</th>
                              <th>{t.colMessage}</th>
                              <th>{t.colScore}</th>
                              <th style={{ minWidth: '320px', whiteSpace: 'nowrap' }}>{t.colLifecycle}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredAnomalies.length === 0 ? (
                              <tr>
                                <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                                  {assignedListOnly
                                    ? (isVi ? 'Hiện chưa có sự cố nào được phân công.' : 'No assigned incidents found.')
                                    : assignedToMeOnly
                                      ? (isVi ? 'Hiện chưa có sự cố nào được giao cho bạn.' : 'No incidents assigned to you yet.')
                                      : (isVi ? 'Không có sự cố nào ở trạng thái đang lọc.' : 'No incidents match the selected status filter.')}
                                </td>
                              </tr>
                            ) : (
                              filteredAnomalies.slice(0, visibleAnomalyCount).map((a, idx) => {
                                const score = a.anomaly_score ?? 0;
                                const status = a.incident_status || 'NEW';

                                return (
                                  <tr key={`anomaly-${a.id || a.hash_id || 'item'}-${idx}`} className="clickable-row" onClick={() => setSelectedLog(a)}>
                                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                      {(a.occurrence_count || 1) > 1 && a.last_seen ? (
                                        <>
                                          {/* Sự cố gom nhiều log: hiện lần lặp gần nhất cho khớp tab Tìm kiếm log */}
                                          <div title={isVi ? 'Lần lặp gần nhất' : 'Last occurrence'}>{formatDateTimeByLang(a.last_seen, lang)}</div>
                                          <div style={{ fontSize: '0.72rem', opacity: 0.8 }}>
                                            {isVi ? 'từ ' : 'since '}{formatDateTimeByLang(a.first_seen || a.timestamp, lang)}
                                          </div>
                                        </>
                                      ) : formatDateTimeByLang(a.timestamp, lang)}
                                    </td>
                                    <td>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                        <span style={{ fontWeight: 600, color: 'var(--accent-secondary)' }}>{a.service || a.service_name || '—'}</span>
                                        <span className="badge" style={{ fontSize: '0.62rem', padding: '0.08rem 0.32rem', background: (a.environment || 'production') === 'production' ? 'rgba(239,68,68,0.1)' : (a.environment === 'staging' ? 'rgba(245,158,11,0.12)' : 'rgba(59,130,246,0.12)'), color: (a.environment || 'production') === 'production' ? '#ef4444' : (a.environment === 'staging' ? '#f59e0b' : '#3b82f6') }}>
                                          {(a.environment || 'production') === 'production' ? 'PROD' : (a.environment === 'staging' ? 'STG' : 'DEV')}
                                        </span>
                                      </div>
                                    </td>
                                    <td><span className={`badge badge-${(a.level || 'info').toLowerCase()}`}>{LEVEL_MAP[lang]?.[(a.level || 'INFO').toUpperCase()] || a.level || 'INFO'}</span></td>
                                    <td className="log-message">{a.message || a.content || '—'}</td>
                                    <td>
                                      <span style={{ fontWeight: 700, color: 'var(--severity-error)' }}>
                                        {(score * 100).toFixed(0)}%
                                      </span>
                                    </td>
                                    <td onClick={e => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                                      <div className="lifecycle-cell-wrapper">
                                        {/* Status Badge */}
                                        {status === 'RESOLVED' ? (
                                          <span className="lifecycle-status-badge" style={{ color: '#10b981', background: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.3)' }}>
                                            <CheckCircle2 size={11} style={{ flexShrink: 0 }} /> {t.incidentStatusResolved}
                                          </span>
                                        ) : status === 'ACKNOWLEDGED' ? (
                                          <span className="lifecycle-status-badge" style={{ color: '#f59e0b', background: 'rgba(245,158,11,0.12)', borderColor: 'rgba(245,158,11,0.3)' }}>
                                            <Clock size={11} style={{ flexShrink: 0 }} /> {t.incidentStatusAck}
                                          </span>
                                        ) : (
                                          <span className="lifecycle-status-badge" style={{ color: '#ef4444', background: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.3)' }}>
                                            <AlertCircle size={11} style={{ flexShrink: 0 }} /> {t.incidentStatusNew}
                                          </span>
                                        )}

                                        {/* Priority Badge */}
                                        {a.incident_priority && (
                                          <span
                                            className="badge"
                                            title={getPriorityTooltip(a.incident_priority, lang)}
                                            style={{
                                              fontSize: '0.66rem',
                                              padding: '0.1rem 0.35rem',
                                              fontWeight: 700,
                                              background: a.incident_priority === 'P1' ? 'rgba(239,68,68,0.15)' : a.incident_priority === 'P2' ? 'rgba(245,158,11,0.15)' : 'rgba(59,130,246,0.15)',
                                              color: a.incident_priority === 'P1' ? '#ef4444' : a.incident_priority === 'P2' ? '#f59e0b' : '#3b82f6',
                                              border: `1px solid ${a.incident_priority === 'P1' ? '#ef4444' : a.incident_priority === 'P2' ? '#f59e0b' : '#3b82f6'}40`
                                            }}
                                          >
                                            {a.incident_priority}
                                          </span>
                                        )}

                                        {/* Incident Grouping Count Badge (xN) */}
                                        {(a.occurrence_count || 1) > 1 && (
                                          <span
                                            className="badge"
                                            title={isVi ? `Đã gom ${a.occurrence_count} log cùng mẫu lỗi` : `Grouped ${a.occurrence_count} matching logs`}
                                            style={{ fontSize: '0.65rem', padding: '0.1rem 0.38rem', fontWeight: 700, background: 'rgba(14,165,233,0.14)', color: '#0284c7', border: '1px solid rgba(14,165,233,0.35)' }}
                                          >
                                            x{a.occurrence_count}
                                          </span>
                                        )}

                                        {/* SLA Escalated Badge */}
                                        {a.escalated && (
                                          <span
                                            className="badge"
                                            title={isVi ? 'Sự cố đã tự động leo thang SLA lên P1' : 'SLA auto-escalated to P1'}
                                            style={{ fontSize: '0.62rem', padding: '0.1rem 0.35rem', fontWeight: 700, background: 'rgba(220,38,38,0.15)', color: '#dc2626', border: '1px solid rgba(220,38,38,0.4)' }}
                                          >
                                            ESCALATED
                                          </span>
                                        )}

                                        {/* Action Button (Admin hoặc Viewer được giao tiếp nhận xử lý) */}
                                        {status !== 'RESOLVED' && (
                                          status === 'ACKNOWLEDGED' && currentUser?.role === 'admin' ? (
                                            <button
                                              className="lifecycle-action-btn"
                                              style={{ color: '#10b981', borderColor: 'rgba(16,185,129,0.4)' }}
                                              onClick={() => setNoteModalAnomaly(a)}
                                              title={isVi ? 'Hoàn tất biên bản giải quyết sự cố' : 'Complete incident resolution'}
                                            >
                                              <Check size={11} /> {t.btnResolve}
                                            </button>
                                          ) : status === 'NEW' && (
                                            currentUser?.role === 'admin' ||
                                            (currentUser?.username && a.assigned_to && a.assigned_to.toLowerCase() === currentUser.username.toLowerCase())
                                          ) ? (
                                            <button
                                              className="lifecycle-action-btn"
                                              style={{ color: '#f59e0b', borderColor: 'rgba(245,158,11,0.4)' }}
                                              onClick={() => setNoteModalAnomaly(a)}
                                              title={isVi ? 'Tiếp nhận xử lý sự cố' : 'Acknowledge incident'}
                                            >
                                              <Eye size={11} /> {t.btnAck}
                                            </button>
                                          ) : null
                                        )}

                                        {/* Note Button */}
                                        <button
                                          className="lifecycle-note-btn"
                                          onClick={() => setNoteModalAnomaly(a)}
                                          title={isVi ? 'Xem biên bản & ghi chú xử lý' : 'View incident report & notes'}
                                        >
                                          <FileText size={11} /> {currentUser?.role === 'admin' ? t.btnAddNote : (isVi ? 'Biên bản & Ghi chú' : 'Report & Notes')} {a.incident_notes?.length > 0 && `(${a.incident_notes.length})`}
                                        </button>

                                        {/* Assignee Badge */}
                                        {a.assigned_to && (
                                          <span className="badge" style={{ fontSize: '0.66rem', padding: '0.1rem 0.4rem', background: 'rgba(59,130,246,0.12)', color: '#3b82f6', border: '1px solid rgba(59,130,246,0.28)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                            <UserCheck size={10} /> @{a.assigned_to}
                                          </span>
                                        )}

                                        {/* Subtitle: Who resolved / acknowledged */}
                                        {(a.resolved_by || a.acknowledged_by) && (
                                          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginLeft: '2px' }}>
                                            ({a.resolved_by ? `${a.resolved_by}` : `${a.acknowledged_by}`})
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                        {(filteredAnomalies.length > 10 || anomalies?.has_more) && (() => {
                          const shown = Math.min(visibleAnomalyCount, filteredAnomalies.length);
                          const totalForFilter = typeof anomalies?.total === 'number' && anomalies?.has_more !== undefined
                            ? Math.max(anomalies.total, filteredAnomalies.length)
                            : filteredAnomalies.length;
                          return (
                            <div style={{ textAlign: 'center', padding: '0.65rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {anomalyLoadingMore
                                ? (isVi ? 'Đang tải thêm sự cố...' : 'Loading more incidents...')
                                : isVi
                                  ? `Đang hiển thị ${formatNumberByLang(shown, lang)} / ${formatNumberByLang(totalForFilter, lang)} sự cố${shown < totalForFilter ? ' (Cuộn xuống để xem thêm)' : ''}`
                                  : `Showing ${formatNumberByLang(shown, lang)} / ${formatNumberByLang(totalForFilter, lang)} incidents${shown < totalForFilter ? ' (Scroll down to load more)' : ''}`}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })()
                ) : (
                  <div className="empty-state">
                    <CheckCircle size={32} color="#10b981" />
                    <p style={{ color: '#10b981' }}>{isVi ? 'Không phát hiện sự kiện bất thường' : 'No anomalies detected'}</p>
                    <span>{isVi ? 'Hệ thống đang hoạt động bình thường trong 1h qua' : 'System operated normally in the last 1h'}</span>
                  </div>
                )}
              </div>
              )}

              {/* ── Sub-Tab Content: CHARTS (Biểu đồ phân tích) ── */}
              {anomalySubTab === 'charts' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                {/* HÀNG 1: Bộ lọc */}
                <div className="card" style={{ padding: '1rem 1.25rem', position: 'relative', zIndex: 20 }}>
                  <div className="analytics-filters">
                    <div className="analytics-time-pills">
                      {['1h', '6h', '24h', '7d'].map(r => (
                        <button
                          key={r}
                          className={`analytics-time-pill ${analyticsTimeRange === r ? 'active' : ''}`}
                          onClick={() => setAnalyticsTimeRange(r)}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <CustomSelect
                      lang={lang}
                      value={analyticsServiceFilter}
                      onChange={e => setAnalyticsServiceFilter(e.target.value)}
                      style={{ minWidth: '150px' }}
                      options={[
                        { value: '', label: isVi ? 'Tất cả dịch vụ' : 'All services' },
                        ...(analyticsData?.top_services?.map(s => ({ value: s.service, label: s.service })) || [])
                      ]}
                    />
                    <CustomSelect
                      lang={lang}
                      value={analyticsLevelFilter}
                      onChange={e => setAnalyticsLevelFilter(e.target.value)}
                      style={{ minWidth: '130px' }}
                      options={[
                        { value: '', label: t.filterAllLevels },
                        { value: 'INFO', label: mapLevelLabel('INFO', lang) },
                        { value: 'WARN', label: mapLevelLabel('WARN', lang) },
                        { value: 'ERROR', label: mapLevelLabel('ERROR', lang) },
                        { value: 'FATAL', label: mapLevelLabel('FATAL', lang) }
                      ]}
                    />
                    {analyticsServiceFilter && (
                      <span className="cross-filter-badge" onClick={() => setAnalyticsServiceFilter('')}>
                        <Filter size={11} /> {analyticsServiceFilter} <X size={11} />
                      </span>
                    )}
                    <button
                      className="toggle-btn"
                      onClick={() => fetchAnalytics(true)}
                      disabled={analyticsLoading}
                      title={isVi ? 'Làm mới dữ liệu phân tích' : 'Refresh analytics'}
                      style={{ marginLeft: 'auto' }}
                    >
                      <RefreshCw size={15} className={analyticsLoading ? 'spin' : ''} />
                    </button>
                  </div>
                </div>

                {/* 4 KPI Cards */}
                <div className="kpi-grid">
                  {(() => {
                    const kpi = analyticsData?.kpi;
                    const totalLogs = kpi?.total_logs ?? 0;
                    const errorCount = kpi?.error_count ?? kpi?.error_fatal_count ?? 0;
                    const anomalyCount = kpi?.anomaly_count ?? 0;
                    const throughput = kpi?.throughput != null ? kpi.throughput.toFixed(1) : '0.0';

                    const errorRate = totalLogs > 0 ? ((errorCount / totalLogs) * 100).toFixed(1) : '0.0';
                    const anomalyRate = totalLogs > 0 ? ((anomalyCount / totalLogs) * 100).toFixed(1) : '0.0';

                    return (
                      <>
                        <div className="card kpi-card">
                          <div className="kpi-header">
                            <span>{isVi ? 'Tổng Số Log' : 'Total Logs'}</span>
                            <Database size={18} color="var(--accent-primary)" />
                          </div>
                          <div className="kpi-value" style={{ color: 'var(--accent-primary)' }}>
                            {analyticsLoading ? '...' : formatNumberByLang(totalLogs, lang)}
                          </div>
                          <div className="kpi-trend positive">
                            <Clock size={13} /> {isVi ? `Khung ${analyticsTimeRange} gần nhất` : `Last ${analyticsTimeRange}`}
                          </div>
                        </div>

                        <div className="card kpi-card">
                          <div className="kpi-header">
                            <span>{isVi ? 'Lỗi / Nghiêm trọng' : 'Error / Fatal'}</span>
                            <AlertTriangle size={18} color="var(--severity-error)" />
                          </div>
                          <div className="kpi-value" style={{ color: 'var(--severity-error)' }}>
                            {analyticsLoading ? '...' : formatNumberByLang(errorCount, lang)}
                          </div>
                          <div className="kpi-trend" style={{ color: errorCount > 0 ? 'var(--severity-error)' : 'var(--text-muted)' }}>
                            <TrendingDown size={13} /> {isVi ? `${errorRate}% tổng số log` : `${errorRate}% of total logs`}
                          </div>
                        </div>

                        <div className="card kpi-card">
                          <div className="kpi-header">
                            <span>{t.kpiAnomalies}</span>
                            <ShieldAlert size={18} color="var(--severity-warn)" />
                          </div>
                          <div className="kpi-value" style={{ color: 'var(--severity-warn)' }}>
                            {analyticsLoading ? '...' : formatNumberByLang(anomalyCount, lang)}
                          </div>
                          <div className="kpi-trend" style={{ color: anomalyCount > 0 ? 'var(--severity-warn)' : '#10b981' }}>
                            <AlertCircle size={13} />{' '}
                            {anomalyCount > 0
                              ? (isVi ? `Chiếm ${anomalyRate}% dòng log` : `${anomalyRate}% of logs`)
                              : (isVi ? 'Không có bất thường' : 'No anomalies')}
                          </div>
                        </div>

                        <div className="card kpi-card">
                          <div className="kpi-header">
                            <span>{isVi ? 'Thông Lượng Pipeline' : 'Pipeline Throughput'}</span>
                            <Zap size={18} color="#10b981" />
                          </div>
                          <div className="kpi-value" style={{ color: '#10b981' }}>
                            {analyticsLoading ? '...' : throughput} <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>log/s</span>
                          </div>
                          <div className="kpi-trend positive">
                            <Activity size={13} /> {isVi ? 'Tốc độ xử lý trung bình' : 'Average processing rate'}
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* HÀNG 2: Timeline log chồng + Anomaly markers */}
                <div className="card">
                  <div className="chart-card-title">
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Activity size={18} color="var(--accent-primary)" />
                      {isVi ? 'Lượng Log Theo Thời Gian & Điểm Phát Hiện Bất Thường' : 'Log Volume Over Time & Anomaly Markers'}
                    </span>
                  </div>
                  {analyticsLoading ? (
                    <Skeleton height="300px" />
                  ) : analyticsData?.timeline && analyticsData.timeline.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <ComposedChart data={analyticsData.timeline} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                        <XAxis dataKey="time" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} minTickGap={36} interval="preserveStartEnd" />
                        <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)', borderRadius: '10px' }}
                          itemStyle={{ color: 'var(--text-primary)' }}
                          labelStyle={{ color: 'var(--text-primary)' }}
                          labelFormatter={(label, items) => {
                            const rawTs = items?.[0]?.payload?.timestamp;
                            return rawTs ? formatDateTimeByLang(rawTs, lang) : `${isVi ? 'Thời gian' : 'Time'}: ${label}`;
                          }}
                          formatter={(value, name) => [
                            value,
                            name === 'anomaly_count' || name === 'Anomaly' ? (isVi ? 'Bất thường' : 'Anomaly') : (LEVEL_MAP[lang]?.[name] || name)
                          ]}
                        />
                        <Legend
                          formatter={value => value === 'Anomaly' ? (isVi ? 'Bất thường' : 'Anomaly') : (LEVEL_MAP[lang]?.[value] || value)}
                          wrapperStyle={{ fontSize: '0.75rem' }}
                        />
                        <Area type="monotone" dataKey="INFO" stackId="1" stroke={LEVEL_COLORS.INFO} fill={LEVEL_COLORS.INFO} fillOpacity={0.3} name={LEVEL_MAP[lang]?.INFO || 'INFO'} />
                        <Area type="monotone" dataKey="WARN" stackId="1" stroke={LEVEL_COLORS.WARN} fill={LEVEL_COLORS.WARN} fillOpacity={0.4} name={LEVEL_MAP[lang]?.WARN || 'WARN'} />
                        <Area type="monotone" dataKey="ERROR" stackId="1" stroke={LEVEL_COLORS.ERROR} fill={LEVEL_COLORS.ERROR} fillOpacity={0.5} name={LEVEL_MAP[lang]?.ERROR || 'ERROR'} />
                        <Area type="monotone" dataKey="FATAL" stackId="1" stroke={LEVEL_COLORS.FATAL} fill={LEVEL_COLORS.FATAL} fillOpacity={0.6} name={LEVEL_MAP[lang]?.FATAL || 'FATAL'} />
                        <Line type="stepAfter" dataKey="anomaly_count" stroke="#f59e0b" strokeWidth={2} dot={({ cx, cy, payload, index }) => payload.anomaly_count > 0 ? <circle key={`anomaly-dot-${index}-${payload.timestamp || cx}`} cx={cx} cy={cy} r={5} fill="#f59e0b" stroke="#fff" strokeWidth={1.5} /> : null} name={isVi ? 'Bất thường' : 'Anomaly'} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="empty-state" style={{ padding: '2rem' }}>
                      <BarChart3 size={28} color="var(--text-muted)" />
                      <p style={{ color: 'var(--text-muted)' }}>{isVi ? 'Chưa có dữ liệu dòng thời gian' : 'No timeline data available'}</p>
                    </div>
                  )}
                </div>

                {/* HÀNG 3: 3 biểu đồ ngang hàng */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>

                  {/* 3a: Donut chart phân bố mức độ */}
                  <div className="card">
                    <div className="chart-card-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <ShieldAlert size={16} color="var(--severity-error)" />
                        {isVi ? 'Phân Bố Theo Mức Độ' : 'Severity Distribution'}
                      </span>
                    </div>
                    {analyticsLoading ? (
                      <Skeleton height={250} />
                    ) : analyticsData?.level_distribution && analyticsData.level_distribution.length > 0 ? (
                      <ResponsiveContainer width="100%" height={250}>
                        <PieChart>
                          <Pie
                            data={analyticsData.level_distribution}
                            cx="50%" cy="45%"
                            innerRadius={45} outerRadius={70}
                            paddingAngle={4}
                            dataKey="value"
                            nameKey="name"
                          >
                            {analyticsData.level_distribution.map((entry, index) => (
                              <Cell key={index} fill={LEVEL_COLORS[entry.name] || '#8884d8'} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)', borderRadius: '10px' }}
                            itemStyle={{ color: 'var(--text-primary)' }}
                            formatter={(value, name) => [value, LEVEL_MAP[lang]?.[name] || name]}
                          />
                          <Legend
                            formatter={(value, entry) => {
                              const total = analyticsData.level_distribution.reduce((acc, curr) => acc + (curr.value || 0), 0) || 1;
                              const val = entry?.payload?.value || 0;
                              const pct = ((val / total) * 100).toFixed(0);
                              return `${LEVEL_MAP[lang]?.[value] || value}: ${val} (${pct}%)`;
                            }}
                            wrapperStyle={{ fontSize: '0.74rem' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="empty-state" style={{ padding: '2rem' }}>
                        <ShieldAlert size={24} color="var(--text-muted)" />
                        <p style={{ color: 'var(--text-muted)' }}>{isVi ? 'Chưa có dữ liệu phân bố' : 'No distribution data'}</p>
                      </div>
                    )}
                  </div>

                  {/* 3b: Top dịch vụ lỗi (Horizontal Bar) */}
                  <div className="card">
                    <div className="chart-card-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Database size={16} color="var(--accent-secondary)" />
                        {isVi ? 'Dịch Vụ Lỗi Nhiều Nhất' : 'Top Error Services'}
                      </span>
                    </div>
                    {analyticsLoading ? (
                      <Skeleton height="250px" />
                    ) : analyticsData?.top_services && analyticsData.top_services.length > 0 ? (
                      <ResponsiveContainer width="100%" height={250}>
                        <BarChart layout="vertical" data={analyticsData.top_services.slice(0, 8)} margin={{ top: 5, right: 20, left: 5, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                          <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                          <YAxis dataKey="service" type="category" width={100} tick={{ fill: 'var(--text-primary)', fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)', borderRadius: '10px' }}
                            itemStyle={{ color: 'var(--text-primary)' }}
                            labelStyle={{ color: 'var(--text-primary)' }}
                            formatter={v => [formatNumberByLang(v, lang), isVi ? 'Số lượng' : 'Count']}
                          />
                          <Bar dataKey="count" fill="#ef4444" radius={[0, 4, 4, 0]} cursor="pointer" onClick={(data) => setAnalyticsServiceFilter(data.service)} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="empty-state" style={{ padding: '2rem' }}>
                        <Database size={24} color="var(--text-muted)" />
                        <p style={{ color: 'var(--text-muted)' }}>{isVi ? 'Chưa có dữ liệu dịch vụ' : 'No service data'}</p>
                      </div>
                    )}
                  </div>

                  {/* 3c: Diễn biến Anomaly Score theo thời gian */}
                  <div className="card" style={{ overflow: 'hidden' }}>
                    <div className="chart-card-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <TrendingUp size={16} color="#f59e0b" />
                        {isVi ? 'Diễn Biến Điểm Bất Thường' : 'Anomaly Score Trend'}
                      </span>
                    </div>
                    {analyticsLoading ? (
                      <Skeleton height="250px" />
                    ) : analyticsData?.score_timeline && analyticsData.score_timeline.length > 0 ? (
                      <ResponsiveContainer width="100%" height={250}>
                        <ComposedChart data={analyticsData.score_timeline} margin={{ top: 12, right: 30, left: -10, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                          <XAxis dataKey="time" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} minTickGap={35} interval="preserveStartEnd" />
                          <YAxis domain={[0, 1]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} width={35} />
                          <Tooltip
                            contentStyle={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-color)', color: 'var(--text-primary)', borderRadius: '10px' }}
                            itemStyle={{ color: 'var(--text-primary)' }}
                            labelStyle={{ color: 'var(--text-primary)' }}
                            labelFormatter={(label, items) => {
                              const rawTs = items?.[0]?.payload?.timestamp;
                              return rawTs ? formatDateTimeByLang(rawTs, lang) : `${isVi ? 'Thời gian' : 'Time'}: ${label}`;
                            }}
                            formatter={v => [(v * 100).toFixed(1) + '%', isVi ? 'Điểm số' : 'Score']}
                          />
                          <ReferenceLine y={0.7} stroke="#ef4444" strokeDasharray="5 3" label={{ value: isVi ? 'Ngưỡng 70%' : 'Threshold 70%', fill: '#ef4444', fontSize: 10, position: 'insideTopRight' }} />
                          <Line type="monotone" dataKey="score" stroke="#f59e0b" strokeWidth={2} dot={analyticsData.score_timeline.length <= 45 ? { r: 3, fill: '#f59e0b' } : false} activeDot={{ r: 5 }} name={isVi ? 'Điểm Bất Thường' : 'Anomaly Score'} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="empty-state" style={{ padding: '2rem' }}>
                        <TrendingUp size={24} color="var(--text-muted)" />
                        <p style={{ color: 'var(--text-muted)' }}>{isVi ? 'Chưa có dữ liệu điểm bất thường' : 'No anomaly score data'}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* HÀNG 4: 2 khối ngang hàng */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.25rem' }}>

                  {/* 4a: Heatmap Giờ × Ngày */}
                  <div className="card">
                    <div className="chart-card-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Calendar size={16} color="var(--accent-primary)" />
                        {isVi ? 'Bản Đồ Nhiệt Mật Độ Lỗi' : 'Hourly Error Heatmap'}
                      </span>
                    </div>
                    {analyticsLoading ? (
                      <Skeleton height="250px" />
                    ) : analyticsData?.heatmap && analyticsData.heatmap.length > 0 ? (
                      (() => {
                        const dates = [...new Set(analyticsData.heatmap.map(h => h.date))].sort().reverse();
                        const hours = Array.from({ length: 24 }, (_, i) => i);
                        const heatmapMap = {};
                        let maxCount = 1;
                        analyticsData.heatmap.forEach(h => {
                          const key = `${h.date}-${h.hour}`;
                          heatmapMap[key] = h.count;
                          if (h.count > maxCount) maxCount = h.count;
                        });
                        return (
                          <div className="heatmap-scroll-container">
                            <div style={{ minWidth: '780px' }}>
                              {/* Hours header row with unified CSS Grid */}
                              <div className="heatmap-grid-header" style={{ marginBottom: '6px' }}>
                                <div style={{ width: 80, fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                                  {isVi ? 'Ngày \\ Giờ' : 'Date \\ Hour'}
                                </div>
                                {hours.map(h => (
                                  <div key={h} style={{ width: 28, textAlign: 'center', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                    {String(h).padStart(2, '0')}h
                                  </div>
                                ))}
                              </div>

                              {/* Date rows with unified CSS Grid */}
                              {dates.map(date => (
                                <div key={date} className="heatmap-grid-row" style={{ marginBottom: '4px' }}>
                                  <div style={{ width: 80, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                    {date}
                                  </div>
                                  {hours.map(h => {
                                    const count = heatmapMap[`${date}-${h}`] || 0;
                                    const intensity = count / maxCount;
                                    let bg = 'var(--bg-input)';
                                    let textColor = 'transparent';
                                    let textShadow = 'none';

                                    if (count > 0) {
                                      if (intensity < 0.25) {
                                        bg = theme === 'dark' ? 'rgba(245,158,11,0.3)' : '#fef3c7';
                                        textColor = theme === 'dark' ? '#fde047' : '#92400e';
                                      } else if (intensity < 0.5) {
                                        bg = theme === 'dark' ? 'rgba(245,158,11,0.65)' : '#fcd34d';
                                        textColor = theme === 'dark' ? '#ffffff' : '#78350f';
                                        textShadow = '0 1px 2px rgba(0,0,0,0.4)';
                                      } else if (intensity < 0.75) {
                                        bg = theme === 'dark' ? 'rgba(239,68,68,0.7)' : '#f87171';
                                        textColor = '#ffffff';
                                        textShadow = '0 1px 2px rgba(0,0,0,0.5)';
                                      } else {
                                        bg = theme === 'dark' ? '#dc2626' : '#ef4444';
                                        textColor = '#ffffff';
                                        textShadow = '0 1px 2px rgba(0,0,0,0.6)';
                                      }
                                    }

                                    return (
                                      <div
                                        key={h}
                                        className="heatmap-cell"
                                        onClick={async () => {
                                          if (count > 0) {
                                            setSelectedHeatmapCell({ date, hour: h, count });
                                            setHeatmapCellLogs([]);
                                            setHeatmapCellLoading(true);
                                            try {
                                              const rangeMap = { '1h': 3600000, '6h': 21600000, '24h': 86400000, '7d': 604800000 };
                                              const ms = rangeMap[analyticsTimeRange] || 86400000;
                                              const fromIso = new Date(Date.now() - ms).toISOString();
                                              const toIso = new Date().toISOString();
                                              let qUrl = `${API_BASE}/anomalies/heatmap/logs?date=${encodeURIComponent(date)}&hour=${h}&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`;
                                              if (analyticsServiceFilter) qUrl += `&service=${encodeURIComponent(analyticsServiceFilter)}`;
                                              if (analyticsLevelFilter) qUrl += `&level=${encodeURIComponent(analyticsLevelFilter)}`;
                                              const resp = await fetch(qUrl, { headers: authHeaders() });
                                              if (resp.ok) {
                                                const payload = await safeParseJson(resp);
                                                setHeatmapCellLogs(payload?.logs || []);
                                              }
                                            } catch {
                                              setHeatmapCellLogs([]);
                                            } finally {
                                              setHeatmapCellLoading(false);
                                            }
                                          }
                                        }}
                                        style={{
                                          background: bg,
                                          color: textColor,
                                          textShadow: textShadow,
                                          border: count > 0 ? '1px solid rgba(0,0,0,0.1)' : '1px solid var(--border-color-subtle)',
                                          cursor: count > 0 ? 'pointer' : 'default'
                                        }}
                                        title={isVi ? `${date} ${String(h).padStart(2,'0')}:00 — ${count} lỗi (Bấm để xem danh sách)` : `${date} ${String(h).padStart(2,'0')}:00 — ${count} errors (Click to view)`}
                                      >
                                        {count > 0 ? count : ''}
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}

                              {/* Compact Legend Footer */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '10px', fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                                <span>{isVi ? 'Ít lỗi' : 'Low'}</span>
                                <div style={{ width: 14, height: 14, borderRadius: 3, background: 'var(--bg-input)', border: '1px solid var(--border-color-subtle)' }} />
                                <div style={{ width: 14, height: 14, borderRadius: 3, background: theme === 'dark' ? 'rgba(245,158,11,0.3)' : '#fef3c7' }} />
                                <div style={{ width: 14, height: 14, borderRadius: 3, background: theme === 'dark' ? 'rgba(245,158,11,0.65)' : '#fcd34d' }} />
                                <div style={{ width: 14, height: 14, borderRadius: 3, background: theme === 'dark' ? 'rgba(239,68,68,0.7)' : '#f87171' }} />
                                <div style={{ width: 14, height: 14, borderRadius: 3, background: theme === 'dark' ? '#dc2626' : '#ef4444' }} />
                                <span>{isVi ? 'Nhiều lỗi' : 'High'}</span>
                              </div>

                              {/* Tối ưu UX/UI khoảng trắng: Khung giờ cao điểm & Phân bổ SRE */}
                              {(() => {
                                const peakHour = hours.reduce((maxH, h) => (heatmapMap[`${dates[0]}-${h}`] || 0) > (heatmapMap[`${dates[0]}-${maxH}`] || 0) ? h : maxH, 0);
                                const shiftStart = String(peakHour).padStart(2, '0');
                                const shiftEnd = String((peakHour + 2) % 24).padStart(2, '0');
                                return (
                                  <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                                    <div style={{ padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                                      <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                        <AlertCircle size={13} /> {isVi ? 'Khung Giờ Cao Điểm Lỗi' : 'Peak Error Hour'}
                                      </div>
                                      <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                                        {dates[0] || (isVi ? 'Gần nhất' : 'Latest')} · {shiftStart}:00h
                                      </div>
                                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                                        {isVi ? `Đỉnh điểm ${maxCount} lỗi / giờ phát sinh` : `Peak ${maxCount} errors/hour`}
                                      </div>
                                    </div>

                                    <div style={{ padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
                                      <div style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                        <TrendingUp size={13} /> {isVi ? 'Khuyến Nghị SRE' : 'SRE Recommendation'}
                                      </div>
                                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                                        {maxCount > 0
                                          ? (isVi ? `Tập trung ca trực khung ${shiftStart}:00 - ${shiftEnd}:00` : `Focus SRE rotation during ${shiftStart}:00 - ${shiftEnd}:00`)
                                          : (isVi ? 'Hệ thống ổn định chưa có khung cao điểm' : 'System stable, no peak spike detected')}
                                      </div>
                                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                                        {isVi ? 'Hạn chế phát hành tính năng vào giờ cao điểm' : 'Avoid deploying releases during peak hours'}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="empty-state" style={{ padding: '2rem' }}>
                        <Calendar size={24} color="var(--text-muted)" />
                        <p style={{ color: 'var(--text-muted)' }}>{isVi ? 'Chưa có dữ liệu bản đồ nhiệt' : 'No heatmap data'}</p>
                      </div>
                    )}
                  </div>

                  {/* 4b: Top Drain Templates */}
                  <div className="card">
                    <div className="chart-card-title">
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Layers size={16} color="#10b981" />
                        {isVi ? 'Top Mẫu Log (Khai Phá Drain)' : 'Top Log Templates (Drain Mining)'}
                      </span>
                    </div>
                    {analyticsLoading ? (
                      <Skeleton height="250px" />
                    ) : analyticsData?.top_templates && analyticsData.top_templates.length > 0 ? (
                      <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                        <table className="log-table" style={{ fontSize: '0.78rem' }}>
                          <thead>
                            <tr>
                              <th style={{ width: '50%' }}>{isVi ? 'Mẫu Log' : 'Log Template'}</th>
                              <th style={{ textAlign: 'center' }}>{isVi ? 'Số Lượng' : 'Count'}</th>
                              <th style={{ textAlign: 'center' }}>{t.colLevel}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {analyticsData.top_templates.slice(0, 10).map((tpl, i) => (
                              <tr key={i}>
                                <td className="log-message" style={{ maxWidth: '300px' }} title={tpl.template}>{tpl.template}</td>
                                <td style={{ textAlign: 'center', fontWeight: 600 }}>{formatNumberByLang(tpl.count, lang)}</td>
                                <td style={{ textAlign: 'center' }}>
                                  {tpl.level && (
                                    <span className={`badge badge-${(tpl.level || 'info').toLowerCase()}`}>
                                      {LEVEL_MAP[lang]?.[(tpl.level || 'INFO').toUpperCase()] || tpl.level}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="empty-state" style={{ padding: '2rem' }}>
                        <Layers size={24} color="var(--text-muted)" />
                        <p style={{ color: 'var(--text-muted)' }}>{isVi ? 'Chưa có dữ liệu mẫu log' : 'No template data'}</p>
                      </div>
                    )}
                  </div>
                </div>

              </div>
              )}

            </div>
          )}

          {/* ── TAB 3: SEARCH ──────────────────────────────────────────────── */}
          {activeTab === 'search' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="card search-filter-card" style={{ padding: '1rem 1.25rem', position: 'relative', zIndex: 20 }}>
                <h3 style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem' }}>
                  <Search size={18} color="var(--accent-primary)" /> {t.searchFilterTitle}
                </h3>
                <div className="search-form-grid" style={{ gap: '0.75rem' }}>
                  <div className="form-group">
                    <label htmlFor="search-query" className="form-label" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>{t.searchQueryLabel}</label>
                    <input
                      id="search-query"
                      type="text"
                      className="search-input"
                      style={{
                        boxSizing: 'border-box',
                        minHeight: '40px',
                        padding: '0.55rem 0.85rem',
                        borderRadius: '12px',
                        fontSize: '0.86rem'
                      }}
                      placeholder="error, timeout, connection refused..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSearch(false)}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="search-level" className="form-label" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>{t.colLevel}</label>
                    <CustomSelect
                      id="search-level"
                      lang={lang}
                      style={{ width: '100%' }}
                      value={searchLevel}
                      onChange={e => setSearchLevel(e.target.value)}
                      options={[
                        { value: 'ALL', label: t.filterAllLevels },
                        { value: 'INFO', label: LEVEL_MAP[lang]?.INFO || 'INFO' },
                        { value: 'WARN', label: LEVEL_MAP[lang]?.WARN || 'WARN' },
                        { value: 'ERROR', label: LEVEL_MAP[lang]?.ERROR || 'ERROR' },
                        { value: 'FATAL', label: LEVEL_MAP[lang]?.FATAL || 'FATAL' }
                      ]}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="search-env" className="form-label" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>{isVi ? 'Môi trường' : 'Environment'}</label>
                    <CustomSelect
                      id="search-env"
                      lang={lang}
                      style={{ width: '100%' }}
                      value={searchEnv}
                      onChange={e => setSearchEnv(e.target.value)}
                      options={[
                        { value: 'ALL', label: isVi ? 'Tất cả môi trường' : 'All environments' },
                        { value: 'production', label: 'Production (PROD)' },
                        { value: 'staging', label: 'Staging (STG)' },
                        { value: 'development', label: 'Development (DEV)' }
                      ]}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>{t.searchFromLabel}</label>
                    <CustomDateTimePicker
                      value={searchFrom}
                      onChange={setSearchFrom}
                      placeholder={isVi ? 'Từ ngày giờ...' : 'From date...'}
                      lang={lang}
                      align="left"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '0.2rem' }}>{t.searchToLabel}</label>
                    <CustomDateTimePicker
                      value={searchTo}
                      onChange={setSearchTo}
                      placeholder={isVi ? 'Đến ngày giờ...' : 'To date...'}
                      lang={lang}
                      align="right"
                    />
                  </div>
                </div>
                {/* Quick Time Range Buttons + Action Buttons */}
                <div className="quick-range-bar" style={{ marginTop: '0.75rem' }}>
                  <span className="quick-range-label">
                    <Clock size={13} style={{ color: 'var(--accent-primary)' }} />
                    {t.quickTimeTitle}
                  </span>
                  <button
                    type="button"
                    className="quick-range-pill"
                    onClick={() => {
                      const to = new Date();
                      const from = new Date(Date.now() - 60 * 60 * 1000);
                      setSearchFrom(toLocalDatetimeInputString(from));
                      setSearchTo(toLocalDatetimeInputString(to));
                      addToast(isVi ? 'Đã chọn mốc thời gian 1h qua' : 'Selected last 1h', 'info');
                    }}
                  >
                    {t.quick1h}
                  </button>
                  <button
                    type="button"
                    className="quick-range-pill"
                    onClick={() => {
                      const to = new Date();
                      const from = new Date(Date.now() - 24 * 60 * 60 * 1000);
                      setSearchFrom(toLocalDatetimeInputString(from));
                      setSearchTo(toLocalDatetimeInputString(to));
                      addToast(isVi ? 'Đã chọn mốc thời gian 24h qua' : 'Selected last 24h', 'info');
                    }}
                  >
                    {t.quick24h}
                  </button>
                  <button
                    type="button"
                    className="quick-range-pill"
                    onClick={() => {
                      const to = new Date();
                      const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
                      setSearchFrom(toLocalDatetimeInputString(from));
                      setSearchTo(toLocalDatetimeInputString(to));
                      addToast(isVi ? 'Đã chọn mốc thời gian 7d qua' : 'Selected last 7d', 'info');
                    }}
                  >
                    {t.quick7d}
                  </button>
                  <button
                    type="button"
                    className="quick-range-pill"
                    onClick={() => {
                      const to = new Date();
                      const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
                      setSearchFrom(toLocalDatetimeInputString(from));
                      setSearchTo(toLocalDatetimeInputString(to));
                      addToast(isVi ? 'Đã chọn mốc thời gian 30d qua' : 'Selected last 30d', 'info');
                    }}
                  >
                    {isVi ? '30d qua' : 'Last 30d'}
                  </button>
                  {(searchFrom || searchTo) && (
                    <button
                      type="button"
                      className="quick-range-pill clear"
                      onClick={() => {
                        setSearchFrom('');
                        setSearchTo('');
                        addToast(isVi ? 'Đã xóa bộ lọc khoảng thời gian' : 'Cleared time range filter', 'info');
                      }}
                    >
                      <RotateCcw size={12} />
                      {t.clearTimeBtn}
                    </button>
                  )}
                  {/* Search + Reset buttons ở bên phải */}
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>
                    <button
                      id="btn-search"
                      className="users-action-pill btn-tone-primary"
                      onClick={() => handleSearch(false)}
                      disabled={searchLoading}
                      aria-busy={searchLoading}
                    >
                      {searchLoading ? (
                        <><RefreshCw size={14} className="spin" /> {isVi ? 'Đang tìm kiếm...' : 'Searching...'}</>
                      ) : (
                        <><Search size={14} /> {t.btnSearch}</>
                      )}
                    </button>
                    <button
                      className="users-action-pill btn-tone-danger"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchLevel('ALL');
                        setSearchEnv('ALL');
                        setSearchFrom('');
                        setSearchTo('');
                        addToast(isVi ? 'Đã đặt lại bộ lọc tìm kiếm' : 'Reset search filters', 'info');
                        handleSearch(false, false, { query: '', level: 'ALL', env: 'ALL', from: '', to: '' });
                      }}
                    >
                      <RotateCcw size={14} /> {isVi ? 'Đặt lại bộ lọc' : 'Reset filters'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Search Results */}
              {searchResults !== null && (
                <div className="card search-results-card" style={{ padding: '1rem 1.25rem' }}>
                  <div className="chart-card-title" style={{ justifyContent: 'space-between', marginBottom: '0.75rem', fontSize: '0.95rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Search size={16} color="var(--accent-primary)" />
                      {isVi
                        ? `Kết quả: ${formatNumberByLang(searchResults.total, lang)} log`
                        : `Results: ${formatNumberByLang(searchResults.total, lang)} logs`}
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button className="users-action-pill btn-tone-teal" onClick={() => handleExportExcel('logs')}>
                        <FileSpreadsheet size={14} /> {isVi ? 'Xuất Excel (.xlsx)' : 'Export Excel'}
                      </button>
                    </div>
                  </div>
                  {searchResults.logs.length > 0 ? (
                    <>
                      <div
                        className="table-container search-table-scroll-container"
                        onScroll={(e) => {
                          const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                          if (scrollTop + clientHeight >= scrollHeight - 35) {
                            if (!searchLoading && hasMoreSearch) {
                              handleSearch(true);
                            }
                          }
                        }}
                      >
                        <table className="log-table">
                          <thead>
                            <tr>
                              <th>{t.colTime}</th>
                              <th>{t.colService}</th>
                              <th>{t.colLevel}</th>
                              <th>{t.colMessage}</th>
                              <th>{t.colScore}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {searchResults.logs.map((log, idx) => {
                              const score = log.anomaly_score ?? 0;
                              return (
                                <tr key={`search-${log.id || log.hash_id || 'log'}-${idx}`} className="clickable-row" onClick={() => setSelectedLog(log)}>
                                  <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                    {formatDateTimeByLang(log.timestamp, lang)}
                                  </td>
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                      <span style={{ fontWeight: 600, color: 'var(--accent-secondary)' }}>{log.service || log.service_name || '—'}</span>
                                      <span className="badge" style={{ fontSize: '0.62rem', padding: '0.08rem 0.3rem', background: (log.environment || 'production') === 'production' ? 'rgba(239,68,68,0.1)' : (log.environment === 'staging' ? 'rgba(245,158,11,0.12)' : 'rgba(59,130,246,0.12)'), color: (log.environment || 'production') === 'production' ? '#ef4444' : (log.environment === 'staging' ? '#f59e0b' : '#3b82f6') }}>
                                        {(log.environment || 'production') === 'production' ? 'PROD' : (log.environment === 'staging' ? 'STG' : 'DEV')}
                                      </span>
                                    </div>
                                  </td>
                                  <td><span className={`badge badge-${(log.level || 'info').toLowerCase()}`}>{LEVEL_MAP[lang]?.[(log.level || 'INFO').toUpperCase()] || log.level || 'INFO'}</span></td>
                                  <td className="log-message">{log.message || log.content || '—'}</td>
                                  <td>
                                    <span style={{ fontWeight: 700, color: score > 0.7 ? 'var(--severity-error)' : score > 0.3 ? 'var(--severity-warn)' : 'var(--text-secondary)' }}>
                                      {(score * 100).toFixed(0)}%
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {searchLoading && (
                          <div style={{ textAlign: 'center', padding: '0.65rem', color: 'var(--text-muted)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', borderTop: '1px solid var(--border-color-subtle)' }}>
                            <RefreshCw size={13} className="spin" /> {isVi ? 'Đang tải thêm dữ liệu...' : 'Loading more results...'}
                          </div>
                        )}
                        {hasMoreSearch && !searchLoading && (
                          <div style={{ textAlign: 'center', padding: '0.5rem', color: 'var(--text-muted)', fontSize: '0.78rem', borderTop: '1px solid var(--border-color-subtle)' }}>
                            {isVi ? 'Cuộn xuống để tải thêm kết quả...' : 'Scroll down to load more...'}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="empty-state">
                      <Search size={32} color="var(--text-muted)" />
                      <p>{isVi ? 'Không tìm thấy kết quả' : 'No results found'}</p>
                      <span>{isVi ? 'Thử điều chỉnh từ khóa hoặc mở rộng khoảng thời gian' : 'Try adjusting keywords or expanding the time range'}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 5: PIPELINE HEALTH & TOPOLOGY ─────────────────────────── */}
          {activeTab === 'pipeline' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Header Card with Overall Status & Action */}
              <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div style={{
                    width: '44px', height: '44px', borderRadius: '12px',
                    background: pipelineHealth?.status === 'HEALTHY' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: pipelineHealth?.status === 'HEALTHY' ? '#10b981' : '#f59e0b',
                    border: `1px solid ${pipelineHealth?.status === 'HEALTHY' ? '#10b981' : '#f59e0b'}`
                  }}>
                    <Cpu size={22} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {isVi ? 'Hạ Tầng Pipeline Xử Lý Dữ Liệu Lớn' : 'Big Data Pipeline Infrastructure'}
                      </h3>
                      <span className={`badge ${pipelineHealth?.status === 'HEALTHY' ? 'badge-info' : 'badge-warn'}`} style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                        {mapHealthStatus(pipelineHealth?.status, lang)}
                      </span>
                    </div>
                    <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {isVi 
                        ? 'Giám sát chuỗi tiếp nhận log, hàng đợi bộ đệm Redis, bộ bóc tách Drain và cụm lưu trữ OpenSearch'
                        : 'Real-time telemetry for log ingestion, Redis buffer queue, Drain parser, and OpenSearch'}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <button
                    type="button"
                    className="users-action-pill btn-tone-primary"
                    onClick={handleGenerateSampleLogs}
                    disabled={isGeneratingLogs}
                  >
                    <Zap size={14} /> {isVi ? 'Bơm 35 Log Mẫu' : 'Inject 35 Logs'}
                  </button>
                  <button
                    type="button"
                    className="users-action-pill btn-tone-cyan"
                    onClick={() => fetchPipelineHealth(true)}
                    disabled={pipelineHealthLoading}
                    title={isVi ? 'Làm mới trạng thái' : 'Refresh'}
                  >
                    <RefreshCw size={14} className={pipelineHealthLoading ? 'spin' : ''} />
                    <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              {/* Pipeline Topology 5 Nodes */}
              <div className="card" style={{ padding: '1.25rem' }}>
                <div className="chart-card-title" style={{ marginBottom: '1.25rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Activity size={18} color="var(--accent-primary)" />
                    {isVi ? 'Sơ Đồ Luồng Xử Lý Dữ Liệu Pipeline' : 'Pipeline Ingestion Topology'}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
                  {/* Node 1 */}
                  <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem' }}>
                      <Server size={18} />
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>{isVi ? '1. Nguồn Log' : '1. Log Sources'}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>Microservices / Syslog</div>
                    <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: sourceHealth.color, fontWeight: 600 }}>
                      {sourceHealth.status === 'OK' ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} {sourceHealth.desc}
                    </div>
                  </div>

                  {/* Node 2 */}
                  <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(2, 132, 199, 0.15)', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem' }}>
                      <Zap size={18} />
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>2. Collector</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>{isVi ? 'Thu nạp Fluent Bit' : 'Fluent Bit Ingest'}</div>
                    <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: collectorHealth.color, fontWeight: 600 }}>
                      {collectorHealth.status === 'OK' ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} {collectorHealth.desc}
                    </div>
                  </div>

                  {/* Node 3 */}
                  <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem' }}>
                      <Layers size={18} />
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>{isVi ? '3. Hàng Đợi Redis' : '3. Redis Queue'}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>{isVi ? 'Bộ đệm BullMQ' : 'BullMQ Buffer'}</div>
                    <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: redisHealth.color, fontWeight: 600 }}>
                      {redisHealth.status === 'OK' ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} {redisHealth.desc}
                    </div>
                  </div>

                  {/* Node 4 */}
                  <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem' }}>
                      <Cpu size={18} />
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>4. {isVi ? 'Bộ Bóc Tách Drain' : 'Drain Parser'}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>{isVi ? 'Mẫu log & Bất thường' : 'Template & Anomaly'}</div>
                    <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: parserHealth.color, fontWeight: 600 }}>
                      {parserHealth.status === 'OK' ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} {parserHealth.desc}
                    </div>
                  </div>

                  {/* Node 5 */}
                  <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem' }}>
                      <Database size={18} />
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>{isVi ? '5. Kho Lưu Trữ' : '5. Storage'}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>{isVi ? 'Cụm OpenSearch' : 'OpenSearch Cluster'}</div>
                    <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: storageHealth.color, fontWeight: 600 }}>
                      {storageHealth.status === 'OK' ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />} {storageHealth.desc}
                    </div>
                  </div>
                </div>
              </div>

              {/* Detailed Metrics Grid 2 Columns */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '1.25rem' }}>
                {/* Column 1: Redis & Queue telemetry */}
                <div className="card" style={{ padding: '1.25rem' }}>
                  <div className="chart-card-title" style={{ marginBottom: '1rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Layers size={17} color="#818cf8" />
                      {isVi ? 'Trạng Thái Hàng Đợi Bộ Đệm (BullMQ & Redis)' : 'BullMQ Queue & Buffer Metrics'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Log đang chờ xử lý:' : 'Waiting Logs:'}</span>
                      <span style={{ fontWeight: 700, color: (pipelineHealth?.queue?.waiting || 0) > 0 ? '#f59e0b' : 'var(--text-primary)' }}>
                        {formatNumberByLang(pipelineHealth?.queue?.waiting ?? 0, lang)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Log đang bóc tách:' : 'Active Logs:'}</span>
                      <span style={{ fontWeight: 700, color: '#0284c7' }}>
                        {formatNumberByLang(pipelineHealth?.queue?.active ?? 0, lang)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Tổng log đã hoàn tất:' : 'Completed Logs:'}</span>
                      <span style={{ fontWeight: 700, color: '#10b981' }}>
                        {formatNumberByLang(pipelineHealth?.queue?.completed ?? 0, lang)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Số lượng log lỗi:' : 'Failed Logs:'}</span>
                      <span style={{ fontWeight: 700, color: (pipelineHealth?.queue?.failed || 0) > 0 ? '#ef4444' : 'var(--text-muted)' }}>
                        {formatNumberByLang(pipelineHealth?.queue?.failed ?? 0, lang)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Column 2: Ingest Throughput & Latency */}
                <div className="card" style={{ padding: '1.25rem' }}>
                  <div className="chart-card-title" style={{ marginBottom: '1rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Zap size={17} color="#06b6d4" />
                      {isVi ? 'Thông Lượng & Độ Trễ Tiếp Nhận' : 'Throughput & Pipeline Latency'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Thông lượng tức thời:' : 'Current Throughput:'}</span>
                      <span style={{ fontWeight: 700, color: '#06b6d4' }}>
                        {pipelineHealth?.throughput?.currentLogsPerSec ?? 0} log/s
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Đỉnh thông lượng đã ghi nhận:' : 'Peak Throughput:'}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {pipelineHealth?.throughput?.peakLogsPerSec ?? 0} log/s
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Độ trễ trung bình bóc tách Drain:' : 'Avg Drain Latency:'}</span>
                      <span style={{ fontWeight: 700, color: '#a855f7' }}>
                        ~{pipelineHealth?.latency?.avgLatencyMs ?? 0} ms
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px' }}>
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{isVi ? 'Cụm bộ nhớ Redis:' : 'Redis In-Memory:'}</span>
                      <span style={{ fontWeight: 600, color: redisHealth.color }}>
                        {pipelineHealth?.redis
                          ? `${pipelineHealth.redis.host}:${pipelineHealth.redis.port} (${redisHealth.status === 'OK' ? (isVi ? 'Đã kết nối' : 'Connected') : (isVi ? 'Mất kết nối' : 'Disconnected')})`
                          : redisHealth.desc}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'templates' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1 }}>
              <div className="card templates-full-card">
                <div className="chart-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Layers size={18} color="var(--accent-secondary)" /> {t.templateTreeTitle}
                    {templates && (
                      <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                        {formatNumberByLang(templates.total, lang)} {isVi ? 'mẫu log' : 'templates'}
                      </span>
                    )}
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      className="users-action-pill btn-tone-cyan"
                      onClick={() => handleRefreshData('templates')}
                      disabled={templatesLoading}
                      aria-label={isVi ? 'Làm mới mẫu log' : 'Refresh templates'}
                    >
                      <RefreshCw size={14} className={templatesLoading ? 'spin' : ''} />
                      <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {templatesLoading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} height="3rem" />)}
                  </div>
                ) : templates && templates.templates.length > 0 ? (
                  (() => {
                    const visibleList = templates.templates.slice(0, displayedTemplatesCount);
                    return (
                      <div
                        className="templates-list-scroll"
                        onScroll={e => {
                          const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
                          if (scrollHeight - scrollTop - clientHeight < 40) {
                            if (displayedTemplatesCount < templates.templates.length) {
                              setDisplayedTemplatesCount(prev => prev + 10);
                            }
                          }
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.2rem 0.5rem', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                          <span>
                            {isVi
                              ? 'Dữ liệu mẫu log khai phá thật từ OpenSearch / SQLite / HDFS / BGL'
                              : 'Live Drain log patterns extracted from OpenSearch / SQLite / HDFS / BGL'}
                          </span>
                          <span style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>
                            {isVi
                              ? `Đang hiển thị ${Math.min(displayedTemplatesCount, templates.templates.length)} / ${templates.templates.length} mẫu`
                              : `Showing ${Math.min(displayedTemplatesCount, templates.templates.length)} / ${templates.templates.length} patterns`}
                          </span>
                        </div>

                        {visibleList.map((tmpl, idx) => (
                          <div key={`tmpl-${tmpl.id || tmpl.template_id || 'tpl'}-${idx}`} className="template-row">
                            <div className="template-id">T{String(idx + 1).padStart(3, '0')}</div>
                            <div className="template-content">
                              <span className="template-pattern">{tmpl.template}</span>
                              <div className="template-meta">
                                <span className={`badge badge-${(tmpl.level || 'info').toLowerCase()}`} style={{ fontSize: '0.7rem' }}>
                                  {LEVEL_MAP[lang]?.[(tmpl.level || 'INFO').toUpperCase()] || tmpl.level}
                                </span>
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{tmpl.service}</span>
                                <span style={{ color: 'var(--accent-primary)', fontSize: '0.78rem' }}>×{formatNumberByLang(tmpl.count, lang)}</span>
                              </div>
                            </div>
                          </div>
                        ))}

                        {displayedTemplatesCount < templates.templates.length && (
                          <div style={{ textAlign: 'center', padding: '0.75rem 0' }}>
                            <button
                              className="users-action-pill btn-tone-cyan"
                              onClick={() => {
                                setDisplayedTemplatesCount(prev => prev + 10);
                                addToast(isVi ? 'Đã tải thêm 10 mẫu log Drain' : 'Loaded 10 more templates', 'info');
                              }}
                            >
                              {isVi
                                ? `Tải thêm 10 mẫu tiếp theo (${displayedTemplatesCount} / ${templates.templates.length})`
                                : `Load 10 more patterns (${displayedTemplatesCount} / ${templates.templates.length})`}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <div className="empty-state" style={{ margin: 'auto' }}>
                    <Layers size={36} color="var(--accent-secondary)" style={{ opacity: 0.8 }} />
                    <p style={{ margin: '0.4rem 0 0.2rem', fontSize: '1rem', fontWeight: 600 }}>
                      {isVi ? 'Chưa có mẫu log Drain nào trong OpenSearch' : 'No Drain templates found in OpenSearch'}
                    </p>
                    <span style={{ maxWidth: '440px', lineHeight: 1.5, marginBottom: '0.9rem' }}>
                      {isVi
                        ? 'OpenSearch đang trực tuyến nhưng chưa ghi nhận mẫu log mới. Bạn có thể bơm nhanh 35 log mẫu để Parser Worker bóc tách Drain.'
                        : 'OpenSearch is online with no extracted patterns yet. Inject 35 sample logs for the Drain worker to mine.'}
                    </span>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ fontSize: '0.84rem', padding: '0.45rem 1.1rem', gap: '0.4rem' }}
                      onClick={async () => {
                        await handleGenerateSampleLogs();
                        setTimeout(() => fetchTemplates(), 1200);
                      }}
                      disabled={isGeneratingLogs}
                    >
                      <Zap size={14} />{' '}
                      {isGeneratingLogs
                        ? (isVi ? 'Đang nạp log mẫu...' : 'Generating sample logs...')
                        : (isVi ? 'Phát sinh 35 log mẫu' : 'Generate 35 sample logs')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── TAB 6: SRE MESSENGER (KÊNH TRAO ĐỔI SRE) ──────────────────── */}
          {activeTab === 'sre-chat' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', height: '100%' }}>
              <SreMessengerModal
                isOpen={true}
                isTabMode={true}
                currentUser={currentUser}
                socket={socketRef.current}
                taggedLog={taggedLogForChat}
                onClearTaggedLog={() => setTaggedLogForChat(null)}
                initialPeer={initialChatPeer}
                onClearInitialPeer={() => setInitialChatPeer(null)}
                onInspectLog={log => setSelectedLog(log)}
                usersRefreshKey={usersRefreshKey}
                unreadByPeer={unreadSreByPeer}
                onMarkPeerRead={markSrePeerRead}
                onActivePeerChange={(peerKey) => {
                  activeSrePeerRef.current = peerKey;
                }}
                lang={lang}
                addToast={addToast}
              />
            </div>
          )}

          {/* ── TAB 7: QUẢN LÝ TÀI KHOẢN (ADMIN INFINITE SCROLL) ───────────── */}
          {activeTab === 'users' && currentUser?.role === 'admin' && (
            <UsersTab
              currentUser={currentUser}
              addToast={addToast}
              lang={lang}
              onUsersChanged={() => setUsersRefreshKey(k => k + 1)}
              onCurrentUserUpdated={(updatedUser) => {
                setCurrentUser(updatedUser);
                try {
                  sessionStorage.setItem('logpulse_auth_user', JSON.stringify(updatedUser));
                } catch {
                  // ignore
                }
              }}
            />
          )}

          {/* ── TAB 8: QUẢN LÝ CRON JOB & KIỂM TOÁN THAO TÁC ────────────────── */}
          {activeTab === 'cron' && currentUser?.role === 'admin' && (
            <CronTab
              configState={configState}
              setConfigState={setConfigState}
              saveConfig={saveConfig}
              handleTriggerDailyDigest={handleTriggerDailyDigest}
              isTriggeringDigest={isTriggeringDigest}
              handleRunRetentionCleanup={handleRunRetentionCleanup}
              isCleaningRetention={isCleaningRetention}
              currentUser={currentUser}
              addToast={addToast}
              lang={lang}
            />
          )}

        </div>
      </main>

      {/* ── MODAL INSPECTION LOG DETAIL (RỘNG RÃI, ĐỒNG BỘ LIGHT/DARK, MẶC ĐỊNH VĂN BẢN) ── */}
      {selectedLog && (
        <div className="modal-overlay" onClick={() => { setSelectedLog(null); setShowRawLogJson(false); }} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '840px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                <Eye size={18} color="var(--accent-primary)" />
                {t.modalLogDetailTitle}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="users-action-pill btn-tone-cyan"
                  style={{ height: '30px', padding: '0 0.7rem', fontSize: '0.75rem' }}
                  onClick={() => setShowRawLogJson(prev => !prev)}
                >
                  <FileText size={13} />
                  <span>{showRawLogJson ? (isVi ? 'Dạng văn bản' : 'Text view') : (isVi ? 'Dữ liệu gốc' : 'Raw view')}</span>
                </button>
                <button
                  className="toast-close"
                  onClick={() => { setSelectedLog(null); setShowRawLogJson(false); }}
                  aria-label={isVi ? 'Đóng chi tiết log' : 'Close log detail'}
                  style={{ position: 'static', background: 'transparent', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', padding: '0.25rem', borderRadius: '6px' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {showRawLogJson ? (
                <pre className="modal-json-box">
                  {JSON.stringify(selectedLog, null, 2)}
                </pre>
              ) : (() => {
                const score = selectedLog.anomaly_score ?? 0;
                const extraEntries = [];
                const flattenEntry = (obj, prefix = '') => {
                  Object.entries(obj || {}).forEach(([k, v]) => {
                    if (['timestamp', 'service', 'service_name', 'level', 'message', 'content', 'anomaly_score'].includes(k) && !prefix) return;
                    const label = prefix ? `${prefix}.${k}` : k;
                    if (v && typeof v === 'object' && !Array.isArray(v)) {
                      flattenEntry(v, label);
                    } else if (v !== undefined && v !== null && v !== '') {
                      extraEntries.push({
                        key: label,
                        value: Array.isArray(v) ? v.join(', ') : String(v)
                      });
                    }
                  });
                };
                flattenEntry(selectedLog);

                return (
                  <>
                    <div className="modal-detail-grid">
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{t.colTime}</div>
                        <div className="modal-detail-value">{formatDateTimeByLang(selectedLog.timestamp, lang)}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{t.colService}</div>
                        <div className="modal-detail-value" style={{ color: 'var(--accent-primary)' }}>
                          {selectedLog.service_name || selectedLog.service || '—'}
                        </div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{t.colLevel}</div>
                        <div className="modal-detail-value">
                          <span className={`badge badge-${(selectedLog.level || 'info').toLowerCase()}`}>
                            {LEVEL_MAP[lang]?.[(selectedLog.level || 'INFO').toUpperCase()] || selectedLog.level || 'INFO'}
                          </span>
                        </div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{t.colScore}</div>
                        <div className="modal-detail-value" style={{ color: score > 0.7 ? 'var(--severity-error)' : score > 0.3 ? 'var(--severity-warn)' : 'var(--accent-primary)' }}>
                          {(score * 100).toFixed(0)}%
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="modal-detail-label" style={{ marginBottom: '0.35rem' }}>{t.colMessage}</div>
                      <div className="modal-text-block" style={{ fontFamily: 'var(--font-mono)' }}>
                        {selectedLog.message || selectedLog.content || '—'}
                      </div>
                    </div>

                    {extraEntries.length > 0 && (
                      <div>
                        <div className="modal-detail-label" style={{ marginBottom: '0.35rem' }}>
                          {isVi ? 'Thông tin thuộc tính bổ sung' : 'Additional attributes'}
                        </div>
                        <div className="modal-kv-list">
                          {extraEntries.map((row, idx) => (
                            <div key={idx} className="modal-kv-row">
                              <span className="modal-kv-key">{row.key}</span>
                              <span className="modal-kv-val">{row.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
              <div style={{ marginTop: '0.25rem' }}>
                <AiExplainButton
                  logEntry={selectedLog}
                  lang={lang}
                  secondaryAction={
                    <button
                      type="button"
                      className="sre-discuss-btn"
                      onClick={() => {
                        setTaggedLogForChat(selectedLog);
                        setActiveTab('sre-chat');
                        setSelectedLog(null);
                        setShowRawLogJson(false);
                        addToast(isVi ? 'Đã đính kèm thẻ log vào Kênh Chat SRE' : 'Log attached to SRE Chat', 'success');
                      }}
                    >
                      <MessageSquare size={14} /> {isVi ? 'Trao đổi trong Chat SRE' : 'Discuss in SRE Chat'}
                    </button>
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL CHI TIẾT SỰ CỐ KHUNG GIỜ HEATMAP ─────────────────────────── */}
      {selectedHeatmapCell && (
        <div className="modal-overlay" onClick={() => setSelectedHeatmapCell(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '840px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <Calendar size={18} color="var(--accent-primary)" />
                {isVi ? 'Chi Tiết Sự Cố:' : 'Incident Details:'} {selectedHeatmapCell.date} ({String(selectedHeatmapCell.hour).padStart(2, '0')}:00 - {String(selectedHeatmapCell.hour).padStart(2, '0')}:59)
                <span className="badge badge-error" style={{ fontSize: '0.72rem' }}>
                  {formatNumberByLang(selectedHeatmapCell.count, lang)} {isVi ? 'lỗi' : 'errors'}
                </span>
              </span>
              <button
                className="toast-close"
                onClick={() => setSelectedHeatmapCell(null)}
                aria-label={isVi ? 'Đóng' : 'Close'}
                style={{ position: 'static', background: 'transparent', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', padding: '0.25rem', borderRadius: '6px' }}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ maxHeight: '420px', overflowY: 'auto' }}>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                {isVi ? 'Danh sách các sự cố lỗi ghi nhận trong khung giờ đã chọn từ hệ thống:' : 'Error incidents recorded in the selected hour:'}
              </p>
              {heatmapCellLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {[1, 2, 3].map(i => <Skeleton key={i} height="3rem" />)}
                </div>
              ) : (() => {
                const cellLogs = heatmapCellLogs.length > 0
                  ? heatmapCellLogs
                  : (anomalies?.anomalies || []).filter(a => {
                      if (!a.timestamp) return false;
                      const d = new Date(a.timestamp);
                      const pad = n => String(n).padStart(2, '0');
                      const dateShort = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
                      const dateFull = `${dateShort}/${d.getFullYear()}`;
                      const dateIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                      const target = selectedHeatmapCell.date;
                      const hour = d.getHours();
                      return (dateShort === target || dateFull === target || dateIso === target) && hour === selectedHeatmapCell.hour;
                    });

                if (cellLogs.length === 0) {
                  return (
                    <div style={{ padding: '1rem', background: 'var(--bg-input)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {isVi
                        ? 'Không tìm thấy bản ghi chi tiết trong khung giờ này (có thể dữ liệu đã được xoay vòng trên OpenSearch).'
                        : 'No detailed records found in this time window.'}
                    </div>
                  );
                }

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {cellLogs.map((log, idx) => (
                      <div
                        key={log.id || idx}
                        style={{
                          padding: '0.65rem 0.85rem',
                          borderRadius: '8px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-color)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.25rem'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem' }}>
                          <span style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{log.service || log.service_name || 'unknown-service'}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            {log.timestamp && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                {new Date(log.timestamp).toLocaleTimeString(getLocaleCode(lang))}
                              </span>
                            )}
                            <span className="badge badge-error" style={{ fontSize: '0.65rem' }}>
                              {LEVEL_MAP[lang]?.[(log.level || 'ERROR').toUpperCase()] || log.level}
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: '0.8rem', fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                          {log.message || log.content}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── AI ASSISTANT FLOATING CHATBOT ──────────────────────────────────── */}
      <AiAssistant
        lang={lang}
        t={t}
        theme={theme}
        currentUser={currentUser}
        kpiStats={kpiStats}
        activeTab={activeTab}
      />

      {/* ── AUTH & LOGIN MODAL ──────────────────────────────────────────────── */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={(u) => {
          setCurrentUser(u);
          setActiveTab('overview');
          setIsReportMenuOpen(true);
          setUnreadSreByPeer({});
          addToast(
            isVi
              ? `Chào mừng ${u.displayName} (${mapRoleLabel(u.role, lang)})`
              : `Welcome ${u.displayName} (${mapRoleLabel(u.role, lang)})`,
            'success'
          );
        }}
        lang={lang}
      />

      {/* ── PIPELINE HEALTH MONITORING WIDGET ───────────────────────────────── */}
      <PipelineHealthWidget
        isOpen={isHealthModalOpen}
        onClose={() => setIsHealthModalOpen(false)}
        lang={lang}
        addToast={addToast}
      />

      {/* ── INCIDENT NOTE & RESOLUTION AUDIT MODAL ───────────────────────── */}
      <IncidentNoteModal
        isOpen={Boolean(noteModalAnomaly)}
        onClose={() => setNoteModalAnomaly(null)}
        anomaly={noteModalAnomaly}
        onAddNote={handleAddIncidentNote}
        onUpdateStatus={handleUpdateAnomalyStatus}
        onAssignIncident={handleAssignIncident}
        currentUser={currentUser}
        lang={lang}
      />

      {/* ── ADMIN SETTINGS & REPORT MODAL ────────────────────────────────────── */}
      <AdminSettingsModal
        isOpen={isAdminSettingsOpen}
        onClose={() => setIsAdminSettingsOpen(false)}
        lang={lang}
        configState={configState}
        setConfigState={setConfigState}
        saveConfig={saveConfig}
        maintenanceState={maintenanceState}
        handleToggleMaintenance={handleToggleMaintenance}
        newKeywordInput={newKeywordInput}
        setNewKeywordInput={setNewKeywordInput}
        handleTriggerDailyDigest={handleTriggerDailyDigest}
        isTriggeringDigest={isTriggeringDigest}
        handleRunRetentionCleanup={handleRunRetentionCleanup}
        isCleaningRetention={isCleaningRetention}
        currentUser={currentUser}
        formatVnDateTime={(ts) => formatDateTimeByLang(ts, lang)}
        handleExportExcel={handleExportExcel}
        backupsList={backupsList}
        isBackingUp={isBackingUp}
        isRestoringBackup={isRestoringBackup}
        handleCreateBackup={handleCreateBackup}
        handleDownloadBackup={handleDownloadBackup}
        handleRestoreBackup={handleRestoreBackup}
        handleRefreshBackups={fetchBackups}
      />

      {/* ── PASSWORD CHANGE MODAL ────────────────────────────────────────────── */}
      <PasswordChangeModal
        isOpen={isPasswordChangeOpen}
        onClose={() => setIsPasswordChangeOpen(false)}
        currentUser={currentUser}
        addToast={addToast}
        lang={lang}
      />

      {/* ── TAB HELP / DOCUMENTATION MODAL ───────────────────────────────────── */}
      <TabHelpModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
        activeTab={activeTab}
        lang={lang}
      />

      {/* ── MOBILE BOTTOM NAVIGATION BAR (5 TAB CỐT LÕI GIỐNG MOBILE APP) ── */}
      <nav className="mobile-bottom-nav" aria-label={isVi ? 'Thanh điều hướng di động' : 'Mobile navigation bar'}>
        {mobileBottomNavItems.map(({ id, icon: Icon, label, badge }) => {
          const isActive = id === 'account' ? (isAdminDropdownOpen || activeTab === 'users' || activeTab === 'cron' || isAdminSettingsOpen || isPasswordChangeOpen) : activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`mobile-tab-item ${isActive ? 'active' : ''}`}
              onClick={() => {
                handleNavClick(id);
                if (id !== 'account') window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label={label}
              title={label}
            >
              <div className="mobile-tab-icon-wrap">
                <Icon size={19} className="mobile-tab-icon" />
                {badge > 0 && (
                  <span className="mobile-tab-badge">{badge > 99 ? '99+' : badge}</span>
                )}
              </div>
              <span className="mobile-tab-label">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
