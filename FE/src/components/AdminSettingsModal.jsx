import React from 'react';
import {
  Settings, X, Bell, Send, BellOff, ShieldAlert,
  Calendar, Database, Plus, Trash2, RefreshCw, Eye, FileSpreadsheet,
  HardDriveDownload, RotateCcw, Clock
} from 'lucide-react';
import { translations, formatDateTimeByLang } from '../i18n.js';

function ToggleSwitch({ id, checked, onChange, disabled, label, fontSize = '0.88rem' }) {
  return (
    <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.75rem', marginBottom: 0 }}>
      <label
        htmlFor={id}
        style={{ display: 'inline-flex', alignItems: 'center', cursor: disabled ? 'not-allowed' : 'pointer', position: 'relative', flexShrink: 0 }}
      >
        <input
          id={id}
          type="checkbox"
          style={{ display: 'none' }}
          checked={!!checked}
          onChange={onChange}
          disabled={disabled}
        />
        <div style={{
          width: '40px', height: '22px', borderRadius: '11px',
          background: checked ? 'var(--accent-primary)' : 'var(--border-color)',
          position: 'relative', transition: 'background 0.2s', opacity: disabled ? 0.6 : 1
        }}>
          <div style={{
            width: '18px', height: '18px', borderRadius: '50%', background: '#fff',
            position: 'absolute', top: '2px', left: checked ? '20px' : '2px',
            transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
          }} />
        </div>
      </label>
      <label htmlFor={id} className="form-label" style={{ marginBottom: 0, cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize }}>
        {label}
      </label>
    </div>
  );
}

export default function AdminSettingsModal({
  isOpen,
  onClose,
  lang = 'vi',
  configState,
  setConfigState,
  saveConfig,
  maintenanceState,
  handleToggleMaintenance,
  newKeywordInput,
  setNewKeywordInput,
  handleTriggerDailyDigest,
  isTriggeringDigest,
  handleRunRetentionCleanup,
  isCleaningRetention,
  currentUser,
  formatVnDateTime,
  handleExportExcel,
  backupsList = [],
  isBackingUp = false,
  isRestoringBackup = '',
  handleCreateBackup,
  handleDownloadBackup,
  handleRestoreBackup,
  handleRefreshBackups
}) {
  if (!isOpen) return null;

  const t = translations[lang] || translations.vi;
  const isVi = lang === 'vi';

  return (
    <div className="modal-overlay" onClick={onClose} aria-modal="true" role="dialog">
      <div
        className="modal-container"
        style={{ maxWidth: '880px', width: '94%', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontWeight: 700, fontSize: '1.1rem' }}>
            <Settings size={22} color="var(--accent-primary)" />
            {isVi ? 'Cấu Hình Hệ Thống & Quản Trị Cảnh Báo' : 'System Settings & Alert Rules'}
          </span>
          <button className="toast-close" onClick={onClose} aria-label={isVi ? 'Đóng' : 'Close'} style={{ position: 'static' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {currentUser?.role === 'viewer' && (
            <div style={{ background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.3)', borderRadius: '10px', padding: '0.65rem 0.85rem', color: '#38bdf8', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Eye size={16} />
              <span>{t.viewerNotice || 'Bạn đang ở chế độ Viewer (Chỉ xem). Các nút thay đổi cấu hình đã bị vô hiệu hóa.'}</span>
            </div>
          )}

          {/* Ngưỡng kích hoạt chung + Gom sự cố & Leo thang SLA */}
          <div className="form-group" style={{ background: 'var(--bg-input)', padding: '0.95rem', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label className="form-label" style={{ fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.4rem', display: 'block' }}>
                {t.configThresholdLabel || 'Ngưỡng Anomaly Score Kích Hoạt Cảnh Báo (0.1 - 1.0)'}
              </label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="1.0"
                className="form-input"
                style={{ width: '100%', maxWidth: '240px' }}
                value={configState.anomalyThreshold}
                onChange={e => setConfigState(p => ({ ...p, anomalyThreshold: parseFloat(e.target.value) || 0.5 }))}
                disabled={currentUser?.role === 'viewer'}
              />
            </div>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.35rem' }}>
                  <Clock size={14} color="#0284c7" />
                  {isVi ? 'Cửa sổ gom sự cố (phút)' : 'Incident correlation window (min)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="1440"
                  className="form-input"
                  style={{ width: '100%' }}
                  value={configState.correlationWindowMinutes ?? 30}
                  onChange={e => setConfigState(p => ({ ...p, correlationWindowMinutes: Math.max(1, parseInt(e.target.value, 10) || 30) }))}
                  disabled={currentUser?.role === 'viewer'}
                />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', display: 'block' }}>
                  {isVi ? 'Ngưỡng leo thang SLA lên P1 (phút)' : 'SLA escalation delay to P1 (min)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="1440"
                  className="form-input"
                  style={{ width: '100%' }}
                  value={configState.slaEscalationMinutes ?? 15}
                  onChange={e => setConfigState(p => ({ ...p, slaEscalationMinutes: Math.max(1, parseInt(e.target.value, 10) || 15) }))}
                  disabled={currentUser?.role === 'viewer'}
                />
              </div>
              <div style={{ paddingBottom: '0.35rem' }}>
                <ToggleSwitch
                  id="modal-sla-escalation-check"
                  checked={configState.slaEscalationEnabled !== false}
                  onChange={e => setConfigState(p => ({ ...p, slaEscalationEnabled: e.target.checked }))}
                  disabled={currentUser?.role === 'viewer'}
                  label={isVi ? 'Bật tự động leo thang SLA' : 'Auto SLA Escalation'}
                  fontSize="0.82rem"
                />
              </div>
            </div>
          </div>

          {/* ── Kênh 1: Discord Webhook ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <Bell size={18} color="#5865F2" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {t.configDiscordSection || 'Kênh Cảnh Báo Discord Webhook'}
              </span>
            </div>

            <div style={{ marginBottom: '0.75rem' }}>
              <ToggleSwitch
                id="modal-discord-check"
                checked={configState.discordEnabled}
                onChange={e => setConfigState(p => ({ ...p, discordEnabled: e.target.checked }))}
                disabled={currentUser?.role === 'viewer'}
                label={t.configDiscordEnable || 'Bật cảnh báo qua Discord Webhook'}
              />
            </div>

            {configState.discordEnabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.82rem' }}>{t.configDiscordUrlLabel || 'Discord Webhook URL'}</label>
                  <input
                    type="text"
                    className="form-input"
                    style={{ width: '100%' }}
                    placeholder="https://discord.com/api/webhooks/..."
                    value={configState.discordWebhookUrl}
                    onChange={e => setConfigState(p => ({ ...p, discordWebhookUrl: e.target.value }))}
                    disabled={currentUser?.role === 'viewer'}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.82rem' }}>
                    {isVi ? 'Giãn cách tối thiểu Discord (giây — tự nhân đôi khi lỗi liên tiếp)' : 'Minimum Discord cooldown (seconds — auto-backoff on bursts)'}
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="3600"
                    className="form-input"
                    style={{ width: '100%', maxWidth: '220px' }}
                    value={configState.discordCooldownSeconds ?? 60}
                    onChange={e => setConfigState(p => ({ ...p, discordCooldownSeconds: Math.max(10, parseInt(e.target.value, 10) || 60) }))}
                    disabled={currentUser?.role === 'viewer'}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ── Kênh 2: Email SMTP ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <Send size={18} color="#f59e0b" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {t.configEmailSection || 'Kênh Cảnh Báo Email SMTP (Gmail)'}
              </span>
            </div>

            <div style={{ marginBottom: '0.75rem' }}>
              <ToggleSwitch
                id="modal-email-check"
                checked={configState.emailEnabled}
                onChange={e => setConfigState(p => ({ ...p, emailEnabled: e.target.checked }))}
                disabled={currentUser?.role === 'viewer'}
                label={t.configEmailEnable || 'Bật cảnh báo qua Email (SMTP)'}
              />
            </div>

            {configState.emailEnabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.82rem' }}>{t.configReceiverEmailLabel || 'Email nhận thông báo'}</label>
                  <input
                    type="email"
                    className="form-input"
                    style={{ width: '100%' }}
                    placeholder="admin@example.com"
                    value={configState.receiverEmail}
                    onChange={e => setConfigState(p => ({ ...p, receiverEmail: e.target.value }))}
                    disabled={currentUser?.role === 'viewer'}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.82rem' }}>{t.configSmtpUserLabel || 'Tài khoản Gmail gửi'}</label>
                    <input
                      type="email"
                      className="form-input"
                      style={{ width: '100%' }}
                      placeholder="alert-bot@gmail.com"
                      value={configState.smtpUser}
                      onChange={e => setConfigState(p => ({ ...p, smtpUser: e.target.value }))}
                      disabled={currentUser?.role === 'viewer'}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.82rem' }}>{t.configSmtpPassLabel || 'Mật khẩu ứng dụng Gmail'}</label>
                    <input
                      type="password"
                      className="form-input"
                      style={{ width: '100%' }}
                      placeholder={isVi ? '16 ký tự mật khẩu ứng dụng Gmail' : '16-character Gmail App Password'}
                      value={configState.smtpPass}
                      onChange={e => setConfigState(p => ({ ...p, smtpPass: e.target.value }))}
                      disabled={currentUser?.role === 'viewer'}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontSize: '0.82rem' }}>
                      {isVi ? 'Giãn cách tối thiểu Email (giây — tự giãn dần 1x→2x→4x)' : 'Minimum Email cooldown (seconds — auto-backoff)'}
                    </label>
                    <input
                      type="number"
                      min="30"
                      max="7200"
                      className="form-input"
                      style={{ width: '100%', maxWidth: '220px' }}
                      value={configState.emailCooldownSeconds ?? 300}
                      onChange={e => setConfigState(p => ({ ...p, emailCooldownSeconds: Math.max(30, parseInt(e.target.value, 10) || 300) }))}
                      disabled={currentUser?.role === 'viewer'}
                    />
                  </div>
                  <ToggleSwitch
                    id="modal-email-fatal-only"
                    checked={Boolean(configState.emailFatalOnly)}
                    onChange={e => setConfigState(p => ({ ...p, emailFatalOnly: e.target.checked }))}
                    disabled={currentUser?.role === 'viewer'}
                    label={isVi ? 'Chỉ gửi Email cho mức Nghiêm trọng (FATAL)' : 'Send Email for FATAL level only'}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ── Kênh 3: Chế độ bảo trì (Silence Alerts) ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <BellOff size={18} color="#fbbf24" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {t.maintenanceTitle || 'Chế Độ Bảo Trì (Silence Alerts)'}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>
              {isVi
                ? 'Khi kích hoạt, hệ thống tạm dừng gửi cảnh báo Discord và Email trong thời gian bảo trì (vẫn nạp log vào OpenSearch bình thường).'
                : 'When enabled, Discord and Email alerts are paused during maintenance (logs still ingest into OpenSearch).'}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              {maintenanceState?.enabled ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#fbbf24' }}>
                    {isVi ? 'Đang bảo trì đến: ' : 'Maintenance until: '}
                    {formatDateTimeByLang(maintenanceState.until, lang)}
                  </span>
                  {currentUser?.role === 'admin' && (
                    <button
                      type="button"
                      className="toggle-btn"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', borderColor: '#f59e0b', color: '#fbbf24' }}
                      onClick={() => handleToggleMaintenance(false)}
                    >
                      {isVi ? 'Tắt bảo trì ngay' : 'Disable now'}
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {[15, 30, 60].map(mins => (
                    <button
                      key={mins}
                      type="button"
                      className="toggle-btn"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                      onClick={() => handleToggleMaintenance(true, mins)}
                      disabled={currentUser?.role === 'viewer'}
                    >
                      {isVi ? `Bật bảo trì ${mins} phút` : `Enable for ${mins} min`}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── Kênh 4: Quản lý từ khóa cảnh báo động (Alert Keywords) ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <ShieldAlert size={18} color="#f87171" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {t.alertKeywordsTitle || 'Từ Khóa Cảnh Báo Tức Thì (Alert Keywords)'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
              {(configState.alertKeywords || []).map((kw, idx) => (
                <span
                  key={idx}
                  style={{
                    background: 'rgba(239,68,68,0.12)',
                    border: '1px solid rgba(239,68,68,0.3)',
                    color: '#f87171',
                    padding: '3px 8px',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                >
                  {kw}
                  {currentUser?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = (configState.alertKeywords || []).filter((_, i) => i !== idx);
                        setConfigState(p => ({ ...p, alertKeywords: next }));
                      }}
                      style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
                      title={isVi ? 'Xóa từ khóa này' : 'Remove keyword'}
                    >
                      <X size={12} />
                    </button>
                  )}
                </span>
              ))}
            </div>

            {currentUser?.role === 'admin' && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ flex: 1, padding: '0.45rem 0.75rem', fontSize: '0.82rem' }}
                  placeholder={isVi ? 'Thêm từ khóa mới (VD: OutOfMemory, Deadlock)...' : 'Add new keyword (e.g. OutOfMemory, Deadlock)...'}
                  value={newKeywordInput}
                  onChange={e => setNewKeywordInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (newKeywordInput.trim()) {
                        setConfigState(p => ({
                          ...p,
                          alertKeywords: [...(p.alertKeywords || []), newKeywordInput.trim()]
                        }));
                        setNewKeywordInput('');
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  className="toggle-btn"
                  style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem' }}
                  onClick={() => {
                    if (newKeywordInput.trim()) {
                      setConfigState(p => ({
                        ...p,
                        alertKeywords: [...(p.alertKeywords || []), newKeywordInput.trim()]
                      }));
                      setNewKeywordInput('');
                    }
                  }}
                >
                  <Plus size={14} /> {isVi ? 'Thêm' : 'Add'}
                </button>
              </div>
            )}
          </div>

          {/* ── Kênh 5: Báo Cáo Tự Động Định Kỳ (Daily Digest) ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <Calendar size={18} color="#818cf8" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {t.digestTitle || 'Báo Cáo Định Kỳ 24h (Daily Digest)'}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              {t.digestDesc || 'Tự động chạy lúc 08:00 sáng mỗi ngày, tổng hợp số liệu 24h qua và gửi qua Discord & Email.'}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <ToggleSwitch
                id="modal-digest-check"
                checked={configState.dailyDigestEnabled}
                onChange={e => setConfigState(p => ({ ...p, dailyDigestEnabled: e.target.checked }))}
                disabled={currentUser?.role === 'viewer'}
                label={t.digestEnable || 'Kích hoạt Daily Digest tự động'}
              />

              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  className="toggle-btn"
                  style={{ padding: '0.45rem 1rem', fontSize: '0.82rem', borderColor: '#818cf8', color: '#818cf8' }}
                  onClick={handleTriggerDailyDigest}
                  disabled={isTriggeringDigest}
                >
                  {isTriggeringDigest ? <RefreshCw size={14} className="spin" /> : <Send size={14} />}
                  {t.btnTriggerDigest || 'Gửi Báo Cáo 24h Ngay'}
                </button>
              )}
            </div>
          </div>

          {/* ── Kênh 6: Chính Sách Lưu Giữ Log (Log Retention) ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <Database size={18} color="#06b6d4" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {t.retentionTitle || 'Chính Sách Lưu Giữ Log (Retention Policy)'}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              {t.retentionDesc || 'Tự động xóa các log cũ hơn N ngày trong OpenSearch lúc 00:00 hàng ngày.'}
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.75rem', alignItems: 'end', marginBottom: '0.75rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '0.82rem' }}>{t.retentionDaysLabel || 'Số ngày lưu trữ log (Retention Days)'}</label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  className="form-input"
                  style={{ width: '100%', maxWidth: '200px' }}
                  value={configState.retentionDays}
                  onChange={e => setConfigState(p => ({ ...p, retentionDays: parseInt(e.target.value, 10) || 30 }))}
                  disabled={currentUser?.role === 'viewer'}
                />
              </div>

              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  className="toggle-btn"
                  style={{ padding: '0.45rem 1rem', fontSize: '0.82rem', borderColor: '#ef4444', color: '#f87171' }}
                  onClick={handleRunRetentionCleanup}
                  disabled={isCleaningRetention}
                >
                  {isCleaningRetention ? <RefreshCw size={14} className="spin" /> : <Trash2 size={14} />}
                  {t.btnRetentionCleanup || 'Dọn Dẹp Log Cũ Ngay'}
                </button>
              )}
            </div>

            <ToggleSwitch
              id="modal-retention-auto-check"
              checked={configState.autoCleanupEnabled}
              onChange={e => setConfigState(p => ({ ...p, autoCleanupEnabled: e.target.checked }))}
              disabled={currentUser?.role === 'viewer'}
              label={t.retentionAutoCleanup || 'Bật tự động dọn dẹp log quá hạn'}
              fontSize="0.82rem"
            />
          </div>

          {/* ── Kênh 7: Xuất Báo Cáo Dữ Liệu Excel ── */}
          <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <FileSpreadsheet size={18} color="#10b981" />
              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                {isVi ? 'Xuất Báo Cáo Dữ Liệu (Excel)' : 'Export Data Reports (Excel)'}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              {isVi
                ? 'Tải xuống tập tin báo cáo định dạng Excel (.xlsx) chứa danh sách log / sự kiện bất thường.'
                : 'Download Excel (.xlsx) reports containing log records and anomaly events.'}
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="users-action-pill btn-tone-teal"
                onClick={() => handleExportExcel && handleExportExcel('anomalies')}
              >
                <FileSpreadsheet size={14} /> {isVi ? 'Xuất sự kiện bất thường (.xlsx)' : 'Export Anomaly Events (.xlsx)'}
              </button>
              <button
                type="button"
                className="users-action-pill btn-tone-teal"
                onClick={() => handleExportExcel && handleExportExcel('logs')}
              >
                <FileSpreadsheet size={14} /> {isVi ? 'Xuất Log (.xlsx)' : 'Export Logs (.xlsx)'}
              </button>
            </div>
          </div>

          {/* ── Kênh 8: Sao Lưu & Phục Hồi CSDL SQLite ── */}
          {currentUser?.role === 'admin' && (
            <div style={{ background: 'var(--bg-input)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Database size={18} color="#0284c7" />
                  <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                    {isVi ? 'Sao Lưu & Phục Hồi Dữ Liệu SQLite' : 'SQLite Backup & Restore'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="toggle-btn"
                    style={{ padding: '0.38rem 0.7rem', fontSize: '0.78rem' }}
                    onClick={handleRefreshBackups}
                  >
                    <RefreshCw size={13} /> {isVi ? 'Làm mới' : 'Refresh'}
                  </button>
                  <button
                    type="button"
                    className="users-action-pill btn-tone-primary"
                    style={{ padding: '0.38rem 0.8rem', fontSize: '0.78rem' }}
                    onClick={handleCreateBackup}
                    disabled={isBackingUp}
                  >
                    {isBackingUp ? <RefreshCw size={13} className="spin" /> : <Database size={13} />}
                    {isVi ? 'Tạo Backup Ngay' : 'Create Backup Now'}
                  </button>
                </div>
              </div>

              {backupsList.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {isVi ? 'Chưa có bản sao lưu nào. Nhấn "Tạo Backup Ngay" để lưu snapshot an toàn.' : 'No backups available yet.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '180px', overflowY: 'auto' }}>
                  {backupsList.map((b) => (
                    <div key={b.filename} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.45rem 0.65rem', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '0.78rem' }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.filename}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          {(b.sizeBytes / 1024).toFixed(1)} KB · {formatDateTimeByLang(b.createdAt, lang)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="toggle-btn"
                          style={{ padding: '0.28rem 0.55rem', fontSize: '0.74rem' }}
                          onClick={() => handleDownloadBackup && handleDownloadBackup(b.filename)}
                          title={isVi ? 'Tải file sao lưu' : 'Download backup'}
                        >
                          <HardDriveDownload size={12} /> {isVi ? 'Tải' : 'Get'}
                        </button>
                        <button
                          type="button"
                          className="toggle-btn"
                          style={{ padding: '0.28rem 0.55rem', fontSize: '0.74rem', borderColor: '#f59e0b', color: '#f59e0b' }}
                          onClick={() => handleRestoreBackup && handleRestoreBackup(b.filename)}
                          disabled={isRestoringBackup === b.filename}
                          title={isVi ? 'Phục hồi dữ liệu từ bản này' : 'Restore from backup'}
                        >
                          <RotateCcw size={12} /> {isVi ? 'Phục hồi' : 'Restore'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ padding: '0.85rem 1.35rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
          <button type="button" className="users-outline-btn" onClick={onClose}>
            {isVi ? 'Đóng' : 'Close'}
          </button>
          {currentUser?.role === 'admin' && (
            <button
              type="button"
              className="users-action-pill btn-tone-primary"
              onClick={() => {
                saveConfig();
                onClose();
              }}
            >
              <Send size={14} /> {isVi ? 'Lưu Cấu Hình' : 'Save Settings'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
