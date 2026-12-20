import React, { useState, useEffect } from 'react';
import CustomSelect from './CustomSelect.jsx';
import { API_BASE, safeParseJson } from '../config.js';
import {
  getLocaleCode,
  getPriorityTooltip,
  mapIncidentStatus,
  mapRoleLabel,
} from '../i18n.js';
import {
  FileText,
  Send,
  X,
  Clock,
  User,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Check,
  Tag,
  Wrench,
  HelpCircle,
  UserCheck,
} from 'lucide-react';

const ROOT_CAUSES = [
  { id: 'APP_BUG', vi: 'Lỗi mã nguồn / Ứng dụng', en: 'Application Bug' },
  { id: 'DB_ERROR', vi: 'Lỗi cơ sở dữ liệu', en: 'Database Failure' },
  { id: 'NETWORK', vi: 'Kết nối mạng / Hết thời gian chờ', en: 'Network / Timeout' },
  { id: 'OVERLOAD', vi: 'Quá tải tài nguyên (CPU/RAM)', en: 'Resource Overload (CPU/Memory)' },
  { id: 'CONFIG', vi: 'Sai cấu hình', en: 'Misconfiguration' },
  { id: 'FALSE_ALARM', vi: 'Báo động giả', en: 'False Positive' },
];

const ACTIONS_TAKEN = [
  { id: 'RESTART', vi: 'Đã khởi động lại dịch vụ', en: 'Restarted Service' },
  { id: 'ROLLBACK', vi: 'Đã khôi phục phiên bản trước', en: 'Rolled Back Release' },
  { id: 'SCALE', vi: 'Đã mở rộng tài nguyên (CPU/RAM)', en: 'Scaled CPU/RAM' },
  { id: 'HOTFIX', vi: 'Đã vá lỗi khẩn cấp', en: 'Applied Hotfix' },
  { id: 'WHITELIST', vi: 'Đã bỏ qua / Thêm vào ngoại lệ', en: 'Whitelisted / Ignored' },
];

const PRIORITIES = [
  { id: 'P1', vi: 'P1 - Khẩn cấp', en: 'P1 - Critical', color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
  { id: 'P2', vi: 'P2 - Nghiêm trọng', en: 'P2 - High', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  { id: 'P3', vi: 'P3 - Trung bình', en: 'P3 - Medium', color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
];

export default function IncidentNoteModal({
  isOpen,
  onClose,
  anomaly,
  onAddNote,
  onUpdateStatus,
  onAssignIncident,
  currentUser,
  lang,
}) {
  const isVi = lang === 'vi';
  const [noteText, setNoteText] = useState('');
  const [loading, setLoading] = useState(false);

  // Assignee state
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [selectedAssignee, setSelectedAssignee] = useState('');

  // Resolution Form Mode
  const [isResolving, setIsResolving] = useState(false);
  const [selectedRootCause, setSelectedRootCause] = useState(isVi ? ROOT_CAUSES[0].vi : ROOT_CAUSES[0].en);
  const [selectedActionTaken, setSelectedActionTaken] = useState(isVi ? ACTIONS_TAKEN[0].vi : ACTIONS_TAKEN[0].en);
  const [selectedPriority, setSelectedPriority] = useState('P2');
  const [resolutionNote, setResolutionNote] = useState('');

  useEffect(() => {
    setSelectedRootCause(isVi ? ROOT_CAUSES[0].vi : ROOT_CAUSES[0].en);
    setSelectedActionTaken(isVi ? ACTIONS_TAKEN[0].vi : ACTIONS_TAKEN[0].en);
  }, [isVi]);

  useEffect(() => {
    setSelectedAssignee(anomaly?.assigned_to || '');
  }, [anomaly?.id, anomaly?.hash_id, anomaly?.assigned_to]);

  // Mở sự cố khác: không mang nội dung đang gõ / form hoàn tất của sự cố trước sang
  useEffect(() => {
    setNoteText('');
    setIsResolving(false);
    setResolutionNote('');
    setSelectedPriority(anomaly?.incident_priority || 'P2');
  }, [anomaly?.id, anomaly?.hash_id]); // eslint-disable-line react-hooks/exhaustive-deps

  // SLA nâng mức (vd P2 -> P1) khi đang mở: ô chọn theo mức mới, tránh vô tình hạ cấp lúc Tiếp nhận
  useEffect(() => {
    if (anomaly?.incident_priority) setSelectedPriority(anomaly.incident_priority);
  }, [anomaly?.incident_priority]);

  useEffect(() => {
    if (!isOpen || currentUser?.role !== 'admin') return;
    const token = sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
    if (!token) return;
    fetch(`${API_BASE}/chat/users`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async res => (res.ok ? safeParseJson(res) : null))
      .then(data => {
        if (data?.users) setAssignableUsers(data.users);
      })
      .catch(() => {});
  }, [isOpen, currentUser?.role]);

  if (!isOpen || !anomaly) return null;

  const isAdmin = currentUser?.role === 'admin';
  const notes = anomaly.incident_notes || [];
  const status = anomaly.incident_status || 'NEW';
  const priority = anomaly.incident_priority || 'P2';
  const currentPriorityObj = PRIORITIES.find(p => p.id === priority) || PRIORITIES[1];

  const handleAddNoteSubmit = async (e) => {
    e.preventDefault();
    if (!noteText.trim() || loading) return;

    setLoading(true);
    try {
      const ok = await onAddNote(
        anomaly.id || anomaly.hash_id,
        noteText.trim(),
        isAdmin ? 'ADMIN_NOTE' : 'INVESTIGATION'
      );
      // Gửi lỗi thì giữ nguyên ghi chú đã gõ
      if (ok !== false) setNoteText('');
    } finally {
      setLoading(false);
    }
  };

  const handleAcknowledge = async () => {
    if (!onUpdateStatus) return;
    setLoading(true);
    try {
      // Chỉ admin đổi được mức ưu tiên (máy chủ bỏ qua với viewer), nên ghi chú của viewer không nêu mức
      await onUpdateStatus(anomaly.id || anomaly.hash_id, 'ACKNOWLEDGED', isAdmin
        ? {
            priority: selectedPriority,
            note: isVi ? `Tiếp nhận sự cố mức ${selectedPriority}` : `Acknowledged incident (${selectedPriority})`
          }
        : { note: isVi ? 'Tiếp nhận sự cố' : 'Acknowledged incident' });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmResolve = async () => {
    if (!onUpdateStatus) return;
    setLoading(true);
    try {
      const ok = await onUpdateStatus(anomaly.id || anomaly.hash_id, 'RESOLVED', {
        root_cause: selectedRootCause,
        action_taken: selectedActionTaken,
        priority,
        note: resolutionNote.trim() || (isVi ? `Xử lý hoàn tất: ${selectedActionTaken}` : `Resolved: ${selectedActionTaken}`)
      });
      if (ok !== false) {
        setIsResolving(false);
        setResolutionNote('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-container" style={{ maxWidth: '780px', width: '94%' }} onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <FileText size={19} color="var(--accent-primary)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                {isVi ? 'Biên Bản & Tiến Trình Sự Cố' : 'Incident Lifecycle & Audit'}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {isVi ? 'Mã' : 'ID'}: {(anomaly.id || anomaly.hash_id || (isVi ? 'Không có' : 'N/A')).slice(0, 16)}...
              </div>
            </div>
          </div>
          <button className="toast-close" onClick={onClose} aria-label={isVi ? 'Đóng' : 'Close'} style={{ position: 'static' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {/* Status & Priority Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.8rem', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {isVi ? 'Trạng thái:' : 'Status:'}
              </span>
              {status === 'RESOLVED' ? (
                <span className="badge" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', fontSize: '0.75rem' }}>
                  <CheckCircle2 size={11} /> {mapIncidentStatus('RESOLVED', lang)}
                </span>
              ) : status === 'ACKNOWLEDGED' ? (
                <span className="badge" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.75rem' }}>
                  <Eye size={11} /> {mapIncidentStatus('ACKNOWLEDGED', lang)}
                </span>
              ) : (
                <span className="badge" style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', fontSize: '0.75rem' }}>
                  <AlertTriangle size={11} /> {isVi ? 'Mới phát hiện' : 'New'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{isVi ? 'Phụ trách:' : 'Assignee:'}</span>
              <span className="badge" style={{ background: 'rgba(59,130,246,0.12)', color: anomaly.assigned_to ? '#3b82f6' : 'var(--text-muted)', border: '1px solid rgba(59,130,246,0.28)', fontSize: '0.74rem' }}>
                <UserCheck size={11} /> {anomaly.assigned_to ? `@${anomaly.assigned_to}` : (isVi ? 'Chưa giao' : 'Unassigned')}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginLeft: '0.25rem' }}>{isVi ? 'Độ ưu tiên:' : 'Priority:'}</span>
              <span
                className="badge"
                title={getPriorityTooltip(priority, lang)}
                style={{ background: currentPriorityObj.bg, color: currentPriorityObj.color, border: `1px solid ${currentPriorityObj.color}40`, fontSize: '0.75rem', fontWeight: 700 }}
              >
                {isVi ? currentPriorityObj.vi : currentPriorityObj.en}
              </span>
            </div>
          </div>

          {/* ASSIGN INCIDENT BAR (Admin) */}
          {isAdmin && onAssignIncident && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 0.8rem', background: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flex: 1, minWidth: '200px' }}>
                <UserCheck size={14} color="var(--accent-primary)" />
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>{isVi ? 'Giao xử lý:' : 'Assign to:'}</span>
                <CustomSelect
                  lang={lang}
                  className="select-filter"
                  style={{ flex: 1, minWidth: '150px' }}
                  value={selectedAssignee}
                  onChange={e => setSelectedAssignee(e.target.value)}
                  options={[
                    { value: '', label: isVi ? '-- Chưa phân công --' : '-- Unassigned --' },
                    ...assignableUsers.map(u => ({
                      value: u.username,
                      label: `${u.displayName || u.username} (@${u.username})`
                    }))
                  ]}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '0.35rem 0.85rem', fontSize: '0.78rem', opacity: (loading || !selectedAssignee || selectedAssignee === (anomaly.assigned_to || '')) ? 0.55 : 1 }}
                  disabled={loading || !selectedAssignee || selectedAssignee === (anomaly.assigned_to || '')}
                  onClick={async () => {
                    setLoading(true);
                    try {
                      await onAssignIncident(anomaly.id || anomaly.hash_id, selectedAssignee, anomaly);
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  <Check size={13} /> {isVi ? 'Lưu Phân Công' : 'Save Assignment'}
                </button>
                {anomaly.assigned_to && (
                  <button
                    type="button"
                    className="toggle-btn btn-tone-danger"
                    style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
                    disabled={loading}
                    title={isVi ? 'Gỡ phân công hiện tại' : 'Unassign current owner'}
                    onClick={async () => {
                      setLoading(true);
                      try {
                        await onAssignIncident(anomaly.id || anomaly.hash_id, null, anomaly);
                        setSelectedAssignee('');
                      } finally {
                        setLoading(false);
                      }
                    }}
                  >
                    <X size={13} /> {isVi ? 'Gỡ' : 'Clear'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Anomaly Log Summary */}
          <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                  {anomaly.service || anomaly.service_name || (isVi ? 'dịch-vụ-chưa-rõ' : 'unknown-service')}
                </span>
                <span className="badge" style={{ fontSize: '0.64rem', padding: '0.08rem 0.35rem', background: 'rgba(2,132,199,0.12)', color: '#0284c7' }}>
                  {(anomaly.environment || 'production').toUpperCase()}
                </span>
                {(anomaly.occurrence_count || 1) > 1 && (
                  <span className="badge" style={{ fontSize: '0.64rem', padding: '0.08rem 0.38rem', background: 'rgba(14,165,233,0.15)', color: '#0284c7', fontWeight: 700 }}>
                    {isVi ? `Gom ${anomaly.occurrence_count} log` : `Grouped ${anomaly.occurrence_count} logs`}
                  </span>
                )}
                {anomaly.escalated && (
                  <span className="badge" style={{ fontSize: '0.64rem', padding: '0.08rem 0.35rem', background: 'rgba(220,38,38,0.15)', color: '#dc2626', fontWeight: 700 }}>
                    SLA ESCALATED
                  </span>
                )}
              </div>
              <span style={{ color: 'var(--severity-error)', fontWeight: 700 }}>
                {isVi ? 'Điểm bất thường:' : 'Score:'} {((anomaly.anomaly_score ?? 0) * 100).toFixed(0)}%
              </span>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.77rem', wordBreak: 'break-word', lineHeight: 1.45 }}>
              {anomaly.message || anomaly.content || (isVi ? '(Không có nội dung log)' : '(No log content)')}
            </div>
            {(anomaly.related_log_ids?.length > 1 || anomaly.escalated_at) && (
              <div style={{ marginTop: '0.45rem', paddingTop: '0.4rem', borderTop: '1px dashed var(--border-color)', fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {anomaly.escalated_at && (
                  <div>
                    <strong style={{ color: '#dc2626' }}>{isVi ? 'Thời điểm leo thang SLA:' : 'SLA Escalated At:'}</strong>{' '}
                    {new Date(anomaly.escalated_at).toLocaleString(getLocaleCode(lang))}
                  </div>
                )}
                {Array.isArray(anomaly.related_log_ids) && anomaly.related_log_ids.length > 1 && (
                  <div style={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    <strong style={{ fontFamily: 'inherit', color: 'var(--text-secondary)' }}>
                      {isVi ? `Log liên kết (${anomaly.related_log_ids.length}): ` : `Related logs (${anomaly.related_log_ids.length}): `}
                    </strong>
                    {anomaly.related_log_ids.slice(0, 6).join(', ')}
                    {anomaly.related_log_ids.length > 6 ? ` (+${anomaly.related_log_ids.length - 6})` : ''}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* BIÊN BẢN XỬ LÝ (Nghiệm thu sự cố - hiển thị cho cả Admin và Viewer khi đã có thông tin) */}
          {(anomaly.root_cause || anomaly.action_taken || status === 'RESOLVED') && (
            <div style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '8px', padding: '0.7rem 0.9rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#10b981', fontWeight: 700, fontSize: '0.82rem', marginBottom: '0.4rem' }}>
                <ShieldCheck size={14} />
                {isVi ? 'Biên Bản Nghiệm Thu Khắc Phục SRE' : 'SRE Incident Resolution Report'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem', fontSize: '0.78rem' }}>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>{isVi ? 'Nguyên nhân gốc: ' : 'Root cause: '}</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{anomaly.root_cause || (isVi ? 'Đang cập nhật' : 'Updating')}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>{isVi ? 'Biện pháp khắc phục: ' : 'Action taken: '}</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{anomaly.action_taken || (isVi ? 'Đang cập nhật' : 'Updating')}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>{isVi ? 'Người xử lý: ' : 'Resolved by: '}</span>
                  <strong style={{ color: 'var(--accent-primary)' }}>{anomaly.resolved_by || anomaly.acknowledged_by || mapRoleLabel('admin', lang)}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>{isVi ? 'Thời gian: ' : 'Resolved at: '}</span>
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {anomaly.resolved_at ? new Date(anomaly.resolved_at).toLocaleString(getLocaleCode(lang)) : '—'}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* ACTION PANEL (Admin thao tác toàn bộ; Người xem được giao được phép Tiếp nhận xử lý) */}
          {(() => {
            const isAssignedToMe = Boolean(
              currentUser?.username &&
              anomaly.assigned_to &&
              String(currentUser.username).toLowerCase() === String(anomaly.assigned_to).toLowerCase()
            );
            const canAck = (isAdmin || isAssignedToMe) && status === 'NEW';
            const canResolve = isAdmin && status !== 'RESOLVED';
            if (status === 'RESOLVED' || isResolving || (!canAck && !canResolve && !isAssignedToMe)) return null;
            return (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.8rem', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-color)', gap: '0.5rem', flexWrap: 'wrap' }}>
                {status === 'NEW' ? (
                  <>
                    {isAdmin && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{isVi ? 'Mức ưu tiên:' : 'Priority:'}</span>
                      <CustomSelect
                        lang={lang}
                        className="select-filter"
                        style={{ minWidth: '150px' }}
                        value={selectedPriority}
                        onChange={e => setSelectedPriority(e.target.value)}
                        options={PRIORITIES.map(p => ({ value: p.id, label: isVi ? p.vi : p.en }))}
                      />
                    </div>
                    )}
                    <button
                      className="btn-primary"
                      style={{ padding: '0.35rem 0.9rem', fontSize: '0.78rem', backgroundColor: '#f59e0b' }}
                      onClick={handleAcknowledge}
                      disabled={loading}
                    >
                      <Eye size={13} /> {isVi ? 'Tiếp Nhận Sự Cố' : 'Acknowledge Incident'}
                    </button>
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {isVi ? 'Đã tiếp nhận bởi ' : 'Acknowledged by '}<strong>{anomaly.acknowledged_by || mapRoleLabel('admin', lang)}</strong>
                    </span>
                    {isAdmin ? (
                      <button
                        className="btn-primary"
                        style={{ padding: '0.35rem 0.9rem', fontSize: '0.78rem', backgroundColor: '#10b981' }}
                        onClick={() => setIsResolving(true)}
                      >
                        <Check size={13} /> {isVi ? 'Hoàn Tất Xử Lý' : 'Resolve Incident'}
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                        {isVi ? 'Hãy cập nhật ghi chú tiến độ bên dưới để Quản trị viên nghiệm thu' : 'Add progress notes below for Admin review'}
                      </span>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* FORM GIẢI QUYẾT SỰ CỐ (Admin điền Root Cause & Action Taken) */}
          {isResolving && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--accent-primary)', borderRadius: '8px', padding: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Wrench size={14} /> {isVi ? 'Hoàn Tất Biên Bản Xử Lý Sự Cố' : 'Complete Incident Resolution'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{isVi ? 'Nguyên nhân gốc:' : 'Root Cause:'}</label>
                <CustomSelect
                  lang={lang}
                  className="select-filter"
                  style={{ width: '100%' }}
                  value={selectedRootCause}
                  onChange={e => setSelectedRootCause(e.target.value)}
                  options={ROOT_CAUSES.map(rc => ({ value: isVi ? rc.vi : rc.en, label: isVi ? rc.vi : rc.en }))}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{isVi ? 'Biện pháp khắc phục:' : 'Action Taken:'}</label>
                <CustomSelect
                  lang={lang}
                  className="select-filter"
                  style={{ width: '100%' }}
                  value={selectedActionTaken}
                  onChange={e => setSelectedActionTaken(e.target.value)}
                  options={ACTIONS_TAKEN.map(act => ({ value: isVi ? act.vi : act.en, label: isVi ? act.vi : act.en }))}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{isVi ? 'Ghi chú nghiệm thu:' : 'Resolution Note:'}</label>
                <input
                  type="text"
                  className="search-input"
                  style={{ padding: '0.4rem 0.6rem', fontSize: '0.8rem' }}
                  placeholder={isVi ? 'Ghi chú thêm về việc khắc phục...' : 'Additional resolution notes...'}
                  value={resolutionNote}
                  onChange={e => setResolutionNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem', marginTop: '0.3rem' }}>
                <button
                  type="button"
                  className="toggle-btn"
                  style={{ padding: '0.3rem 0.8rem', fontSize: '0.78rem' }}
                  onClick={() => setIsResolving(false)}
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '0.3rem 0.9rem', fontSize: '0.78rem', backgroundColor: '#10b981' }}
                  onClick={handleConfirmResolve}
                  disabled={loading}
                >
                  <Check size={13} /> {isVi ? 'Lưu & Đóng Sự Cố' : 'Save & Resolve'}
                </button>
              </div>
            </div>
          )}

          {/* LỊCH SỬ GHI CHÚ & ĐIỀU TRA (Audit Timeline) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {isVi ? `Nhật Ký Điều Tra & Ghi Chú (${notes.length})` : `Investigation Notes (${notes.length})`}
              </span>
              {!isAdmin && (
                <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                  {isVi ? 'Người xem có quyền gửi ghi chú ca trực' : 'Viewers can submit shift notes'}
                </span>
              )}
            </div>

            <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {notes.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', padding: '1rem 0' }}>
                  {isVi ? 'Chưa có ghi chú nào cho sự cố này' : 'No investigation notes yet'}
                </div>
              ) : (
                notes.map((n, idx) => {
                  const isViewerNote = n.role === 'viewer' || n.type === 'INVESTIGATION';
                  return (
                    <div key={n.id || idx} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.55rem 0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem', fontSize: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{ color: isViewerNote ? 'var(--accent-secondary)' : 'var(--accent-primary)', fontWeight: 700 }}>
                            {n.author}
                          </span>
                          <span className="badge" style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: isViewerNote ? 'rgba(59,130,246,0.1)' : 'rgba(99,102,241,0.1)', color: isViewerNote ? '#3b82f6' : '#6366f1' }}>
                            {mapRoleLabel(isViewerNote ? 'viewer' : 'admin', lang)}
                          </span>
                        </div>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                          {n.createdAt ? new Date(n.createdAt).toLocaleTimeString(getLocaleCode(lang)) : ''}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-primary)', fontSize: '0.8rem', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                        {n.text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Add Note Form (Cả Admin và Viewer đều có thể gửi) */}
          <form onSubmit={handleAddNoteSubmit} style={{ display: 'flex', gap: '0.5rem', marginTop: '0.2rem' }}>
            <input
              type="text"
              className="search-input"
              style={{ flex: 1, padding: '0.45rem 0.75rem', fontSize: '0.82rem' }}
              placeholder={
                isAdmin
                  ? (isVi ? 'Thêm chỉ dẫn hoặc ghi chú xử lý...' : 'Add instructions or resolution note...')
                  : (isVi ? 'Ghi chú điều tra / manh mối lỗi...' : 'Add investigation note or clue...')
              }
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              disabled={loading}
            />
            <button
              type="submit"
              className="btn-primary"
              style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}
              disabled={loading || !noteText.trim()}
            >
              <Send size={13} /> {isVi ? 'Gửi' : 'Send'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
