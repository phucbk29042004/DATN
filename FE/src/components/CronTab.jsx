import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CalendarClock,
  Play,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Search,
  Filter,
  RotateCcw,
  X,
  Eye,
  Database,
  Mail,
  AlertCircle,
  Check
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import { getLocaleCode, formatNumberByLang, mapCronStatus, mapCronJobName, mapAuditAction } from '../i18n.js';
import CustomSelect from './CustomSelect.jsx';
import CustomDateTimePicker from './CustomDateTimePicker.jsx';

function toLocalDateTimeValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseBoundaryMs(val, isEnd = false) {
  if (!val) return null;
  const s = String(val).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? new Date(`${s}${isEnd ? 'T23:59:59' : 'T00:00:00'}`)
    : new Date(s);
  return isNaN(d.getTime()) ? null : d.getTime();
}

const AUDIT_BATCH_SIZE = 15;
const CRON_BATCH_SIZE = 10;

function getToken() {
  return sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
}

function formatDateTimeParts(ts, lang = 'vi') {
  if (!ts) return { date: '—', time: '—', full: '—' };
  const raw = String(ts).trim();
  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw) && !raw.includes('T')
      ? `${raw.replace(' ', 'T')}Z`
      : raw;
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return { date: raw, time: '', full: raw };

  const pad = (n) => String(n).padStart(2, '0');
  const date = d.toLocaleDateString(getLocaleCode(lang), { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return { date, time, full: `${date} ${time}` };
}

function formatPlainValue(val, isVi = true) {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? (isVi ? 'Có / Bật' : 'Yes / Enabled') : (isVi ? 'Không / Tắt' : 'No / Disabled');
  if (Array.isArray(val)) return val.map(item => formatPlainValue(item, isVi)).join(', ') || '—';
  if (typeof val === 'object') {
    return Object.entries(val)
      .map(([k, v]) => `${k}: ${formatPlainValue(v, isVi)}`)
      .join(' · ');
  }
  return String(val);
}

function formatAuditDetails(raw, isVi = true) {
  if (!raw) return '—';
  if (typeof raw === 'object') {
    try {
      return Object.entries(raw)
        .map(([k, v]) => `${k}: ${formatPlainValue(v)}`)
        .join(' · ');
    } catch {
      return String(raw);
    }
  }
  const str = String(raw).trim();
  if (str.startsWith('{') || str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return Object.entries(parsed)
          .map(([k, v]) => `${k}: ${formatPlainValue(v)}`)
          .join(' · ');
      }
      return formatPlainValue(parsed);
    } catch {
      return str;
    }
  }
  return str;
}

function parseDetailEntries(raw) {
  if (!raw) return { mode: 'text', text: '—', entries: [] };
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return {
      mode: 'kv',
      entries: Object.entries(raw).map(([k, v]) => ({ key: k, value: formatPlainValue(v) }))
    };
  }
  const str = String(raw).trim();
  if (str.startsWith('{') || str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const entries = Object.entries(parsed).map(([k, v]) => ({
          key: k,
          value: formatPlainValue(v)
        }));
        if (entries.length > 0) return { mode: 'kv', entries };
      }
      return { mode: 'text', text: formatPlainValue(parsed), entries: [] };
    } catch {
      return { mode: 'text', text: str, entries: [] };
    }
  }
  return { mode: 'text', text: str, entries: [] };
}

function getActionBadgeStyle(action) {
  const act = String(action || '').toUpperCase();
  if (
    act.includes('DELETE') ||
    act.includes('CLEANUP') ||
    act.includes('FAIL') ||
    act.includes('XÓA') ||
    act.includes('DỌN DẸP') ||
    act.includes('THẤT BẠI')
  ) {
    return { bg: 'rgba(239, 68, 68, 0.14)', color: '#dc2626', border: 'rgba(239, 68, 68, 0.3)' };
  }
  if (
    act.includes('CREATE') ||
    act.includes('LOGIN') ||
    act.includes('DIGEST') ||
    act.includes('SUCCESS') ||
    act.includes('TẠO') ||
    act.includes('ĐĂNG NHẬP') ||
    act.includes('BÁO CÁO') ||
    act.includes('THÀNH CÔNG')
  ) {
    return { bg: 'rgba(16, 185, 129, 0.14)', color: '#059669', border: 'rgba(16, 185, 129, 0.3)' };
  }
  if (
    act.includes('UPDATE') ||
    act.includes('CONFIG') ||
    act.includes('AVATAR') ||
    act.includes('MAINTENANCE') ||
    act.includes('CHANGE_PASSWORD') ||
    act.includes('ASSIGN') ||
    act.includes('ADD_INCIDENT') ||
    act.includes('CẬP NHẬT') ||
    act.includes('TẠM NGỪNG') ||
    act.includes('ĐỔI MẬT KHẨU') ||
    act.includes('PHÂN CÔNG') ||
    act.includes('GHI CHÚ')
  ) {
    return { bg: 'rgba(2, 132, 199, 0.14)', color: '#0284c7', border: 'rgba(2, 132, 199, 0.3)' };
  }
  return { bg: 'rgba(100, 116, 139, 0.14)', color: 'var(--text-secondary)', border: 'var(--border-color)' };
}

export default function CronTab({
  configState,
  setConfigState,
  saveConfig,
  handleTriggerDailyDigest,
  isTriggeringDigest,
  handleRunRetentionCleanup,
  isCleaningRetention,
  currentUser,
  addToast,
  lang = 'vi'
}) {
  const isVi = lang === 'vi';
  const [cronHistory, setCronHistory] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [cronLoading, setCronLoading] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [error, setError] = useState(null);

  // Tìm kiếm & bộ lọc inline cho Kiểm toán thao tác
  const [auditSearchInput, setAuditSearchInput] = useState('');
  const [appliedAuditSearch, setAppliedAuditSearch] = useState('');
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [filterAction, setFilterAction] = useState('ALL');
  const [filterActor, setFilterActor] = useState('ALL');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');

  // Infinite scroll & Chi tiết Modal
  const [visibleCronCount, setVisibleCronCount] = useState(CRON_BATCH_SIZE);
  const [visibleAuditCount, setVisibleAuditCount] = useState(AUDIT_BATCH_SIZE);
  const [detailModalData, setDetailModalData] = useState(null);

  const fetchCronHistory = useCallback(async (showToastOnSuccess = false) => {
    setCronLoading(true);
    setError(null);
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const res = await fetch(`${API_BASE}/cron/history?limit=150`, { headers });
      const data = await safeParseJson(
        res,
        isVi ? 'Không thể tải lịch sử thực thi cron' : 'Failed to load cron history'
      );
      if (!res.ok) {
        throw new Error(data.error || (isVi ? `Lỗi tải lịch sử cron (HTTP ${res.status})` : `Failed to load cron history (HTTP ${res.status})`));
      }
      const nextCron = Array.isArray(data.history) ? data.history : [];
      setCronHistory(nextCron);
      if (showToastOnSuccess) {
        addToast(
          isVi
            ? `Đã làm mới ${nextCron.length} lượt thực thi Cron`
            : `Refreshed ${nextCron.length} cron runs`,
          'success'
        );
      }
    } catch (err) {
      setError(err.message);
      if (showToastOnSuccess) addToast(err.message, 'error');
    } finally {
      setCronLoading(false);
    }
  }, [addToast, isVi]);

  const fetchAuditLogs = useCallback(async (showToastOnSuccess = false) => {
    setAuditLoading(true);
    setError(null);
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const res = await fetch(`${API_BASE}/audit/logs?limit=300`, { headers });
      const data = await safeParseJson(
        res,
        isVi ? 'Không thể tải dữ liệu kiểm toán thao tác' : 'Failed to load audit trail'
      );
      if (!res.ok) {
        throw new Error(data.error || (isVi ? `Lỗi tải kiểm toán thao tác (HTTP ${res.status})` : `Failed to load audit trail (HTTP ${res.status})`));
      }
      const nextAudit = Array.isArray(data.logs) ? data.logs : [];
      setAuditLogs(nextAudit);
      if (showToastOnSuccess) {
        addToast(
          isVi
            ? `Đã làm mới ${nextAudit.length} bản ghi kiểm toán thao tác`
            : `Refreshed ${nextAudit.length} audit trail entries`,
          'success'
        );
      }
    } catch (err) {
      setError(err.message);
      if (showToastOnSuccess) addToast(err.message, 'error');
    } finally {
      setAuditLoading(false);
    }
  }, [addToast, isVi]);

  useEffect(() => {
    fetchCronHistory(false);
    fetchAuditLogs(false);
  }, [fetchCronHistory, fetchAuditLogs]);

  useEffect(() => {
    setVisibleAuditCount(AUDIT_BATCH_SIZE);
  }, [appliedAuditSearch, filterAction, filterActor, filterFromDate, filterToDate]);

  const distinctActions = useMemo(() => {
    const set = new Set(auditLogs.map(item => item.hanh_dong).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [auditLogs]);

  const distinctActors = useMemo(() => {
    const set = new Set(auditLogs.map(item => item.ten_nguoi_dung).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = appliedAuditSearch.trim().toLowerCase();
    const fromMs = parseBoundaryMs(filterFromDate, false);
    const toMs = parseBoundaryMs(filterToDate, true);

    return auditLogs.filter(entry => {
      if (filterAction !== 'ALL' && entry.hanh_dong !== filterAction) return false;
      if (filterActor !== 'ALL' && entry.ten_nguoi_dung !== filterActor) return false;

      if (fromMs || toMs) {
        const rawTs = entry.thoi_gian ? String(entry.thoi_gian).trim() : '';
        const norm = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(rawTs) && !rawTs.includes('T')
          ? `${rawTs.replace(' ', 'T')}Z`
          : rawTs;
        const ms = norm ? new Date(norm).getTime() : NaN;
        if (isNaN(ms)) return false;
        if (fromMs && ms < fromMs) return false;
        if (toMs && ms > toMs) return false;
      }

      if (!q) return true;
      const haystack = [
        entry.ten_nguoi_dung,
        entry.hanh_dong,
        mapAuditAction(entry.hanh_dong, lang),
        entry.doi_tuong,
        entry.chi_tiet,
        entry.dia_chi_ip,
        formatDateTimeParts(entry.thoi_gian).full
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [auditLogs, appliedAuditSearch, filterAction, filterActor, filterFromDate, filterToDate, lang]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterAction !== 'ALL') count++;
    if (filterActor !== 'ALL') count++;
    if (filterFromDate) count++;
    if (filterToDate) count++;
    return count;
  }, [filterAction, filterActor, filterFromDate, filterToDate]);

  const visibleCronRows = useMemo(
    () => cronHistory.slice(0, visibleCronCount),
    [cronHistory, visibleCronCount]
  );

  const visibleAuditRows = useMemo(
    () => filteredAuditLogs.slice(0, visibleAuditCount),
    [filteredAuditLogs, visibleAuditCount]
  );

  const handleToggleConfigFlag = async (key, label) => {
    if (currentUser?.role !== 'admin') {
      addToast(
        isVi ? 'Chỉ Quản trị viên mới có thể thay đổi cấu hình tác vụ tự động' : 'Only Admin can toggle scheduled jobs',
        'error'
      );
      return;
    }
    const nextValue = !configState?.[key];
    const nextConfig = { ...configState, [key]: nextValue };
    setConfigState(nextConfig);
    const ok = await saveConfig(nextConfig);
    if (ok === false) {
      setConfigState(configState); // Lưu thất bại: trả công tắc về trạng thái cũ
      return;
    }
    addToast(
      isVi
        ? `${label}: ${nextValue ? 'Đã bật tự động' : 'Đã tạm tắt'}`
        : `${label}: ${nextValue ? 'Enabled' : 'Disabled'}`,
      nextValue ? 'success' : 'info'
    );
    fetchAuditLogs(false);
  };

  const handleRunDigest = async () => {
    addToast(isVi ? 'Đang chạy tác vụ gửi báo cáo tổng hợp 24h...' : 'Running 24h daily digest task...', 'info');
    await handleTriggerDailyDigest();
    await Promise.all([fetchCronHistory(false), fetchAuditLogs(false)]);
  };

  const handleRunCleanup = async () => {
    await handleRunRetentionCleanup();
    await Promise.all([fetchCronHistory(false), fetchAuditLogs(false)]);
  };

  const handleSearchAudit = (e) => {
    if (e) e.preventDefault();
    const trimmed = auditSearchInput.trim();
    setAppliedAuditSearch(trimmed);
    addToast(
      trimmed
        ? (isVi ? `Đang lọc kiểm toán thao tác với từ khóa "${trimmed}"` : `Filtering audit logs by "${trimmed}"`)
        : (isVi ? 'Đang hiển thị danh sách kiểm toán thao tác' : 'Showing audit trail records'),
      'info'
    );
  };

  const handleShowAllAudit = () => {
    setAuditSearchInput('');
    setAppliedAuditSearch('');
    setFilterAction('ALL');
    setFilterActor('ALL');
    setFilterFromDate('');
    setFilterToDate('');
    setVisibleAuditCount(AUDIT_BATCH_SIZE);
    addToast(
      isVi ? `Đang hiển thị tất cả ${auditLogs.length} bản ghi kiểm toán` : `Showing all ${auditLogs.length} audit records`,
      'info'
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── HÀNG 1: 2 TÁC VỤ CRON CHÍNH ─────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        {/* Daily Digest */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
              <div style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'rgba(2, 132, 199, 0.12)',
                border: '1px solid rgba(2, 132, 199, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
                flexShrink: 0
              }}>
                <Mail size={19} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {isVi ? 'Báo cáo tổng hợp hàng ngày' : 'Daily Digest Report'}
                </h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {isVi
                    ? 'Tự động thống kê sự kiện bất thường 24h qua và gửi email báo cáo tổng hợp hằng ngày vào 08:00 mỗi ngày.'
                    : 'Automatically summarizes 24h anomaly events and emails a daily digest every day at 08:00.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleConfigFlag('dailyDigestEnabled', isVi ? 'Báo cáo tổng hợp' : 'Daily Digest')}
              className="users-action-pill"
              style={{
                height: '30px',
                borderRadius: 999,
                padding: '0 0.75rem',
                fontSize: '0.74rem',
                color: configState?.dailyDigestEnabled ? '#059669' : '#d97706',
                borderColor: configState?.dailyDigestEnabled ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)',
                background: configState?.dailyDigestEnabled ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)'
              }}
            >
              {configState?.dailyDigestEnabled ? (isVi ? 'Đang bật' : 'Enabled') : (isVi ? 'Đang tắt' : 'Disabled')}
            </button>
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid var(--border-color-subtle)'
          }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <Clock size={14} color="#0284c7" /> {isVi ? 'Lịch chạy:' : 'Schedule:'}{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{isVi ? '08:00 hàng ngày' : '08:00 daily'}</strong>
            </span>
            <button
              type="button"
              className="users-action-pill btn-tone-primary"
              onClick={handleRunDigest}
              disabled={isTriggeringDigest}
            >
              {isTriggeringDigest ? <RefreshCw size={14} className="spin" /> : <Play size={14} />}
              <span>{isTriggeringDigest ? (isVi ? 'Đang gửi...' : 'Sending...') : (isVi ? 'Chạy ngay' : 'Run now')}</span>
            </button>
          </div>
        </div>

        {/* Data Retention */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
              <div style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#d97706',
                flexShrink: 0
              }}>
                <Database size={19} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {isVi ? 'Tự động dọn dẹp log lưu trữ' : 'Automated Log Retention Cleanup'}
                </h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {isVi
                    ? 'Giải phóng dung lượng OpenSearch bằng cách xóa log quá hạn lưu trữ theo chính sách.'
                    : 'Frees OpenSearch storage by pruning archived logs older than the retention window.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleConfigFlag('autoCleanupEnabled', isVi ? 'Dọn dẹp log lưu trữ' : 'Data Retention')}
              className="users-action-pill"
              style={{
                height: '30px',
                borderRadius: 999,
                padding: '0 0.75rem',
                fontSize: '0.74rem',
                color: configState?.autoCleanupEnabled ? '#059669' : '#d97706',
                borderColor: configState?.autoCleanupEnabled ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)',
                background: configState?.autoCleanupEnabled ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)'
              }}
            >
              {configState?.autoCleanupEnabled ? (isVi ? 'Đang bật' : 'Enabled') : (isVi ? 'Đang tắt' : 'Disabled')}
            </button>
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid var(--border-color-subtle)'
          }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <CalendarClock size={14} color="#d97706" /> {isVi ? 'Giữ dữ liệu:' : 'Retention:'}{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {configState?.retentionDays || 30} {isVi ? 'ngày' : 'days'}
              </strong>
            </span>
            <button
              type="button"
              className="users-action-pill btn-tone-danger"
              onClick={handleRunCleanup}
              disabled={isCleaningRetention}
            >
              {isCleaningRetention ? <RefreshCw size={14} className="spin" /> : <Trash2 size={14} />}
              <span>{isCleaningRetention ? (isVi ? 'Đang dọn dẹp...' : 'Cleaning...') : (isVi ? 'Dọn dẹp ngay' : 'Cleanup now')}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.75rem 1rem',
          borderRadius: 10,
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          color: '#dc2626',
          fontSize: '0.84rem'
        }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── HÀNG 2: LỊCH SỬ THỰC THI CRON (ĐỘC LẬP REFRESH) ───────────────── */}
      <div className="card" style={{ padding: '1rem 1.25rem' }}>
        <div className="chart-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <CalendarClock size={18} color="#0284c7" />
            <span>{isVi ? 'Lịch sử thực thi Cron' : 'Cron Execution History'}</span>
            <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
              {cronHistory.length} {isVi ? 'lượt' : 'runs'}
            </span>
          </span>
          <button
            type="button"
            className="users-action-pill btn-tone-cyan"
            onClick={() => fetchCronHistory(true)}
            disabled={cronLoading}
          >
            <RefreshCw size={14} className={cronLoading ? 'spin' : ''} />
            <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>

        <div
          className="users-table-wrap"
          style={{ maxHeight: '300px' }}
          onScroll={(e) => {
            const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
            if (scrollHeight - scrollTop - clientHeight < 48 && visibleCronCount < cronHistory.length) {
              setVisibleCronCount(prev => prev + CRON_BATCH_SIZE);
            }
          }}
        >
          <table className="users-table">
            <thead>
              <tr>
                <th>{isVi ? 'NGÀY & GIỜ CHẠY' : 'EXECUTED AT'}</th>
                <th>{isVi ? 'TÊN TÁC VỤ' : 'JOB NAME'}</th>
                <th>{isVi ? 'TRẠNG THÁI' : 'STATUS'}</th>
                <th>{isVi ? 'THỜI LƯỢNG' : 'DURATION'}</th>
                <th>{isVi ? 'KẾT QUẢ' : 'RESULT'}</th>
                <th style={{ textAlign: 'center', width: 76 }}>{isVi ? 'XEM' : 'VIEW'}</th>
              </tr>
            </thead>
            <tbody>
              {visibleCronRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                    {cronLoading
                      ? (isVi ? 'Đang tải lịch sử cron...' : 'Loading cron history...')
                      : (isVi ? 'Chưa ghi nhận lượt chạy cron nào' : 'No cron execution records yet')}
                  </td>
                </tr>
              ) : (
                visibleCronRows.map((item) => {
                  const dt = formatDateTimeParts(item.thoi_gian_chay, lang);
                  const isOk = item.trang_thai === 'SUCCESS' || item.trang_thai === 'COMPLETED';
                  return (
                    <tr
                      key={`cron-${item.id}`}
                      onClick={() => {
                        setDetailModalData({ type: 'cron', item });
                        addToast(isVi ? `Đang xem chi tiết lượt chạy "${mapCronJobName(item.ten_tac_vu, lang)}"` : `Viewing cron run "${mapCronJobName(item.ten_tac_vu, lang)}"`, 'info');
                      }}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.81rem' }}>{dt.date}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{dt.time}</div>
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{mapCronJobName(item.ten_tac_vu, lang)}</td>
                      <td>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.2rem 0.55rem',
                            borderRadius: 6,
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            background: isOk ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                            color: isOk ? '#059669' : '#dc2626',
                            border: `1px solid ${isOk ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                          }}
                        >
                          {isOk ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {mapCronStatus(item.trang_thai, lang)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                        {item.thoi_luong_ms != null ? `${formatNumberByLang(item.thoi_luong_ms, lang)} ms` : '—'}
                      </td>
                      <td style={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {item.ket_qua || '—'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="user-action-btn view"
                          title={isVi ? 'Xem chi tiết' : 'View details'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailModalData({ type: 'cron', item });
                            addToast(isVi ? `Đang xem chi tiết lượt chạy "${mapCronJobName(item.ten_tac_vu, lang)}"` : `Viewing cron run "${mapCronJobName(item.ten_tac_vu, lang)}"`, 'info');
                          }}
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── HÀNG 3: KIỂM TOÁN THAO TÁC HỆ THỐNG (ĐỘC LẬP REFRESH + INLINE FILTER) ── */}
      <div className="card" style={{ padding: '1rem 1.25rem' }}>
        <div className="chart-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={18} color="#0284c7" />
            <span>{isVi ? 'Kiểm toán thao tác hệ thống' : 'System Operation Audit Trail'}</span>
            <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
              {filteredAuditLogs.length} / {auditLogs.length} {isVi ? 'bản ghi' : 'records'}
            </span>
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {isVi ? 'Nhấp vào từng dòng để xem chi tiết thao tác & thông số đầy đủ' : 'Click any row to inspect full operation details'}
          </span>
        </div>

        {/* Thanh tìm kiếm + nút chức năng đồng bộ chiều cao & màu sắc */}
        <form onSubmit={handleSearchAudit} className="users-toolbar-row" style={{ marginBottom: '0.9rem' }}>
          <div className="search-input-wrapper" style={{ flex: '1 1 260px', minWidth: 220 }}>
            <Search size={15} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder={isVi ? 'Tìm theo người thực hiện, hành động, đối tượng, IP...' : 'Search by actor, action, target, IP...'}
              value={auditSearchInput}
              onChange={(e) => setAuditSearchInput(e.target.value)}
            />
            {auditSearchInput && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setAuditSearchInput('');
                  setAppliedAuditSearch('');
                  addToast(isVi ? 'Đã xóa từ khóa tìm kiếm kiểm toán' : 'Cleared audit search query', 'info');
                }}
                aria-label={isVi ? 'Xóa từ khóa' : 'Clear'}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="users-toolbar-actions">
            <button type="submit" className="users-action-pill btn-tone-primary">
              <Search size={14} />
              <span>{isVi ? 'Tìm kiếm' : 'Search'}</span>
            </button>
            <button
              type="button"
              className={`users-action-pill btn-tone-filter ${filterPanelOpen || activeFilterCount > 0 ? 'filter-active' : ''}`}
              onClick={() => {
                const next = !filterPanelOpen;
                setFilterPanelOpen(next);
                addToast(
                  next
                    ? (isVi ? 'Đã mở bộ lọc kiểm toán thao tác' : 'Opened audit trail filters')
                    : (isVi ? 'Đã thu gọn bộ lọc kiểm toán thao tác' : 'Collapsed audit trail filters'),
                  'info'
                );
              }}
            >
              <Filter size={14} />
              <span>
                {isVi ? 'Bộ lọc' : 'Filters'}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>
            <button type="button" className="users-action-pill btn-tone-teal" onClick={handleShowAllAudit}>
              <RotateCcw size={14} />
              <span>{isVi ? 'Xem tất cả' : 'View all'}</span>
            </button>
            <button
              type="button"
              className="users-action-pill btn-tone-cyan"
              onClick={() => fetchAuditLogs(true)}
              disabled={auditLoading}
            >
              <RefreshCw size={14} className={auditLoading ? 'spin' : ''} />
              <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
            </button>
          </div>
        </form>

        {/* Form bộ lọc xổ xuống bên dưới thanh công cụ */}
        {filterPanelOpen && (
          <div className="inline-filter-panel" style={{ marginBottom: '0.9rem' }}>
            <div className="inline-filter-grid">
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                  {isVi ? 'Hành động' : 'Action'}
                </label>
                <CustomSelect
                  lang={lang}
                  style={{ width: '100%' }}
                  value={filterAction}
                  onChange={e => setFilterAction(e.target.value)}
                  options={distinctActions.map(act => ({
                    value: act,
                    label: act === 'ALL' ? (isVi ? 'Tất cả hành động' : 'All actions') : mapAuditAction(act, lang)
                  }))}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                  {isVi ? 'Người thực hiện' : 'Performed by'}
                </label>
                <CustomSelect
                  style={{ width: '100%' }}
                  value={filterActor}
                  onChange={e => setFilterActor(e.target.value)}
                  options={distinctActors.map(actor => ({
                    value: actor,
                    label: actor === 'ALL' ? (isVi ? 'Tất cả tài khoản' : 'All accounts') : actor
                  }))}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                  {isVi ? 'Từ ngày giờ' : 'From date & time'}
                </label>
                <CustomDateTimePicker
                  value={filterFromDate}
                  onChange={setFilterFromDate}
                  placeholder={isVi ? 'Từ ngày giờ...' : 'From date & time...'}
                  lang={lang}
                  align="left"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                  {isVi ? 'Đến ngày giờ' : 'To date & time'}
                </label>
                <CustomDateTimePicker
                  value={filterToDate}
                  onChange={setFilterToDate}
                  placeholder={isVi ? 'Đến ngày giờ...' : 'To date & time...'}
                  lang={lang}
                  align="right"
                />
              </div>
            </div>

            <div className="quick-range-bar">
              <span className="quick-range-label">
                <Clock size={13} color="var(--accent-primary)" />
                {isVi ? 'Chọn nhanh khoảng thời gian:' : 'Quick range:'}
              </span>
              {[
                { id: '1h', ms: 60 * 60 * 1000, vi: '1 giờ qua', en: 'Last 1h' },
                { id: '24h', ms: 24 * 60 * 60 * 1000, vi: '24 giờ qua', en: 'Last 24h' },
                { id: '7d', ms: 7 * 24 * 60 * 60 * 1000, vi: '7 ngày qua', en: 'Last 7d' },
                { id: '30d', ms: 30 * 24 * 60 * 60 * 1000, vi: '30 ngày qua', en: 'Last 30d' }
              ].map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  className="quick-range-pill"
                  onClick={() => {
                    const now = new Date();
                    setFilterFromDate(toLocalDateTimeValue(new Date(now.getTime() - preset.ms)));
                    setFilterToDate(toLocalDateTimeValue(now));
                    addToast(isVi ? `Đã chọn lọc ${preset.vi}` : `Selected ${preset.en}`, 'info');
                  }}
                >
                  {isVi ? preset.vi : preset.en}
                </button>
              ))}
              {(filterFromDate || filterToDate) && (
                <button
                  type="button"
                  className="quick-range-pill clear"
                  onClick={() => {
                    setFilterFromDate('');
                    setFilterToDate('');
                    addToast(isVi ? 'Đã xóa khoảng thời gian' : 'Cleared date range', 'info');
                  }}
                >
                  <RotateCcw size={12} /> {isVi ? 'Xóa ngày' : 'Clear dates'}
                </button>
              )}
            </div>

            <div className="inline-filter-footer">
              <button
                type="button"
                className="users-action-pill btn-tone-danger"
                onClick={handleShowAllAudit}
              >
                <RotateCcw size={13} />
                <span>{isVi ? 'Đặt lại' : 'Reset'}</span>
              </button>
              <button
                type="button"
                className="users-action-pill btn-tone-primary"
                onClick={() => {
                  setFilterPanelOpen(false);
                  addToast(
                    isVi ? `Đang hiển thị ${filteredAuditLogs.length} bản ghi kiểm toán phù hợp` : `Showing ${filteredAuditLogs.length} matching audit records`,
                    'success'
                  );
                }}
              >
                <Check size={14} />
                <span>{isVi ? 'Áp dụng & Thu gọn' : 'Apply & Collapse'}</span>
              </button>
            </div>
          </div>
        )}

        <div
          className="users-table-wrap"
          style={{ maxHeight: '460px' }}
          onScroll={(e) => {
            const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
            if (scrollHeight - scrollTop - clientHeight < 60 && visibleAuditCount < filteredAuditLogs.length) {
              setVisibleAuditCount(prev => prev + AUDIT_BATCH_SIZE);
            }
          }}
        >
          <table className="users-table">
            <thead>
              <tr>
                <th>{isVi ? 'NGÀY & GIỜ' : 'DATE & TIME'}</th>
                <th>{isVi ? 'NGƯỜI THỰC HIỆN' : 'PERFORMED BY'}</th>
                <th>{isVi ? 'HÀNH ĐỘNG' : 'ACTION'}</th>
                <th>{isVi ? 'ĐỐI TƯỢNG' : 'TARGET'}</th>
                <th>{isVi ? 'CHI TIẾT THAO TÁC' : 'OPERATION DETAILS'}</th>
                <th>{isVi ? 'ĐỊA CHỈ IP' : 'IP ADDRESS'}</th>
                <th style={{ textAlign: 'center', width: 76 }}>{isVi ? 'XEM' : 'VIEW'}</th>
              </tr>
            </thead>
            <tbody>
              {visibleAuditRows.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-muted)' }}>
                    {auditLoading
                      ? (isVi ? 'Đang tải nhật ký kiểm toán...' : 'Loading audit trail...')
                      : (isVi ? 'Không có bản ghi kiểm toán thao tác phù hợp' : 'No matching audit records found')}
                  </td>
                </tr>
              ) : (
                visibleAuditRows.map((entry) => {
                  const dt = formatDateTimeParts(entry.thoi_gian, lang);
                  const badgeStyle = getActionBadgeStyle(entry.hanh_dong);
                  return (
                    <tr
                      key={`audit-${entry.id}`}
                      onClick={() => {
                        setDetailModalData({ type: 'audit', item: entry });
                        addToast(isVi ? `Đang xem chi tiết thao tác #${entry.id}` : `Viewing operation #${entry.id}`, 'info');
                      }}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.81rem' }}>{dt.date}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontFamily: 'monospace', fontWeight: 600 }}>
                          {dt.time}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                        {entry.ten_nguoi_dung || (isVi ? 'Hệ thống' : 'System')}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '0.2rem 0.55rem',
                            borderRadius: 6,
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            background: badgeStyle.bg,
                            color: badgeStyle.color,
                            border: `1px solid ${badgeStyle.border}`
                          }}
                        >
                          {mapAuditAction(entry.hanh_dong, lang)}
                        </span>
                      </td>
                      <td style={{ fontWeight: 500, color: 'var(--text-secondary)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {entry.doi_tuong || '—'}
                      </td>
                      <td style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {formatAuditDetails(entry.chi_tiet, isVi)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {entry.dia_chi_ip || '127.0.0.1'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="user-action-btn view"
                          title={isVi ? 'Xem chi tiết thao tác' : 'View operation details'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailModalData({ type: 'audit', item: entry });
                            addToast(isVi ? `Đang xem chi tiết thao tác #${entry.id}` : `Viewing operation #${entry.id}`, 'info');
                          }}
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {visibleAuditCount < filteredAuditLogs.length && (
          <div style={{ textAlign: 'center', marginTop: '0.75rem' }}>
            <button
              type="button"
              className="users-action-pill btn-tone-cyan"
              onClick={() => {
                setVisibleAuditCount(prev => prev + AUDIT_BATCH_SIZE);
                addToast(isVi ? 'Đã tải thêm bản ghi kiểm toán thao tác' : 'Loaded more audit records', 'info');
              }}
            >
              {isVi ? 'Tải thêm' : 'Load more'} ({visibleAuditCount} / {filteredAuditLogs.length})
            </button>
          </div>
        )}
      </div>

      {/* ── MODAL CHI TIẾT CRON / AUDIT (HIỂN THỊ DẠNG VĂN BẢN RỘNG RÃI) ──── */}
      {detailModalData && (
        <div className="modal-overlay" onClick={() => setDetailModalData(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '760px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                <Eye size={17} color="var(--accent-primary)" />
                {detailModalData.type === 'cron'
                  ? (isVi ? `Chi tiết lượt chạy Cron #${detailModalData.item.id}` : `Cron Run Details #${detailModalData.item.id}`)
                  : (isVi ? `Chi tiết kiểm toán thao tác #${detailModalData.item.id}` : `Audit Operation Details #${detailModalData.item.id}`)}
              </span>
              <button type="button" className="toast-close" onClick={() => setDetailModalData(null)} aria-label={isVi ? 'Đóng' : 'Close'}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {detailModalData.type === 'cron' ? (() => {
                const parsedResult = parseDetailEntries(detailModalData.item.ket_qua);
                return (
                  <>
                    <div className="modal-detail-grid">
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Tên tác vụ' : 'Job name'}</div>
                        <div className="modal-detail-value">{mapCronJobName(detailModalData.item.ten_tac_vu, lang)}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Thời gian thực thi' : 'Executed at'}</div>
                        <div className="modal-detail-value">{formatDateTimeParts(detailModalData.item.thoi_gian_chay, lang).full}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Trạng thái' : 'Status'}</div>
                        <div className="modal-detail-value" style={{ color: 'var(--accent-primary)' }}>{mapCronStatus(detailModalData.item.trang_thai, lang)}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Thời lượng xử lý' : 'Duration'}</div>
                        <div className="modal-detail-value" style={{ fontFamily: 'monospace' }}>
                          {detailModalData.item.thoi_luong_ms != null ? `${formatNumberByLang(detailModalData.item.thoi_luong_ms, lang)} ms` : '—'}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="modal-detail-label" style={{ marginBottom: '0.4rem' }}>{isVi ? 'Nội dung kết quả' : 'Execution result'}</div>
                      {parsedResult.mode === 'kv' ? (
                        <div className="modal-kv-list">
                          {parsedResult.entries.map((row, idx) => (
                            <div key={idx} className="modal-kv-row">
                              <span className="modal-kv-key">{row.key}</span>
                              <span className="modal-kv-val">{row.value}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="modal-text-block">{parsedResult.text}</div>
                      )}
                    </div>
                  </>
                );
              })() : (() => {
                const parsedDetails = parseDetailEntries(detailModalData.item.chi_tiet);
                return (
                  <>
                    <div className="modal-detail-grid">
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Ngày & Giờ thực hiện' : 'Date & Time'}</div>
                        <div className="modal-detail-value">{formatDateTimeParts(detailModalData.item.thoi_gian, lang).full}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Người thực hiện' : 'Performed by'}</div>
                        <div className="modal-detail-value">{detailModalData.item.ten_nguoi_dung || (isVi ? 'Hệ thống' : 'System')}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Hành động' : 'Action'}</div>
                        <div className="modal-detail-value" style={{ color: 'var(--accent-primary)' }}>{mapAuditAction(detailModalData.item.hanh_dong, lang)}</div>
                      </div>
                      <div className="modal-detail-card">
                        <div className="modal-detail-label">{isVi ? 'Đối tượng & Địa chỉ IP' : 'Target & IP Address'}</div>
                        <div className="modal-detail-value">
                          {detailModalData.item.doi_tuong || '—'} · <span style={{ fontFamily: 'monospace' }}>{detailModalData.item.dia_chi_ip || '127.0.0.1'}</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="modal-detail-label" style={{ marginBottom: '0.4rem' }}>{isVi ? 'Chi tiết thao tác' : 'Operation details'}</div>
                      {parsedDetails.mode === 'kv' ? (
                        <div className="modal-kv-list">
                          {parsedDetails.entries.map((row, idx) => (
                            <div key={idx} className="modal-kv-row">
                              <span className="modal-kv-key">{row.key}</span>
                              <span className="modal-kv-val">{row.value}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="modal-text-block">{parsedDetails.text}</div>
                      )}
                    </div>
                  </>
                );
              })()}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="users-action-pill btn-tone-primary" onClick={() => setDetailModalData(null)}>
                  {isVi ? 'Đóng' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
