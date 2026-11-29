import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Edit3,
  Trash2,
  Shield,
  User,
  RefreshCw,
  Check,
  X,
  AlertCircle,
  Search
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import CustomSelect from './CustomSelect.jsx';

const PAGE_BATCH_SIZE = 12;

function getToken() {
  return sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
}

export default function UsersTab({ currentUser, addToast, onUsersChanged }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Tìm kiếm, lọc & cuộn vô hạn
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

  // Inline 2-step delete confirm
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

  // Reset số dòng hiển thị khi đổi bộ lọc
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
      {/* Card Header + Bộ lọc & Thao tác */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            <span className="card-title">
              <Users size={16} />
              Quản Lý Tài Khoản &amp; Phân Quyền ({users.length})
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Tạo và quản lý tài khoản Admin/Viewer dùng cho Chat SRE 1-1 và phân công xử lý sự cố.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="toggle-btn"
              onClick={fetchUsers}
              disabled={loading}
              style={{ height: '38px', padding: '0 0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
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
              style={{ height: '38px', padding: '0 1rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', borderRadius: 'var(--radius-md)' }}
            >
              {showCreateForm ? <X size={14} /> : <UserPlus size={14} />}
              {showCreateForm ? 'Đóng Form' : 'Tạo Tài Khoản'}
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '0.25rem' }}>
          <div className="search-input-wrap" style={{ flex: 1, minWidth: '220px' }}>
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
                aria-label="Xóa từ khóa tìm tài khoản"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <CustomSelect
            style={{ minWidth: '175px' }}
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'Tất cả vai trò' },
              { value: 'admin', label: 'Quản trị viên (ADMIN)' },
              { value: 'viewer', label: 'Giám sát viên (VIEWER)' }
            ]}
          />
        </div>

        {error && (
          <div
            style={{
              marginTop: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 0.9rem',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.12)',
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
            style={{
              marginTop: '0.9rem',
              padding: '1rem',
              borderRadius: '12px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-color)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '0.75rem'
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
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
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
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
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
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
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Vai trò (RBAC)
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
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button type="button" className="toggle-btn" onClick={() => setShowCreateForm(false)} style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}>
                Hủy
              </button>
              <button type="submit" className="btn-primary" disabled={submitting} style={{ padding: '0.45rem 1rem', fontSize: '0.82rem' }}>
                <Check size={14} /> Lưu Tài Khoản
              </button>
            </div>
          </form>
        )}

        {/* Inline Form Chỉnh Sửa */}
        {editingUser && (
          <form
            onSubmit={handleUpdateUser}
            style={{
              marginTop: '0.9rem',
              padding: '1rem',
              borderRadius: '12px',
              background: 'var(--bg-input)',
              border: '1px solid var(--accent-primary)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '0.75rem'
            }}
          >
            <div style={{ gridColumn: '1 / -1', fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
              Chỉnh sửa tài khoản: @{editingUser.username}
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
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
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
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
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Đặt lại mật khẩu (bỏ trống nếu giữ nguyên)
              </label>
              <input
                type="password"
                className="form-input"
                placeholder="Nhập mật khẩu mới..."
                value={editPassword}
                onChange={e => setEditPassword(e.target.value)}
              />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="toggle-btn" onClick={() => setEditingUser(null)} style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}>
                Hủy
              </button>
              <button type="submit" className="btn-primary" disabled={submitting} style={{ padding: '0.45rem 1rem', fontSize: '0.82rem' }}>
                <Check size={14} /> Cập Nhật
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Bảng Danh Sách Tài Khoản (Infinite Scroll giống Drain Templates) */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          <span>Danh sách tài khoản hệ thống SQLite</span>
          <span style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>
            Đang hiển thị {visibleUsers.length} / {filteredUsers.length} tài khoản
          </span>
        </div>

        <div
          className="table-container"
          style={{ maxHeight: '520px', overflowY: 'auto' }}
          onScroll={(e) => {
            const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
            if (scrollHeight - scrollTop <= clientHeight + 60 && displayedCount < filteredUsers.length) {
              setDisplayedCount(prev => Math.min(prev + PAGE_BATCH_SIZE, filteredUsers.length));
            }
          }}
        >
          <table className="log-table">
            <thead>
              <tr>
                <th style={{ width: '56px' }}>#</th>
                <th>Tài khoản</th>
                <th>Tên hiển thị</th>
                <th>Vai trò</th>
                <th>Đăng nhập cuối</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '1.75rem', color: 'var(--text-muted)' }}>
                    {loading ? 'Đang tải danh sách tài khoản...' : 'Không tìm thấy tài khoản nào phù hợp.'}
                  </td>
                </tr>
              ) : (
                visibleUsers.map((u, idx) => {
                  const isMe = currentUser?.id === u.id ||
                    (currentUser?.username && currentUser.username.toLowerCase() === u.username.toLowerCase());
                  const isAdmin = u.role === 'admin';
                  return (
                    <tr key={u.id || u.username}>
                      <td style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td style={{ fontWeight: 600, fontFamily: 'monospace' }}>
                        @{u.username}
                        {isMe && (
                          <span style={{ marginLeft: '0.45rem', fontSize: '0.68rem', padding: '1px 6px', borderRadius: '5px', background: 'rgba(59,130,246,0.14)', color: '#3b82f6' }}>
                            Bạn
                          </span>
                        )}
                      </td>
                      <td style={{ color: 'var(--text-primary)' }}>{u.displayName}</td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            background: isAdmin ? 'rgba(239,68,68,0.12)' : 'rgba(6,182,212,0.12)',
                            color: isAdmin ? '#ef4444' : '#0891b2',
                            border: `1px solid ${isAdmin ? 'rgba(239,68,68,0.28)' : 'rgba(6,182,212,0.28)'}`
                          }}
                        >
                          {isAdmin ? <Shield size={11} /> : <User size={11} />}
                          {u.role.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                        {u.lastLogin ? new Date(u.lastLogin).toLocaleString('vi-VN') : 'Chưa đăng nhập'}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          className="toggle-btn"
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem', marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        >
                          <Edit3 size={12} /> Sửa
                        </button>
                        {!isMe && (
                          confirmDeleteId === u.id ? (
                            <span style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                disabled={submitting}
                                style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', borderRadius: '6px', border: 'none', background: '#ef4444', color: '#fff', cursor: 'pointer', fontWeight: 600 }}
                              >
                                Xóa?
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="toggle-btn"
                                style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
                              >
                                Hủy
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="toggle-btn"
                              style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                            >
                              <Trash2 size={12} /> Xóa
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {displayedCount < filteredUsers.length && (
          <div style={{ textAlign: 'center', paddingTop: '0.85rem' }}>
            <button
              type="button"
              className="toggle-btn"
              onClick={() => setDisplayedCount(prev => Math.min(prev + PAGE_BATCH_SIZE, filteredUsers.length))}
              style={{
                padding: '0.45rem 1.25rem',
                fontSize: '0.8rem',
                borderRadius: '8px',
                color: 'var(--accent-primary)',
                fontWeight: 600
              }}
            >
              Tải thêm {Math.min(PAGE_BATCH_SIZE, filteredUsers.length - displayedCount)} tài khoản tiếp theo ({visibleUsers.length} / {filteredUsers.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

