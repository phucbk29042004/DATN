import React, { useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {
  Bell,
  BellOff,
  X,
  Check,
  CheckCheck,
  Trash2,
  MessageSquare,
  UserCheck,
  CheckCircle2,
  FileText,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function NotificationModal({ visible, onClose, navigation }) {
  const { colors } = useTheme();
  const {
    isAdmin,
    notifications,
    unreadNotifCount,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearAllNotifications,
  } = useAuth();

  useEffect(() => {
    if (visible) {
      fetchNotifications();
    }
  }, [visible, fetchNotifications]);

  const handleOpenItem = (notif) => {
    if (!notif) return;
    if (!notif.read) {
      markNotificationRead(notif.id);
    }
    onClose?.();

    const meta = notif.metadata || {};
    if (notif.type === 'SRE_CHAT' || notif.targetTab === 'sre-chat') {
      navigation.navigate('SreChat', { peer: meta.peer || 'ALL' });
      return;
    }

    if (notif.targetTab === 'anomalies' || meta.incidentId) {
      navigation.navigate('Anomalies', {
        filterAssignedToMe: Boolean(meta.filterAssignedToMe && !isAdmin),
        openIncidentId: meta.incidentId || null,
        ts: Date.now(),
      });
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Bell size={18} color={colors.primary} />
              <Text style={[styles.title, { color: colors.text }]}>Thông Báo Hệ Thống</Text>
              {unreadNotifCount > 0 && (
                <View style={[styles.countPill, { backgroundColor: colors.primary }]}>
                  <Text style={styles.countPillText}>{unreadNotifCount}</Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Action Toolbar */}
          <View style={[styles.toolbar, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surfaceVariant }]}>
            <TouchableOpacity
              style={[styles.toolBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: unreadNotifCount === 0 ? 0.45 : 1 }]}
              disabled={unreadNotifCount === 0}
              onPress={markAllNotificationsRead}
            >
              <CheckCheck size={13} color={colors.primary} />
              <Text style={[styles.toolBtnText, { color: colors.text }]}>Đã đọc hết</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toolBtn, { borderColor: colors.border, backgroundColor: colors.surface, opacity: notifications.length === 0 ? 0.45 : 1 }]}
              disabled={notifications.length === 0}
              onPress={clearAllNotifications}
            >
              <Trash2 size={13} color="#ef4444" />
              <Text style={[styles.toolBtnText, { color: '#ef4444' }]}>Xóa hết</Text>
            </TouchableOpacity>
          </View>

          {/* List */}
          <ScrollView style={{ maxHeight: 420 }}>
            {notifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <BellOff size={28} color={colors.textMuted} />
                <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 8 }}>
                  Chưa có thông báo nào
                </Text>
              </View>
            ) : (
              notifications.map((notif) => {
                const isChat = notif.type === 'SRE_CHAT';
                const isAssign = notif.type === 'INCIDENT_ASSIGNED';
                const isResolved = notif.type === 'INCIDENT_RESOLVED';
                const iconBg = isChat
                  ? 'rgba(99, 102, 241, 0.14)'
                  : isAssign
                    ? 'rgba(245, 158, 11, 0.16)'
                    : isResolved
                      ? 'rgba(16, 185, 129, 0.15)'
                      : 'rgba(14, 165, 233, 0.15)';
                const iconColor = isChat
                  ? '#818cf8'
                  : isAssign
                    ? '#f59e0b'
                    : isResolved
                      ? '#10b981'
                      : '#38bdf8';

                return (
                  <TouchableOpacity
                    key={notif.id}
                    activeOpacity={0.75}
                    onPress={() => handleOpenItem(notif)}
                    style={[
                      styles.itemRow,
                      {
                        borderBottomColor: colors.borderSubtle,
                        backgroundColor: !notif.read ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
                      },
                    ]}
                  >
                    <View style={[styles.iconBox, { backgroundColor: iconBg, borderColor: colors.borderSubtle }]}>
                      {isChat ? (
                        <MessageSquare size={15} color={iconColor} />
                      ) : isAssign ? (
                        <UserCheck size={15} color={iconColor} />
                      ) : isResolved ? (
                        <CheckCircle2 size={15} color={iconColor} />
                      ) : (
                        <FileText size={15} color={iconColor} />
                      )}
                    </View>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        {!notif.read && <View style={styles.unreadDot} />}
                        <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={2}>
                          {notif.title}
                        </Text>
                      </View>
                      <Text style={[styles.itemBody, { color: colors.textSecondary }]} numberOfLines={2}>
                        {notif.body}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 4 }}>
                        {notif.createdAt ? new Date(notif.createdAt).toLocaleString('vi-VN') : ''}
                      </Text>
                    </View>

                    <View style={styles.rowActions}>
                      {!notif.read && (
                        <TouchableOpacity
                          style={[styles.rowBtn, { borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}
                          onPress={() => markNotificationRead(notif.id)}
                        >
                          <Check size={13} color={colors.primary} />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[styles.rowBtn, { borderColor: colors.border, backgroundColor: colors.surfaceVariant }]}
                        onPress={() => deleteNotification(notif.id)}
                      >
                        <Trash2 size={13} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    borderRadius: 18,
    borderWidth: 1.2,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1.2,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  countPill: {
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countPillText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  toolBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyBox: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#0ea5e9',
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  itemBody: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 6,
  },
  rowBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

