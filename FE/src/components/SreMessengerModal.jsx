import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageSquare,
  Send,
  X,
  User,
  Paperclip,
  RefreshCw,
  Terminal,
  Hash,
  Search,
  ChevronLeft,
  Users
} from 'lucide-react';
import { API_BASE, safeParseJson } from '../config.js';
import { getLocaleCode, mapLevelLabel, mapRoleLabel } from '../i18n.js';
import CustomSelect from './CustomSelect.jsx';

function getToken() {
  return sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
}

function getCacheKey(username, peer) {
  const safeUser = (username || 'anon').toLowerCase();
  const safePeer = (peer || 'ALL').toLowerCase();
  return `logpulse_sre_chat_cache_${safeUser}_${safePeer}`;
}

function readCachedMessages(username, peer) {
  try {
    const raw = localStorage.getItem(getCacheKey(username, peer));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedMessages(username, peer, list) {
  try {
    localStorage.setItem(getCacheKey(username, peer), JSON.stringify(list.slice(-100)));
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

function ChatAvatar({ avatarUrl, displayName, username, role, size = 30 }) {
  const [imgError, setImgError] = useState(false);
  const isAdmin = role === 'admin';
  const initial = (displayName || username || '?').charAt(0).toUpperCase();

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={displayName || username || 'avatar'}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '999px',
          objectFit: 'cover',
          flexShrink: 0,
          border: `1.5px solid ${isAdmin ? 'rgba(239, 68, 68, 0.55)' : 'rgba(59, 130, 246, 0.45)'}`,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '999px',
        background: isAdmin ? 'rgba(239, 68, 68, 0.14)' : 'rgba(59, 130, 246, 0.14)',
        color: isAdmin ? '#ef4444' : '#3b82f6',
        border: `1px solid ${isAdmin ? 'rgba(239, 68, 68, 0.35)' : 'rgba(59, 130, 246, 0.35)'}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: `${Math.max(10, Math.round(size * 0.4))}px`,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {initial}
    </div>
  );
}

export default function SreMessengerModal({
  isOpen,
  onClose,
  currentUser,
  socket,
  taggedLog,
  onClearTaggedLog,
  initialPeer = null,
  onClearInitialPeer,
  onInspectLog,
  isTabMode = false,
  usersRefreshKey = 0,
  unreadByPeer: externalUnreadByPeer = null,
  onMarkPeerRead,
  onActivePeerChange,
  lang = 'vi',
  addToast
}) {
  const isVi = lang === 'vi';
  const myUsername = currentUser?.username || '';
  const [activePeer, setActivePeer] = useState('ALL');
  const [chatUsers, setChatUsers] = useState([]);
  const [peerSearch, setPeerSearch] = useState('');
  const [messages, setMessages] = useState(() => readCachedMessages(myUsername, 'ALL'));
  const [localUnreadByPeer, setLocalUnreadByPeer] = useState({});
  const unreadByPeer = externalUnreadByPeer || localUnreadByPeer;
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [isMobileNarrow, setIsMobileNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 680
  );
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const messagesEndRef = useRef(null);
  const activePeerRef = useRef(activePeer);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    activePeerRef.current = activePeer;
  }, [activePeer]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    const onResize = () => setIsMobileNarrow(window.innerWidth < 680);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  // Đồng bộ hội thoại đang xem lên App để tracking badge chưa đọc theo từng người gửi
  useEffect(() => {
    const isThreadVisible = isOpen && (!isMobileNarrow || mobileShowThread);
    if (isThreadVisible) {
      onActivePeerChange?.(activePeer);
      onMarkPeerRead?.(activePeer);
    } else {
      onActivePeerChange?.(null);
    }
    return () => {
      onActivePeerChange?.(null);
    };
  }, [isOpen, activePeer, isMobileNarrow, mobileShowThread, onActivePeerChange, onMarkPeerRead]);

  // Reset hội thoại nếu đổi tài khoản sang chính activePeer hiện tại
  useEffect(() => {
    if (myUsername && activePeer !== 'ALL' && activePeer.toLowerCase() === myUsername.toLowerCase()) {
      setActivePeer('ALL');
    }
    setLocalUnreadByPeer({});
    setMessages(readCachedMessages(myUsername, activePeer));
  }, [myUsername]); // eslint-disable-line react-hooks/exhaustive-deps

  // Điều hướng thẳng vào hội thoại khi click thông báo Chuông hoặc mở từ link ngoài
  useEffect(() => {
    if (!initialPeer) return;
    const targetPeer = initialPeer === 'ALL' ? 'ALL' : initialPeer;
    setActivePeer(targetPeer);
    activePeerRef.current = targetPeer;
    setMessages(readCachedMessages(myUsername, targetPeer));
    onMarkPeerRead?.(targetPeer);
    if (isMobileNarrow) setMobileShowThread(true);
    onClearInitialPeer?.();
  }, [initialPeer, myUsername, isMobileNarrow, onMarkPeerRead, onClearInitialPeer]);

  // Tải danh sách thành viên để nhắn tin 1-1
  const fetchChatUsers = useCallback(async () => {
    const token = getToken();
    if (!token || !myUsername) {
      setChatUsers([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/chat/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await safeParseJson(res);
        const others = (data.users || []).filter(
          u => u.username && u.username.toLowerCase() !== myUsername.toLowerCase()
        );
        setChatUsers(others);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    }
  }, [myUsername]);

  useEffect(() => {
    if (isOpen || myUsername) {
      fetchChatUsers();
    }
  }, [isOpen, myUsername, usersRefreshKey, fetchChatUsers]);

  // Tải lịch sử tin nhắn theo hội thoại (ALL hoặc peer 1-1)
  const fetchMessages = useCallback(async (targetPeer = activePeerRef.current, showToast = false) => {
    const peerKey = targetPeer || 'ALL';
    if (peerKey !== 'ALL' && !myUsername) return;

    setMessages(readCachedMessages(myUsername, peerKey));
    try {
      setLoading(true);
      const token = getToken();
      const res = await fetch(
        `${API_BASE}/chat/messages?limit=50&peer=${encodeURIComponent(peerKey)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }
      );
      if (res.ok) {
        const data = await safeParseJson(res);
        if (Array.isArray(data)) {
          const sorted = [...data].sort(
            (a, b) => new Date(a.thoi_gian || 0) - new Date(b.thoi_gian || 0)
          );
          writeCachedMessages(myUsername, peerKey, sorted);
          if (activePeerRef.current.toLowerCase() === peerKey.toLowerCase()) {
            setMessages(sorted);
          }
          if (showToast) {
            addToast?.(
              isVi ? `Đã tải lại ${sorted.length} tin nhắn mới nhất` : `Reloaded ${sorted.length} messages`,
              'success'
            );
          }
        }
      } else if (showToast) {
        addToast?.(isVi ? 'Không thể tải lại tin nhắn từ máy chủ' : 'Failed to reload messages from server', 'error');
      }
    } catch (err) {
      console.warn('[SRE Chat] Không thể nạp lịch sử tin nhắn:', err.message);
      if (showToast) {
        addToast?.(isVi ? 'Lỗi kết nối khi tải lại tin nhắn' : 'Network error reloading messages', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [myUsername, addToast, isVi]);

  useEffect(() => {
    if (isOpen || myUsername) {
      fetchMessages(activePeer);
    }
  }, [isOpen, myUsername, activePeer, fetchMessages]);

  // Lắng nghe tin nhắn realtime từ Socket.IO và phân luồng vào đúng hội thoại
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg) => {
      const threadKey = resolveThreadKey(msg, myUsername);
      const cached = readCachedMessages(myUsername, threadKey);
      if (!cached.some(m => m.id === msg.id)) {
        writeCachedMessages(myUsername, threadKey, [...cached, msg]);
      }

      const isCurrentThread = threadKey.toLowerCase() === activePeerRef.current.toLowerCase();
      if (isCurrentThread && isOpenRef.current) {
        setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
      } else if (!externalUnreadByPeer && (!myUsername || (msg.nguoi_gui || '').toLowerCase() !== myUsername.toLowerCase())) {
        setLocalUnreadByPeer(prev => {
          const existingKey = Object.keys(prev).find(k => k.toLowerCase() === threadKey.toLowerCase()) || threadKey;
          return { ...prev, [existingKey]: (prev[existingKey] || 0) + 1 };
        });
      }
    };

    const handleSocketErr = (err) => {
      if (err?.error) setSendError(err.error);
    };

    socket.on('sre_chat_message', handleNewMessage);
    socket.on('sre_chat_error', handleSocketErr);
    return () => {
      socket.off('sre_chat_message', handleNewMessage);
      socket.off('sre_chat_error', handleSocketErr);
    };
  }, [socket, myUsername, externalUnreadByPeer]);

  const handleSelectPeer = (peerKey) => {
    setActivePeer(peerKey);
    setSendError(null);
    onMarkPeerRead?.(peerKey);
    setLocalUnreadByPeer(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => {
        if (k.toLowerCase() === peerKey.toLowerCase()) delete next[k];
      });
      return next;
    });
    if (isMobileNarrow) {
      setMobileShowThread(true);
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    setSendError(null);
    const text = input.trim();
    if (!text && !taggedLog) return;

    if (!currentUser) {
      setSendError(isVi ? 'Vui lòng đăng nhập để gửi tin nhắn.' : 'Please sign in to send messages.');
      return;
    }

    const payload = {
      content: text,
      logAttachment: taggedLog || null,
      recipient: activePeer || 'ALL',
      sender: currentUser.username,
      displayName: currentUser.displayName || currentUser.username,
      role: currentUser.role || 'viewer'
    };

    setInput('');
    if (onClearTaggedLog) onClearTaggedLog();

    if (socket && socket.connected) {
      socket.emit('sre_chat_send', payload);
      return;
    }

    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/chat/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await safeParseJson(res, isVi ? 'Không thể gửi tin nhắn' : 'Failed to send message');
      if (!res.ok) {
        setSendError(data.error || (isVi ? 'Không thể gửi tin nhắn' : 'Failed to send message'));
        return;
      }
      if (data?.id) {
        setMessages(prev => {
          if (prev.some(m => m.id === data.id)) return prev;
          const next = [...prev, data];
          writeCachedMessages(myUsername, activePeer, next);
          return next;
        });
      }
    } catch (err) {
      setSendError(err.message || (isVi ? 'Lỗi kết nối khi gửi tin nhắn' : 'Network error sending message'));
    }
  };

  if (!isOpen) return null;

  const filteredUsers = chatUsers.filter(u => {
    const q = peerSearch.trim().toLowerCase();
    if (!q) return true;
    return (u.username || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q);
  });

  const activeUserObj = activePeer === 'ALL'
    ? null
    : chatUsers.find(u => u.username.toLowerCase() === activePeer.toLowerCase());

  const getUnreadCount = (peerKey) => {
    const matchKey = Object.keys(unreadByPeer).find(k => k.toLowerCase() === peerKey.toLowerCase());
    return matchKey ? unreadByPeer[matchKey] : 0;
  };

  const showSidebar = !isMobileNarrow || !mobileShowThread;
  const showChatPane = !isMobileNarrow || mobileShowThread;

  return (
    <div
      className={`sre-messenger-window ${isTabMode ? 'is-tab-mode' : ''}`}
      style={isTabMode ? {
        position: 'relative',
        width: '100%',
        height: 'calc(100vh - 165px)',
        minHeight: '460px',
        display: 'flex',
        flexDirection: 'row',
        borderRadius: '14px',
        border: '1px solid var(--border-color)',
        background: 'var(--bg-card)',
        boxShadow: 'none',
        overflow: 'hidden'
      } : {
        position: 'fixed',
        bottom: '24px',
        right: '90px',
        width: '560px',
        maxWidth: 'calc(100vw - 32px)',
        height: '560px',
        maxHeight: 'calc(100vh - 120px)',
        zIndex: 9998,
        display: 'flex',
        flexDirection: 'row',
        borderRadius: '14px',
        border: '1px solid var(--border-color)',
        background: 'var(--bg-card)',
        boxShadow: 'none',
        overflow: 'hidden'
      }}
    >
      {/* ── CỘT TRÁI: DANH SÁCH HỘI THOẠI (KÊNH CHUNG + 1-1) ───────────────── */}
      {showSidebar && (
        <div
          style={{
            width: isMobileNarrow ? '100%' : (isTabMode ? '260px' : '195px'),
            flexShrink: 0,
            borderRight: isMobileNarrow ? 'none' : '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div style={{ padding: '0.85rem 0.9rem', borderBottom: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.55rem' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Users size={15} color="var(--accent-primary)" />
                {isVi ? 'Hội Thoại' : 'Conversations'}
              </span>
              {!isTabMode && isMobileNarrow && (
                <button
                  type="button"
                  onClick={onClose}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '2px' }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={13} color="var(--text-muted)" style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={peerSearch}
                onChange={e => setPeerSearch(e.target.value)}
                placeholder={isVi ? 'Tìm thành viên...' : 'Search members...'}
                style={{
                  width: '100%',
                  padding: '0.38rem 0.55rem 0.38rem 1.8rem',
                  fontSize: '0.76rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {/* Kênh SRE Chung */}
            <button
              type="button"
              onClick={() => handleSelectPeer('ALL')}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '0.6rem 0.65rem',
                borderRadius: '10px',
                border: activePeer === 'ALL' ? '1px solid var(--accent-primary)' : '1px solid transparent',
                background: activePeer === 'ALL' ? 'rgba(59, 130, 246, 0.14)' : 'transparent',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                <div style={{ width: 30, height: 30, borderRadius: '9px', background: 'rgba(6, 182, 212, 0.16)', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Hash size={15} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {isVi ? 'Kênh SRE Chung' : 'General SRE Channel'}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    {isVi ? 'Tất cả thành viên' : 'All team members'}
                  </div>
                </div>
              </div>
              {getUnreadCount('ALL') > 0 && (
                <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', background: '#ef4444', color: '#fff' }}>
                  {getUnreadCount('ALL')}
                </span>
              )}
            </button>

            <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', padding: '0.45rem 0.4rem 0.15rem', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              {isVi ? `Nhắn tin trực tiếp (${filteredUsers.length})` : `Direct messages (${filteredUsers.length})`}
            </div>

            {filteredUsers.length === 0 ? (
              <div style={{ padding: '0.6rem', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                {myUsername
                  ? (isVi ? 'Chưa có thành viên khác' : 'No other members')
                  : (isVi ? 'Đăng nhập để xem thành viên' : 'Sign in to view members')}
              </div>
            ) : filteredUsers.map(u => {
              const isSelected = activePeer.toLowerCase() === u.username.toLowerCase();
              const isUserAdmin = u.role === 'admin';
              const unread = getUnreadCount(u.username);
              return (
                <button
                  key={u.username}
                  type="button"
                  onClick={() => handleSelectPeer(u.username)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.55rem 0.65rem',
                    borderRadius: '10px',
                    border: isSelected ? '1px solid var(--accent-primary)' : '1px solid transparent',
                    background: isSelected ? 'rgba(59, 130, 246, 0.14)' : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    <ChatAvatar
                      avatarUrl={u.avatarUrl}
                      displayName={u.displayName}
                      username={u.username}
                      role={u.role}
                      size={30}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.79rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {u.displayName || u.username}
                      </div>
                      <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        @{u.username} · {mapRoleLabel(u.role, lang)}
                      </div>
                    </div>
                  </div>
                  {unread > 0 && (
                    <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', background: '#ef4444', color: '#fff' }}>
                      {unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── CỘT PHẢI: KHUNG CHAT CHI TIẾT ──────────────────────────────────── */}
      {showChatPane && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.8rem 1rem',
              borderBottom: '1px solid var(--border-color)',
              background: 'rgba(255, 255, 255, 0.02)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
              {isMobileNarrow && (
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center' }}
                  title={isVi ? 'Danh sách hội thoại' : 'Conversations'}
                >
                  <ChevronLeft size={18} />
                </button>
              )}
              {activePeer === 'ALL' ? (
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '10px',
                    background: 'rgba(6, 182, 212, 0.16)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid rgba(6, 182, 212, 0.35)',
                    flexShrink: 0
                  }}
                >
                  <MessageSquare size={16} color="var(--accent-primary)" />
                </div>
              ) : (
                <ChatAvatar
                  avatarUrl={activeUserObj?.avatarUrl}
                  displayName={activeUserObj?.displayName}
                  username={activeUserObj?.username || activePeer}
                  role={activeUserObj?.role}
                  size={32}
                />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {activePeer === 'ALL'
                      ? (isVi ? 'Kênh Trao Đổi SRE Chung' : 'General SRE Channel')
                      : (activeUserObj?.displayName || `@${activePeer}`)}
                  </span>
                  <span
                    style={{
                      fontSize: '0.62rem',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#10b981',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      flexShrink: 0
                    }}
                  >
                    {activePeer === 'ALL' ? (isVi ? 'Chung' : 'General') : (isVi ? '1-1' : 'Direct')}
                  </span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activePeer === 'ALL'
                    ? (isVi ? 'Trao đổi sự cố chung giữa Quản trị viên & Người xem' : 'Shared channel for Admin & Viewer')
                    : (isVi
                        ? `Tin nhắn riêng tư giữa @${myUsername || 'bạn'} và @${activePeer}`
                        : `Direct messages between @${myUsername || 'you'} and @${activePeer}`)}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <button
                type="button"
                onClick={() => fetchMessages(activePeer, true)}
                disabled={loading}
                className="user-action-btn view"
                title={isVi ? 'Tải lại tin nhắn' : 'Reload messages'}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
              </button>
              {!isTabMode && (
                <button
                  type="button"
                  onClick={onClose}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.3rem', borderRadius: '6px' }}
                  title={isVi ? 'Đóng chat' : 'Close chat'}
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>

          {/* Message List */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
              background: 'rgba(0, 0, 0, 0.08)'
            }}
          >
            {messages.length === 0 ? (
              <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                <MessageSquare size={28} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                <p style={{ fontWeight: 600 }}>{isVi ? 'Chưa có tin nhắn nào' : 'No messages yet'}</p>
                <p style={{ fontSize: '0.74rem' }}>
                  {activePeer === 'ALL'
                    ? (isVi ? 'Hãy gửi tin nhắn đầu tiên lên kênh chung SRE!' : 'Send the first message to the SRE channel!')
                    : (isVi ? `Bắt đầu trao đổi trực tiếp với @${activePeer}.` : `Start a direct conversation with @${activePeer}.`)}
                </p>
              </div>
            ) : (
              messages.map((msg, i) => {
                const isMe = myUsername && msg.nguoi_gui?.toLowerCase() === myUsername.toLowerCase();
                const isAdmin = msg.vai_tro === 'admin';
                const senderUser = chatUsers.find((u) => u.username?.toLowerCase() === msg.nguoi_gui?.toLowerCase());
                const senderAvatarUrl = isMe
                  ? (currentUser?.avatarUrl || senderUser?.avatarUrl)
                  : (senderUser?.avatarUrl || msg.avatarUrl || msg.avatar_url);

                return (
                  <div
                    key={msg.id || i}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isMe ? 'flex-end' : 'flex-start',
                      maxWidth: '88%',
                      alignSelf: isMe ? 'flex-end' : 'flex-start'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        marginBottom: '0.2rem',
                        fontSize: '0.7rem',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <ChatAvatar
                        avatarUrl={senderAvatarUrl}
                        displayName={msg.ten_hien_thi || msg.nguoi_gui}
                        username={msg.nguoi_gui}
                        role={msg.vai_tro}
                        size={18}
                      />
                      <span style={{ fontWeight: 600, color: isMe ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                        {msg.ten_hien_thi || msg.nguoi_gui}
                      </span>
                      <span
                        style={{
                          fontSize: '0.62rem',
                          padding: '1px 5px',
                          borderRadius: '4px',
                          fontWeight: 700,
                          background: isAdmin ? 'rgba(239, 68, 68, 0.15)' : 'rgba(6, 182, 212, 0.15)',
                          color: isAdmin ? '#ef4444' : '#06b6d4',
                          border: `1px solid ${isAdmin ? 'rgba(239, 68, 68, 0.3)' : 'rgba(6, 182, 212, 0.3)'}`
                        }}
                      >
                        {mapRoleLabel(msg.vai_tro, lang)}
                      </span>
                      <span style={{ opacity: 0.7, fontSize: '0.62rem' }}>
                        {msg.thoi_gian ? new Date(msg.thoi_gian).toLocaleTimeString(getLocaleCode(lang), { hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                    </div>

                    <div
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: isMe ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                        background: isMe
                          ? 'linear-gradient(135deg, rgba(6, 182, 212, 0.25), rgba(59, 130, 246, 0.2))'
                          : 'var(--bg-secondary)',
                        border: isMe ? '1px solid rgba(6, 182, 212, 0.4)' : '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        fontSize: '0.84rem',
                        lineHeight: 1.45,
                        wordBreak: 'break-word',
                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)'
                      }}
                    >
                      {msg.dinh_kem_log && (
                        <div
                          onClick={() => onInspectLog && onInspectLog(msg.dinh_kem_log)}
                          className="sre-tagged-log-card"
                          style={{
                            marginBottom: msg.noi_dung ? '0.5rem' : 0,
                            cursor: onInspectLog ? 'pointer' : 'default'
                          }}
                          title={isVi ? 'Bấm để xem chi tiết log này' : 'Click to inspect log details'}
                        >
                          <div className="sre-tagged-log-header">
                            <span className="sre-tagged-log-title">
                              <Terminal size={12} /> {isVi ? 'Log Đính Kèm' : 'Attached Log'}
                            </span>
                            <span className="sre-tagged-log-level">
                              {mapLevelLabel(msg.dinh_kem_log.level || 'ERROR', lang)}
                            </span>
                          </div>
                          <div className="sre-tagged-log-msg">
                            [{msg.dinh_kem_log.service || msg.dinh_kem_log.service_name || (isVi ? 'không rõ' : 'unknown')}] {msg.dinh_kem_log.message}
                          </div>
                        </div>
                      )}
                      {msg.noi_dung}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {sendError && (
            <div style={{ padding: '0.4rem 0.85rem', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', fontSize: '0.74rem', borderTop: '1px solid rgba(239, 68, 68, 0.25)' }}>
              {sendError}
            </div>
          )}

          {taggedLog && (
            <div className="sre-attach-banner">
              <div className="sre-attach-top">
                <div className="sre-attach-log-info">
                  <Paperclip size={13} style={{ flexShrink: 0 }} />
                  <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{isVi ? 'Đang gắn kèm log:' : 'Attaching log:'}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                    [{taggedLog.service || taggedLog.service_name || (isVi ? 'không rõ' : 'unknown')}] {taggedLog.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClearTaggedLog?.();
                    addToast?.(isVi ? 'Đã gỡ log đính kèm' : 'Removed attached log', 'info');
                  }}
                  className="notif-row-btn danger"
                  title={isVi ? 'Gỡ thẻ log đính kèm' : 'Detach log'}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="sre-attach-recipient-row">
                <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {isVi ? 'Nơi nhận:' : 'Send to:'}
                </span>
                <CustomSelect
                  lang={lang}
                  value={activePeer}
                  onChange={e => handleSelectPeer(e.target.value)}
                  style={{ minWidth: '240px', flex: '0 1 320px' }}
                  options={[
                    { value: 'ALL', label: isVi ? 'Kênh SRE Chung (Mọi người)' : 'General SRE Channel (All)' },
                    ...chatUsers.map(u => ({
                      value: u.username,
                      label: isVi ? `Nhắn riêng: ${u.displayName || u.username} (@${u.username})` : `Direct: ${u.displayName || u.username} (@${u.username})`
                    }))
                  ]}
                />
              </div>
            </div>
          )}

          <form
            onSubmit={handleSend}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 0.9rem',
              borderTop: '1px solid var(--border-color)',
              background: 'var(--bg-card)'
            }}
          >
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={
                !currentUser
                  ? (isVi ? 'Đăng nhập để gửi tin nhắn...' : 'Sign in to send a message...')
                  : activePeer === 'ALL'
                    ? (isVi ? `Nhắn tới Kênh SRE Chung (${currentUser.displayName})...` : `Message General SRE Channel (${currentUser.displayName})...`)
                    : (isVi ? `Nhắn riêng cho @${activePeer}...` : `Direct message @${activePeer}...`)
              }
              style={{
                flex: 1,
                padding: '0.55rem 0.8rem',
                fontSize: '0.84rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
              onFocus={e => (e.target.style.borderColor = 'var(--accent-primary)')}
              onBlur={e => (e.target.style.borderColor = 'var(--border-color)')}
            />
            <button
              type="submit"
              disabled={!input.trim() && !taggedLog}
              style={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                border: 'none',
                background: input.trim() || taggedLog ? 'var(--accent-primary)' : 'var(--bg-input)',
                color: input.trim() || taggedLog ? '#000' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: input.trim() || taggedLog ? 'pointer' : 'not-allowed',
                flexShrink: 0
              }}
              title={isVi ? 'Gửi tin nhắn' : 'Send message'}
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
