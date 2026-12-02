import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, setAuthToken } from '../api/client';
import { registerPushDeviceForUser, unregisterPushDevice } from '../services/pushNotifications';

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
  const activeChatPeerRef = useRef(null);

  const totalUnreadChat = Object.values(unreadByPeer).reduce((sum, n) => sum + (Number(n) || 0), 0);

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
        }
      } catch (err) {
        console.warn('Lỗi khôi phục phiên đăng nhập:', err);
      } finally {
        setLoading(false);
      }
    })();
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
      activeChatPeerRef.current = null;
      setCurrentUser(null);
    }
  };

  const changePassword = async (oldPassword, newPassword) => {
    return await apiClient('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword: oldPassword, oldPassword, newPassword }),
    });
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

