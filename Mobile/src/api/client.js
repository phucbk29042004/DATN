import AsyncStorage from '@react-native-async-storage/async-storage';
import { getServerUrl } from './config';

const TOKEN_KEY = 'logpulse_mobile_auth_token';

export const getAuthToken = async () => {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setAuthToken = async (token) => {
  try {
    if (token) {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } else {
      await AsyncStorage.removeItem(TOKEN_KEY);
    }
  } catch (err) {
    console.warn('Lỗi lưu token:', err);
  }
};

// Được AuthContext đăng ký để đưa người dùng về màn hình đăng nhập khi token hết hạn
let onSessionExpired = null;
export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler;
};

export const apiClient = async (endpoint, options = {}) => {
  const baseUrl = await getServerUrl();
  const token = await getAuthToken();

  let normalizedPath = endpoint;
  if (!endpoint.startsWith('http')) {
    if (!endpoint.startsWith('/api/v1') && !endpoint.startsWith('/health')) {
      normalizedPath = `/api/v1${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    }
  }

  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${normalizedPath}`;

  const headers = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const controller = new AbortController();
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 12000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (data.code === 'TOKEN_INVALID') onSessionExpired?.();
      throw new Error(data.error || data.message || `Lỗi HTTP ${response.status}`);
    }
    return data;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('Yêu cầu hết thời gian chờ. Vui lòng kiểm tra kết nối mạng hoặc địa chỉ IP máy chủ.');
    }
    throw err;
  }
};

