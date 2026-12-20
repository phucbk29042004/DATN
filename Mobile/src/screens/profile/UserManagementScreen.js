import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  UserPlus,
  Edit3,
  Trash2,
  Shield,
  User,
  X,
  Check,
  Camera,
  Search,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import UserAvatar from '../../components/UserAvatar';
import FilterSheetModal from '../../components/FilterSheetModal';

export default function UserManagementScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { currentUser, updateCurrentUser } = useAuth();
  const { showToast } = useToast();
  const activeBlue = colors.link || colors.primary;

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [filterOpen, setFilterOpen] = useState(false);

  // Form Modal State (Create or Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('viewer');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await apiClient('/users');
      setUsers(res.users || []);
    } catch (err) {
      showToast(err.message || 'Không thể tải danh sách tài khoản', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    setUsername('');
    setDisplayName('');
    setPassword('');
    setRole('viewer');
    setAvatarUrl('');
    setFormOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setUsername(u.username);
    setDisplayName(u.displayName || u.username);
    setPassword('');
    setRole(u.role || 'viewer');
    setAvatarUrl(u.avatarUrl || '');
    setFormOpen(true);
  };

  const handlePickAvatar = async () => {
    if (uploadingAvatar) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast('Cần cấp quyền thư viện ảnh để tải ảnh đại diện', 'error');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.65,
        base64: true,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      if (!asset.base64) {
        showToast('Không thể đọc dữ liệu ảnh', 'error');
        return;
      }
      const mimeType = asset.mimeType || 'image/jpeg';
      const imageBase64 = `data:${mimeType};base64,${asset.base64}`;

      setUploadingAvatar(true);
      const res = await apiClient('/api/v1/upload/avatar', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({
          imageBase64,
          targetUserId: editingUser?.id,
          previewOnly: !editingUser,
        }),
      });
      setAvatarUrl(res.avatarUrl || '');
      if (res.user && editingUser && (editingUser.id === currentUser?.id || editingUser.username === currentUser?.username)) {
        await updateCurrentUser(res.user);
      }
      showToast('Đã tải ảnh đại diện lên Cloudinary!', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi tải ảnh lên Cloudinary', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveUser = async () => {
    if (submitting) return;
    if (!editingUser && (!username.trim() || !password)) {
      showToast('Vui lòng nhập tên đăng nhập và mật khẩu', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingUser) {
        const res = await apiClient(`/users/${editingUser.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            displayName: displayName.trim(),
            role,
            avatarUrl: avatarUrl || null,
            ...(password ? { newPassword: password } : {}),
          }),
        });
        if (res.user && (editingUser.id === currentUser?.id || editingUser.username === currentUser?.username)) {
          await updateCurrentUser(res.user);
        }
        showToast(`Đã cập nhật @${editingUser.username}`, 'success');
      } else {
        const res = await apiClient('/users', {
          method: 'POST',
          body: JSON.stringify({
            username: username.trim(),
            displayName: displayName.trim() || username.trim(),
            password,
            role,
            ...(avatarUrl ? { avatarUrl } : {}),
          }),
        });
        showToast(`Đã tạo tài khoản @${res.user?.username || username.trim()}`, 'success');
      }
      setFormOpen(false);
      fetchUsers();
    } catch (err) {
      showToast(err.message || 'Thao tác thất bại', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = (u) => {
    Alert.alert(
      'Xóa Tài Khoản',
      `Bạn có chắc muốn xóa tài khoản @${u.username} (${u.displayName}) không?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient(`/users/${u.id}`, { method: 'DELETE' });
              showToast(`Đã xóa @${u.username}`, 'success');
              fetchUsers();
            } catch (err) {
              showToast(err.message || 'Không thể xóa tài khoản', 'error');
            }
          },
        },
      ]
    );
  };

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (!searchText.trim()) return true;
    const q = searchText.trim().toLowerCase();
    return (
      (u.username || '').toLowerCase().includes(q) ||
      (u.displayName || '').toLowerCase().includes(q)
    );
  });

  const adminCount = users.filter((u) => u.role === 'admin').length;
  const viewerCount = users.length - adminCount;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Quản Lý Tài Khoản ({filteredUsers.length})
        </Text>
        <TouchableOpacity
          onPress={openCreateModal}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          activeOpacity={0.85}
        >
          <UserPlus size={14} color="#ffffff" />
          <Text style={styles.addBtnText}>Tạo mới</Text>
        </TouchableOpacity>
      </View>

      {/* Search + Unified Role Filter Bar */}
      <View style={[styles.searchBarRow, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.background }]}>
        <View style={[styles.searchInputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Search size={15} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Tìm tên hoặc @username..."
            placeholderTextColor={colors.textMuted}
            value={searchText}
            onChangeText={setSearchText}
            autoCapitalize="none"
          />
          {!!searchText && (
            <TouchableOpacity onPress={() => setSearchText('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={[
            styles.filterPillBtn,
            {
              backgroundColor: roleFilter !== 'ALL' ? colors.primaryLight : colors.surface,
              borderColor: roleFilter !== 'ALL' ? colors.primary : colors.border,
            },
          ]}
          onPress={() => setFilterOpen(true)}
          activeOpacity={0.8}
        >
          <SlidersHorizontal size={14} color={roleFilter !== 'ALL' ? activeBlue : colors.textSecondary} />
          <Text
            style={[
              styles.filterPillText,
              { color: roleFilter !== 'ALL' ? activeBlue : colors.text },
            ]}
          >
            {roleFilter === 'admin' ? 'Admin' : roleFilter === 'viewer' ? 'Viewer' : 'Lọc'}
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: Math.max(insets.bottom, 28) }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchUsers();
              }}
              tintColor={colors.primary}
            />
          }
        >
          {/* Compact role distribution strip */}
          <View style={[styles.statsStrip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.statsStripText, { color: colors.textSecondary }]}>
              Tổng <Text style={{ fontWeight: '700', color: colors.text }}>{users.length}</Text> tài khoản
              {' · '}
              <Text style={{ fontWeight: '700', color: colors.danger }}>{adminCount}</Text> Quản trị
              {' · '}
              <Text style={{ fontWeight: '700', color: activeBlue }}>{viewerCount}</Text> Người xem
            </Text>
          </View>

          {filteredUsers.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <User size={28} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Không tìm thấy tài khoản</Text>
              <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                Thử đổi từ khóa hoặc đặt lại bộ lọc vai trò.
              </Text>
            </View>
          ) : (
            filteredUsers.map((u) => {
              const isMe =
                currentUser?.id === u.id ||
                (currentUser?.username && currentUser.username.toLowerCase() === u.username.toLowerCase());
              const isRoleAdmin = u.role === 'admin';
              return (
                <View
                  key={u.id}
                  style={[styles.userCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={styles.userTopRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                      <UserAvatar
                        avatarUrl={u.avatarUrl}
                        displayName={u.displayName}
                        username={u.username}
                        role={u.role}
                        size={44}
                        borderColor={colors.border}
                      />
                      <View style={{ flex: 1 }}>
                        <View style={styles.nameLine}>
                          <Text style={[styles.displayName, { color: colors.text }]} numberOfLines={1}>
                            {u.displayName || u.username}
                          </Text>
                          {isMe && (
                            <View style={[styles.selfPill, { backgroundColor: colors.primaryLight }]}>
                              <Text style={[styles.selfPillText, { color: activeBlue }]}>BẠN</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.usernameText, { color: colors.textSecondary }]} numberOfLines={1}>
                          @{u.username}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.roleBadge,
                        {
                          backgroundColor: isRoleAdmin ? colors.dangerLight : colors.primaryLight,
                          borderColor: isRoleAdmin ? colors.danger : colors.border,
                        },
                      ]}
                    >
                      {isRoleAdmin ? (
                        <Shield size={11} color={colors.danger} />
                      ) : (
                        <User size={11} color={activeBlue} />
                      )}
                      <Text
                        style={[
                          styles.roleText,
                          { color: isRoleAdmin ? colors.danger : activeBlue },
                        ]}
                      >
                        {isRoleAdmin ? 'Quản trị' : 'Người xem'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.userFooterRow, { borderTopColor: colors.borderSubtle }]}>
                    <Text style={[styles.lastLoginText, { color: colors.textMuted }]} numberOfLines={1}>
                      {u.lastLogin
                        ? `Đăng nhập: ${new Date(u.lastLogin).toLocaleString('vi-VN')}`
                        : 'Chưa đăng nhập'}
                    </Text>
                    <View style={styles.actionsWrap}>
                      <TouchableOpacity
                        style={[styles.iconActionBtn, { borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}
                        onPress={() => openEditModal(u)}
                        activeOpacity={0.75}
                      >
                        <Edit3 size={13} color={activeBlue} />
                        <Text style={[styles.iconActionLabel, { color: activeBlue }]}>Sửa</Text>
                      </TouchableOpacity>
                      {!isMe && (
                        <TouchableOpacity
                          style={[styles.iconActionBtn, { borderColor: colors.danger, backgroundColor: colors.dangerLight }]}
                          onPress={() => handleConfirmDelete(u)}
                          activeOpacity={0.75}
                        >
                          <Trash2 size={13} color={colors.danger} />
                          <Text style={[styles.iconActionLabel, { color: colors.danger }]}>Xóa</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Role Filter Modal */}
      <FilterSheetModal
        visible={filterOpen}
        title="Lọc Tài Khoản SRE"
        values={{ role: roleFilter }}
        sections={[
          {
            key: 'role',
            label: 'Vai trò tài khoản',
            options: [
              { value: 'ALL', label: `Tất cả (${users.length})` },
              { value: 'admin', label: `Quản trị viên (${adminCount})` },
              { value: 'viewer', label: `Người xem (${viewerCount})` },
            ],
          },
        ]}
        onReset={() => setRoleFilter('ALL')}
        onApply={(next) => setRoleFilter(next.role || 'ALL')}
        onClose={() => setFilterOpen(false)}
      />

      {/* Create / Edit Modal */}
      <Modal visible={formOpen} transparent animationType="slide" onRequestClose={() => setFormOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {editingUser ? `Chỉnh sửa @${editingUser.username}` : 'Tạo Tài Khoản Mới'}
              </Text>
              <TouchableOpacity onPress={() => setFormOpen(false)}>
                <X size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Ảnh đại diện Cloudinary */}
            <View style={styles.modalAvatarRow}>
              <TouchableOpacity onPress={handlePickAvatar} disabled={uploadingAvatar} activeOpacity={0.8}>
                <UserAvatar
                  avatarUrl={avatarUrl}
                  displayName={displayName}
                  username={username}
                  role={role}
                  size={58}
                  borderColor={colors.border}
                />
              </TouchableOpacity>
              <View style={{ flex: 1, gap: 6 }}>
                <TouchableOpacity
                  onPress={handlePickAvatar}
                  disabled={uploadingAvatar}
                  style={[styles.avatarPickBtn, { borderColor: activeBlue, backgroundColor: colors.primaryLight }]}
                >
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color={activeBlue} />
                  ) : (
                    <>
                      <Camera size={14} color={activeBlue} />
                      <Text style={[styles.avatarPickText, { color: activeBlue }]}>Chọn ảnh đại diện</Text>
                    </>
                  )}
                </TouchableOpacity>
                {!!avatarUrl && (
                  <TouchableOpacity onPress={() => setAvatarUrl('')}>
                    <Text style={{ fontSize: 11.5, color: colors.danger, fontWeight: '600' }}>Xóa ảnh đại diện</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {!editingUser && (
              <>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Tên đăng nhập *</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
                  placeholder="vd: nguoixem2"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  value={username}
                  onChangeText={setUsername}
                />
              </>
            )}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Tên hiển thị</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="vd: Người Xem 2"
              placeholderTextColor={colors.textMuted}
              value={displayName}
              onChangeText={setDisplayName}
            />

            {/* Tự đổi mật khẩu phải qua màn Đổi mật khẩu (cần mật khẩu cũ, giữ phiên đăng nhập) */}
            {!(editingUser && (editingUser.id === currentUser?.id || editingUser.username === currentUser?.username)) && (
              <>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                {editingUser ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu (tối thiểu 6 ký tự) *'}
              </Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
                placeholder="••••••"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              </>
            )}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Vai trò</Text>
            <View style={styles.roleSwitchRow}>
              {['viewer', 'admin'].map((r) => {
                const selected = role === r;
                return (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.roleChoiceBtn,
                      {
                        backgroundColor: selected ? colors.primaryLight : colors.surfaceVariant,
                        borderColor: selected ? activeBlue : colors.border,
                      },
                    ]}
                    onPress={() => setRole(r)}
                  >
                    <Text style={[styles.roleChoiceText, { color: selected ? activeBlue : colors.textSecondary }]}>
                      {r === 'admin' ? 'Quản trị viên' : 'Người xem'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary, marginBottom: Math.max(insets.bottom, 12) }]}
              onPress={handleSaveUser}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Check size={16} color="#ffffff" />
                  <Text style={styles.saveBtnText}>
                    {editingUser ? 'Cập Nhật Tài Khoản' : 'Lưu Tài Khoản'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1.2,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.25 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  addBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '700' },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.2,
  },
  searchInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.2,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  filterPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  statsStrip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.2,
    marginBottom: 12,
  },
  statsStripText: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    borderRadius: 18,
    borderWidth: 1.2,
    marginTop: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptySub: { fontSize: 12.5, marginTop: 4, textAlign: 'center' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  userCard: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.2,
    marginBottom: 10,
  },
  userTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  displayName: { fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  selfPill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 9999 },
  selfPillText: { fontSize: 9.5, fontWeight: '800' },
  usernameText: { fontSize: 12, marginTop: 2 },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
  },
  roleText: { fontSize: 10.5, fontWeight: '700' },
  userFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1.2,
    gap: 8,
  },
  lastLoginText: { fontSize: 11, flex: 1 },
  actionsWrap: { flexDirection: 'row', gap: 8 },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  iconActionLabel: { fontSize: 11.5, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1.2,
    borderLeftWidth: 1.2,
    borderRightWidth: 1.2,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1.2,
    marginBottom: 14,
  },
  modalTitle: { fontSize: 15.5, fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 5, marginTop: 6 },
  input: {
    borderWidth: 1.2,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    marginBottom: 6,
  },
  roleSwitchRow: { flexDirection: 'row', gap: 10, marginTop: 4, marginBottom: 16 },
  roleChoiceBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9999,
    borderWidth: 1.2,
    alignItems: 'center',
  },
  roleChoiceText: { fontSize: 12.5, fontWeight: '700' },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 9999,
  },
  saveBtnText: { color: '#ffffff', fontSize: 13.5, fontWeight: '700' },
  modalAvatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  avatarPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  avatarPickText: {
    fontSize: 12,
    fontWeight: '600',
  },
});

