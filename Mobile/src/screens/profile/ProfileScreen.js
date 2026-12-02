import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Alert,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {
  KeyRound,
  Settings,
  Moon,
  Sun,
  LogOut,
  ChevronRight,
  Info,
  ShieldCheck,
  Users,
  Camera,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import UserAvatar from '../../components/UserAvatar';

export default function ProfileScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const { currentUser, isAdmin, logout, updateCurrentUser } = useAuth();
  const { showToast } = useToast();
  const activeBlue = colors.link || colors.primary;
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const handleChangeAvatar = async () => {
    if (uploadingAvatar) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast('Cần cấp quyền truy cập thư viện ảnh để đổi ảnh đại diện', 'error');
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
        showToast('Không đọc được dữ liệu ảnh từ thiết bị', 'error');
        return;
      }
      const mimeType = asset.mimeType || 'image/jpeg';
      const imageBase64 = `data:${mimeType};base64,${asset.base64}`;

      setUploadingAvatar(true);
      const res = await apiClient('/api/v1/auth/avatar', {
        method: 'PATCH',
        timeoutMs: 25000,
        body: JSON.stringify({ imageBase64 }),
      });
      const nextUser = res.user || { ...currentUser, avatarUrl: res.avatarUrl };
      await updateCurrentUser(nextUser);
      showToast('Đã cập nhật ảnh đại diện thành công!', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi tải ảnh đại diện lên Cloudinary', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleLogoutPress = () => {
    Alert.alert(
      'Đăng Xuất',
      'Bạn có chắc chắn muốn đăng xuất khỏi ứng dụng không?',
      [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Đăng xuất', style: 'destructive', onPress: logout },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Tài Khoản & Cài Đặt</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 84 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Profile Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            onPress={handleChangeAvatar}
            disabled={uploadingAvatar}
            activeOpacity={0.82}
            style={styles.avatarWrap}
          >
            <UserAvatar
              avatarUrl={currentUser?.avatarUrl}
              displayName={currentUser?.displayName}
              username={currentUser?.username}
              role={currentUser?.role}
              size={76}
              borderColor={colors.border}
            />
            <View style={[styles.cameraBadge, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
              {uploadingAvatar ? (
                <ActivityIndicator size={11} color="#ffffff" />
              ) : (
                <Camera size={12} color="#ffffff" />
              )}
            </View>
          </TouchableOpacity>

          <Text style={[styles.profileName, { color: colors.text }]}>
            {currentUser?.displayName || currentUser?.username || 'Kỹ sư SRE'}
          </Text>
          <Text style={[styles.profileUsername, { color: colors.textSecondary }]}>
            @{currentUser?.username || 'user'}
          </Text>

          <View
            style={[
              styles.rolePill,
              {
                backgroundColor: isAdmin ? colors.dangerLight : colors.primaryLight,
                borderColor: isAdmin ? colors.danger : colors.border,
              },
            ]}
          >
            <ShieldCheck size={12} color={isAdmin ? colors.danger : activeBlue} />
            <Text style={[styles.rolePillText, { color: isAdmin ? colors.danger : activeBlue }]}>
              {isAdmin ? 'QUẢN TRỊ VIÊN SRE' : 'THÀNH VIÊN SRE'}
            </Text>
          </View>

          <Text style={[styles.avatarHint, { color: colors.textMuted }]}>
            Chạm vào ảnh đại diện để tải ảnh mới
          </Text>
        </View>

        {/* Hệ Thống & Giao Diện */}
        <Text style={[styles.sectionHeading, { color: colors.textMuted }]}>HỆ THỐNG & BẢO MẬT</Text>
        <View style={[styles.menuGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.menuItem, { borderBottomWidth: 1.2, borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: colors.primaryLight }]}>
                {isDark ? <Moon size={16} color={activeBlue} /> : <Sun size={16} color={activeBlue} />}
              </View>
              <View style={styles.menuTextCol}>
                <Text style={[styles.menuItemText, { color: colors.text }]}>Giao diện Tối</Text>
                <Text style={[styles.menuItemSub, { color: colors.textMuted }]}>
                  {isDark ? 'Đang bật nền Tối (Dark Mode)' : 'Đang bật nền Sáng (Light Mode)'}
                </Text>
              </View>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.borderSubtle, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('ChangePassword')}
            activeOpacity={0.75}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: colors.primaryLight }]}>
                <KeyRound size={16} color={activeBlue} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={[styles.menuItemText, { color: colors.text }]}>Đổi mật khẩu</Text>
                <Text style={[styles.menuItemSub, { color: colors.textMuted }]}>Cập nhật mật khẩu đăng nhập</Text>
              </View>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Cụm Quản Trị Viên */}
        {isAdmin && (
          <>
            <Text style={[styles.sectionHeading, { color: colors.textMuted }]}>QUẢN TRỊ VIÊN SRE</Text>
            <View style={[styles.menuGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.menuItem, { borderBottomWidth: 1.2, borderBottomColor: colors.borderSubtle }]}
                onPress={() => navigation.navigate('UserManagement')}
                activeOpacity={0.75}
              >
                <View style={styles.menuItemLeft}>
                  <View style={[styles.menuIconBox, { backgroundColor: colors.primaryLight }]}>
                    <Users size={16} color={activeBlue} />
                  </View>
                  <View style={styles.menuTextCol}>
                    <Text style={[styles.menuItemText, { color: colors.text }]}>Quản lý tài khoản</Text>
                    <Text style={[styles.menuItemSub, { color: colors.textMuted }]}>
                      Tạo, sửa thông tin và phân quyền SRE
                    </Text>
                  </View>
                </View>
                <ChevronRight size={17} color={colors.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => navigation.navigate('AdminSettings')}
                activeOpacity={0.75}
              >
                <View style={styles.menuItemLeft}>
                  <View style={[styles.menuIconBox, { backgroundColor: colors.primaryLight }]}>
                    <Settings size={16} color={activeBlue} />
                  </View>
                  <View style={styles.menuTextCol}>
                    <Text style={[styles.menuItemText, { color: colors.text }]}>Cấu hình & Báo cáo</Text>
                    <Text style={[styles.menuItemSub, { color: colors.textMuted }]}>
                      Ngưỡng AI, Discord, Email và OpenSearch
                    </Text>
                  </View>
                </View>
                <ChevronRight size={17} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* Thông tin */}
        <Text style={[styles.sectionHeading, { color: colors.textMuted }]}>ỨNG DỤNG</Text>
        <View style={[styles.menuGroup, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.menuItem}>
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: colors.surfaceVariant }]}>
                <Info size={16} color={colors.textSecondary} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={[styles.menuItemText, { color: colors.text }]}>LogPulse SRE Mobile</Text>
                <Text style={[styles.menuItemSub, { color: colors.textMuted }]}>
                  Phiên bản v2.0.0 · Đồng bộ Web & Mobile
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Logout Pill CTA */}
        <TouchableOpacity
          style={[
            styles.logoutBtn,
            { backgroundColor: colors.dangerLight, borderColor: colors.danger },
          ]}
          onPress={handleLogoutPress}
          activeOpacity={0.82}
        >
          <LogOut size={16} color={colors.danger} />
          <Text style={[styles.logoutBtnText, { color: colors.danger }]}>Đăng Xuất Tài Khoản</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1.2,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  scrollContent: {
    padding: 16,
  },
  heroCard: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 22,
    borderRadius: 18,
    borderWidth: 1.2,
    marginBottom: 20,
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  profileUsername: {
    fontSize: 13,
    marginTop: 2,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1.2,
    marginTop: 10,
  },
  rolePillText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  avatarHint: {
    fontSize: 11.5,
    marginTop: 8,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginBottom: 8,
    marginLeft: 4,
  },
  menuGroup: {
    borderRadius: 18,
    borderWidth: 1.2,
    marginBottom: 18,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 8,
  },
  menuIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextCol: {
    flex: 1,
  },
  menuItemText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  menuItemSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 9999,
    borderWidth: 1.2,
    gap: 8,
    marginTop: 4,
  },
  logoutBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
