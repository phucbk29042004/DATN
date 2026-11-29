import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  UserPlus,
  Edit3,
  Trash2,
  RefreshCw,
  Check,
  X,
  AlertCircle,
  Search,
  Filter
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import CustomSelect from './CustomSelect.jsx';

const PAGE_BATCH_SIZE = 12;

const AVATAR_TONES = ['#334155', '#0f766e', '#1d4ed8', '#0369a1', '#4338ca', '#b45309'];

function getInitials(displayName, username) {
  const source = (displayName || username || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getAvatarColor(username) {
  let hash = 0;
  const s = username || '';
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getToken() {
  return sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
}

export default function UsersTab({ currentUser, addToast, onUsersChanged }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [displayedCount, setDisplayedCount] = useState(PAGE_BATCH_SIZE);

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
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await safeParseJson(res, 'Không thể tải danh sách tài khoản');
      if (!res.ok) throw new Error(data.error || `Không thể tải danh sách tài khoản (HTTP ${res.status})`);
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    setDisplayedCount(PAGE_BATCH_SIZE);
  }, [searchQuery, roleFilter]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter(u => {
      const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
      const matchSearch =
        !q ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q);
      return matchRole && matchSearch;
    });
  }, [users, searchQuery, roleFilter]);

  const visibleUsers = useMemo(
    () => filteredUsers.slice(0, displayedCount),
    [filteredUsers, displayedCount]
  );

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
      const data = await safeParseJson(res, 'Không thể tạo tài khoản');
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
    setShowCreateForm(false);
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
      const data = await safeParseJson(res, 'Không thể cập nhật tài khoản');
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
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await safeParseJson(res, 'Không thể xóa tài khoản');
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

  const cycleRoleFilter = () => {
    setRoleFilter(prev => (prev === 'ALL' ? 'admin' : prev === 'admin' ? 'viewer' : 'ALL'));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', width: '100%' }}>
      {/* Thanh công cụ tối giản 1 hàng giống Hình 1 */}
      <div className="users-toolbar">
        <div className="search-input-wrap" style={{ flex: 1, minWidth: '240px' }}>
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Tìm theo @username hoặc tên hiển thị..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Xóa từ khóa"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <button
          type="button"
          className="users-outline-btn"
          onClick={() => {
            setSearchQuery('');
            setRoleFilter('ALL');
          }}
        >
          Xem tất cả ({users.length})
        </button>

        <button
          type="button"
          className="users-outline-btn"
          onClick={cycleRoleFilter}
          title="Lọc theo vai trò"
        >
          <Filter size={14} />
          {roleFilter === 'ALL' ? 'Lọc vai trò' : roleFilter.toUpperCase()}
        </button>

        <button
          type="button"
          className="users-outline-btn"
          onClick={fetchUsers}
          disabled={loading}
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
          style={{ height: '38px', padding: '0 0.95rem', fontSize: '0.82rem', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          {showCreateForm ? <X size={14} /> : <UserPlus size={14} />}
          {showCreateForm ? 'Đóng' : 'Tạo tài khoản'}
        </button>
      </div>

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.6rem 0.85rem',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#ef4444',
            fontSize: '0.82rem'
          }}
        >
          <AlertCircle size={15} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Inline Form Tạo Tài Khoản */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateUser}
          className="card"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '0.75rem'
          }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Tên đăng nhập *
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="vd: viewer2"
              value={newUsername}
              onChange={e => setNewUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Tên hiển thị
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="vd: Giám Sát Viên 2"
              value={newDisplayName}
              onChange={e => setNewDisplayName(e.target.value)}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Mật khẩu (tối thiểu 6 ký tự) *
            </label>
            <input
              type="password"
              className="form-input"
              placeholder="••••••"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Vai trò
            </label>
            <CustomSelect
              style={{ width: '100%' }}
              value={newRole}
              onChange={e => setNewRole(e.target.value)}
              options={[
                { value: 'viewer', label: 'VIEWER (Giám sát viên)' },
                { value: 'admin', label: 'ADMIN (Quản trị viên)' }
              ]}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="users-outline-btn" onClick={() => setShowCreateForm(false)}>
              Hủy
            </button>
            <button type="submit" className="btn-primary" disabled={submitting} style={{ height: '38px', padding: '0 1rem', fontSize: '0.82rem' }}>
              <Check size={14} /> Lưu tài khoản
            </button>
          </div>
        </form>
      )}

      {/* Inline Form Sửa Tài Khoản */}
      {editingUser && (
        <form
          onSubmit={handleUpdateUser}
          className="card"
          style={{
            borderColor: 'var(--accent-primary)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '0.75rem'
          }}
        >
          <div style={{ gridColumn: '1 / -1', fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
            Chỉnh sửa tài khoản @{editingUser.username}
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Tên hiển thị
            </label>
            <input
              type="text"
              className="form-input"
              value={editDisplayName}
              onChange={e => setEditDisplayName(e.target.value)}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Vai trò
            </label>
            <CustomSelect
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
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Đặt lại mật khẩu mới (nếu đổi)
            </label>
            <input
              type="password"
              className="form-input"
              placeholder="Bỏ trống nếu giữ nguyên"
              value={editPassword}
              onChange={e => setEditPassword(e.target.value)}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="users-outline-btn" onClick={() => setEditingUser(null)}>
              Hủy
            </button>
            <button type="submit" className="btn-primary" disabled={submitting} style={{ height: '38px', padding: '0 1rem', fontSize: '0.82rem' }}>
              <Check size={14} /> Cập nhật
            </button>
          </div>
        </form>
      )}

      {/* Bảng danh sách tài khoản phong cách Hình 1 + Infinite Scroll */}
      <div
        className="users-table-wrap"
        onScroll={(e) => {
          const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
          if (scrollHeight - scrollTop <= clientHeight + 60 && displayedCount < filteredUsers.length) {
            setDisplayedCount(prev => Math.min(prev + PAGE_BATCH_SIZE, filteredUsers.length));
          }
        }}
      >
        <table className="users-table">
          <thead>
            <tr>
              <th>TÊN HIỂN THỊ</th>
              <th>USERNAME</th>
              <th>VAI TRÒ</th>
              <th>TRẠNG THÁI</th>
              <th>ĐĂNG NHẬP CUỐI</th>
              <th style={{ textAlign: 'right' }}>THAO TÁC</th>
            </tr>
          </thead>
          <tbody>
            {visibleUsers.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  {loading ? 'Đang tải danh sách tài khoản...' : 'Không tìm thấy tài khoản nào phù hợp.'}
                </td>
              </tr>
            ) : (
              visibleUsers.map((u) => {
                const isMe = currentUser?.id === u.id ||
                  (currentUser?.username && currentUser.username.toLowerCase() === u.username.toLowerCase());
                const isAdmin = u.role === 'admin';
                return (
                  <tr key={u.id || u.username}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <span
                          className="user-avatar-circle"
                          style={{ backgroundColor: getAvatarColor(u.username) }}
                        >
                          {getInitials(u.displayName, u.username)}
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {u.displayName || u.username}
                          </span>
                          {isMe && (
                            <span style={{ alignSelf: 'flex-start', fontSize: '0.64rem', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6' }}>
                              ĐANG ĐĂNG NHẬP
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      @{u.username}
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: isAdmin ? 'rgba(239, 68, 68, 0.12)' : 'rgba(59, 130, 246, 0.12)',
                          color: isAdmin ? '#ef4444' : '#3b82f6'
                        }}
                      >
                        {u.role.toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'rgba(16, 185, 129, 0.14)',
                          color: '#10b981'
                        }}
                      >
                        HOẠT ĐỘNG
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      {u.lastLogin ? new Date(u.lastLogin).toLocaleString('vi-VN') : 'Chưa đăng nhập'}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          className="user-icon-action edit"
                          title="Chỉnh sửa"
                          aria-label={`Sửa ${u.username}`}
                        >
                          <Edit3 size={14} />
                        </button>
                        {!isMe && (
                          confirmDeleteId === u.id ? (
                            <span style={{ display: 'inline-flex', gap: '0.25rem', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                disabled={submitting}
                                className="user-icon-action"
                                style={{ background: '#ef4444', color: '#ffffff' }}
                                title="Xác nhận xóa"
                              >
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="user-icon-action"
                                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                                title="Hủy xóa"
                              >
                                <X size={14} />
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="user-icon-action delete"
                              title="Xóa tài khoản"
                              aria-label={`Xóa ${u.username}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer counter & infinite scroll fallback */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        <span>Cuộn xuống để nạp thêm danh sách tự động</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span>Hiển thị {visibleUsers.length} / {filteredUsers.length} tài khoản</span>
          {displayedCount < filteredUsers.length && (
            <button
              type="button"
              className="users-outline-btn"
              style={{ height: '30px', padding: '0 0.7rem', fontSize: '0.74rem' }}
              onClick={() => setDisplayedCount(prev => Math.min(prev + PAGE_BATCH_SIZE, filteredUsers.length))}
            >
              Tải thêm
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
