import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { ensureNotificationPermission, showLocalNotification } from '../services/pushNotifications';
import { startRealtime, stopRealtime, onRealtime } from '../services/realtime';

import AuthStackNavigator from './AuthStackNavigator';
import AppStackNavigator from './AppStackNavigator';
import FloatingAiAssistant from '../components/FloatingAiAssistant';

function GlobalNotificationBridge({ username }) {
  const { recordIncomingChatPeer, recordIncomingNotification } = useAuth();
  const seenIdsRef = useRef(new Set());

  // Kết nối realtime dùng chung chỉ phụ thuộc tài khoản: mở khi đăng nhập, đóng khi đăng xuất
  useEffect(() => {
    if (!username) return undefined;
    ensureNotificationPermission();
    startRealtime();
    return () => stopRealtime();
  }, [username]);

  useEffect(() => {
    if (!username) return undefined;

    const unsubscribers = [
      onRealtime('sre_chat_message', (msg) => {
        if (!msg) return;
        const msgId = String(msg.id || `${msg.nguoi_gui}_${msg.thoi_gian}`);
        if (seenIdsRef.current.has(msgId)) return;
        seenIdsRef.current.add(msgId);
        if (seenIdsRef.current.size > 120) {
          seenIdsRef.current.clear();
        }

        const sender = String(msg.nguoi_gui || '').trim();
        if (sender.toLowerCase() === username.toLowerCase()) return;

        const recipient = String(msg.nguoi_nhan || 'ALL').trim();
        const isDm = recipient.toUpperCase() !== 'ALL';
        if (isDm && recipient.toLowerCase() !== username.toLowerCase()) return;

        const peerKey = isDm ? sender : 'ALL';
        recordIncomingChatPeer(peerKey);

        const senderDisplay = msg.ten_hien_thi || sender || 'SRE';
        const preview = (msg.noi_dung || 'Đã đính kèm thẻ log sự cố').slice(0, 120);
        showLocalNotification({
          title: isDm ? `Tin nhắn riêng từ ${senderDisplay}` : `[Kênh SRE] ${senderDisplay}`,
          body: preview,
          data: { type: 'sre_chat', peer: peerKey },
        });
      }),

      onRealtime('incident_assigned', (payload) => {
        if (!payload?.assignee) return;
        if (String(payload.assignee).toLowerCase() !== username.toLowerCase()) return;
        showLocalNotification({
          title: 'Phân công xử lý sự cố mới',
          body: `${payload.assignedBy || 'Quản trị viên'} đã giao sự cố ${String(payload.incidentId || '').slice(0, 18)} cho bạn.`,
          data: { type: 'incident_assigned', incidentId: payload.incidentId },
        });
      }),

      onRealtime('new_notification', (notif) => {
        if (!notif?.id) return;
        recordIncomingNotification(notif);
      }),
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [username, recordIncomingChatPeer, recordIncomingNotification]);

  return null;
}

export default function RootNavigator() {
  const { isAuthenticated, currentUser, loading } = useAuth();
  const { colors, isDark } = useTheme();

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer
      theme={{
        dark: isDark,
        colors: {
          primary: colors.primary,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
          notification: colors.danger,
        },
      }}
    >
      <View style={styles.rootContainer}>
        {isAuthenticated ? <AppStackNavigator /> : <AuthStackNavigator />}

        {/* Global Floating AI Assistant Bubble & Account-Scoped Notification Listener */}
        {isAuthenticated && <FloatingAiAssistant />}
        {isAuthenticated && currentUser?.username && (
          <GlobalNotificationBridge username={currentUser.username} />
        )}
      </View>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rootContainer: {
    flex: 1,
  },
});

