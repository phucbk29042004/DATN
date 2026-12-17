/**
 * Enterprise Frontend Configuration
 * Tự động đồng bộ URL backend theo biến môi trường Vite hoặc mặc định server Render https://datn-juwa.onrender.com
 */
export const DEFAULT_PRODUCTION_BACKEND = 'https://datn-juwa.onrender.com';

export const BACKEND_URL = (
  import.meta.env.VITE_API_BASE_URL || 
  (typeof window !== 'undefined' && window.location.hostname === 'localhost' ? '' : DEFAULT_PRODUCTION_BACKEND)
).replace(/\/+$/, '');

export const API_BASE = BACKEND_URL ? `${BACKEND_URL}/api/v1` : '/api/v1';

export const SOCKET_URL = BACKEND_URL || (typeof window !== 'undefined' && window.location.hostname === 'localhost' ? 'http://localhost:5000' : DEFAULT_PRODUCTION_BACKEND);

/**
 * Header xác thực cho các API đọc (backend yêu cầu đăng nhập)
 */
export function authHeaders() {
  const token = sessionStorage.getItem('logpulse_auth_token') || localStorage.getItem('logpulse_auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * Đọc JSON an toàn từ fetch Response — tránh lỗi "Unexpected token '<'" khi server trả trang HTML 404/502
 */
export async function safeParseJson(res, fallbackError = 'Phản hồi từ server không phải JSON hợp lệ') {
  const rawText = await res.text();
  if (!rawText || !rawText.trim()) return {};
  try {
    return JSON.parse(rawText);
  } catch {
    return {
      error: res.status === 404
        ? `API chưa sẵn sàng trên server (HTTP 404). Vui lòng deploy lại Backend mới nhất.`
        : `${fallbackError} (HTTP ${res.status})`
    };
  }
}
