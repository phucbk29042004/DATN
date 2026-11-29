import React, { useState, useEffect, useCallback } from 'react';
import { Users, UserPlus, Edit3, Trash2, X, Shield, User, RefreshCw, Check, AlertCircle } from 'lucide-react';
import { API_BASE } from '../config.js';
import CustomSelect from './CustomSelect.jsx';

function getToken() {
  return sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
}

export default function UserManagementModal({ isOpen, onClose, currentUser, addToast, onUsersChanged }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');
  const [submitting, setSubmitting] = useState(false);

  // Edit form state
  const [editingUser, setEditingUser] = useState(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState('viewer');
  const [editPassword, setEditPassword] = useState('');

  // Confirm delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/users`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tải danh sách tài khoản');
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
      setEditingUser(null);
      setConfirmDeleteId(null);
      setError(null);
    }
  }, [isOpen, fetchUsers]);

  if (!isOpen) return null;

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError(null);
    if (!newUsername.trim() || !newPassword) {
      setError('Vui lòng nhập tên đăng nhập và mật khẩu.');
      return;
    }
    setSubmitting(true);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          username: newUsername.trim(),
          displayName: newDisplayName.trim() || newUsername.trim(),
          password: newPassword,
          role: newRole
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo tài khoản');

      addToast(`Đã tạo tài khoản @${data.user.username} (${data.user.role.toUpperCase()})`, 'success');
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('viewer');
      setShowCreateForm(false);
      await fetchUsers();
      onUsersChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (user) => {
    setEditingUser(user);
    setEditDisplayName(user.displayName || user.username);
    setEditRole(user.role || 'viewer');
    setEditPassword('');
    setConfirmDeleteId(null);
    setError(null);
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setError(null);
    setSubmitting(true);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/users/${editingUser.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          displayName: editDisplayName.trim(),
          role: editRole,
          ...(editPassword ? { newPassword: editPassword } : {})
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể cập nhật tài khoản');

      addToast(`Đã cập nhật tài khoản @${data.user.username}`, 'success');
      setEditingUser(null);
      setEditPassword('');
      await fetchUsers();
      onUsersChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (user) => {
    setError(null);
    setSubmitting(true);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/users/${user.id}`, {
        method: 'DELETE',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể xóa tài khoản');

      addToast(`Đã xóa tài khoản @${user.username}`, 'success');
      setConfirmDeleteId(null);
      await fetchUsers();
      onUsersChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-container" style={{ maxWidth: '720px', width: '94%' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontWeight: 700, fontSize: '1.02rem' }}>
            <Users size={19} color="var(--accent-primary)" />
            Quản Lý Tài Khoản & Phân Quyền ({users.length})
          </span>
          <button className="toast-close" onClick={onClose} aria-label="Đóng" style={{ position: 'static' }}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', maxHeight: '76vh', overflowY: 'auto' }}>
          {/* Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Tạo tài khoản Viewer/Admin để sử dụng Chat SRE 1-1 và phân công xử lý sự cố.
            </span>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button
                type="button"
                className="toggle-btn"
                onClick={fetchUsers}
                disabled={loading}
                style={{ padding: '0.4rem 0.7rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} /> Làm mới
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setShowCreateForm(v => !v);
                  setEditingUser(null);
                  setError(null);
                }}
                style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <UserPlus size={14} /> {showCreateForm ? 'Đóng Form' : 'Tạo Tài Khoản'}
              </button>
            </div>
          </div>

          {error && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.6rem 0.85rem',
              borderRadius: '8px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
              fontSize: '0.82rem'
            }}>
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* Form Tạo Tài Khoản Mới */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateUser}
              style={{
                padding: '0.9rem',
                borderRadius: '10px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-color)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.65rem'
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Tên đăng nhập *
                </label>
                <input
                  type="text"
                  className="search-input"
                  style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                  placeholder="vd: viewer2"
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  className="search-input"
                  style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                  placeholder="vd: Giám Sát Viên 2"
                  value={newDisplayName}
                  onChange={e => setNewDisplayName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Mật khẩu (tối thiểu 6 ký tự) *
                </label>
                <input
                  type="password"
                  className="search-input"
                  style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                  placeholder="••••••"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Vai trò
                </label>
                <CustomSelect
                  className="select-filter"
                  style={{ width: '100%' }}
                  value={newRole}
                  onChange={e => setNewRole(e.target.value)}
                  options={[
                    { value: 'viewer', label: 'VIEWER (Giám sát viên)' },
                    { value: 'admin', label: 'ADMIN (Quản trị viên)' }
                  ]}
                />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.2rem' }}>
                <button type="button" className="toggle-btn" onClick={() => setShowCreateForm(false)} style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem' }}>
                  Hủy
                </button>
                <button type="submit" className="btn-primary" disabled={submitting} style={{ padding: '0.4rem 0.95rem', fontSize: '0.8rem' }}>
                  <Check size={14} /> Lưu Tài Khoản
                </button>
              </div>
            </form>
          )}

          {/* Form Sửa Tài Khoản */}
          {editingUser && (
            <form
              onSubmit={handleUpdateUser}
              style={{
                padding: '0.9rem',
                borderRadius: '10px',
                background: 'var(--bg-input)',
                border: '1px solid var(--accent-primary)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.65rem'
              }}
            >
              <div style={{ gridColumn: '1 / -1', fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                Chỉnh sửa tài khoản: @{editingUser.username}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  className="search-input"
                  style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                  value={editDisplayName}
                  onChange={e => setEditDisplayName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Vai trò
                </label>
                <CustomSelect
                  className="select-filter"
                  style={{ width: '100%' }}
                  value={editRole}
                  onChange={e => setEditRole(e.target.value)}
                  options={[
                    { value: 'viewer', label: 'VIEWER' },
                    { value: 'admin', label: 'ADMIN' }
                  ]}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                  Đặt lại mật khẩu (để trống nếu giữ nguyên)
                </label>
                <input
                  type="password"
                  className="search-input"
                  style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                  placeholder="Nhập mật khẩu mới..."
                  value={editPassword}
                  onChange={e => setEditPassword(e.target.value)}
                />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="toggle-btn" onClick={() => setEditingUser(null)} style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem' }}>
                  Hủy
                </button>
                <button type="submit" className="btn-primary" disabled={submitting} style={{ padding: '0.4rem 0.95rem', fontSize: '0.8rem' }}>
                  <Check size={14} /> Cập Nhật
                </button>
              </div>
            </form>
          )}

          {/* Danh sách tài khoản */}
          <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>Tài khoản</th>
                  <th style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>Tên hiển thị</th>
                  <th style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>Vai trò</th>
                  <th style={{ padding: '0.65rem 0.8rem', fontWeight: 600 }}>Đăng nhập cuối</th>
                  <th style={{ padding: '0.65rem 0.8rem', fontWeight: 600, textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '1.2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                      {loading ? 'Đang tải danh sách...' : 'Chưa có tài khoản nào.'}
                    </td>
                  </tr>
                ) : users.map(u => {
                  const isMe = currentUser?.id === u.id ||
                    (currentUser?.username && currentUser.username.toLowerCase() === u.username.toLowerCase());
                  const isAdmin = u.role === 'admin';
                  return (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color-subtle)' }}>
                      <td style={{ padding: '0.65rem 0.8rem', fontWeight: 600, fontFamily: 'monospace' }}>
                        @{u.username}
                        {isMe && (
                          <span style={{ marginLeft: '0.4rem', fontSize: '0.66rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(59,130,246,0.15)', color: '#3b82f6' }}>
                            Bạn
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.8rem', color: 'var(--text-primary)' }}>{u.displayName}</td>
                      <td style={{ padding: '0.65rem 0.8rem' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '6px',
                          background: isAdmin ? 'rgba(239,68,68,0.12)' : 'rgba(6,182,212,0.12)',
                          color: isAdmin ? '#ef4444' : '#06b6d4'
                        }}>
                          {isAdmin ? <Shield size={11} /> : <User size={11} />}
                          {u.role.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '0.65rem 0.8rem', color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                        {u.lastLogin ? new Date(u.lastLogin).toLocaleString('vi-VN') : 'Chưa đăng nhập'}
                      </td>
                      <td style={{ padding: '0.65rem 0.8rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          className="toggle-btn"
                          style={{ padding: '0.28rem 0.55rem', fontSize: '0.75rem', marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          title="Chỉnh sửa"
                        >
                          <Edit3 size={12} /> Sửa
                        </button>
                        {!isMe && (
                          confirmDeleteId === u.id ? (
                            <span style={{ display: 'inline-flex', gap: '0.25rem', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                disabled={submitting}
                                style={{ padding: '0.28rem 0.55rem', fontSize: '0.74rem', borderRadius: '6px', border: 'none', background: '#ef4444', color: '#fff', cursor: 'pointer', fontWeight: 600 }}
                              >
                                Xóa?
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="toggle-btn"
                                style={{ padding: '0.28rem 0.45rem', fontSize: '0.74rem' }}
                              >
                                Hủy
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="toggle-btn"
                              style={{ padding: '0.28rem 0.55rem', fontSize: '0.75rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                              title="Xóa tài khoản"
                            >
                              <Trash2 size={12} /> Xóa
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

