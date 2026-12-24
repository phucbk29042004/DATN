// Auth Service — đăng nhập, JWT, phân quyền Admin/Viewer, đổi mật khẩu, thu hồi token
/**
 * Authentication & Authorization Service (JWT + Role-Based Access Control)
 * Quản lý xác thực người dùng và phân quyền (Admin / Viewer) tích hợp SQLite Database.
 */
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import db, { ghiNhatKyHeThong } from '../database/sqlite.js';

dotenv.config();

export const JWT_SECRET = process.env.JWT_SECRET || 'logpulse_default_secret_key_change_in_prod';
if (!process.env.JWT_SECRET) {
  console.warn('[Auth Security Warning] JWT_SECRET chưa được cấu hình trong .env, đang dùng khóa mặc định phát triển.');
}
const TOKEN_EXPIRES_IN = '24h';

/**
 * Xác thực đăng nhập qua cơ sở dữ liệu SQLite (bảng nguoi_dung)
 * @param {string} username 
 * @param {string} password 
 * @param {string} [ipAddress]
 * @returns {Promise<Object>} { token, user }
 */
// P1.1 Đăng nhập & cấp JWT
export async function loginUser(username, password, ipAddress = '') {
  if (!username || !password) {
    throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
  }

  const cleanUsername = username.trim();
  const stmt = db.prepare('SELECT * FROM nguoi_dung WHERE LOWER(ten_dang_nhap) = LOWER(?)');
  const user = stmt.get(cleanUsername);

  if (!user) {
    ghiNhatKyHeThong(cleanUsername, 'LOGIN_FAILED', 'Auth', { reason: 'Tài khoản không tồn tại' }, ipAddress);
    throw new Error('Tài khoản không tồn tại trên hệ thống');
  }

  const isMatch = await bcrypt.compare(password, user.mat_khau_hash);
  if (!isMatch) {
    ghiNhatKyHeThong(user.ten_dang_nhap, 'LOGIN_FAILED', 'Auth', { reason: 'Sai mật khẩu' }, ipAddress);
    throw new Error('Mật khẩu không chính xác');
  }

  // Cập nhật mốc thời gian đăng nhập gần nhất chuẩn ISO UTC
  db.prepare('UPDATE nguoi_dung SET lan_cuoi_dang_nhap = ? WHERE id = ?').run(new Date().toISOString(), user.id);
  ghiNhatKyHeThong(user.ten_dang_nhap, 'LOGIN_SUCCESS', 'Auth', { vai_tro: user.vai_tro }, ipAddress);

  const payload = {
    id: user.id,
    username: user.ten_dang_nhap,
    role: user.vai_tro,
    displayName: user.ten_hien_thi,
    avatarUrl: user.avatar_url || null
  };

  const token = signUserToken(payload, user.token_version);

  return {
    token,
    user: payload
  };
}

/** Ký JWT kèm phiên bản token hiện tại của tài khoản (tv) */
function signUserToken(payload, tokenVersion) {
  return jwt.sign({ ...payload, tv: Number(tokenVersion) || 0 }, JWT_SECRET, { expiresIn: TOKEN_EXPIRES_IN });
}

/**
 * Đổi mật khẩu người dùng trong SQLite
 * @param {string} userId 
 * @param {string} currentPassword 
 * @param {string} newPassword 
 */
// P1.2 Đổi mật khẩu người dùng
export async function changePassword(userId, currentPassword, newPassword) {
  if (!userId || !currentPassword || !newPassword) {
    throw new Error('Vui lòng điền đầy đủ mật khẩu hiện tại và mật khẩu mới');
  }

  if (newPassword.length < 6) {
    throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự');
  }

  const user = db.prepare('SELECT * FROM nguoi_dung WHERE id = ?').get(userId);
  if (!user) {
    throw new Error('Không tìm thấy tài khoản người dùng');
  }

  const isMatch = await bcrypt.compare(currentPassword, user.mat_khau_hash);
  if (!isMatch) {
    throw new Error('Mật khẩu hiện tại không chính xác');
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  const nextVersion = (Number(user.token_version) || 0) + 1;
  db.prepare('UPDATE nguoi_dung SET mat_khau_hash = ?, token_version = ? WHERE id = ?').run(newHash, nextVersion, userId);

  ghiNhatKyHeThong(user.ten_dang_nhap, 'CHANGE_PASSWORD', 'Auth', { userId, status: 'SUCCESS' });
  // Token cũ trên mọi thiết bị hết hiệu lực; trả token mới để thiết bị đang dùng không bị đăng xuất
  const token = signUserToken({
    id: user.id,
    username: user.ten_dang_nhap,
    role: user.vai_tro,
    displayName: user.ten_hien_thi,
    avatarUrl: user.avatar_url || null
  }, nextVersion);
  return { success: true, message: 'Đổi mật khẩu thành công', token, username: user.ten_dang_nhap };
}

function normalizeDbIso(ts) {
  if (!ts) return null;
  const s = String(ts).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    return `${s.replace(' ', 'T')}Z`;
  }
  return s;
}

/**
 * Danh sách tài khoản đầy đủ cho Admin quản trị (không bao gồm password hash)
 */
export function listUsers() {
  return db.prepare(`
    SELECT id,
           ten_dang_nhap AS username,
           ten_hien_thi AS displayName,
           vai_tro AS role,
           avatar_url AS avatarUrl,
           ngay_tao AS createdAt,
           lan_cuoi_dang_nhap AS lastLogin
    FROM nguoi_dung
    ORDER BY CASE WHEN vai_tro = 'admin' THEN 0 ELSE 1 END, LOWER(ten_dang_nhap) ASC
  `).all().map(u => ({
    ...u,
    createdAt: normalizeDbIso(u.createdAt),
    lastLogin: normalizeDbIso(u.lastLogin)
  }));
}

/**
 * Lấy thông tin 1 tài khoản theo ID (không bao gồm password hash)
 */
export function getUserProfileById(userId) {
  const row = db.prepare(`
    SELECT id,
           ten_dang_nhap AS username,
           ten_hien_thi AS displayName,
           vai_tro AS role,
           avatar_url AS avatarUrl,
           ngay_tao AS createdAt,
           lan_cuoi_dang_nhap AS lastLogin
    FROM nguoi_dung
    WHERE id = ?
  `).get(userId);
  if (!row) return null;
  return {
    ...row,
    createdAt: normalizeDbIso(row.createdAt),
    lastLogin: normalizeDbIso(row.lastLogin)
  };
}

/**
 * Danh sách thành viên gọn cho Kênh chat 1-1 và Giao việc sự cố
 */
export function listChatDirectory() {
  return db.prepare(`
    SELECT ten_dang_nhap AS username,
           ten_hien_thi AS displayName,
           vai_tro AS role,
           avatar_url AS avatarUrl
    FROM nguoi_dung
    ORDER BY CASE WHEN vai_tro = 'admin' THEN 0 ELSE 1 END, LOWER(ten_dang_nhap) ASC
  `).all();
}

/**
 * Admin tạo tài khoản mới (admin hoặc viewer)
 */
// P1.3 Tạo mới & phân quyền tài khoản
export function createUser({ username, password, displayName, role = 'viewer', avatarUrl = null }, actorUsername = 'admin') {
  const cleanUsername = (username || '').toString().trim();
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUsername)) {
    throw new Error('Tên đăng nhập phải từ 3–32 ký tự (chữ cái, số, ., _, -)');
  }
  if (!password || String(password).length < 6) {
    throw new Error('Mật khẩu phải có ít nhất 6 ký tự');
  }
  const cleanRole = role === 'admin' ? 'admin' : (role === 'viewer' ? 'viewer' : null);
  if (!cleanRole) {
    throw new Error('Vai trò không hợp lệ (chỉ hỗ trợ Quản trị viên hoặc Người xem)');
  }

  const existing = db.prepare('SELECT id FROM nguoi_dung WHERE LOWER(ten_dang_nhap) = LOWER(?)').get(cleanUsername);
  if (existing) {
    throw new Error(`Tài khoản "${cleanUsername}" đã tồn tại`);
  }

  const id = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanDisplay = (displayName || '').toString().trim() || cleanUsername;
  const cleanAvatar = avatarUrl ? String(avatarUrl).trim() : null;
  const hash = bcrypt.hashSync(String(password), 10);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO nguoi_dung (id, ten_dang_nhap, mat_khau_hash, ten_hien_thi, vai_tro, avatar_url, ngay_tao)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, cleanUsername, hash, cleanDisplay, cleanRole, cleanAvatar, now);

  ghiNhatKyHeThong(actorUsername, 'USER_CREATE', 'Auth', { targetUsername: cleanUsername, role: cleanRole });
  return { id, username: cleanUsername, displayName: cleanDisplay, role: cleanRole, avatarUrl: cleanAvatar, createdAt: now, lastLogin: null };
}

/**
 * Admin cập nhật thông tin tài khoản (tên hiển thị, vai trò, ảnh đại diện, đặt lại mật khẩu)
 */
export function updateUser(targetId, { displayName, role, newPassword, avatarUrl }, actor = {}) {
  const existing = db.prepare('SELECT * FROM nguoi_dung WHERE id = ?').get(targetId);
  if (!existing) {
    throw new Error('Không tìm thấy tài khoản cần cập nhật');
  }

  const nextDisplay = displayName !== undefined && String(displayName).trim()
    ? String(displayName).trim()
    : existing.ten_hien_thi;

  const nextRole = role !== undefined ? role : existing.vai_tro;
  if (nextRole !== 'admin' && nextRole !== 'viewer') {
    throw new Error('Vai trò không hợp lệ (chỉ hỗ trợ Quản trị viên hoặc Người xem)');
  }

  const isSelf = actor.id === existing.id ||
    (actor.username && actor.username.toLowerCase() === existing.ten_dang_nhap.toLowerCase());
  if (isSelf && newPassword !== undefined && String(newPassword) !== '') {
    // Tự đổi mật khẩu phải qua /auth/change-password (cần mật khẩu cũ, trả token mới)
    throw new Error('Hãy đổi mật khẩu của chính bạn tại mục Đổi mật khẩu');
  }

  if (isSelf && nextRole !== 'admin') {
    throw new Error('Không thể tự hạ quyền tài khoản Quản trị viên đang đăng nhập');
  }

  if (existing.vai_tro === 'admin' && nextRole !== 'admin') {
    const adminCount = db.prepare("SELECT COUNT(*) AS cnt FROM nguoi_dung WHERE vai_tro = 'admin'").get().cnt;
    if (adminCount <= 1) {
      throw new Error('Hệ thống phải duy trì ít nhất một tài khoản Quản trị viên');
    }
  }

  let nextHash = existing.mat_khau_hash;
  let nextVersion = Number(existing.token_version) || 0;
  if (newPassword !== undefined && String(newPassword) !== '') {
    if (String(newPassword).length < 6) {
      throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự');
    }
    nextHash = bcrypt.hashSync(String(newPassword), 10);
    nextVersion += 1; // Admin đặt lại mật khẩu: thu hồi mọi phiên đang đăng nhập của tài khoản
  }

  const nextAvatar = avatarUrl !== undefined
    ? (avatarUrl ? String(avatarUrl).trim() : null)
    : (existing.avatar_url || null);

  db.prepare(`
    UPDATE nguoi_dung
    SET ten_hien_thi = ?, vai_tro = ?, mat_khau_hash = ?, avatar_url = ?, token_version = ?
    WHERE id = ?
  `).run(nextDisplay, nextRole, nextHash, nextAvatar, nextVersion, targetId);

  ghiNhatKyHeThong(actor.username || 'admin', 'USER_UPDATE', 'Auth', {
    targetUsername: existing.ten_dang_nhap,
    role: nextRole,
    passwordReset: Boolean(newPassword),
    avatarUpdated: avatarUrl !== undefined
  });

  return {
    id: existing.id,
    username: existing.ten_dang_nhap,
    displayName: nextDisplay,
    role: nextRole,
    avatarUrl: nextAvatar,
    createdAt: normalizeDbIso(existing.ngay_tao),
    lastLogin: normalizeDbIso(existing.lan_cuoi_dang_nhap)
  };
}

/**
 * Cập nhật riêng ảnh đại diện cho 1 tài khoản (dùng cho cả tự đổi avatar lẫn Admin)
 */
export function updateUserAvatar(targetId, avatarUrl, actorUsername = 'user') {
  const existing = db.prepare('SELECT * FROM nguoi_dung WHERE id = ?').get(targetId);
  if (!existing) throw new Error('Không tìm thấy tài khoản');
  const cleanAvatar = avatarUrl ? String(avatarUrl).trim() : null;
  db.prepare('UPDATE nguoi_dung SET avatar_url = ? WHERE id = ?').run(cleanAvatar, targetId);
  ghiNhatKyHeThong(actorUsername, 'USER_AVATAR_UPDATE', 'Auth', { targetUsername: existing.ten_dang_nhap });
  return getUserProfileById(targetId);
}

/**
 * Admin xóa tài khoản
 */
export function deleteUser(targetId, actor = {}) {
  const existing = db.prepare('SELECT * FROM nguoi_dung WHERE id = ?').get(targetId);
  if (!existing) {
    throw new Error('Không tìm thấy tài khoản cần xóa');
  }

  const isSelf = actor.id === existing.id ||
    (actor.username && actor.username.toLowerCase() === existing.ten_dang_nhap.toLowerCase());
  if (isSelf) {
    throw new Error('Không thể tự xóa tài khoản đang đăng nhập');
  }

  if (existing.vai_tro === 'admin') {
    const adminCount = db.prepare("SELECT COUNT(*) AS cnt FROM nguoi_dung WHERE vai_tro = 'admin'").get().cnt;
    if (adminCount <= 1) {
      throw new Error('Không thể xóa tài khoản Quản trị viên cuối cùng');
    }
  }

  db.prepare('DELETE FROM nguoi_dung WHERE id = ?').run(targetId);
  // Thiết bị của tài khoản đã xóa không được nhận push nữa (kể cả khi tạo lại tài khoản trùng tên)
  db.prepare('DELETE FROM thiet_bi_thong_bao WHERE LOWER(username) = LOWER(?)').run(existing.ten_dang_nhap);
  ghiNhatKyHeThong(actor.username || 'admin', 'USER_DELETE', 'Auth', {
    targetUsername: existing.ten_dang_nhap,
    role: existing.vai_tro
  });

  return { success: true, id: targetId, username: existing.ten_dang_nhap };
}

/**
 * Đối chiếu JWT với bảng nguoi_dung: lấy role/tên hiện tại trong DB.
 * Tài khoản đã bị xóa → null (token mất hiệu lực ngay, không chờ hết 24h).
 */
export function resolveTokenUser(decoded) {
  if (!decoded || typeof decoded !== 'object') return null;
  try {
    const row = decoded.id
      ? db.prepare('SELECT id, ten_dang_nhap, vai_tro, ten_hien_thi, avatar_url, token_version FROM nguoi_dung WHERE id = ?').get(decoded.id)
      : db.prepare('SELECT id, ten_dang_nhap, vai_tro, ten_hien_thi, avatar_url, token_version FROM nguoi_dung WHERE LOWER(ten_dang_nhap) = LOWER(?)').get(String(decoded.username || ''));
    if (!row) return null;
    // Token phát trước lần đổi mật khẩu gần nhất bị từ chối (token cũ không có tv coi như 0)
    if ((Number(decoded.tv) || 0) !== (Number(row.token_version) || 0)) return null;
    return {
      ...decoded,
      id: row.id,
      username: row.ten_dang_nhap,
      role: row.vai_tro,
      displayName: row.ten_hien_thi,
      avatarUrl: row.avatar_url || decoded.avatarUrl || null
    };
  } catch {
    return null;
  }
}

/**
 * Middleware xác thực JWT Token từ Header Authorization: Bearer <token>
 */
// P1.4 Middleware xác thực JWT
export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Yêu cầu đăng nhập để thực hiện thao tác này' });
  }

  jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
    const currentUser = err ? null : resolveTokenUser(decodedUser);
    if (!currentUser) {
      return res.status(403).json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ', code: 'TOKEN_INVALID' });
    }
    req.user = currentUser;
    next();
  });
}

/**
 * Middleware yêu cầu quyền Admin
 */
// P1.5 Middleware kiểm tra quyền Admin (RBAC)
export function requireAdmin(req, res, next) {
  authenticateToken(req, res, () => {
    if (req.user && req.user.role === 'admin') {
      return next();
    }
    return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này (Chỉ dành cho Quản trị viên)' });
  });
}

/**
 * Middleware kiểm tra token tùy chọn (Optional Auth)
 */
export function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token) {
    jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
      if (!err) {
        const currentUser = resolveTokenUser(decodedUser);
        if (currentUser) req.user = currentUser;
      }
      next();
    });
  } else {
    next();
  }
}
