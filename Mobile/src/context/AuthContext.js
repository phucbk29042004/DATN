import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, setAuthToken, setSessionExpiredHandler } from '../api/client';
import { registerPushDeviceForUser, unregisterPushDevice } from '../services/pushNotifications';
import { startRealtime, stopRealtime } from '../services/realtime';

const USER_STORAGE_KEY = 'logpulse_mobile_auth_user';

const AuthContext = createContext({
  currentUser: null,
  isAuthenticated: false,
  isAdmin: false,
  loading: true,
  unreadByPeer: {},
  totalUnreadChat: 0,
  setActiveChatPeer: () => {},
  markChatPeerRead: () => {},
  recordIncomingChatPeer: () => {},
  notifications: [],
  unreadNotifCount: 0,
  fetchNotifications: async () => {},
  markNotificationRead: async () => {},
  markAllNotificationsRead: async () => {},
  deleteNotification: async () => {},
  clearAllNotifications: async () => {},
  recordIncomingNotification: () => {},
  login: async () => {},
  logout: async () => {},
  changePassword: async () => {},
  updateCurrentUser: async () => {},
  refreshProfile: async () => {},
});

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadByPeer, setUnreadByPeer] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const activeChatPeerRef = useRef(null);

  const totalUnreadChat = Object.values(unreadByPeer).reduce((sum, n) => sum + (Number(n) || 0), 0);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await apiClient('/api/v1/notifications?limit=40');
      setNotifications(data?.notifications || []);
      setUnreadNotifCount(data?.unreadCount || 0);
    } catch {
      // Bỏ qua khi offline hoặc chưa đăng nhập
    }
  }, []);

  const markNotificationRead = useCallback(async (id) => {
    if (!id) return;
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.read) {
        setUnreadNotifCount((c) => Math.max(0, c - 1));
      }
      return prev.map((n) => (n.id === id ? { ...n, read: true } : n));
    });
    try {
      await apiClient(`/api/v1/notifications/${id}/read`, { method: 'PATCH' });
    } catch {}
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadNotifCount(0);
    try {
      await apiClient('/api/v1/notifications/read-all', { method: 'PATCH' });
    } catch {}
  }, []);

  const deleteNotification = useCallback(async (id) => {
    if (!id) return;
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.read) {
        setUnreadNotifCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n.id !== id);
    });
    try {
      await apiClient(`/api/v1/notifications/${id}`, { method: 'DELETE' });
    } catch {}
  }, []);

  const clearAllNotifications = useCallback(async () => {
    setNotifications([]);
    setUnreadNotifCount(0);
    try {
      await apiClient('/api/v1/notifications', { method: 'DELETE' });
    } catch {}
  }, []);

  const recordIncomingNotification = useCallback((notif) => {
    if (!notif?.id) return;
    setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)].slice(0, 40));
    setUnreadNotifCount((c) => c + 1);
  }, []);

  const setActiveChatPeer = useCallback((peerKey) => {
    activeChatPeerRef.current = peerKey || null;
  }, []);

  const markChatPeerRead = useCallback((peerKey) => {
    if (!peerKey) return;
    setUnreadByPeer((prev) => {
      const match = Object.keys(prev).find((k) => k.toLowerCase() === peerKey.toLowerCase());
      if (!match) return prev;
      const next = { ...prev };
      delete next[match];
      return next;
    });
  }, []);

  const recordIncomingChatPeer = useCallback((peerKey) => {
    if (!peerKey) return;
    if (activeChatPeerRef.current && activeChatPeerRef.current.toLowerCase() === peerKey.toLowerCase()) {
      return;
    }
    setUnreadByPeer((prev) => {
      const existingKey = Object.keys(prev).find((k) => k.toLowerCase() === peerKey.toLowerCase()) || peerKey;
      return { ...prev, [existingKey]: (prev[existingKey] || 0) + 1 };
    });
  }, []);

  const updateCurrentUser = async (partialOrUser) => {
    if (!partialOrUser) return null;
    let merged = null;
    setCurrentUser((prev) => {
      merged = { ...(prev || {}), ...partialOrUser };
      return merged;
    });
    if (merged) {
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
    }
    return merged;
  };

  const refreshProfile = async () => {
    try {
      const data = await apiClient('/api/v1/auth/me');
      if (data?.user) {
        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user)).catch(() => {});
        setCurrentUser(data.user);
        return data.user;
      }
    } catch {
      // Keep cached user when offline or unauthenticated
    }
    return null;
  };

  useEffect(() => {
    (async () => {
      try {
        const savedUser = await AsyncStorage.getItem(USER_STORAGE_KEY);
        if (savedUser) {
          const parsedUser = JSON.parse(savedUser);
          setCurrentUser(parsedUser);
          registerPushDeviceForUser(parsedUser?.username).catch(() => {});
          refreshProfile();
          fetchNotifications();
        }
      } catch (err) {
        console.warn('Lỗi khôi phục phiên đăng nhập:', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [fetchNotifications]);

  useEffect(() => {
    let expiring = false;
    setSessionExpiredHandler(async () => {
      if (expiring) return;
      expiring = true;
      try {
        // Gỡ mã push khỏi tài khoản cũ (máy chủ nhận mã thiết bị làm bằng chứng, không cần JWT còn hạn)
        await unregisterPushDevice();
        await setAuthToken(null);
        await AsyncStorage.removeItem(USER_STORAGE_KEY).catch(() => {});
      } finally {
        setUnreadByPeer({});
        setNotifications([]);
        setUnreadNotifCount(0);
        activeChatPeerRef.current = null;
        setCurrentUser(null);
        expiring = false;
      }
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = async (username, password) => {
    try {
      const data = await apiClient('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });

      if (!data.token || !data.user) {
        throw new Error('Phản hồi đăng nhập không hợp lệ');
      }

      await setAuthToken(data.token);
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
      setUnreadByPeer({});
      activeChatPeerRef.current = null;
      setCurrentUser(data.user);
      fetchNotifications();
      registerPushDeviceForUser(data.user.username).catch(() => {});
      return data.user;
    } catch (err) {
      throw err;
    }
  };

  const logout = async () => {
    try {
      await unregisterPushDevice();
      await setAuthToken(null);
      await AsyncStorage.removeItem(USER_STORAGE_KEY);
    } catch (err) {
      console.warn('Lỗi khi đăng xuất:', err);
    } finally {
      setUnreadByPeer({});
      setNotifications([]);
      setUnreadNotifCount(0);
      activeChatPeerRef.current = null;
      setCurrentUser(null);
    }
  };

  const changePassword = async (oldPassword, newPassword) => {
    const res = await apiClient('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword: oldPassword, oldPassword, newPassword }),
    });
    // Token cũ đã bị thu hồi: lưu token mới, rồi mở lại kết nối realtime bằng token đó
    if (res?.token) {
      await setAuthToken(res.token);
      stopRealtime();
      startRealtime();
    }
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated: !!currentUser,
        isAdmin: currentUser?.role === 'admin',
        loading,
        unreadByPeer,
        totalUnreadChat,
        setActiveChatPeer,
        markChatPeerRead,
        recordIncomingChatPeer,
        notifications,
        unreadNotifCount,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearAllNotifications,
        recordIncomingNotification,
        login,
        logout,
        changePassword,
        updateCurrentUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

