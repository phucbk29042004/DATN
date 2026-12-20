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
  Clock,
  RotateCcw
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import { mapRoleLabel } from '../i18n.js';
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

function formatDateTime(ts, isVi = true) {
  if (!ts) return isVi ? 'Chưa đăng nhập' : 'Never logged in';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(isVi ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function compressImageToDataUrl(file, maxSize = 512, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('IMAGE_READ_ERROR'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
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

export default function UsersTab({ currentUser, addToast, onUsersChanged, onCurrentUserUpdated, lang = 'vi' }) {
  const isVi = lang === 'vi';
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Tìm kiếm & Bộ lọc inline ngay bên dưới thanh công cụ
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterLoginStatus, setFilterLoginStatus] = useState('ALL');
  const [filterCreatedFrom, setFilterCreatedFrom] = useState('');
  const [filterCreatedTo, setFilterCreatedTo] = useState('');
  const [sortBy, setSortBy] = useState('role_asc');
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
      const data = await safeParseJson(
        res,
        isVi ? 'Không thể tải danh sách tài khoản' : 'Failed to load user directory'
      );
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isVi ? `Không thể tải danh sách tài khoản (HTTP ${res.status})` : `Failed to load accounts (HTTP ${res.status})`)
        );
      }
      const list = Array.isArray(data.users) ? data.users : [];
      setUsers(list);
      if (showToastOnSuccess) {
        addToast(
          isVi ? `Đã làm mới ${list.length} tài khoản thành công` : `Refreshed ${list.length} accounts successfully`,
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
    fetchUsers(false);
  }, [fetchUsers]);

  useEffect(() => {
    setDisplayedCount(PAGE_BATCH_SIZE);
  }, [appliedSearch, filterRole, filterLoginStatus, filterCreatedFrom, filterCreatedTo, sortBy]);

  const filteredUsers = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    const fromMs = parseBoundaryMs(filterCreatedFrom, false);
    const toMs = parseBoundaryMs(filterCreatedTo, true);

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

  const activeFilterCount =
    (filterRole !== 'ALL' ? 1 : 0) +
    (filterLoginStatus !== 'ALL' ? 1 : 0) +
    (filterCreatedFrom ? 1 : 0) +
    (filterCreatedTo ? 1 : 0) +
    (sortBy !== 'role_asc' ? 1 : 0);

  const handleExecuteSearch = (e) => {
    e?.preventDefault();
    const clean = searchInput.trim();
    setAppliedSearch(clean);
    addToast(
      clean
        ? (isVi ? `Đang tìm kiếm tài khoản theo "${clean}"` : `Searching accounts for "${clean}"`)
        : (isVi ? 'Đang hiển thị toàn bộ tài khoản' : 'Showing all accounts'),
      'info'
    );
  };

  const handleViewAll = () => {
    setSearchInput('');
    setAppliedSearch('');
    setFilterRole('ALL');
    setFilterLoginStatus('ALL');
    setFilterCreatedFrom('');
    setFilterCreatedTo('');
    setSortBy('role_asc');
    addToast(
      isVi ? `Đã đặt lại bộ lọc · Hiển thị ${users.length} tài khoản` : `Filters cleared · Showing ${users.length} accounts`,
      'info'
    );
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

  const handleAvatarFileSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast(isVi ? 'Vui lòng chọn tệp hình ảnh hợp lệ' : 'Please select a valid image file', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      addToast(isVi ? 'Ảnh quá lớn, vui lòng chọn ảnh dưới 5MB' : 'Image too large, please pick under 5MB', 'error');
      return;
    }

    setUploadingAvatar(true);
    try {
      const compressedBase64 = await compressImageToDataUrl(file, 512, 0.85);
      const token = getToken();
      const res = await fetch(`${API_BASE}/upload/avatar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          imageBase64: compressedBase64,
          targetUserId: editingUser?.id || undefined,
          previewOnly: !editingUser
        })
      });
      const data = await safeParseJson(res, isVi ? 'Không thể tải ảnh đại diện' : 'Failed to upload avatar');
      if (!res.ok) throw new Error(data.error || (isVi ? 'Tải ảnh thất bại' : 'Avatar upload failed'));
      setFormAvatarUrl(data.avatarUrl);
      addToast(isVi ? 'Đã tải ảnh đại diện thành công' : 'Avatar uploaded successfully', 'success');
    } catch (err) {
      const msg = err.message === 'IMAGE_READ_ERROR'
        ? (isVi ? 'Không thể đọc tệp hình ảnh' : 'Unable to read image file')
        : err.message;
      addToast(msg, 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveUserForm = async (e) => {
    e.preventDefault();
    if (submitting || uploadingAvatar) return;

    const trimmedUsername = formUsername.trim();
    if (!editingUser) {
      if (trimmedUsername.length < 3) {
        addToast(isVi ? 'Tên đăng nhập phải có ít nhất 3 ký tự' : 'Username must be at least 3 characters', 'warn');
        return;
      }
      if (!formPassword || formPassword.length < 6) {
        addToast(isVi ? 'Mật khẩu phải có ít nhất 6 ký tự' : 'Password must be at least 6 characters', 'warn');
        return;
      }
    } else if (formPassword && formPassword.length < 6) {
      addToast(isVi ? 'Mật khẩu mới phải có ít nhất 6 ký tự' : 'New password must be at least 6 characters', 'warn');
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
            displayName: formDisplayName.trim() || editingUser.username,
            role: formRole,
            avatarUrl: formAvatarUrl || null,
            ...(formPassword ? { newPassword: formPassword } : {})
          })
        });
        const data = await safeParseJson(res, isVi ? 'Không thể cập nhật tài khoản' : 'Failed to update account');
        if (!res.ok) throw new Error(data.error || (isVi ? 'Không thể cập nhật tài khoản' : 'Failed to update account'));

        addToast(isVi ? `Đã cập nhật tài khoản @${data.user.username}` : `Updated @${data.user.username}`, 'success');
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
            username: trimmedUsername,
            displayName: formDisplayName.trim() || trimmedUsername,
            password: formPassword,
            role: formRole,
            avatarUrl: formAvatarUrl || null
          })
        });
        const data = await safeParseJson(res, isVi ? 'Không thể tạo tài khoản' : 'Failed to create account');
        if (!res.ok) throw new Error(data.error || (isVi ? 'Không thể tạo tài khoản' : 'Failed to create account'));

        addToast(
          isVi ? `Đã tạo tài khoản @${data.user.username}` : `Created @${data.user.username}`,
          'success'
        );
      }

      setFormModalOpen(false);
      await fetchUsers(false);
      onUsersChanged?.();
    } catch (err) {
      const msg = err.message === 'IMAGE_READ_ERROR'
        ? (isVi ? 'Không thể đọc tệp hình ảnh' : 'Unable to read image file')
        : err.message;
      addToast(msg, 'error');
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
      const data = await safeParseJson(res, isVi ? 'Không thể xóa tài khoản' : 'Failed to delete account');
      if (!res.ok) throw new Error(data.error || (isVi ? 'Không thể xóa tài khoản' : 'Failed to delete account'));

      addToast(isVi ? `Đã xóa tài khoản @${deleteTargetUser.username}` : `Deleted @${deleteTargetUser.username}`, 'success');
      setDeleteTargetUser(null);
      setDetailUser(null);
      await fetchUsers(false);
      onUsersChanged?.();
    } catch (err) {
      const msg = err.message === 'IMAGE_READ_ERROR'
        ? (isVi ? 'Không thể đọc tệp hình ảnh' : 'Unable to read image file')
        : err.message;
      addToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', width: '100%' }}>
      {/* Thanh tìm kiếm & nút chức năng đồng bộ màu sắc + chiều cao */}
      <form className="users-toolbar-row" onSubmit={handleExecuteSearch}>
        <div className="search-input-wrapper" style={{ flex: '1 1 240px', minWidth: '220px' }}>
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder={isVi ? 'Tìm theo username, tên hiển thị hoặc ID...' : 'Search by username, display name or ID...'}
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
                addToast(isVi ? 'Đã xóa từ khóa tìm kiếm' : 'Cleared search query', 'info');
              }}
              aria-label={isVi ? 'Xóa từ khóa' : 'Clear search'}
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
                  ? (isVi ? 'Đã mở bộ lọc tài khoản' : 'Opened account filters')
                  : (isVi ? 'Đã thu gọn bộ lọc tài khoản' : 'Collapsed account filters'),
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

          <button type="button" className="users-action-pill btn-tone-teal" onClick={handleViewAll}>
            <RotateCcw size={14} />
            <span>{isVi ? `Xem tất cả (${users.length})` : `View all (${users.length})`}</span>
          </button>

          <button
            type="button"
            className="users-action-pill btn-tone-cyan"
            onClick={() => fetchUsers(true)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            className="users-action-pill btn-tone-success"
            onClick={openCreateModal}
          >
            <UserPlus size={14} />
            <span>{isVi ? 'Tạo tài khoản' : 'New Account'}</span>
          </button>
        </div>
      </form>

      {/* Form bộ lọc xổ xuống bên dưới thanh tìm kiếm */}
      {filterPanelOpen && (
        <div className="inline-filter-panel">
          <div className="inline-filter-grid">
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                {isVi ? 'Vai trò' : 'Role'}
              </label>
              <CustomSelect
                style={{ width: '100%' }}
                value={filterRole}
                onChange={e => setFilterRole(e.target.value)}
                options={[
                  { value: 'ALL', label: isVi ? 'Tất cả vai trò' : 'All roles' },
                  { value: 'admin', label: isVi ? 'Quản trị viên' : 'Admin' },
                  { value: 'viewer', label: isVi ? 'Giám sát viên' : 'Viewer' }
                ]}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                {isVi ? 'Trạng thái đăng nhập' : 'Login status'}
              </label>
              <CustomSelect
                style={{ width: '100%' }}
                value={filterLoginStatus}
                onChange={e => setFilterLoginStatus(e.target.value)}
                options={[
                  { value: 'ALL', label: isVi ? 'Tất cả trạng thái' : 'All statuses' },
                  { value: 'LOGGED_IN', label: isVi ? 'Đã từng đăng nhập' : 'Logged in before' },
                  { value: 'NEVER', label: isVi ? 'Chưa đăng nhập lần nào' : 'Never logged in' }
                ]}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                {isVi ? 'Ngày tạo từ' : 'Created from'}
              </label>
              <CustomDateTimePicker
                value={filterCreatedFrom}
                onChange={setFilterCreatedFrom}
                placeholder={isVi ? 'Từ ngày giờ...' : 'From date & time...'}
                lang={lang}
                align="left"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                {isVi ? 'Đến ngày' : 'To date'}
              </label>
              <CustomDateTimePicker
                value={filterCreatedTo}
                onChange={setFilterCreatedTo}
                placeholder={isVi ? 'Đến ngày giờ...' : 'To date & time...'}
                lang={lang}
                align="right"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                {isVi ? 'Sắp xếp theo' : 'Sort by'}
              </label>
              <CustomSelect
                style={{ width: '100%' }}
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                options={[
                  { value: 'role_asc', label: isVi ? 'Mặc định theo vai trò' : 'Default by role' },
                  { value: 'created_desc', label: isVi ? 'Ngày tạo mới nhất' : 'Newest created' },
                  { value: 'last_login_desc', label: isVi ? 'Đăng nhập gần nhất' : 'Most recent login' }
                ]}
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
                  setFilterCreatedFrom(toLocalDateTimeValue(new Date(now.getTime() - preset.ms)));
                  setFilterCreatedTo(toLocalDateTimeValue(now));
                  addToast(isVi ? `Đã chọn lọc ${preset.vi}` : `Selected ${preset.en}`, 'info');
                }}
              >
                {isVi ? preset.vi : preset.en}
              </button>
            ))}
            {(filterCreatedFrom || filterCreatedTo) && (
              <button
                type="button"
                className="quick-range-pill clear"
                onClick={() => {
                  setFilterCreatedFrom('');
                  setFilterCreatedTo('');
                  addToast(isVi ? 'Đã xóa khoảng ngày tạo' : 'Cleared date range', 'info');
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
              onClick={handleViewAll}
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
                  isVi ? `Đang hiển thị ${filteredUsers.length} tài khoản phù hợp` : `Showing ${filteredUsers.length} matching accounts`,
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

      {/* Bảng danh sách tài khoản bo góc + header xanh dịu không khe trắng + hover giống tab Sự cố */}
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
              <th>{isVi ? 'NGƯỜI DÙNG' : 'USER'}</th>
              <th>{isVi ? 'TÊN ĐĂNG NHẬP' : 'USERNAME'}</th>
              <th>{isVi ? 'VAI TRÒ' : 'ROLE'}</th>
              <th>{isVi ? 'TRẠNG THÁI' : 'STATUS'}</th>
              <th>{isVi ? 'NGÀY TẠO' : 'CREATED AT'}</th>
              <th>{isVi ? 'ĐĂNG NHẬP CUỐI' : 'LAST LOGIN'}</th>
              <th style={{ textAlign: 'right' }}>{isVi ? 'THAO TÁC' : 'ACTIONS'}</th>
            </tr>
          </thead>
          <tbody>
            {visibleUsers.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  {loading
                    ? (isVi ? 'Đang tải danh sách tài khoản...' : 'Loading accounts...')
                    : (isVi ? 'Không tìm thấy tài khoản nào phù hợp.' : 'No matching accounts found.')}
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
                      addToast(isVi ? `Đang xem chi tiết @${u.username}` : `Viewing @${u.username} details`, 'info');
                    }}
                    title={isVi ? 'Bấm để xem chi tiết tài khoản' : 'Click to inspect account'}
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
                              {isVi ? 'ĐANG ĐĂNG NHẬP' : 'CURRENT SESSION'}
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
                        {mapRoleLabel(u.role, lang)}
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
                        {isVi ? 'HOẠT ĐỘNG' : 'ACTIVE'}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {u.createdAt ? formatDateTime(u.createdAt, isVi) : '—'}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                      {formatDateTime(u.lastLogin, isVi)}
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
                            addToast(isVi ? `Mở chi tiết @${u.username}` : `Opened @${u.username} details`, 'info');
                          }}
                          className="user-action-btn view"
                          title={isVi ? 'Xem chi tiết' : 'View details'}
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="user-icon-action edit"
                          title={isVi ? 'Chỉnh sửa' : 'Edit'}
                        >
                          <Edit3 size={14} />
                        </button>
                        {!isMe && (
                          <button
                            type="button"
                            onClick={() => setDeleteTargetUser(u)}
                            className="user-icon-action delete"
                            title={isVi ? 'Xóa tài khoản' : 'Delete account'}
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)', flexWrap: 'wrap', gap: '0.5rem' }}>
        <span>
          {isVi
            ? 'Cuộn xuống để nạp thêm danh sách tự động · Bấm vào dòng để xem chi tiết'
            : 'Scroll down to load more automatically · Click any row for details'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span>
            {isVi
              ? `Hiển thị ${visibleUsers.length} / ${filteredUsers.length} tài khoản`
              : `Showing ${visibleUsers.length} / ${filteredUsers.length} accounts`}
          </span>
          {displayedCount < filteredUsers.length && (
            <button
              type="button"
              className="users-action-pill btn-tone-cyan"
              style={{ height: '30px', padding: '0 0.7rem', fontSize: '0.74rem' }}
              onClick={() => {
                const nextCount = Math.min(displayedCount + PAGE_BATCH_SIZE, filteredUsers.length);
                setDisplayedCount(nextCount);
                addToast(
                  isVi ? `Đang hiển thị ${nextCount} / ${filteredUsers.length} tài khoản` : `Showing ${nextCount} / ${filteredUsers.length} accounts`,
                  'info'
                );
              }}
            >
              {isVi ? 'Tải thêm' : 'Load more'}
            </button>
          )}
        </div>
      </div>

      {/* ── MODAL CHI TIẾT TÀI KHOẢN ─────────────────────────────────────────── */}
      {detailUser && (
        <div className="modal-overlay" onClick={() => setDetailUser(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '680px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                <Eye size={17} color="var(--accent-primary)" />
                {isVi ? 'Chi Tiết Tài Khoản' : 'Account Details'}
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
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{isVi ? 'ID Hệ Thống' : 'System ID'}</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 600, marginTop: '2px', wordBreak: 'break-all' }}>{detailUser.id}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{isVi ? 'Vai trò' : 'Role'}</div>
                  <div style={{ fontWeight: 700, color: detailUser.role === 'admin' ? '#ef4444' : '#0284c7', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {detailUser.role === 'admin' ? <Shield size={13} /> : <User size={13} />}
                    {mapRoleLabel(detailUser.role, lang)}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={11} /> {isVi ? 'Ngày tạo' : 'Created at'}
                  </div>
                  <div style={{ marginTop: '2px', fontWeight: 500 }}>{detailUser.createdAt ? formatDateTime(detailUser.createdAt, isVi) : '—'}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Clock size={11} /> {isVi ? 'Đăng nhập cuối' : 'Last login'}
                  </div>
                  <div style={{ marginTop: '2px', fontWeight: 500 }}>{formatDateTime(detailUser.lastLogin, isVi)}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color-subtle)' }}>
                {!(currentUser?.id === detailUser.id) && (
                  <button
                    type="button"
                    className="users-action-pill btn-tone-danger"
                    onClick={() => setDeleteTargetUser(detailUser)}
                  >
                    <Trash2 size={14} /> {isVi ? 'Xóa' : 'Delete'}
                  </button>
                )}
                <button
                  type="button"
                  className="users-action-pill btn-tone-primary"
                  onClick={() => openEditModal(detailUser)}
                >
                  <Edit3 size={14} /> {isVi ? 'Chỉnh sửa' : 'Edit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL TẠO / CHỈNH SỬA TÀI KHOẢN ──────────────────────────────────── */}
      {formModalOpen && (
        <div className="modal-overlay" onClick={() => setFormModalOpen(false)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '700px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                {editingUser ? <Edit3 size={17} color="var(--accent-primary)" /> : <UserPlus size={17} color="var(--accent-primary)" />}
                {editingUser
                  ? (isVi ? `Chỉnh Sửa Tài Khoản @${editingUser.username}` : `Edit Account @${editingUser.username}`)
                  : (isVi ? 'Tạo Tài Khoản Mới' : 'Create New Account')}
              </span>
              <button type="button" className="toast-close" onClick={() => setFormModalOpen(false)} style={{ position: 'static' }}>
                <X size={18} />
              </button>
            </div>

            <form className="modal-body" onSubmit={handleSaveUserForm} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Upload Avatar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', padding: '0.75rem', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-color-subtle)' }}>
                <UserAvatar user={{ username: formUsername || 'user', displayName: formDisplayName, avatarUrl: formAvatarUrl }} size={52} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {isVi ? 'Ảnh đại diện' : 'Profile avatar'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                    <label
                      className="users-action-pill btn-tone-cyan"
                      style={{ height: '32px', padding: '0 0.75rem', fontSize: '0.76rem', cursor: uploadingAvatar ? 'wait' : 'pointer' }}
                    >
                      <Upload size={13} />
                      {uploadingAvatar ? (isVi ? 'Đang tải lên...' : 'Uploading...') : (isVi ? 'Chọn ảnh từ máy' : 'Choose image')}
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
                        className="users-action-pill btn-tone-danger"
                        style={{ height: '32px', padding: '0 0.65rem', fontSize: '0.76rem' }}
                        onClick={() => {
                          setFormAvatarUrl('');
                          addToast(isVi ? 'Đã gỡ ảnh đại diện khỏi biểu mẫu' : 'Removed avatar from form', 'info');
                        }}
                      >
                        {isVi ? 'Gỡ ảnh' : 'Remove'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {!editingUser && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {isVi ? 'Tên đăng nhập *' : 'Username *'}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={isVi ? 'vd: viewer2' : 'e.g. viewer2'}
                    value={formUsername}
                    onChange={e => setFormUsername(e.target.value)}
                    required
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {isVi ? 'Tên hiển thị' : 'Display name'}
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder={isVi ? 'vd: Giám Sát Viên 2' : 'e.g. Operator 2'}
                  value={formDisplayName}
                  onChange={e => setFormDisplayName(e.target.value)}
                />
              </div>

              {/* Tự đổi mật khẩu phải qua "Đổi mật khẩu" (cần mật khẩu cũ, giữ phiên đăng nhập) */}
              {!(editingUser && currentUser?.id === editingUser.id) && (
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {editingUser
                    ? (isVi ? 'Mật khẩu mới · bỏ trống nếu giữ nguyên' : 'New password · leave blank to keep current')
                    : (isVi ? 'Mật khẩu · tối thiểu 6 ký tự *' : 'Password · minimum 6 characters *')}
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
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {isVi ? 'Vai trò' : 'Role'}
                </label>
                <CustomSelect
                  lang={lang}
                  style={{ width: '100%' }}
                  value={formRole}
                  onChange={e => setFormRole(e.target.value)}
                  options={[
                    { value: 'viewer', label: mapRoleLabel('viewer', lang) },
                    { value: 'admin', label: mapRoleLabel('admin', lang) }
                  ]}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
                <button type="button" className="users-outline-btn" onClick={() => setFormModalOpen(false)}>
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="users-action-pill btn-tone-success"
                  disabled={submitting || uploadingAvatar}
                >
                  <Check size={14} /> {editingUser ? (isVi ? 'Lưu thay đổi' : 'Save changes') : (isVi ? 'Tạo tài khoản' : 'Create account')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL XÁC NHẬN XÓA TÀI KHOẢN ─────────────────────────────────────── */}
      {deleteTargetUser && (
        <div className="modal-overlay" onClick={() => setDeleteTargetUser(null)} aria-modal="true" role="dialog">
          <div className="modal-container" style={{ maxWidth: '540px', width: '94%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#ef4444' }}>
                <Trash2 size={17} /> {isVi ? 'Xác Nhận Xóa Tài Khoản' : 'Confirm Account Deletion'}
              </span>
              <button type="button" className="toast-close" onClick={() => setDeleteTargetUser(null)} style={{ position: 'static' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>
                {isVi
                  ? <>Bạn có chắc chắn muốn xóa tài khoản <strong>@{deleteTargetUser.username}</strong> không? Hành động này không thể hoàn tác.</>
                  : <>Are you sure you want to delete account <strong>@{deleteTargetUser.username}</strong>? This action cannot be undone.</>}
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="users-outline-btn" onClick={() => setDeleteTargetUser(null)}>
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={submitting}
                  className="users-action-pill btn-tone-danger"
                >
                  <Trash2 size={14} /> {isVi ? 'Xóa vĩnh viễn' : 'Delete permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
