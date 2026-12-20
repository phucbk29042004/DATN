import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { apiClient } from '../api/client';

const PUSH_TOKEN_KEY = 'logpulse_mobile_fcm_token';
const CHANNEL_ID = 'sre-alerts';

// Khi app đang mở, thông báo đã được hiện qua Socket.IO (showLocalNotification),
// nên bỏ qua push từ máy chủ để không hiện 2 lần. App chạy ngầm thì hệ điều hành tự hiện push.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const isRemotePush = notification?.request?.trigger?.type === 'push';
    return {
      shouldShowBanner: !isRemotePush,
      shouldShowList: !isRemotePush,
      shouldPlaySound: !isRemotePush,
      shouldSetBadge: false,
    };
  },
});

/**
 * iPhone chạy Expo Go không có mã FCM, nên dùng mã Expo (backend gửi qua dịch vụ push của Expo).
 * Cần projectId do `npx eas-cli init` ghi vào app.json.
 */
async function getIosExpoPushToken() {
  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) {
    console.warn('[Push Notification] Chưa có EAS projectId. Chạy `npx eas-cli@latest init` trong thư mục Mobile.');
    return null;
  }
  const tokenObj = await Notifications.getExpoPushTokenAsync({ projectId });
  return tokenObj?.data ? String(tokenObj.data) : null;
}

export async function ensureNotificationPermission() {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Cảnh báo LogPulse SRE',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 150, 200],
        lightColor: '#0066cc',
        sound: 'default',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    return finalStatus === 'granted';
  } catch {
    return false;
  }
}

/**
 * Lấy native FCM device token (hoạt động trên APK / Development Build; bỏ qua an toàn trên Expo Go)
 * và gắn 1-1 với tài khoản vừa đăng nhập.
 */
export async function registerPushDeviceForUser(username) {
  if (!username) return null;
  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  let deviceToken = null;
  try {
    if (Platform.OS === 'ios') {
      deviceToken = await getIosExpoPushToken();
    } else {
      const tokenObj = await Notifications.getDevicePushTokenAsync();
      deviceToken = tokenObj?.data ? String(tokenObj.data) : null;
    }
  } catch {
    // Expo Go SDK 53+ không hỗ trợ remote FCM token trực tiếp; tiếp tục dùng local notification qua Socket.IO
    return null;
  }

  if (!deviceToken) return null;
  try {
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, deviceToken);
    await apiClient('/push/register', {
      method: 'POST',
      body: JSON.stringify({
        token: deviceToken,
        platform: Platform.OS,
      }),
    });
    return deviceToken;
  } catch {
    return null;
  }
}

/**
 * Gỡ liên kết thiết bị khỏi tài khoản hiện tại trước khi đăng xuất để tránh nhận thông báo chồng.
 */
export async function unregisterPushDevice() {
  try {
    const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (token) {
      await apiClient('/push/unregister', {
        method: 'POST',
        body: JSON.stringify({ token }),
      }).catch(() => {});
    }
  } catch {
    // Bỏ qua lỗi mạng khi đăng xuất
  } finally {
    await AsyncStorage.removeItem(PUSH_TOKEN_KEY).catch(() => {});
  }
}

/**
 * Hiển thị Local Push Notification trên thanh trạng thái (chạy được ngay cả trong Expo Go)
 */
export async function showLocalNotification({ title, body, data = {} }) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: title || 'LogPulse SRE',
        body: body || '',
        data,
        sound: 'default',
      },
      trigger: null,
    });
  } catch (err) {
    console.warn('[Push Notification] Không thể hiển thị thông báo:', err.message);
  }
}

