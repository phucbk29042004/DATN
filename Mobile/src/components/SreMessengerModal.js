import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MessageSquare,
  X,
  Send,
  RefreshCw,
  Paperclip,
  Terminal,
  ArrowLeft,
  Hash,
  Search,
  ChevronRight,
} from 'lucide-react-native';
import io from 'socket.io-client';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient, getAuthToken } from '../api/client';
import { getServerUrl } from '../api/config';
import UserAvatar from './UserAvatar';

const LEVEL_LABELS_VI = {
  INFO: 'Thông tin',
  WARN: 'Chú ý',
  ERROR: 'Lỗi',
  FATAL: 'Nghiêm trọng',
};

function getCacheKey(myUsername, peer) {
  return `@logpulse_sre_chat_${(myUsername || 'anon').toLowerCase()}_${(peer || 'ALL').toLowerCase()}`;
}

async function readThreadCache(myUsername, peer) {
  try {
    const raw = await AsyncStorage.getItem(getCacheKey(myUsername, peer));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeThreadCache(myUsername, peer, list) {
  try {
    await AsyncStorage.setItem(getCacheKey(myUsername, peer), JSON.stringify(list.slice(-80)));
  } catch {}
}

function resolveThreadKey(msg, myUsername) {
  const recipient = (msg?.nguoi_nhan || 'ALL').toString().trim();
  if (!recipient || recipient.toUpperCase() === 'ALL') return 'ALL';
  const sender = (msg?.nguoi_gui || '').toString().trim();
  if (myUsername && sender.toLowerCase() === myUsername.toLowerCase()) {
    return recipient;
  }
  return sender || recipient;
}

export default function SreMessengerModal({
  visible = true,
  embedded = false,
  isActive = true,
  onClose,
  taggedLog,
  onClearTaggedLog,
  initialPeer = null,
  onInspectLog,
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const {
    currentUser,
    unreadByPeer: globalUnreadByPeer,
    markChatPeerRead,
    setActiveChatPeer,
  } = useAuth();
  const { showToast } = useToast();
  const myUsername = currentUser?.username || '';
  const activeBlue = colors.link || colors.primary;

  // 'list' (Danh sách hội thoại) hoặc 'chat' (Khung tin nhắn)
  const [viewMode, setViewMode] = useState(embedded && !taggedLog ? 'list' : 'chat');
  const [activePeer, setActivePeer] = useState('ALL');
  const [chatUsers, setChatUsers] = useState([]);
  const [peerSearch, setPeerSearch] = useState('');
  const unreadByPeer = globalUnreadByPeer || {};

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [activeTaggedLog, setActiveTaggedLog] = useState(taggedLog);

  const flatListRef = useRef(null);
  const socketRef = useRef(null);
  const activePeerRef = useRef(activePeer);
  const viewModeRef = useRef(viewMode);
  const isActiveRef = useRef(isActive);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    const isThreadOpen = (visible || embedded) && isActive && viewMode === 'chat';
    if (isThreadOpen) {
      setActiveChatPeer(activePeer);
      markChatPeerRead(activePeer);
    } else {
      setActiveChatPeer(null);
    }
    return () => {
      setActiveChatPeer(null);
    };
  }, [visible, embedded, isActive, viewMode, activePeer, setActiveChatPeer, markChatPeerRead]);

  useEffect(() => {
    activePeerRef.current = activePeer;
  }, [activePeer]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    if (taggedLog) {
      setActiveTaggedLog(taggedLog);
      setViewMode('chat');
    }
  }, [taggedLog]);

  useEffect(() => {
    if (initialPeer) {
      const targetPeer = initialPeer === 'ALL' ? 'ALL' : initialPeer;
      setActivePeer(targetPeer);
      activePeerRef.current = targetPeer;
      setViewMode('chat');
      markChatPeerRead(targetPeer);
      fetchMessages(targetPeer);
    }
  }, [initialPeer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nạp danh sách thành viên để nhắn tin 1-1
  const fetchChatUsers = useCallback(async () => {
    try {
      const res = await apiClient('/chat/users');
      const others = (res.users || []).filter(
        (u) => u.username && u.username.toLowerCase() !== myUsername.toLowerCase()
      );
      setChatUsers(others);
    } catch {
      // Giữ nguyên nếu chưa đăng nhập hoặc offline
    }
  }, [myUsername]);

  // Nạp lịch sử tin nhắn theo hội thoại (ALL hoặc 1-1 peer)
  const fetchMessages = useCallback(async (targetPeer = activePeerRef.current) => {
    const peerKey = targetPeer || 'ALL';
    const cached = await readThreadCache(myUsername, peerKey);
    if (cached.length > 0 && activePeerRef.current.toLowerCase() === peerKey.toLowerCase()) {
      setMessages(cached);
    } else if (activePeerRef.current.toLowerCase() === peerKey.toLowerCase()) {
      setMessages([]);
    }

    try {
      setLoading(true);
      const data = await apiClient(`/chat/messages?limit=50&peer=${encodeURIComponent(peerKey)}`);
      if (Array.isArray(data)) {
        const sorted = [...data].sort(
          (a, b) => new Date(a.thoi_gian || 0) - new Date(b.thoi_gian || 0)
        );
        await writeThreadCache(myUsername, peerKey, sorted);
        if (activePeerRef.current.toLowerCase() === peerKey.toLowerCase()) {
          setMessages(sorted);
        }
      }
    } catch (err) {
      console.warn('[Mobile SRE Chat] Lỗi tải tin nhắn:', err.message);
    } finally {
      setLoading(false);
    }
  }, [myUsername]);

  // Kết nối Socket.IO + tải danh sách hội thoại & lịch sử
  useEffect(() => {
    if (!visible && !embedded) return;

    fetchChatUsers();
    fetchMessages(activePeerRef.current);

    let isMounted = true;
    (async () => {
      const serverUrl = await getServerUrl();
      const token = await getAuthToken();
      if (!isMounted) return;

      const socket = io(serverUrl, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        ...(token ? { auth: { token } } : {}),
      });

      socket.on('sre_chat_message', async (msg) => {
        if (!isMounted || !msg) return;
        const threadKey = resolveThreadKey(msg, myUsername);
        const cached = await readThreadCache(myUsername, threadKey);
        if (!cached.some((m) => m.id === msg.id)) {
          await writeThreadCache(myUsername, threadKey, [...cached, msg]);
        }

        const isViewingThread =
          isActiveRef.current &&
          viewModeRef.current === 'chat' &&
          threadKey.toLowerCase() === activePeerRef.current.toLowerCase();

        if (isViewingThread) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
      });

      socketRef.current = socket;
    })();

    return () => {
      isMounted = false;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [visible, embedded, myUsername, fetchChatUsers, fetchMessages]);

  useEffect(() => {
    if ((visible || embedded) && viewMode === 'chat' && messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 180);
    }
  }, [messages, visible, embedded, viewMode]);

  const handleOpenConversation = (peerKey) => {
    setActivePeer(peerKey);
    activePeerRef.current = peerKey;
    setViewMode('chat');
    markChatPeerRead(peerKey);
    fetchMessages(peerKey);
  };

  const handleSend = async () => {
    if ((!input.trim() && !activeTaggedLog) || sending) return;

    const messageText = input.trim();
    const payload = {
      sender: currentUser?.username || 'mobile-user',
      displayName: currentUser?.displayName || currentUser?.username || 'Người dùng di động',
      role: currentUser?.role || 'viewer',
      recipient: activePeer || 'ALL',
      content: messageText || 'Đã gửi một bản ghi log sự cố cần kiểm tra.',
      logAttachment: activeTaggedLog || null,
    };

    setSending(true);
    setInput('');
    const tempTaggedLog = activeTaggedLog;
    setActiveTaggedLog(null);
    if (onClearTaggedLog) onClearTaggedLog();

    try {
      const savedMsg = await apiClient('/chat/messages', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (savedMsg && savedMsg.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === savedMsg.id)) return prev;
          const next = [...prev, savedMsg];
          writeThreadCache(myUsername, activePeer, next);
          return next;
        });
      }
    } catch (err) {
      showToast(err.message || 'Không thể gửi tin nhắn. Vui lòng thử lại!', 'error');
      setActiveTaggedLog(tempTaggedLog);
    } finally {
      setSending(false);
    }
  };

  const getUnread = (peerKey) => {
    const match = Object.keys(unreadByPeer).find((k) => k.toLowerCase() === peerKey.toLowerCase());
    return match ? unreadByPeer[match] : 0;
  };

  const filteredUsers = chatUsers.filter((u) => {
    const q = peerSearch.trim().toLowerCase();
    if (!q) return true;
    return (u.username || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q);
  });

  const activeUserObj = activePeer === 'ALL'
    ? null
    : chatUsers.find((u) => u.username.toLowerCase() === activePeer.toLowerCase());

  const renderMessageItem = ({ item }) => {
    const senderUsername = item.nguoi_gui || item.sender_name || item.sender || '';
    const senderDisplay = item.ten_hien_thi || item.sender_name || senderUsername || 'Người dùng';
    const senderRole = (item.vai_tro || item.sender_role || 'viewer').toLowerCase();
    const msgContent = item.noi_dung ?? item.message ?? '';
    const msgTime = item.thoi_gian || item.created_at;
    const rawAttachment = item.dinh_kem_log ?? item.tagged_log;

    const isMe = Boolean(myUsername && senderUsername.toLowerCase() === myUsername.toLowerCase());
    const isAdmin = senderRole === 'admin';
    const matchedUser = chatUsers.find((u) => u.username?.toLowerCase() === senderUsername.toLowerCase());
    const senderAvatarUrl = item.avatarUrl || (isMe ? currentUser?.avatarUrl : matchedUser?.avatarUrl) || null;

    let tagged = null;
    if (rawAttachment) {
      try {
        tagged = typeof rawAttachment === 'string' ? JSON.parse(rawAttachment) : rawAttachment;
      } catch {
        tagged = null;
      }
    }

    return (
      <View style={[styles.msgWrapper, isMe ? styles.msgWrapperMe : styles.msgWrapperOther]}>
        <View style={styles.msgHeader}>
          <UserAvatar
            avatarUrl={senderAvatarUrl}
            displayName={senderDisplay}
            username={senderUsername}
            role={senderRole}
            size={20}
          />
          <Text style={[styles.senderName, { color: colors.textSecondary, marginLeft: 5 }]}>
            {senderDisplay}
          </Text>
          <View style={[styles.roleBadge, { backgroundColor: isAdmin ? colors.primaryLight : colors.surfaceVariant }]}>
            <Text style={[styles.roleText, { color: isAdmin ? activeBlue : colors.textSecondary }]}>
              {isAdmin ? 'Quản trị viên' : 'Người xem'}
            </Text>
          </View>
          <Text style={[styles.timeText, { color: colors.textMuted }]}>
            {msgTime ? new Date(msgTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
          </Text>
        </View>

        <View
          style={[
            styles.msgBubble,
            isMe
              ? { backgroundColor: colors.primary, borderColor: colors.primary }
              : { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle },
          ]}
        >
          <Text style={[styles.msgText, { color: isMe ? '#ffffff' : colors.text }]}>
            {msgContent}
          </Text>

          {tagged && (
            <TouchableOpacity
              style={[styles.taggedLogCard, { backgroundColor: isMe ? 'rgba(0,0,0,0.2)' : colors.surface }]}
              onPress={() => onInspectLog && onInspectLog(tagged)}
              activeOpacity={0.8}
            >
              <View style={styles.taggedHeader}>
                <Terminal size={12} color={isMe ? '#e0f2fe' : colors.primary} />
                <Text style={[styles.taggedService, { color: isMe ? '#e0f2fe' : colors.primary }]}>
                  {tagged.service || 'Thẻ log đính kèm'}
                </Text>
                <View style={[styles.taggedLevel, { backgroundColor: tagged.level === 'FATAL' || tagged.level === 'ERROR' ? '#ef4444' : '#eab308' }]}>
                  <Text style={styles.taggedLevelText}>
                    {LEVEL_LABELS_VI[(tagged.level || 'INFO').toUpperCase()] || tagged.level || 'Log'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.taggedMessage, { color: isMe ? '#f1f5f9' : colors.textSecondary }]} numberOfLines={2}>
                {tagged.message || tagged.template || 'Chi tiết bản ghi log'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderConversationList = () => {
    const conversations = [
      {
        key: 'ALL',
        title: 'Kênh SRE Chung',
        subtitle: 'Trao đổi toàn đội Quản trị viên & Người xem',
        isChannel: true,
        role: null,
      },
      ...filteredUsers.map((u) => ({
        key: u.username,
        title: u.displayName || u.username,
        subtitle: `@${u.username} · ${String(u.role || 'viewer').toLowerCase() === 'admin' ? 'Quản trị viên' : 'Người xem'}`,
        isChannel: false,
        role: u.role,
        avatarUrl: u.avatarUrl || null,
      })),
    ];

    return (
      <View style={{ flex: 1 }}>
        <View style={[styles.modalHeader, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
          <View style={styles.headerLeft}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primaryLight }]}>
              <MessageSquare size={18} color={activeBlue} />
            </View>
            <View>
              <Text style={[styles.headerTitle, { color: colors.text }]}>Hội Thoại SRE</Text>
              <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
                Chọn kênh chung hoặc nhắn riêng 1-1
              </Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity onPress={fetchChatUsers} style={styles.actionBtn}>
              <RefreshCw size={17} color={colors.textSecondary} />
            </TouchableOpacity>
            {!embedded && onClose && (
              <TouchableOpacity onPress={onClose} style={styles.actionBtn}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={[styles.searchRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <View style={[styles.searchBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
            <Search size={14} color={colors.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Tìm thành viên..."
              placeholderTextColor={colors.textMuted}
              value={peerSearch}
              onChangeText={setPeerSearch}
            />
          </View>
        </View>

        <FlatList
          style={{ flex: 1 }}
          data={conversations}
          keyExtractor={(item) => item.key}
          contentContainerStyle={{ padding: 12, gap: 10 }}
          renderItem={({ item }) => {
            const unread = getUnread(item.key);
            return (
              <TouchableOpacity
                style={[styles.convCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => handleOpenConversation(item.key)}
                activeOpacity={0.75}
              >
                {item.isChannel ? (
                  <View style={[styles.convAvatar, { backgroundColor: colors.primaryLight, borderColor: colors.border, borderWidth: 1.2 }]}>
                    <Hash size={17} color={activeBlue} />
                  </View>
                ) : (
                  <UserAvatar
                    avatarUrl={item.avatarUrl}
                    displayName={item.title}
                    username={item.key}
                    role={item.role}
                    size={40}
                  />
                )}

                <View style={{ flex: 1 }}>
                  <Text style={[styles.convTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.convSub, { color: colors.textMuted }]} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </View>

                {unread > 0 && (
                  <View style={styles.unreadPill}>
                    <Text style={styles.unreadPillText}>{unread > 99 ? '99+' : unread}</Text>
                  </View>
                )}
                <ChevronRight size={16} color={colors.textMuted} />
              </TouchableOpacity>
            );
          }}
        />
      </View>
    );
  };

  const bottomTabInset = embedded ? 66 + Math.max(insets.bottom, 8) : insets.bottom;

  const content = (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: bottomTabInset,
        },
      ]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={embedded ? 8 : 0}
      >
        {viewMode === 'list' ? (
          renderConversationList()
        ) : (
          <View style={{ flex: 1 }}>
            {/* Chat Thread Header */}
            <View style={[styles.modalHeader, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
              <View style={styles.headerLeft}>
                <TouchableOpacity
                  onPress={() => setViewMode('list')}
                  style={styles.actionBtn}
                  activeOpacity={0.7}
                >
                  <ArrowLeft size={19} color={colors.text} />
                </TouchableOpacity>
                {activePeer === 'ALL' ? (
                  <View style={[styles.iconCircle, { backgroundColor: colors.primaryLight, borderColor: colors.border, borderWidth: 1.2 }]}>
                    <MessageSquare size={17} color={activeBlue} />
                  </View>
                ) : (
                  <UserAvatar
                    avatarUrl={activeUserObj?.avatarUrl}
                    displayName={activeUserObj?.displayName}
                    username={activePeer}
                    role={activeUserObj?.role}
                    size={36}
                  />
                )}
                <View style={{ maxWidth: 195 }}>
                  <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
                    {activePeer === 'ALL'
                      ? 'Kênh SRE Chung'
                      : (activeUserObj?.displayName || `@${activePeer}`)}
                  </Text>
                  <Text style={[styles.headerSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                    {activePeer === 'ALL'
                      ? 'Tất cả thành viên SRE · Thời gian thực'
                      : `Nhắn riêng 1-1 với @${activePeer}`}
                  </Text>
                </View>
              </View>
              <View style={styles.headerRight}>
                <TouchableOpacity onPress={() => fetchMessages(activePeer)} style={styles.actionBtn}>
                  <RefreshCw size={17} color={colors.textSecondary} />
                </TouchableOpacity>
                {!embedded && onClose && (
                  <TouchableOpacity onPress={onClose} style={styles.actionBtn}>
                    <X size={20} color={colors.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Message List */}
            {loading && messages.length === 0 ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={[styles.loadingText, { color: colors.textMuted }]}>Đang tải hội thoại...</Text>
              </View>
            ) : messages.length === 0 ? (
              <View style={styles.emptyBox}>
                <MessageSquare size={36} color={colors.textMuted} style={{ opacity: 0.4, marginBottom: 8 }} />
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  {activePeer === 'ALL'
                    ? 'Chưa có trao đổi nào trên kênh chung.'
                    : `Chưa có tin nhắn với @${activePeer}.`}
                </Text>
              </View>
            ) : (
              <FlatList
                ref={flatListRef}
                style={{ flex: 1 }}
                data={messages}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderMessageItem}
                contentContainerStyle={styles.listContent}
                onContentSizeChange={() => flatListRef.current?.scrollToEnd?.({ animated: false })}
              />
            )}

            {activeTaggedLog && (
              <View style={{ backgroundColor: colors.surface, borderTopWidth: 1.2, borderTopColor: colors.border }}>
                <View style={[styles.activeTagBanner, { backgroundColor: colors.surface, borderTopWidth: 0 }]}>
                  <Paperclip size={13} color={activeBlue} />
                  <Text style={[styles.activeTagText, { color: colors.textSecondary }]} numberOfLines={1}>
                    Đính kèm log: <Text style={{ fontWeight: '600', color: activeBlue }}>{activeTaggedLog.service || activeTaggedLog.service_name || 'Hệ thống'}</Text> - {activeTaggedLog.message || activeTaggedLog.template}
                  </Text>
                  <TouchableOpacity onPress={() => { setActiveTaggedLog(null); if (onClearTaggedLog) onClearTaggedLog(); }}>
                    <X size={15} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, gap: 6, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, color: colors.textMuted, fontWeight: '600', marginRight: 2 }}>Gửi tới:</Text>
                  <TouchableOpacity
                    onPress={() => handleOpenConversation('ALL')}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 12,
                      borderWidth: 1.2,
                      backgroundColor: activePeer === 'ALL' ? activeBlue : colors.surfaceVariant,
                      borderColor: activePeer === 'ALL' ? activeBlue : colors.border,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: activePeer === 'ALL' ? '#fff' : colors.text }}>Kênh chung</Text>
                  </TouchableOpacity>
                  {chatUsers.map((u) => {
                    const isSelected = activePeer.toLowerCase() === u.username.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={u.username}
                        onPress={() => handleOpenConversation(u.username)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 12,
                          borderWidth: 1.2,
                          backgroundColor: isSelected ? activeBlue : colors.surfaceVariant,
                          borderColor: isSelected ? activeBlue : colors.border,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: isSelected ? '#fff' : colors.text }}>@{u.username}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={[styles.inputBar, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
              <TextInput
                style={[styles.inputField, { backgroundColor: colors.surfaceVariant, color: colors.text, borderColor: colors.border }]}
                placeholder={activePeer === 'ALL' ? 'Nhắn tới Kênh SRE Chung...' : `Nhắn riêng cho @${activePeer}...`}
                placeholderTextColor={colors.textMuted}
                value={input}
                onChangeText={setInput}
                multiline
                maxLength={1000}
              />
              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  { backgroundColor: (!input.trim() && !activeTaggedLog) || sending ? colors.border : colors.primary },
                ]}
                onPress={handleSend}
                disabled={(!input.trim() && !activeTaggedLog) || sending}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Send size={16} color="#ffffff" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );

  if (embedded) return content;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '700' },
  headerSubtitle: { fontSize: 11 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionBtn: { padding: 6 },
  searchRow: { paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  convCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.2,
  },
  convAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  convTitle: { fontSize: 14, fontWeight: '700' },
  convSub: { fontSize: 11.5, marginTop: 2 },
  unreadPill: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  unreadPillText: { color: '#ffffff', fontSize: 10.5, fontWeight: '800' },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontSize: 13 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { fontSize: 13, textAlign: 'center' },
  listContent: { padding: 16, gap: 14 },
  msgWrapper: { maxWidth: '85%' },
  msgWrapperMe: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  msgWrapperOther: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  msgHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  senderName: { fontSize: 11, fontWeight: '600', marginRight: 6 },
  roleBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, marginRight: 6 },
  roleText: { fontSize: 9, fontWeight: '800' },
  timeText: { fontSize: 10 },
  msgBubble: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, borderWidth: 1 },
  msgText: { fontSize: 13, lineHeight: 18 },
  taggedLogCard: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  taggedHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  taggedService: { fontSize: 11, fontWeight: '700', flex: 1 },
  taggedLevel: { paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4 },
  taggedLevelText: { fontSize: 8, color: '#fff', fontWeight: '800' },
  taggedMessage: {
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  activeTagBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  activeTagText: { fontSize: 12, flex: 1 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1.2,
    gap: 8,
  },
  inputField: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13.5,
    maxHeight: 100,
    minHeight: 38,
  },
  sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
