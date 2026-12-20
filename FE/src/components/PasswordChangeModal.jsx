import React, { useState } from 'react';
import { KeyRound, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { API_BASE } from '../config.js';

export default function PasswordChangeModal({ isOpen, onClose, currentUser, addToast, lang = 'vi' }) {
  const isVi = lang === 'vi';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError(isVi ? 'Mật khẩu mới phải có ít nhất 6 ký tự.' : 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(isVi ? 'Mật khẩu xác nhận không khớp với mật khẩu mới.' : 'Password confirmation does not match.');
      return;
    }

    setLoading(true);
    const token = sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
    try {
      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (isVi ? 'Đổi mật khẩu thất bại' : 'Password change failed'));
      }

      // Token cũ đã bị thu hồi: thay bằng token mới ở đúng nơi đang lưu
      if (data.token) {
        if (localStorage.getItem('logpulse_auth_token')) localStorage.setItem('logpulse_auth_token', data.token);
        else sessionStorage.setItem('logpulse_auth_token', data.token);
      }
      addToast(isVi ? 'Đổi mật khẩu thành công! Các thiết bị khác sẽ phải đăng nhập lại.' : 'Password changed! Other devices must sign in again.', 'success');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-container" style={{ maxWidth: '540px', width: '94%' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '1.05rem' }}>
            <KeyRound size={20} color="var(--accent-primary)" />
            {isVi ? 'Đổi Mật Khẩu' : 'Change Password'}
          </span>
          <button className="toast-close" onClick={onClose} aria-label={isVi ? 'Đóng' : 'Close'} style={{ position: 'static' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: 0 }}>
            {isVi ? 'Đổi mật khẩu cho tài khoản ' : 'Changing password for '}
            <strong>{currentUser?.displayName || currentUser?.username}</strong>.
          </p>

          {error && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '10px', padding: '0.6rem 0.75rem', color: '#f87171', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <AlertCircle size={15} /> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.82rem' }}>{isVi ? 'Mật khẩu hiện tại' : 'Current password'}</label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••"
                autoComplete="current-password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.82rem' }}>{isVi ? 'Mật khẩu mới' : 'New password'}</label>
              <input
                type="password"
                className="form-input"
                placeholder={isVi ? 'Ít nhất 6 ký tự' : 'At least 6 characters'}
                autoComplete="new-password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.82rem' }}>{isVi ? 'Xác nhận mật khẩu mới' : 'Confirm new password'}</label>
              <input
                type="password"
                className="form-input"
                placeholder={isVi ? 'Nhập lại mật khẩu mới' : 'Re-enter new password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                className="users-outline-btn"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={onClose}
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="users-action-pill btn-tone-primary"
                style={{ flex: 1, justifyContent: 'center' }}
                disabled={loading || !currentPassword || !newPassword || !confirmPassword}
              >
                {loading ? (isVi ? 'Đang cập nhật...' : 'Updating...') : (isVi ? 'Cập Nhật' : 'Update')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

