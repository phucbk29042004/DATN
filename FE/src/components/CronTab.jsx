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
  AlertCircle
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import CustomSelect from './CustomSelect.jsx';

const AUDIT_BATCH_SIZE = 15;
const CRON_BATCH_SIZE = 10;

function getToken() {
  return sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
}

function formatDateTimeParts(ts) {
  if (!ts) return { date: '—', time: '—', full: '—' };
  const raw = String(ts).trim();
  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw) && !raw.includes('T')
      ? `${raw.replace(' ', 'T')}Z`
      : raw;
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return { date: raw, time: '', full: raw };

  const pad = (n) => String(n).padStart(2, '0');
  const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return { date, time, full: `${date} ${time}` };
}

function formatAuditDetails(raw) {
  if (!raw) return '—';
  if (typeof raw === 'object') {
    try {
      return Object.entries(raw)
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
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
          .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
          .join(' · ');
      }
      return JSON.stringify(parsed);
    } catch {
      return str;
    }
  }
  return str;
}

function prettyAuditDetails(raw) {
  if (!raw) return '—';
  if (typeof raw === 'object') return JSON.stringify(raw, null, 2);
  const str = String(raw).trim();
  if (str.startsWith('{') || str.startsWith('[')) {
    try {
      return JSON.stringify(JSON.parse(str), null, 2);
    } catch {
      return str;
    }
  }
  return str;
}

function getActionBadgeStyle(action) {
  const act = String(action || '').toUpperCase();
  if (act.includes('DELETE') || act.includes('CLEANUP') || act.includes('FAIL')) {
    return { bg: 'rgba(239, 68, 68, 0.14)', color: '#dc2626', border: 'rgba(239, 68, 68, 0.3)' };
  }
  if (act.includes('CREATE') || act.includes('LOGIN') || act.includes('DIGEST') || act.includes('SUCCESS')) {
    return { bg: 'rgba(16, 185, 129, 0.14)', color: '#059669', border: 'rgba(16, 185, 129, 0.3)' };
  }
  if (act.includes('UPDATE') || act.includes('CONFIG') || act.includes('AVATAR') || act.includes('MAINTENANCE')) {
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Tìm kiếm & bộ lọc Kiểm toán thao tác
  const [auditSearchInput, setAuditSearchInput] = useState('');
  const [appliedAuditSearch, setAppliedAuditSearch] = useState('');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [filterAction, setFilterAction] = useState('ALL');
  const [filterActor, setFilterActor] = useState('ALL');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');

  // Infinite scroll & Chi tiết Modal
  const [visibleCronCount, setVisibleCronCount] = useState(CRON_BATCH_SIZE);
  const [visibleAuditCount, setVisibleAuditCount] = useState(AUDIT_BATCH_SIZE);
  const [detailModalData, setDetailModalData] = useState(null);

  const fetchHistoryAndAudit = useCallback(async (showToastOnSuccess = false) => {
    setLoading(true);
    setError(null);
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    try {
      const [cronRes, auditRes] = await Promise.all([
        fetch(`${API_BASE}/cron/history?limit=150`, { headers }),
        fetch(`${API_BASE}/audit/logs?limit=300`, { headers })
      ]);

      const cronData = await safeParseJson(cronRes, 'Không thể tải lịch sử thực thi cron');
      const auditData = await safeParseJson(auditRes, 'Không thể tải dữ liệu kiểm toán thao tác');

      if (!cronRes.ok) throw new Error(cronData.error || `Lỗi tải lịch sử cron (HTTP ${cronRes.status})`);
      if (!auditRes.ok) throw new Error(auditData.error || `Lỗi tải kiểm toán thao tác (HTTP ${auditRes.status})`);

      const nextCron = Array.isArray(cronData.history) ? cronData.history : [];
      const nextAudit = Array.isArray(auditData.logs) ? auditData.logs : [];
      setCronHistory(nextCron);
      setAuditLogs(nextAudit);

      if (showToastOnSuccess) {
        addToast(
          isVi
            ? `Đã làm mới ${nextCron.length} tác vụ cron và ${nextAudit.length} bản ghi kiểm toán`
            : `Refreshed ${nextCron.length} cron runs and ${nextAudit.length} audit entries`,
          'success'
        );
      }
    } catch (err) {
      setError(err.message);
      if (showToastOnSuccess) addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, isVi]);

  useEffect(() => {
    fetchHistoryAndAudit(false);
  }, [fetchHistoryAndAudit]);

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
    const fromMs = filterFromDate ? new Date(`${filterFromDate}T00:00:00`).getTime() : null;
    const toMs = filterToDate ? new Date(`${filterToDate}T23:59:59`).getTime() : null;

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
  }, [auditLogs, appliedAuditSearch, filterAction, filterActor, filterFromDate, filterToDate]);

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
      addToast('Chỉ Quản trị viên mới có thể thay đổi cấu hình tác vụ tự động', 'error');
      return;
    }
    const nextValue = !configState?.[key];
    const nextConfig = { ...configState, [key]: nextValue };
    setConfigState(nextConfig);
    await saveConfig(nextConfig);
    addToast(
      `${label}: ${nextValue ? 'Đã bật tự động' : 'Đã tạm tắt'}`,
      nextValue ? 'success' : 'info'
    );
    fetchHistoryAndAudit(false);
  };

  const handleRunDigest = async () => {
    addToast('Đang chạy tác vụ tổng hợp báo cáo Daily Digest 24h...', 'info');
    await handleTriggerDailyDigest();
    fetchHistoryAndAudit(false);
  };

  const handleRunCleanup = async () => {
    await handleRunRetentionCleanup();
    fetchHistoryAndAudit(false);
  };

  const handleSearchAudit = (e) => {
    if (e) e.preventDefault();
    const trimmed = auditSearchInput.trim();
    setAppliedAuditSearch(trimmed);
    addToast(
      trimmed
        ? `Đang lọc kiểm toán thao tác với từ khóa "${trimmed}"`
        : 'Đang hiển thị danh sách kiểm toán thao tác',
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
    addToast(`Đang hiển thị tất cả ${auditLogs.length} bản ghi kiểm toán`, 'success');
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
                  Báo cáo tổng hợp hàng ngày (Daily Digest)
                </h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Tự động thống kê log bất thường 24h qua và gửi email báo cáo vào 08:00 mỗi ngày.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleConfigFlag('dailyDigestEnabled', 'Daily Digest')}
              className="toggle-btn"
              style={{
                borderRadius: 999,
                padding: '0.28rem 0.72rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: configState?.dailyDigestEnabled ? '#059669' : '#d97706',
                borderColor: configState?.dailyDigestEnabled ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)',
                background: configState?.dailyDigestEnabled ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                flexShrink: 0
              }}
            >
              {configState?.dailyDigestEnabled ? 'Đang bật' : 'Đang tắt'}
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
              <Clock size={14} color="#0284c7" /> Lịch chạy: <strong style={{ color: 'var(--text-primary)' }}>08:00 hàng ngày</strong>
            </span>
            <button
              type="button"
              className="btn-primary"
              style={{ fontSize: '0.82rem', padding: '0.42rem 0.9rem' }}
              onClick={handleRunDigest}
              disabled={isTriggeringDigest}
            >
              {isTriggeringDigest ? <RefreshCw size={14} className="spin" /> : <Play size={14} />}
              {isTriggeringDigest ? 'Đang gửi...' : 'Chạy ngay'}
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
                  Tự động dọn dẹp log lưu trữ (Data Retention)
                </h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Giải phóng dung lượng OpenSearch bằng cách xóa log quá hạn lưu trữ theo chính sách.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleConfigFlag('autoCleanupEnabled', 'Data Retention')}
              className="toggle-btn"
              style={{
                borderRadius: 999,
                padding: '0.28rem 0.72rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: configState?.autoCleanupEnabled ? '#059669' : '#d97706',
                borderColor: configState?.autoCleanupEnabled ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)',
                background: configState?.autoCleanupEnabled ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                flexShrink: 0
              }}
            >
              {configState?.autoCleanupEnabled ? 'Đang bật' : 'Đang tắt'}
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
              <CalendarClock size={14} color="#d97706" /> Giữ dữ liệu: <strong style={{ color: 'var(--text-primary)' }}>{configState?.retentionDays || 30} ngày</strong>
            </span>
            <button
              type="button"
              className="toggle-btn"
              style={{
                fontSize: '0.82rem',
                padding: '0.42rem 0.9rem',
                borderColor: 'rgba(239, 68, 68, 0.45)',
                color: '#dc2626',
                background: 'rgba(239, 68, 68, 0.08)',
                fontWeight: 600
              }}
              onClick={handleRunCleanup}
              disabled={isCleaningRetention}
            >
              {isCleaningRetention ? <RefreshCw size={14} className="spin" /> : <Trash2 size={14} />}
              {isCleaningRetention ? 'Đang dọn dẹp...' : 'Dọn dẹp ngay'}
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

      {/* ── HÀNG 2: LỊCH SỬ THỰC THI CRON ─────────────────────────────────── */}
      <div className="card" style={{ padding: '1rem 1.25rem' }}>
        <div className="chart-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <CalendarClock size={18} color="#0284c7" />
            <span>Lịch sử thực thi Cron</span>
            <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>{cronHistory.length} lượt</span>
          </span>
          <button
            type="button"
            className="toggle-btn"
            style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
            onClick={() => fetchHistoryAndAudit(true)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>

        <div
          className="log-table-wrapper"
          style={{ maxHeight: '300px', overflowY: 'auto' }}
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
                <th>Ngày & Giờ chạy</th>
                <th>Tên tác vụ</th>
                <th>Trạng thái</th>
                <th>Thời lượng</th>
                <th>Kết quả</th>
                <th style={{ textAlign: 'center', width: 76 }}>Xem</th>
              </tr>
            </thead>
            <tbody>
              {visibleCronRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                    {loading ? 'Đang tải lịch sử cron...' : 'Chưa ghi nhận lượt chạy cron nào'}
                  </td>
                </tr>
              ) : (
                visibleCronRows.map((item) => {
                  const dt = formatDateTimeParts(item.thoi_gian_chay);
                  const isOk = item.trang_thai === 'SUCCESS' || item.trang_thai === 'COMPLETED';
                  return (
                    <tr
                      key={`cron-${item.id}`}
                      className="clickable-row"
                      onClick={() => {
                        setDetailModalData({ type: 'cron', item });
                        addToast(`Đang xem chi tiết lượt chạy "${item.ten_tac_vu}"`, 'info');
                      }}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.81rem' }}>{dt.date}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{dt.time}</div>
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.ten_tac_vu}</td>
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
                          {item.trang_thai}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                        {item.thoi_luong_ms != null ? `${item.thoi_luong_ms} ms` : '—'}
                      </td>
                      <td style={{ maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {item.ket_qua || '—'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="user-action-btn view"
                          title="Xem chi tiết"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailModalData({ type: 'cron', item });
                            addToast(`Đang xem chi tiết lượt chạy "${item.ten_tac_vu}"`, 'info');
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

      {/* ── HÀNG 3: KIỂM TOÁN THAO TÁC (AUDIT TRAIL ĐẦY ĐỦ NGÀY GIỜ) ────── */}
      <div className="card" style={{ padding: '1rem 1.25rem' }}>
        <div className="chart-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={18} color="#0284c7" />
            <span>Kiểm toán thao tác hệ thống</span>
            <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
              {filteredAuditLogs.length} / {auditLogs.length} bản ghi
            </span>
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Nhấp vào từng dòng để xem chi tiết thao tác & thông số đầy đủ
          </span>
        </div>

        {/* Thanh tìm kiếm + nút giống Quản lý tài khoản */}
        <form onSubmit={handleSearchAudit} className="users-toolbar-row" style={{ marginBottom: '0.9rem' }}>
          <div className="search-input-wrapper" style={{ flex: '1 1 280px', minWidth: 220 }}>
            <Search size={15} className="search-input-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Tìm theo người thực hiện, hành động, đối tượng, IP, chi tiết..."
              value={auditSearchInput}
              onChange={(e) => setAuditSearchInput(e.target.value)}
            />
            {auditSearchInput && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  setAuditSearchInput('');
                  setAppliedAuditSearch('');
                  addToast('Đã xóa từ khóa tìm kiếm kiểm toán', 'info');
                }}
                aria-label="Xóa từ khóa"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="users-toolbar-actions">
            <button type="submit" className="btn-primary users-action-pill">
              <Search size={14} />
              <span>Tìm kiếm</span>
            </button>
            <button
              type="button"
              className={`toggle-btn users-action-pill ${activeFilterCount > 0 ? 'filter-active' : ''}`}
              onClick={() => {
                setFilterModalOpen(true);
                addToast('Đang mở bộ lọc kiểm toán thao tác', 'info');
              }}
            >
              <Filter size={14} />
              <span>Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
            <button type="button" className="toggle-btn users-action-pill" onClick={handleShowAllAudit}>
              <RotateCcw size={14} />
              <span>Xem tất cả</span>
            </button>
            <button
              type="button"
              className="toggle-btn users-action-pill"
              onClick={() => fetchHistoryAndAudit(true)}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              <span>Làm mới</span>
            </button>
          </div>
        </form>

        <div
          className="log-table-wrapper"
          style={{ maxHeight: '460px', overflowY: 'auto' }}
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
                <th>Ngày & Giờ</th>
                <th>Người thực hiện</th>
                <th>Hành động</th>
                <th>Đối tượng</th>
                <th>Chi tiết thao tác</th>
                <th>Địa chỉ IP</th>
                <th style={{ textAlign: 'center', width: 76 }}>Xem</th>
              </tr>
            </thead>
            <tbody>
              {visibleAuditRows.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-muted)' }}>
                    {loading ? 'Đang tải nhật ký kiểm toán...' : 'Không có bản ghi kiểm toán thao tác phù hợp'}
                  </td>
                </tr>
              ) : (
                visibleAuditRows.map((entry) => {
                  const dt = formatDateTimeParts(entry.thoi_gian);
                  const badgeStyle = getActionBadgeStyle(entry.hanh_dong);
                  return (
                    <tr
                      key={`audit-${entry.id}`}
                      className="clickable-row"
                      onClick={() => {
                        setDetailModalData({ type: 'audit', item: entry });
                        addToast(`Đang xem chi tiết thao tác #${entry.id}`, 'info');
                      }}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.81rem' }}>{dt.date}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontFamily: 'monospace', fontWeight: 600 }}>
                          {dt.time}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                        {entry.ten_nguoi_dung || 'system'}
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
                          {entry.hanh_dong}
                        </span>
                      </td>
                      <td style={{ fontWeight: 500, color: 'var(--text-secondary)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {entry.doi_tuong || '—'}
                      </td>
                      <td style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {formatAuditDetails(entry.chi_tiet)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {entry.dia_chi_ip || '127.0.0.1'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="user-action-btn view"
                          title="Xem chi tiết thao tác"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailModalData({ type: 'audit', item: entry });
                            addToast(`Đang xem chi tiết thao tác #${entry.id}`, 'info');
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
              className="toggle-btn"
              style={{ fontSize: '0.8rem', padding: '0.38rem 1rem', color: 'var(--accent-primary)' }}
              onClick={() => {
                setVisibleAuditCount(prev => prev + AUDIT_BATCH_SIZE);
                addToast('Đã tải thêm bản ghi kiểm toán thao tác', 'info');
              }}
            >
              Tải thêm ({visibleAuditCount} / {filteredAuditLogs.length})
            </button>
          </div>
        )}
      </div>

      {/* ── MODAL BỘ LỌC KIỂM TOÁN ───────────────────────────────────────── */}
      {filterModalOpen && (
        <div className="modal-overlay" onClick={() => setFilterModalOpen(false)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                <Filter size={17} color="var(--accent-primary)" />
                Bộ lọc Kiểm toán thao tác
              </span>
              <button type="button" className="toast-close" onClick={() => setFilterModalOpen(false)} aria-label="Đóng">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-secondary)' }}>
                  Hành động
                </label>
                <CustomSelect
                  value={filterAction}
                  onChange={(val) => setFilterAction(val)}
                  options={distinctActions.map(act => ({ value: act, label: act === 'ALL' ? 'Tất cả hành động' : act }))}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-secondary)' }}>
                  Người thực hiện
                </label>
                <CustomSelect
                  value={filterActor}
                  onChange={(val) => setFilterActor(val)}
                  options={distinctActors.map(actor => ({ value: actor, label: actor === 'ALL' ? 'Tất cả tài khoản' : actor }))}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-secondary)' }}>
                    Từ ngày
                  </label>
                  <input
                    type="date"
                    className="search-input"
                    style={{ paddingLeft: '0.75rem', paddingRight: '0.75rem', width: '100%' }}
                    value={filterFromDate}
                    onChange={(e) => setFilterFromDate(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-secondary)' }}>
                    Đến ngày
                  </label>
                  <input
                    type="date"
                    className="search-input"
                    style={{ paddingLeft: '0.75rem', paddingRight: '0.75rem', width: '100%' }}
                    value={filterToDate}
                    onChange={(e) => setFilterToDate(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.4rem' }}>
                <button
                  type="button"
                  className="toggle-btn"
                  onClick={() => {
                    setFilterAction('ALL');
                    setFilterActor('ALL');
                    setFilterFromDate('');
                    setFilterToDate('');
                    addToast('Đã đặt lại điều kiện lọc kiểm toán', 'info');
                  }}
                >
                  Đặt lại
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setFilterModalOpen(false);
                    addToast('Đã áp dụng bộ lọc kiểm toán thao tác', 'success');
                  }}
                >
                  Áp dụng lọc
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL CHI TIẾT CRON / AUDIT ──────────────────────────────────── */}
      {detailModalData && (
        <div className="modal-overlay" onClick={() => setDetailModalData(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                <Eye size={17} color="var(--accent-primary)" />
                {detailModalData.type === 'cron'
                  ? `Chi tiết lượt chạy Cron #${detailModalData.item.id}`
                  : `Chi tiết kiểm toán thao tác #${detailModalData.item.id}`}
              </span>
              <button type="button" className="toast-close" onClick={() => setDetailModalData(null)} aria-label="Đóng">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {detailModalData.type === 'cron' ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.84rem' }}>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Tên tác vụ</div>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{detailModalData.item.ten_tac_vu}</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Thời gian thực thi</div>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {formatDateTimeParts(detailModalData.item.thoi_gian_chay).full}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Trạng thái</div>
                    <div style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{detailModalData.item.trang_thai}</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Thời lượng</div>
                    <div style={{ fontWeight: 600, fontFamily: 'monospace' }}>
                      {detailModalData.item.thoi_luong_ms != null ? `${detailModalData.item.thoi_luong_ms} ms` : '—'}
                    </div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.3rem' }}>Kết quả</div>
                    <pre className="modal-json-box" style={{ maxHeight: 200 }}>{detailModalData.item.ket_qua || '—'}</pre>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.84rem' }}>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Ngày & Giờ thực hiện</div>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                      {formatDateTimeParts(detailModalData.item.thoi_gian).full}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Người thực hiện</div>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{detailModalData.item.ten_nguoi_dung || 'system'}</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Hành động</div>
                    <div style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{detailModalData.item.hanh_dong}</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Đối tượng & Địa chỉ IP</div>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {detailModalData.item.doi_tuong || '—'} · <span style={{ fontFamily: 'monospace' }}>{detailModalData.item.dia_chi_ip || '127.0.0.1'}</span>
                    </div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.3rem' }}>Chi tiết đầy đủ</div>
                    <pre className="modal-json-box" style={{ maxHeight: 220 }}>
                      {prettyAuditDetails(detailModalData.item.chi_tiet)}
                    </pre>
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-primary" onClick={() => setDetailModalData(null)}>
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

