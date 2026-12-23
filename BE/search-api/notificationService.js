// Notification Service — chuông thông báo: lưu SQLite, phát Socket.IO, đánh dấu đã đọc
/**
 * Notification Center Service (Enterprise SRE SQLite + Socket.IO Edition)
 * Lưu trữ bền vững thông báo nghiệp vụ (phân công, tiếp nhận, ghi chú, nghiệm thu, chat)
 * và phát realtime tới từng tài khoản đang kết nối.
 */
import db from '../database/sqlite.js';

function formatNotificationRow(row) {
  if (!row) return null;
  let metadata = {};
  if (row.du_lieu_json) {
    try {
      metadata = JSON.parse(row.du_lieu_json) || {};
    } catch {
      metadata = {};
    }
  }
  return {
    id: row.id,
    recipient: row.nguoi_nhan,
    type: row.loai,
    title: row.tieu_de,
    body: row.noi_dung,
    targetTab: row.tab_dich || 'overview',
    metadata,
    read: Boolean(row.da_doc),
    createdAt: row.thoi_gian_tao
  };
}

/**
 * Tạo và phát thông báo tới một danh sách username đích
 */
export function createAndEmitNotifications(io, recipients = [], payload = {}) {
  const uniqueUsers = [...new Set(
    (recipients || [])
      .map(u => String(u || '').trim())
      .filter(Boolean)
  )];
  if (uniqueUsers.length === 0) return [];

  const now = new Date().toISOString();
  const metaJson = JSON.stringify(payload.metadata || {});
  const insertStmt = db.prepare(`
    INSERT INTO thong_bao (id, nguoi_nhan, loai, tieu_de, noi_dung, tab_dich, du_lieu_json, da_doc, thoi_gian_tao)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);

  const created = [];
  for (const username of uniqueUsers) {
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    insertStmt.run(
      id,
      username,
      payload.type || 'SYSTEM',
      payload.title || 'Thông báo hệ thống',
      payload.body || '',
      payload.targetTab || 'overview',
      metaJson,
      now
    );
    const notifObj = {
      id,
      recipient: username,
      type: payload.type || 'SYSTEM',
      title: payload.title || 'Thông báo hệ thống',
      body: payload.body || '',
      targetTab: payload.targetTab || 'overview',
      metadata: payload.metadata || {},
      read: false,
      createdAt: now
    };
    created.push(notifObj);
    if (io) {
      io.to(`user:${username.toLowerCase()}`).emit('new_notification', notifObj);
    }
  }
  return created;
}

/**
 * Lấy danh sách username theo vai trò (trừ excludeUsername nếu có)
 */
export function getUsernamesByRole(role, excludeUsername = '') {
  const excl = String(excludeUsername || '').trim().toLowerCase();
  const rows = role
    ? db.prepare('SELECT ten_dang_nhap FROM nguoi_dung WHERE LOWER(vai_tro) = LOWER(?)').all(role)
    : db.prepare('SELECT ten_dang_nhap FROM nguoi_dung').all();
  return rows
    .map(r => r.ten_dang_nhap)
    .filter(u => u && u.toLowerCase() !== excl);
}

/**
 * Lấy danh sách thông báo của tài khoản
 */
export function listNotificationsForUser(username, limit = 50) {
  const cleanUser = String(username || '').trim();
  if (!cleanUser) return { total: 0, unreadCount: 0, notifications: [] };

  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 150);
  const rows = db.prepare(`
    SELECT * FROM thong_bao
    WHERE LOWER(nguoi_nhan) = LOWER(?)
    ORDER BY thoi_gian_tao DESC
    LIMIT ?
  `).all(cleanUser, safeLimit);

  const unreadRow = db.prepare(`
    SELECT COUNT(*) as cnt FROM thong_bao
    WHERE LOWER(nguoi_nhan) = LOWER(?) AND da_doc = 0
  `).get(cleanUser);

  return {
    total: rows.length,
    unreadCount: unreadRow?.cnt || 0,
    notifications: rows.map(formatNotificationRow)
  };
}

/**
 * Đánh dấu 1 thông báo đã đọc
 */
export function markNotificationRead(id, username) {
  const res = db.prepare(`
    UPDATE thong_bao SET da_doc = 1
    WHERE id = ? AND LOWER(nguoi_nhan) = LOWER(?)
  `).run(id, String(username || '').trim());
  return res.changes > 0;
}

/**
 * Đánh dấu tất cả thông báo đã đọc
 */
export function markAllNotificationsRead(username) {
  const res = db.prepare(`
    UPDATE thong_bao SET da_doc = 1
    WHERE LOWER(nguoi_nhan) = LOWER(?) AND da_doc = 0
  `).run(String(username || '').trim());
  return res.changes;
}

/**
 * Xóa 1 thông báo
 */
export function deleteNotificationById(id, username) {
  const res = db.prepare(`
    DELETE FROM thong_bao
    WHERE id = ? AND LOWER(nguoi_nhan) = LOWER(?)
  `).run(id, String(username || '').trim());
  return res.changes > 0;
}

/**
 * Xóa toàn bộ thông báo của user
 */
export function clearAllNotifications(username) {
  const res = db.prepare(`
    DELETE FROM thong_bao
    WHERE LOWER(nguoi_nhan) = LOWER(?)
  `).run(String(username || '').trim());
  return res.changes;
}

