import io from 'socket.io-client';
import { getAuthToken } from '../api/client';
import { getServerUrl } from '../api/config';

/**
 * Một kết nối Socket.IO dùng chung cho cả app (thay vì mỗi màn hình tự mở một kết nối).
 * Màn hình đăng ký nghe qua onRealtime / onLogBatch và gọi hàm trả về để hủy.
 * Log mới được gom lại và giao theo lô, để màn hình không phải vẽ lại với từng log.
 */
export const LOG_BATCH_MS = 1500;

const eventListeners = new Map(); // tên sự kiện -> Set<handler>
const logBatchListeners = new Set();
let socket = null;
let startPromise = null;
let generation = 0; // tăng mỗi lần dừng, để lượt mở cũ đang chờ không tạo kết nối nữa
let pendingLogs = [];
let flushTimer = null;

function safeCall(handler, payload) {
  try {
    handler(payload);
  } catch (err) {
    console.warn('[Realtime] Lỗi xử lý sự kiện:', err?.message);
  }
}

function flushLogs() {
  flushTimer = null;
  const batch = pendingLogs;
  pendingLogs = [];
  if (batch.length === 0) return;
  logBatchListeners.forEach((handler) => safeCall(handler, batch));
}

function handleIncoming(event, payload) {
  if (event === 'new_log') {
    if (!payload || logBatchListeners.size === 0) return;
    pendingLogs.push(payload);
    if (!flushTimer) flushTimer = setTimeout(flushLogs, LOG_BATCH_MS);
    return;
  }
  const handlers = eventListeners.get(event);
  if (handlers) handlers.forEach((handler) => safeCall(handler, payload));
}

/** Mở kết nối dùng chung (gọi lại nhiều lần vẫn chỉ có một kết nối). */
export function startRealtime() {
  if (socket) return Promise.resolve(socket);
  if (startPromise) return startPromise;

  const myGeneration = generation;
  const pending = (async () => {
    const [serverUrl, token] = await Promise.all([getServerUrl(), getAuthToken()]);
    if (myGeneration !== generation || !serverUrl || !token) return null;
    socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1500,
      extraHeaders: { 'ngrok-skip-browser-warning': 'true' },
      // Đọc token mỗi lần bắt tay: sau khi đổi mật khẩu sẽ dùng token mới
      auth: (cb) => { getAuthToken().then((t) => cb({ token: t || token })).catch(() => cb({ token })); },
    });
    const current = socket;
    socket.on('disconnect', (reason) => {
      // Máy chủ chủ động ngắt (đổi quyền / mật khẩu): thử lại một lần, token bị thu hồi thì bắt tay thất bại
      if (reason !== 'io server disconnect') return;
      setTimeout(() => {
        if (socket === current && !current.connected) current.connect();
      }, 1500);
    });
    socket.onAny(handleIncoming);
    return socket;
  })().finally(() => {
    if (startPromise === pending) startPromise = null;
  });
  startPromise = pending;
  return pending;
}

/** Đóng kết nối khi đăng xuất. */
export function stopRealtime() {
  generation += 1;
  startPromise = null;
  if (socket) {
    socket.offAny(handleIncoming);
    socket.disconnect();
    socket = null;
  }
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
  pendingLogs = [];
}

/** Nghe một sự kiện Socket.IO (trừ new_log). Trả về hàm hủy. */
export function onRealtime(event, handler) {
  if (!eventListeners.has(event)) eventListeners.set(event, new Set());
  eventListeners.get(event).add(handler);
  return () => {
    eventListeners.get(event)?.delete(handler);
  };
}

/** Nhận log mới theo lô, mỗi LOG_BATCH_MS. Trả về hàm hủy. */
export function onLogBatch(handler) {
  logBatchListeners.add(handler);
  return () => {
    logBatchListeners.delete(handler);
  };
}
