import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import io from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { getAuthToken } from '../api/client';
import { getServerUrl } from '../api/config';
import { ensureNotificationPermission, showLocalNotification } from '../services/pushNotifications';

import AuthStackNavigator from './AuthStackNavigator';
import AppStackNavigator from './AppStackNavigator';
import FloatingAiAssistant from '../components/FloatingAiAssistant';

function GlobalNotificationBridge({ username }) {
  const { recordIncomingChatPeer, recordIncomingNotification } = useAuth();
  const seenIdsRef = useRef(new Set());

  useEffect(() => {
    if (!username) return undefined;
    let isMounted = true;
    let activeSocket = null;

    (async () => {
      await ensureNotificationPermission();
      const serverUrl = await getServerUrl();
      const token = await getAuthToken();
      if (!isMounted || !token) return;

      activeSocket = io(serverUrl, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        reconnectionDelay: 1500,
        auth: { token },
      });

      activeSocket.on('sre_chat_message', (msg) => {
        if (!isMounted || !msg) return;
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
      });

      activeSocket.on('incident_assigned', (payload) => {
        if (!isMounted || !payload?.assignee) return;
        if (String(payload.assignee).toLowerCase() !== username.toLowerCase()) return;
        showLocalNotification({
          title: 'Phân công xử lý sự cố mới',
          body: `${payload.assignedBy || 'Quản trị viên'} đã giao sự cố ${String(payload.incidentId || '').slice(0, 18)} cho bạn.`,
          data: { type: 'incident_assigned', incidentId: payload.incidentId },
        });
      });

      activeSocket.on('new_notification', (notif) => {
        if (!isMounted || !notif?.id) return;
        recordIncomingNotification(notif);
      });
    })();

    return () => {
      isMounted = false;
      if (activeSocket) {
        activeSocket.disconnect();
        activeSocket = null;
      }
    };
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

