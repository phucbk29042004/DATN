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
  Filter,
  Upload,
  Eye,
  Shield,
  User,
  Calendar,
  Clock
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import CustomSelect from './CustomSelect.jsx';

const PAGE_BATCH_SIZE = 12;
const AVATAR_TONES = ['#0284c7', '#0369a1', '#0f766e', '#1d4ed8', '#334155', '#b45309'];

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

function formatDateTime(ts) {
  if (!ts) return 'Chưa đăng nhập';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return String(ts);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function UserAvatar({ user, size = 34 }) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [user?.avatarUrl]);

  if (user?.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.displayName || user.username}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: '1px solid var(--border-color)',
          flexShrink: 0
        }}
      />
    );
  }

  return (
    <span
      className="user-avatar-circle"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
        backgroundColor: getAvatarColor(user?.username)
      }}
    >
      {getInitials(user?.displayName, user?.username)}
    </span>
  );
}

export default function UsersTab({ currentUser, addToast, onUsersChanged, onCurrentUserUpdated }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Tìm kiếm & Bộ lọc các trường SQL của bảng nguoi_dung
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [sqlFilterOpen, setSqlFilterOpen] = useState(false);
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterLoginStatus, setFilterLoginStatus] = useState('ALL'); // ALL | LOGGED_IN | NEVER
  const [filterCreatedFrom, setFilterCreatedFrom] = useState('');
  const [filterCreatedTo, setFilterCreatedTo] = useState('');
  const [sortBy, setSortBy] = useState('role_asc'); // role_asc | created_desc | last_login_desc
  const [displayedCount, setDisplayedCount] = useState(PAGE_BATCH_SIZE);

  // Modals: Detail | Create/Edit Form | Delete Confirm
  const [detailUser, setDetailUser] = useState(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formUsername, setFormUsername] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState('viewer');
  const [formAvatarUrl, setFormAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTargetUser, setDeleteTargetUser] = useState(null);

  const fetchUsers = useCallback(async (showToastOnSuccess = false) => {
    setLoading(true);
    setError(null);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/users`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await safeParseJson(res, 'Không thể tải danh sách tài khoản');
      if (!res.ok) throw new Error(data.error || `Không thể tải danh sách tài khoản (HTTP ${res.status})`);
      const list = Array.isArray(data.users) ? data.users : [];
      setUsers(list);
      if (showToastOnSuccess) {
        addToast(`Đã làm mới ${list.length} tài khoản từ SQLite`, 'success');
      }
    } catch (err) {
      setError(err.message);
      if (showToastOnSuccess) addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchUsers(false);
  }, [fetchUsers]);

  useEffect(() => {
    setDisplayedCount(PAGE_BATCH_SIZE);
  }, [appliedSearch, filterRole, filterLoginStatus, filterCreatedFrom, filterCreatedTo, sortBy]);

  const filteredUsers = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    const fromMs = filterCreatedFrom ? new Date(`${filterCreatedFrom}T00:00:00`).getTime() : null;
    const toMs = filterCreatedTo ? new Date(`${filterCreatedTo}T23:59:59`).getTime() : null;

    const list = users.filter(u => {
      if (filterRole !== 'ALL' && u.role !== filterRole) return false;
      if (filterLoginStatus === 'LOGGED_IN' && !u.lastLogin) return false;
      if (filterLoginStatus === 'NEVER' && u.lastLogin) return false;

      if (fromMs || toMs) {
        const createdMs = u.createdAt ? new Date(u.createdAt).getTime() : null;
        if (!createdMs) return false;
        if (fromMs && createdMs < fromMs) return false;
        if (toMs && createdMs > toMs) return false;
      }

      if (q) {
        const match =
          (u.username || '').toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.id || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    if (sortBy === 'created_desc') {
      return [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    if (sortBy === 'last_login_desc') {
      return [...list].sort((a, b) => new Date(b.lastLogin || 0) - new Date(a.lastLogin || 0));
    }
    return list;
  }, [users, appliedSearch, filterRole, filterLoginStatus, filterCreatedFrom, filterCreatedTo, sortBy]);

  const visibleUsers = useMemo(
    () => filteredUsers.slice(0, displayedCount),
    [filteredUsers, displayedCount]
  );

  const activeSqlFilterCount =
    (filterRole !== 'ALL' ? 1 : 0) +
    (filterLoginStatus !== 'ALL' ? 1 : 0) +
    (filterCreatedFrom ? 1 : 0) +
    (filterCreatedTo ? 1 : 0) +
    (sortBy !== 'role_asc' ? 1 : 0);

  const handleExecuteSearch = (e) => {
    e?.preventDefault();
    const clean = searchInput.trim();
    setAppliedSearch(clean);
    addToast(clean ? `Đang tìm kiếm tài khoản theo "${clean}"` : 'Đang hiển thị toàn bộ tài khoản', 'info');
  };

  const handleViewAll = () => {
    setSearchInput('');
    setAppliedSearch('');
    setFilterRole('ALL');
    setFilterLoginStatus('ALL');
    setFilterCreatedFrom('');
    setFilterCreatedTo('');
    setSortBy('role_asc');
    addToast(`Đã đặt lại bộ lọc · Hiển thị ${users.length} tài khoản`, 'info');
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFormUsername('');
    setFormDisplayName('');
    setFormPassword('');
    setFormRole('viewer');
    setFormAvatarUrl('');
    setError(null);
    setFormModalOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setFormUsername(user.username || '');
    setFormDisplayName(user.displayName || user.username || '');
    setFormPassword('');
    setFormRole(user.role || 'viewer');
    setFormAvatarUrl(user.avatarUrl || '');
    setError(null);
    setDetailUser(null);
    setFormModalOpen(true);
  };

  const handleAvatarFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Vui lòng chọn tệp hình ảnh (.png, .jpg, .webp)', 'error');
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      addToast('Ảnh quá lớn, vui lòng chọn ảnh dưới 3.5MB', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      setUploadingAvatar(true);
      try {
        const token = getToken();
        const res = await fetch(`${API_BASE}/upload/avatar`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            imageBase64: reader.result,
            targetUserId: editingUser?.id || undefined,
            previewOnly: !editingUser
          })
        });
        const data = await safeParseJson(res, 'Không thể tải ảnh lên Cloudinary');
        if (!res.ok) throw new Error(data.error || 'Upload ảnh thất bại');
        setFormAvatarUrl(data.avatarUrl);
        addToast('Đã tải ảnh đại diện lên Cloudinary', 'success');
      } catch (err) {
        addToast(err.message, 'error');
      } finally {
        setUploadingAvatar(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveUserForm = async (e) => {
    e.preventDefault();
    if (submitting || uploadingAvatar) return;

    if (!editingUser && (!formUsername.trim() || !formPassword)) {
      addToast('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu', 'warn');
      return;
    }

    setSubmitting(true);
    try {
      const token = getToken();
      if (editingUser) {
        const res = await fetch(`${API_BASE}/users/${editingUser.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            displayName: formDisplayName.trim(),
            role: formRole,
            avatarUrl: formAvatarUrl || null,
            ...(formPassword ? { newPassword: formPassword } : {})
          })
        });
        const data = await safeParseJson(res, 'Không thể cập nhật tài khoản');
        if (!res.ok) throw new Error(data.error || 'Không thể cập nhật tài khoản');

        addToast(`Đã cập nhật tài khoản @${data.user.username}`, 'success');
        if (currentUser && data.user.id === currentUser.id) {
          onCurrentUserUpdated?.(data.user);
        }
      } else {
        const res = await fetch(`${API_BASE}/users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            username: formUsername.trim(),
            displayName: formDisplayName.trim() || formUsername.trim(),
            password: formPassword,
            role: formRole,
            avatarUrl: formAvatarUrl || null
          })
        });
        const data = await safeParseJson(res, 'Không thể tạo tài khoản');
        if (!res.ok) throw new Error(data.error || 'Không thể tạo tài khoản');

        addToast(`Đã tạo tài khoản @${data.user.username} (${data.user.role.toUpperCase()})`, 'success');
      }

      setFormModalOpen(false);
      await fetchUsers(false);
      onUsersChanged?.();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetUser || submitting) return;
    setSubmitting(true);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/users/${deleteTargetUser.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await safeParseJson(res, 'Không thể xóa tài khoản');
      if (!res.ok) throw new Error(data.error || 'Không thể xóa tài khoản');

      addToast(`Đã xóa tài khoản @${deleteTargetUser.username}`, 'success');
      setDeleteTargetUser(null);
      setDetailUser(null);
      await fetchUsers(false);
      onUsersChanged?.();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', width: '100%' }}>
      {/* Thanh tìm kiếm & action bar gọn 1 hàng */}
      <form className="users-toolbar" onSubmit={handleExecuteSearch}>
        <div className="search-input-wrapper" style={{ flex: 1, minWidth: '220px' }}>
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Tìm theo @username, tên hiển thị hoặc ID..."
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              className="search-clear"
              onClick={() => {
                setSearchInput('');
                setAppliedSearch('');
                addToast('Đã xóa từ khóa tìm kiếm', 'info');
              }}
              aria-label="Xóa từ khóa"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <button
          type="submit"
          className="btn-primary"
          style={{ height: '38px', padding: '0 0.95rem', fontSize: '0.82rem', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <Search size={14} /> Tìm kiếm
        </button>

        <button
          type="button"
          className="users-outline-btn"
          onClick={() => {
            setSqlFilterOpen(true);
            addToast('Mở bộ lọc trường dữ liệu SQL', 'info');
          }}
        >
          <Filter size={14} />
          Bộ lọc SQL{activeSqlFilterCount > 0 ? ` (${activeSqlFilterCount})` : ''}
        </button>

        <button
          type="button"
          className="users-outline-btn"
          onClick={handleViewAll}
        >
          Xem tất cả ({users.length})
        </button>

        <button
          type="button"
          className="users-outline-btn"
          onClick={() => fetchUsers(true)}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Làm mới
        </button>

        <button
          type="button"
          className="btn-primary"
          onClick={openCreateModal}
          style={{ height: '38px', padding: '0 0.95rem', fontSize: '0.82rem', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <UserPlus size={14} /> Tạo tài khoản
        </button>
      </form>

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

      {/* Bảng danh sách tài khoản có border từng ô & click dòng xem chi tiết */}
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
              <th>NGƯỜI DÙNG</th>
              <th>USERNAME</th>
              <th>VAI TRÒ</th>
              <th>TRẠNG THÁI</th>
              <th>NGÀY TẠO</th>
              <th>ĐĂNG NHẬP CUỐI</th>
              <th style={{ textAlign: 'right' }}>THAO TÁC</th>
            </tr>
          </thead>
          <tbody>
            {visibleUsers.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  {loading ? 'Đang tải danh sách tài khoản...' : 'Không tìm thấy tài khoản nào phù hợp.'}
                </td>
              </tr>
            ) : (
              visibleUsers.map((u) => {
                const isMe = currentUser?.id === u.id ||
                  (currentUser?.username && currentUser.username.toLowerCase() === u.username.toLowerCase());
                const isAdmin = u.role === 'admin';
                return (
                  <tr
                    key={u.id || u.username}
                    onClick={() => {
                      setDetailUser(u);
                      addToast(`Đang xem chi tiết tài khoản @${u.username}`, 'info');
                    }}
                    title="Bấm để xem chi tiết tài khoản"
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <UserAvatar user={u} size={34} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {u.displayName || u.username}
                          </span>
                          {isMe && (
                            <span style={{ alignSelf: 'flex-start', fontSize: '0.64rem', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', background: 'rgba(2, 132, 199, 0.14)', color: '#0284c7' }}>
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
                          background: isAdmin ? 'rgba(239, 68, 68, 0.12)' : 'rgba(2, 132, 199, 0.12)',
                          color: isAdmin ? '#ef4444' : '#0284c7'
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
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {u.createdAt ? formatDateTime(u.createdAt) : '—'}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {formatDateTime(u.lastLogin)}
                    </td>
                    <td
                      style={{ textAlign: 'right', whiteSpace: 'nowrap' }}
                      onClick={e => e.stopPropagation()}
                    >
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailUser(u);
                            addToast(`Mở chi tiết @${u.username}`, 'info');
                          }}
                          className="user-icon-action"
                          style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}
                          title="Xem chi tiết"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="user-icon-action edit"
                          title="Chỉnh sửa"
                        >
                          <Edit3 size={14} />
                        </button>
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetUser(u)}
                            className="user-icon-action delete"
                            title="Xóa tài khoản"
                          >
                            <Trash2 size={14} />
                          </button>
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

      {/* Footer Infinite Scroll */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        <span>Cuộn xuống để nạp thêm danh sách tự động · Bấm vào dòng để xem chi tiết</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span>Hiển thị {visibleUsers.length} / {filteredUsers.length} tài khoản</span>
          {displayedCount < filteredUsers.length && (
            <button
              type="button"
              className="users-outline-btn"
              style={{ height: '30px', padding: '0 0.7rem', fontSize: '0.74rem' }}
              onClick={() => {
                const nextCount = Math.min(displayedCount + PAGE_BATCH_SIZE, filteredUsers.length);
                setDisplayedCount(nextCount);
                addToast(`Đang hiển thị ${nextCount} / ${filteredUsers.length} tài khoản`, 'info');
              }}
            >
              Tải thêm
            </button>
          )}
        </div>
      </div>

      {/* ── MODAL 1: BỘ LỌC TRƯỜNG DỮ LIỆU SQL (nguoi_dung) ───────────────── */}
      {sqlFilterOpen && (
        <div className="modal-overlay" onClick={() => setSqlFilterOpen(false)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '480px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                <Filter size={17} color="var(--accent-primary)" />
                Bộ Lọc Trường SQL
              </span>
              <button type="button" className="toast-close" onClick={() => setSqlFilterOpen(false)} style={{ position: 'static' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Vai trò (vai_tro)
                </label>
                <CustomSelect
                  style={{ width: '100%' }}
                  value={filterRole}
                  onChange={e => setFilterRole(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'Tất cả vai trò' },
                    { value: 'admin', label: 'ADMIN (Quản trị viên)' },
                    { value: 'viewer', label: 'VIEWER (Giám sát viên)' }
                  ]}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Lần cuối đăng nhập
                </label>
                <CustomSelect
                  style={{ width: '100%' }}
                  value={filterLoginStatus}
                  onChange={e => setFilterLoginStatus(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'Tất cả trạng thái đăng nhập' },
                    { value: 'LOGGED_IN', label: 'Đã từng đăng nhập (NOT NULL)' },
                    { value: 'NEVER', label: 'Chưa đăng nhập lần nào (NULL)' }
                  ]}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Ngày tạo từ
                  </label>
                  <input
                    type="date"
                    className="form-input"
                    value={filterCreatedFrom}
                    onChange={e => setFilterCreatedFrom(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Đến ngày
                  </label>
                  <input
                    type="date"
                    className="form-input"
                    value={filterCreatedTo}
                    onChange={e => setFilterCreatedTo(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Sắp xếp kết quả
                </label>
                <CustomSelect
                  style={{ width: '100%' }}
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  options={[
                    { value: 'role_asc', label: 'Mặc định (Admin trước, tên A-Z)' },
                    { value: 'created_desc', label: 'Ngày tạo mới nhất (ngay_tao DESC)' },
                    { value: 'last_login_desc', label: 'Đăng nhập gần nhất (lan_cuoi_dang_nhap DESC)' }
                  ]}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
                <button
                  type="button"
                  className="users-outline-btn"
                  onClick={() => {
                    handleViewAll();
                    setSqlFilterOpen(false);
                  }}
                >
                  Đặt lại
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ height: '38px', padding: '0 1rem', fontSize: '0.84rem' }}
                  onClick={() => {
                    setSqlFilterOpen(false);
                    addToast('Đã áp dụng bộ lọc trường SQL', 'success');
                  }}
                >
                  <Check size={14} /> Áp dụng lọc
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: CHI TIẾT TÀI KHOẢN (KHI CLICK DÒNG) ───────────────────── */}
      {detailUser && (
        <div className="modal-overlay" onClick={() => setDetailUser(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '460px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                <Eye size={17} color="var(--accent-primary)" />
                Chi Tiết Tài Khoản
              </span>
              <button type="button" className="toast-close" onClick={() => setDetailUser(null)} style={{ position: 'static' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border-color-subtle)' }}>
                <UserAvatar user={detailUser} size={56} />
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {detailUser.displayName || detailUser.username}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                    @{detailUser.username}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.82rem' }}>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>ID Hệ Thống</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 600, marginTop: '2px', wordBreak: 'break-all' }}>{detailUser.id}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Vai trò (vai_tro)</div>
                  <div style={{ fontWeight: 700, color: detailUser.role === 'admin' ? '#ef4444' : '#0284c7', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {detailUser.role === 'admin' ? <Shield size={13} /> : <User size={13} />}
                    {detailUser.role.toUpperCase()}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={11} /> Ngày tạo (ngay_tao)
                  </div>
                  <div style={{ marginTop: '2px', fontWeight: 500 }}>{detailUser.createdAt ? formatDateTime(detailUser.createdAt) : '—'}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Clock size={11} /> Đăng nhập cuối
                  </div>
                  <div style={{ marginTop: '2px', fontWeight: 500 }}>{formatDateTime(detailUser.lastLogin)}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color-subtle)' }}>
                {!(currentUser?.id === detailUser.id) && (
                  <button
                    type="button"
                    className="users-outline-btn"
                    style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,0.35)' }}
                    onClick={() => setDeleteTargetUser(detailUser)}
                  >
                    <Trash2 size={14} /> Xóa
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary"
                  style={{ height: '38px', padding: '0 1rem', fontSize: '0.84rem' }}
                  onClick={() => openEditModal(detailUser)}
                >
                  <Edit3 size={14} /> Chỉnh sửa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: TẠO / CHỈNH SỬA TÀI KHOẢN + CLOUDINARY AVATAR ─────────── */}
      {formModalOpen && (
        <div className="modal-overlay" onClick={() => setFormModalOpen(false)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '500px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                {editingUser ? <Edit3 size={17} color="var(--accent-primary)" /> : <UserPlus size={17} color="var(--accent-primary)" />}
                {editingUser ? `Chỉnh Sửa Tài Khoản @${editingUser.username}` : 'Tạo Tài Khoản Mới'}
              </span>
              <button type="button" className="toast-close" onClick={() => setFormModalOpen(false)} style={{ position: 'static' }}>
                <X size={18} />
              </button>
            </div>

            <form className="modal-body" onSubmit={handleSaveUserForm} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Upload Avatar Cloudinary */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', padding: '0.75rem', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-color-subtle)' }}>
                <UserAvatar user={{ username: formUsername || 'user', displayName: formDisplayName, avatarUrl: formAvatarUrl }} size={52} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Ảnh đại diện (Cloudinary)
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                    <label
                      className="users-outline-btn"
                      style={{ height: '32px', padding: '0 0.75rem', fontSize: '0.76rem', cursor: uploadingAvatar ? 'wait' : 'pointer' }}
                    >
                      <Upload size={13} />
                      {uploadingAvatar ? 'Đang tải lên...' : 'Chọn ảnh từ máy'}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={handleAvatarFileSelect}
                        disabled={uploadingAvatar}
                      />
                    </label>
                    {formAvatarUrl && (
                      <button
                        type="button"
                        className="users-outline-btn"
                        style={{ height: '32px', padding: '0 0.65rem', fontSize: '0.76rem', color: '#ef4444' }}
                        onClick={() => {
                          setFormAvatarUrl('');
                          addToast('Đã gỡ ảnh đại diện khỏi biểu mẫu', 'info');
                        }}
                      >
                        Gỡ ảnh
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {!editingUser && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Tên đăng nhập (ten_dang_nhap) *
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="vd: viewer2"
                    value={formUsername}
                    onChange={e => setFormUsername(e.target.value)}
                    required
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Tên hiển thị (ten_hien_thi)
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="vd: Giám Sát Viên 2"
                  value={formDisplayName}
                  onChange={e => setFormDisplayName(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {editingUser ? 'Mật khẩu mới (bỏ trống nếu giữ nguyên)' : 'Mật khẩu (tối thiểu 6 ký tự) *'}
                </label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="••••••"
                  value={formPassword}
                  onChange={e => setFormPassword(e.target.value)}
                  required={!editingUser}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Vai trò (vai_tro)
                </label>
                <CustomSelect
                  style={{ width: '100%' }}
                  value={formRole}
                  onChange={e => setFormRole(e.target.value)}
                  options={[
                    { value: 'viewer', label: 'VIEWER (Giám sát viên)' },
                    { value: 'admin', label: 'ADMIN (Quản trị viên)' }
                  ]}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
                <button type="button" className="users-outline-btn" onClick={() => setFormModalOpen(false)}>
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting || uploadingAvatar}
                  style={{ height: '38px', padding: '0 1rem', fontSize: '0.84rem' }}
                >
                  <Check size={14} /> {editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 4: XÁC NHẬN XÓA TÀI KHOẢN ─────────────────────────────────── */}
      {deleteTargetUser && (
        <div className="modal-overlay" onClick={() => setDeleteTargetUser(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '420px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#ef4444' }}>
                <Trash2 size={17} /> Xác Nhận Xóa Tài Khoản
              </span>
              <button type="button" className="toast-close" onClick={() => setDeleteTargetUser(null)} style={{ position: 'static' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>
                Bạn có chắc chắn muốn xóa tài khoản <strong>@{deleteTargetUser.username}</strong> ({deleteTargetUser.displayName}) không? Hành động này không thể hoàn tác.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="users-outline-btn" onClick={() => setDeleteTargetUser(null)}>
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={submitting}
                  style={{
                    height: '38px',
                    padding: '0 1rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <Trash2 size={14} /> Xóa vĩnh viễn
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
