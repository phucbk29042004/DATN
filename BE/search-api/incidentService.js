// Incident Service — vòng đời sự cố (NEW → ACKNOWLEDGED → RESOLVED), gom nhóm, SLA, đếm trạng thái
/**
 * Incident Lifecycle Management Service (Enterprise SRE SQLite Edition)
 * Quản lý vòng đời sự cố (NEW -> ACKNOWLEDGED -> RESOLVED),
 * ghi chú điều tra (Investigation Notes) và lưu trữ bền vững trong SQLite.
 */
import db, { ghiNhatKyHeThong } from '../database/sqlite.js';
import { normalizeEnvironment } from '../parser/normalizer.js';

const getIncidentStmt = db.prepare('SELECT * FROM su_co WHERE id = ?');
const getNotesStmt = db.prepare('SELECT * FROM ghi_chu_su_co WHERE su_co_id = ? ORDER BY thoi_gian_tao ASC');

function parseRelatedIds(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function buildIncidentGroupKey(log = {}) {
  const env = normalizeEnvironment(log.environment ?? log.env, 'production') || 'production';
  const svc = String(log.service || log.service_name || 'unknown-service').trim().toLowerCase();
  const rawPattern = String(log.drain_template || log.message || log.content || 'unknown')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '<IP>')
    .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '<UUID>')
    // Địa chỉ/giá trị hex thay đổi theo từng dòng (vd. "at 0x0b85eee0, mask 0x05") không được tách sự cố
    .replace(/\b0x[0-9a-f]+\b/gi, '<HEX>')
    .replace(/\b\d+\b/g, '<*>')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 140);
  return `${env}::${svc}::${rawPattern}`;
}

function serializeSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  try {
    return JSON.stringify({
      id: snapshot.id || snapshot.hash_id || null,
      timestamp: snapshot.timestamp || null,
      service: snapshot.service || snapshot.service_name || 'unknown-service',
      environment: normalizeEnvironment(snapshot.environment ?? snapshot.env, 'production') || 'production',
      level: snapshot.level || 'ERROR',
      message: snapshot.message || snapshot.content || '',
      anomaly_score: snapshot.anomaly_score ?? 0.5,
      detection_method: snapshot.detection_method || null
    });
  } catch {
    return null;
  }
}

function parseSnapshot(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Lấy trạng thái của 1 sự cố từ SQLite
 * @param {string} id 
 */
export function getIncidentState(id) {
  if (!id) return null;

  const incident = getIncidentStmt.get(id);
  const notes = getNotesStmt.all(id) || [];

  const formattedNotes = notes.map(n => ({
    id: n.id,
    author: n.tac_gia,
    role: n.vai_tro,
    type: n.loai_ghi_chu,
    text: n.noi_dung,
    createdAt: n.thoi_gian_tao
  }));

  if (!incident) {
    return {
      status: 'NEW',
      priority: 'P2',
      assignedTo: null,
      root_cause: null,
      action_taken: null,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolvedBy: null,
      resolvedAt: null,
      group_key: null,
      occurrence_count: 1,
      related_log_ids: id ? [id] : [],
      first_seen: null,
      last_seen: null,
      escalated: false,
      escalated_at: null,
      notes: formattedNotes
    };
  }

  return {
    status: incident.trang_thai,
    priority: incident.muc_do_uu_tien || 'P2',
    assignedTo: incident.nguoi_phu_trach || null,
    root_cause: incident.nguyen_nhan_goc,
    action_taken: incident.bien_phap_xu_ly,
    acknowledgedBy: incident.nguoi_tiep_nhan,
    acknowledgedAt: incident.thoi_gian_tiep_nhan,
    resolvedBy: incident.nguoi_xu_ly,
    resolvedAt: incident.thoi_gian_xu_ly,
    updatedAt: incident.ngay_cap_nhat,
    group_key: incident.group_key || null,
    occurrence_count: incident.occurrence_count || 1,
    related_log_ids: parseRelatedIds(incident.related_log_ids),
    first_seen: incident.first_seen || null,
    last_seen: incident.last_seen || null,
    escalated: Boolean(incident.escalated),
    escalated_at: incident.escalated_at || null,
    notes: formattedNotes
  };
}

/**
 * Cập nhật trạng thái sự cố (ACKNOWLEDGED hoặc RESOLVED) kèm metadata
 * @param {string} id 
 * @param {'NEW' | 'ACKNOWLEDGED' | 'RESOLVED'} status 
 * @param {Object} user - { username, displayName }
 * @param {string} [noteText] 
 * @param {Object} [meta] - { priority, root_cause, action_taken }
 */
// P5.1 Chuyển trạng thái vòng đời sự cố (NEW -> ACK -> RESOLVED)
export function updateIncidentStatus(id, status, user = {}, noteText = '', meta = {}) {
  if (!id) throw new Error('Thiếu mã sự cố');
  const validStatuses = ['NEW', 'ACKNOWLEDGED', 'RESOLVED'];
  if (!validStatuses.includes(status)) {
    throw new Error(`Trạng thái không hợp lệ: ${status}`);
  }

  const existing = getIncidentStmt.get(id);
  const role = String(user.role || '').toLowerCase();
  const isAdmin = role === 'admin';
  if (!isAdmin) {
    const assignedTo = String(existing?.nguoi_phu_trach || '').trim().toLowerCase();
    const actorUsername = String(user.username || '').trim().toLowerCase();
    const canViewerAck = status === 'ACKNOWLEDGED' && assignedTo && actorUsername && assignedTo === actorUsername;
    if (!canViewerAck) {
      throw new Error('Chỉ Quản trị viên hoặc người được phân công (khi tiếp nhận) mới có quyền cập nhật trạng thái');
    }
    // Người được phân công chỉ được tiếp nhận sự cố đang MỚI, không mở lại sự cố đã xử lý
    if ((existing.trang_thai || 'NEW') !== 'NEW') {
      throw new Error('Sự cố không còn ở trạng thái MỚI nên không thể tiếp nhận lại');
    }
  }
  if (existing && existing.trang_thai === 'RESOLVED' && status === 'NEW') {
    throw new Error('Không thể chuyển ngược sự cố ĐÃ XỬ LÝ về trạng thái MỚI');
  }

  const now = new Date().toISOString();
  const userName = user.displayName || user.username || 'Quản trị viên hệ thống';

  // Chỉ Admin được đổi mức ưu tiên / kết luận; viewer gửi kèm thì bỏ qua
  const requestedPriority = isAdmin && meta.priority ? String(meta.priority).toUpperCase() : null;
  if (requestedPriority && !['P1', 'P2', 'P3', 'P4'].includes(requestedPriority)) {
    throw new Error(`Mức ưu tiên không hợp lệ: ${meta.priority}`);
  }
  const priority = requestedPriority || (existing ? existing.muc_do_uu_tien : 'P2') || 'P2';
  const root_cause = isAdmin && meta.root_cause !== undefined ? meta.root_cause : (existing ? existing.nguyen_nhan_goc : null);
  const action_taken = isAdmin && meta.action_taken !== undefined ? meta.action_taken : (existing ? existing.bien_phap_xu_ly : null);
  const snapshotJson = serializeSnapshot(meta.snapshot) || (existing ? existing.tom_tat_log : null);

  if (status === 'RESOLVED') {
    if (!root_cause || !String(root_cause).trim() || !action_taken || !String(action_taken).trim()) {
      throw new Error('Khi đóng sự cố (ĐÃ XỬ LÝ) bắt buộc phải nhập Nguyên nhân gốc và Biện pháp khắc phục');
    }
  }
  let acknowledgedBy = existing ? existing.nguoi_tiep_nhan : null;
  let acknowledgedAt = existing ? existing.thoi_gian_tiep_nhan : null;
  let resolvedBy = existing ? existing.nguoi_xu_ly : null;
  let resolvedAt = existing ? existing.thoi_gian_xu_ly : null;

  if (status === 'ACKNOWLEDGED') {
    acknowledgedBy = userName;
    acknowledgedAt = now;
    // Admin mở lại sự cố đã xử lý: xóa thông tin "đã xử lý" cũ để không mâu thuẫn
    if (existing && existing.trang_thai === 'RESOLVED') {
      resolvedBy = null;
      resolvedAt = null;
    }
  } else if (status === 'RESOLVED') {
    resolvedBy = userName;
    resolvedAt = now;
    if (!acknowledgedBy) {
      acknowledgedBy = userName;
      acknowledgedAt = now;
    }
  }

  const upsert = db.prepare(`
    INSERT INTO su_co (
      id, trang_thai, muc_do_uu_tien, nguyen_nhan_goc, bien_phap_xu_ly,
      nguoi_tiep_nhan, thoi_gian_tiep_nhan, nguoi_xu_ly, thoi_gian_xu_ly, ngay_cap_nhat, tom_tat_log
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      trang_thai = excluded.trang_thai,
      muc_do_uu_tien = excluded.muc_do_uu_tien,
      nguyen_nhan_goc = excluded.nguyen_nhan_goc,
      bien_phap_xu_ly = excluded.bien_phap_xu_ly,
      nguoi_tiep_nhan = excluded.nguoi_tiep_nhan,
      thoi_gian_tiep_nhan = excluded.thoi_gian_tiep_nhan,
      nguoi_xu_ly = excluded.nguoi_xu_ly,
      thoi_gian_xu_ly = excluded.thoi_gian_xu_ly,
      ngay_cap_nhat = excluded.ngay_cap_nhat,
      tom_tat_log = COALESCE(excluded.tom_tat_log, su_co.tom_tat_log)
  `);

  upsert.run(id, status, priority, root_cause, action_taken, acknowledgedBy, acknowledgedAt, resolvedBy, resolvedAt, now, snapshotJson);

  if (noteText && noteText.trim()) {
    const noteId = `note_${Date.now()}`;
    const noteType = status === 'RESOLVED' ? 'RESOLUTION' : 'NOTE';
    db.prepare(`
      INSERT INTO ghi_chu_su_co (id, su_co_id, tac_gia, vai_tro, loai_ghi_chu, noi_dung, thoi_gian_tao)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(noteId, id, userName, user.role || 'admin', noteType, noteText.trim(), now);
  }

  ghiNhatKyHeThong(userName, 'UPDATE_INCIDENT_STATUS', 'Incident', { id, status, priority });
  return getIncidentState(id);
}

/**
 * Thêm ghi chú vào sự cố (Hỗ trợ cả Admin và Viewer)
 * @param {string} id 
 * @param {Object} user 
 * @param {string} noteText 
 * @param {string} [noteType] - 'NOTE' | 'INVESTIGATION' | 'RESOLUTION'
 */
export function addIncidentNote(id, user = {}, noteText = '', noteType = 'NOTE', snapshot = null) {
  if (!id) throw new Error('Thiếu mã sự cố');
  if (!noteText || !noteText.trim()) {
    throw new Error('Nội dung ghi chú không được để trống');
  }

  const existing = getIncidentStmt.get(id);
  const now = new Date().toISOString();
  const userName = user.displayName || user.username || 'Người vận hành hệ thống';
  const noteId = `note_${Date.now()}`;
  const snapshotJson = serializeSnapshot(snapshot);

  if (!existing) {
    db.prepare(`
      INSERT INTO su_co (id, trang_thai, ngay_cap_nhat, tom_tat_log)
      VALUES (?, ?, ?, ?)
    `).run(id, 'NEW', now, snapshotJson);
  } else {
    db.prepare('UPDATE su_co SET ngay_cap_nhat = ?, tom_tat_log = COALESCE(?, tom_tat_log) WHERE id = ?')
      .run(now, snapshotJson, id);
  }

  db.prepare(`
    INSERT INTO ghi_chu_su_co (id, su_co_id, tac_gia, vai_tro, loai_ghi_chu, noi_dung, thoi_gian_tao)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(noteId, id, userName, user.role || 'viewer', noteType, noteText.trim(), now);

  ghiNhatKyHeThong(userName, 'ADD_INCIDENT_NOTE', 'Incident', { id, noteId, noteType });

  return {
    id: noteId,
    author: userName,
    role: user.role || 'viewer',
    type: noteType,
    text: noteText.trim(),
    createdAt: now
  };
}

/**
 * Phân công người xử lý sự cố (Chỉ Admin)
 * @param {string} id
 * @param {string|null} assigneeUsername
 * @param {Object} [actor]
 */
// P5.2 Phân công người phụ trách sự cố (Assignee)
export function assignIncident(id, assigneeUsername, actor = {}, snapshot = null) {
  if (!id) throw new Error('Thiếu mã sự cố');
  const cleanAssignee = assigneeUsername ? String(assigneeUsername).trim() : '';
  let resolvedAssignee = null;

  if (cleanAssignee) {
    const targetUser = db.prepare('SELECT ten_dang_nhap FROM nguoi_dung WHERE LOWER(ten_dang_nhap) = LOWER(?)').get(cleanAssignee);
    if (!targetUser) {
      throw new Error(`Không tìm thấy tài khoản phụ trách: ${cleanAssignee}`);
    }
    resolvedAssignee = targetUser.ten_dang_nhap;
  }

  const now = new Date().toISOString();
  const actorName = actor.displayName || actor.username || 'Admin';
  const existing = getIncidentStmt.get(id);
  const snapshotJson = serializeSnapshot(snapshot);

  if (!existing) {
    db.prepare(`
      INSERT INTO su_co (id, trang_thai, nguoi_phu_trach, ngay_cap_nhat, tom_tat_log)
      VALUES (?, 'NEW', ?, ?, ?)
    `).run(id, resolvedAssignee, now, snapshotJson);
  } else {
    db.prepare('UPDATE su_co SET nguoi_phu_trach = ?, ngay_cap_nhat = ?, tom_tat_log = COALESCE(?, tom_tat_log) WHERE id = ?')
      .run(resolvedAssignee, now, snapshotJson, id);
  }

  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const noteMsg = resolvedAssignee
    ? `Đã phân công sự cố cho @${resolvedAssignee}`
    : 'Đã gỡ phân công người phụ trách';
  db.prepare(`
    INSERT INTO ghi_chu_su_co (id, su_co_id, tac_gia, vai_tro, loai_ghi_chu, noi_dung, thoi_gian_tao)
    VALUES (?, ?, ?, ?, 'NOTE', ?, ?)
  `).run(noteId, id, actorName, actor.role || 'admin', noteMsg, now);

  ghiNhatKyHeThong(actorName, 'ASSIGN_INCIDENT', 'Incident', { id, assignee: resolvedAssignee });
  return getIncidentState(id);
}

/**
 * Lấy danh sách các sự cố đã có tương tác (ACKNOWLEDGED, RESOLVED hoặc đã phân công)
 * để đảm bảo không bị mất sau khi reload trang.
 */
export function getTrackedIncidentRecords() {
  const rows = db.prepare(`
    SELECT * FROM su_co
    WHERE trang_thai IN ('ACKNOWLEDGED', 'RESOLVED')
       OR (nguoi_phu_trach IS NOT NULL AND TRIM(nguoi_phu_trach) != '')
       OR (trang_thai = 'NEW' AND COALESCE(escalated, 0) = 1)
    ORDER BY ngay_cap_nhat DESC
    LIMIT 200
  `).all();

  return rows.map(row => ({
    id: row.id,
    snapshot: parseSnapshot(row.tom_tat_log),
    updatedAt: row.ngay_cap_nhat
  }));
}

/**
 * Đếm tổng sự cố theo trạng thái (số thật trong SQLite) cho huy hiệu bộ lọc Web/Mobile và ngữ cảnh AI.
 * environment: lọc theo môi trường trong snapshot (bỏ trống hoặc 'ALL' = mọi môi trường).
 * username: tính thêm số sự cố đang giao cho người này.
 */
export function getIncidentStatusCounts({ environment, username } = {}) {
  const envFilter = environment && String(environment).trim().toUpperCase() !== 'ALL'
    ? normalizeEnvironment(environment, null)
    : null;
  const where = [];
  const params = [];
  if (envFilter) {
    where.push(`COALESCE(CASE WHEN json_valid(tom_tat_log) THEN json_extract(tom_tat_log, '$.environment') END, 'production') = ?`);
    params.push(envFilter);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const currentU = String(username || '').trim();

  const row = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN trang_thai = 'NEW' THEN 1 ELSE 0 END) AS new_count,
      SUM(CASE WHEN trang_thai = 'ACKNOWLEDGED' THEN 1 ELSE 0 END) AS ack_count,
      SUM(CASE WHEN trang_thai = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved_count,
      SUM(CASE WHEN nguoi_phu_trach IS NOT NULL AND TRIM(nguoi_phu_trach) != '' THEN 1 ELSE 0 END) AS assigned_count,
      SUM(CASE WHEN ? != '' AND LOWER(nguoi_phu_trach) = LOWER(?) AND trang_thai != 'RESOLVED' THEN 1 ELSE 0 END) AS mine_count
    FROM su_co
    ${whereSql}
  `).get(currentU, currentU, ...params);

  return {
    ALL: row?.total || 0,
    NEW: row?.new_count || 0,
    ACKNOWLEDGED: row?.ack_count || 0,
    RESOLVED: row?.resolved_count || 0,
    assigned: row?.assigned_count || 0,
    assigned_to_me: row?.mine_count || 0
  };
}

/**
 * Danh sách sự cố theo bộ lọc, cùng điều kiện với getIncidentStatusCounts để danh sách luôn khớp số đếm.
 * status: NEW | ACKNOWLEDGED | RESOLVED (ALL/bỏ trống = mọi trạng thái)
 * assigned: 'any' = có người phụ trách; 'me' = giao cho username và chưa RESOLVED
 */
export function listIncidentRecords({ status, assigned, username, environment, limit = 50, offset = 0 } = {}) {
  const where = [];
  const params = [];
  const envFilter = environment && String(environment).trim().toUpperCase() !== 'ALL'
    ? normalizeEnvironment(environment, null)
    : null;
  if (envFilter) {
    where.push(`COALESCE(CASE WHEN json_valid(tom_tat_log) THEN json_extract(tom_tat_log, '$.environment') END, 'production') = ?`);
    params.push(envFilter);
  }
  const statusKey = String(status || '').trim().toUpperCase();
  if (['NEW', 'ACKNOWLEDGED', 'RESOLVED'].includes(statusKey)) {
    where.push('trang_thai = ?');
    params.push(statusKey);
  }
  const assignedKey = String(assigned || '').trim().toLowerCase();
  if (assignedKey === 'any') {
    where.push(`nguoi_phu_trach IS NOT NULL AND TRIM(nguoi_phu_trach) != ''`);
  } else if (assignedKey === 'me') {
    where.push(`LOWER(nguoi_phu_trach) = LOWER(?) AND trang_thai != 'RESOLVED'`);
    params.push(String(username || '').trim() || '\u0000');
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const safeOffset = Math.max(0, parseInt(offset, 10) || 0);

  const total = db.prepare(`SELECT COUNT(*) AS c FROM su_co ${whereSql}`).get(...params)?.c || 0;
  const rows = db.prepare(`
    SELECT id, tom_tat_log, ngay_cap_nhat FROM su_co
    ${whereSql}
    ORDER BY ngay_cap_nhat DESC, id DESC
    LIMIT ? OFFSET ?
  `).all(...params, safeLimit, safeOffset);

  let assigneeCounts = null;
  if (assignedKey === 'any') {
    assigneeCounts = {};
    for (const r of db.prepare(`SELECT nguoi_phu_trach AS u, COUNT(*) AS c FROM su_co ${whereSql} GROUP BY nguoi_phu_trach`).all(...params)) {
      assigneeCounts[r.u] = r.c;
    }
  }

  return {
    records: rows.map(row => ({ id: row.id, snapshot: parseSnapshot(row.tom_tat_log), updatedAt: row.ngay_cap_nhat })),
    total,
    has_more: safeOffset + rows.length < total,
    assignee_counts: assigneeCounts
  };
}

/**
 * Điền bù snapshot log cho các bản ghi su_co cũ chưa có tom_tat_log
 */
export function backfillIncidentSnapshot(id, item) {
  if (!id || !item) return;
  const json = serializeSnapshot(item);
  if (!json) return;
  try {
    db.prepare('UPDATE su_co SET tom_tat_log = ? WHERE id = ? AND (tom_tat_log IS NULL OR TRIM(tom_tat_log) = \'\')')
      .run(json, id);
  } catch {
    // Bỏ qua lỗi không nghiêm trọng
  }
}

/**
 * Gom nhiều bản ghi log bất thường cùng (environment, service, drain_template) trong cửa sổ thời gian
 * vào cùng 1 sự cố duy nhất trong bảng su_co.
 */
// P5.3 Gom cụm nhiều log trùng mẫu thành 1 sự cố (cửa sổ 30 phút, xN)
export function correlateAnomalyToIncident(logEntry = {}, { windowMinutes = 30 } = {}) {
  const logId = String(logEntry?.id || logEntry?.hash_id || logEntry?._id || '').trim();
  if (!logId) return null;

  const groupKey = buildIncidentGroupKey(logEntry);
  const nowIso = new Date().toISOString();
  const seenIso = logEntry.timestamp ? new Date(logEntry.timestamp).toISOString() : nowIso;
  const seenMs = Number.isNaN(Date.parse(seenIso)) ? Date.now() : Date.parse(seenIso);
  const windowMs = Math.max(1, parseInt(windowMinutes, 10) || 30) * 60 * 1000;

  // Log đến trễ (phát lại từ dự phòng, lô chậm) chỉ gom vào sự cố có khoảng [first_seen - cửa sổ, last_seen + cửa sổ] chứa nó
  const openInGroup = db.prepare(`
    SELECT * FROM su_co
    WHERE group_key = ? AND trang_thai IN ('NEW', 'ACKNOWLEDGED')
    ORDER BY COALESCE(last_seen, ngay_cap_nhat) DESC
  `).all(groupKey);
  const existingByGroup = openInGroup.find(row => {
    const lastMs = Date.parse(row.last_seen || row.ngay_cap_nhat || '') || 0;
    const firstMs = Date.parse(row.first_seen || '') || lastMs;
    return seenMs <= lastMs + windowMs && seenMs >= firstMs - windowMs;
  });

  if (existingByGroup) {
    const related = parseRelatedIds(existingByGroup.related_log_ids);
    if (existingByGroup.id === logId || related.includes(logId)) {
      return { incidentId: existingByGroup.id, grouped: true, state: getIncidentState(existingByGroup.id) };
    }
    const updatedRelated = [...related, logId].slice(-50);
    const lastMs = Date.parse(existingByGroup.last_seen || '');
    const firstMs = Date.parse(existingByGroup.first_seen || '');
    // last_seen chỉ tiến lên, first_seen chỉ lùi về: log trễ không làm khoảng thời gian sự cố bị đảo ngược
    const nextLast = Number.isFinite(lastMs) && lastMs > seenMs ? existingByGroup.last_seen : seenIso;
    const nextFirst = Number.isFinite(firstMs) && firstMs <= seenMs ? existingByGroup.first_seen : seenIso;
    db.prepare(`
      UPDATE su_co
      SET occurrence_count = COALESCE(occurrence_count, 1) + 1,
          related_log_ids = ?,
          first_seen = ?,
          last_seen = ?,
          ngay_cap_nhat = ?
      WHERE id = ?
    `).run(JSON.stringify(updatedRelated), nextFirst, nextLast, nowIso, existingByGroup.id);
    return { incidentId: existingByGroup.id, grouped: true, state: getIncidentState(existingByGroup.id) };
  }

  const existingById = getIncidentStmt.get(logId);
  const snapshotJson = serializeSnapshot(logEntry);
  if (existingById) {
    if (!existingById.group_key) {
      db.prepare(`
        UPDATE su_co
        SET group_key = ?,
            occurrence_count = COALESCE(occurrence_count, 1),
            related_log_ids = COALESCE(related_log_ids, ?),
            first_seen = COALESCE(first_seen, ?),
            last_seen = COALESCE(last_seen, ?),
            tom_tat_log = COALESCE(tom_tat_log, ?)
        WHERE id = ?
      `).run(groupKey, JSON.stringify([logId]), seenIso, seenIso, snapshotJson, logId);
    }
    return { incidentId: logId, grouped: false, state: getIncidentState(logId) };
  }

  const level = String(logEntry.level || '').toUpperCase();
  const priority = level === 'FATAL' ? 'P1' : 'P2';
  db.prepare(`
    INSERT INTO su_co (
      id, trang_thai, muc_do_uu_tien, ngay_cap_nhat, tom_tat_log,
      group_key, occurrence_count, related_log_ids, first_seen, last_seen, escalated, thoi_gian_tao
    ) VALUES (?, 'NEW', ?, ?, ?, ?, 1, ?, ?, ?, 0, ?)
  `).run(logId, priority, nowIso, snapshotJson, groupKey, JSON.stringify([logId]), seenIso, seenIso, nowIso);

  return { incidentId: logId, grouped: false, state: getIncidentState(logId) };
}

/**
 * Kiểm tra và tự động leo thang SLA lên P1 cho các sự cố NEW chưa được tiếp nhận quá hạn.
 */
// P5.4 Tự động leo thang SLA lên P1 nếu NEW quá 15 phút
export async function checkAndEscalateOverdueIncidents({ escalateMinutes = 15, nowMs = Date.now(), onEscalate = null } = {}) {
  const thresholdMin = Math.max(1, parseInt(escalateMinutes, 10) || 15);
  const cutoffMs = thresholdMin * 60 * 1000;

  const openNewRows = db.prepare(`
    SELECT * FROM su_co
    WHERE trang_thai = 'NEW' AND COALESCE(escalated, 0) = 0
  `).all();

  const escalatedList = [];
  for (const row of openNewRows) {
    // Ưu tiên giờ máy chủ lúc tạo (log replay cũ không bị leo thang ngay; log "ở tương lai" vẫn bị leo thang)
    const createdMs = Date.parse(row.thoi_gian_tao || row.first_seen || row.ngay_cap_nhat || '') || 0;
    if (!createdMs || nowMs - createdMs < cutoffMs) continue;

    const nowIso = new Date(nowMs).toISOString();
    const ageMinutes = Math.round((nowMs - createdMs) / 60000);
    db.prepare(`
      UPDATE su_co
      SET muc_do_uu_tien = 'P1',
          escalated = 1,
          escalated_at = ?,
          ngay_cap_nhat = ?
      WHERE id = ?
    `).run(nowIso, nowIso, row.id);

    const noteId = `note_sla_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const noteText = `[SLA Escalation] Tự động nâng mức ưu tiên lên P1 do chưa có người tiếp nhận sau ${ageMinutes} phút (ngưỡng ${thresholdMin} phút).`;
    db.prepare(`
      INSERT INTO ghi_chu_su_co (id, su_co_id, tac_gia, vai_tro, loai_ghi_chu, noi_dung, thoi_gian_tao)
      VALUES (?, ?, 'SLA-Watcher', 'system', 'ESCALATION', ?, ?)
    `).run(noteId, row.id, noteText, nowIso);

    ghiNhatKyHeThong('SLA-Watcher', 'SLA_ESCALATION', 'Incident', {
      id: row.id,
      ageMinutes,
      thresholdMin
    });

    const snap = parseSnapshot(row.tom_tat_log);
    const enrichedRecord = {
      id: row.id,
      snapshot: snap,
      assignedTo: row.nguoi_phu_trach || null,
      ageMinutes,
      thresholdMin,
      incident: getIncidentState(row.id)
    };
    escalatedList.push(enrichedRecord);

    if (typeof onEscalate === 'function') {
      try {
        await onEscalate(enrichedRecord);
      } catch (err) {
        console.warn('[SLA Escalation Hook Warning]:', err.message);
      }
    }
  }

  return escalatedList;
}

/**
 * Gắn thêm thông tin vòng đời vào danh sách Anomaly từ OpenSearch
 * Đồng thời hợp nhất các log thuộc cùng 1 sự cố gom cụm (tránh hiển thị trùng lặp).
 * @param {Array<Object>} anomalies 
 */
export function enrichAnomaliesWithIncidentState(anomalies) {
  if (!Array.isArray(anomalies)) return [];

  // Lập bảng ánh xạ từ related_log_ids -> bản ghi sự cố cha
  const childToParentId = new Map();
  const trackedRows = db.prepare('SELECT id, related_log_ids FROM su_co WHERE related_log_ids IS NOT NULL').all();
  for (const row of trackedRows) {
    for (const relId of parseRelatedIds(row.related_log_ids)) {
      if (relId) childToParentId.set(String(relId), String(row.id));
    }
  }

  // related_log_ids chỉ giữ 50 ID cuối: log lặp cũ hơn tìm cha theo group_key + khoảng thời gian của sự cố,
  // nếu không sẽ hiện thành "sự cố ma" riêng (không có dòng su_co, không leo thang, không vào số đếm)
  const ownRowIds = new Set(db.prepare('SELECT id FROM su_co').all().map(r => String(r.id)));
  const rowsByGroup = new Map();
  for (const row of db.prepare('SELECT id, group_key, first_seen, last_seen FROM su_co WHERE group_key IS NOT NULL').all()) {
    if (!rowsByGroup.has(row.group_key)) rowsByGroup.set(row.group_key, []);
    rowsByGroup.get(row.group_key).push(row);
  }
  const findParentByGroup = (item) => {
    const rows = rowsByGroup.get(buildIncidentGroupKey(item));
    if (!rows) return null;
    const ts = Date.parse(item.timestamp || '');
    if (!Number.isFinite(ts)) return null;
    const hit = rows.find(r => {
      const from = Date.parse(r.first_seen || '');
      const to = Date.parse(r.last_seen || '');
      return Number.isFinite(from) && Number.isFinite(to) && ts >= from && ts <= to;
    });
    return hit ? String(hit.id) : null;
  };

  const seenIncidentIds = new Set();
  const result = [];
  for (const item of anomalies) {
    const rawKey = String(item.id || item.hash_id || item._id || '');
    const parentId = childToParentId.get(rawKey) ||
      (rawKey && !ownRowIds.has(rawKey) ? findParentByGroup(item) : null) ||
      rawKey;
    if (parentId && seenIncidentIds.has(parentId)) {
      continue;
    }
    if (parentId) seenIncidentIds.add(parentId);

    const incidentState = getIncidentState(parentId);
    const env = normalizeEnvironment(item.environment ?? item.env, 'production') || 'production';

    result.push({
      ...item,
      id: parentId || item.id,
      environment: env,
      incident_status: incidentState.status,
      incident_priority: incidentState.priority || 'P2',
      assigned_to: incidentState.assignedTo || null,
      root_cause: incidentState.root_cause || null,
      action_taken: incidentState.action_taken || null,
      acknowledged_by: incidentState.acknowledgedBy,
      acknowledged_at: incidentState.acknowledgedAt,
      resolved_by: incidentState.resolvedBy,
      resolved_at: incidentState.resolvedAt,
      updated_at: incidentState.updatedAt || null,
      group_key: incidentState.group_key || null,
      occurrence_count: incidentState.occurrence_count || 1,
      related_log_ids: incidentState.related_log_ids?.length ? incidentState.related_log_ids : (rawKey ? [rawKey] : []),
      first_seen: incidentState.first_seen || item.timestamp || null,
      last_seen: incidentState.last_seen || item.timestamp || null,
      escalated: Boolean(incidentState.escalated),
      escalated_at: incidentState.escalated_at || null,
      incident_notes: incidentState.notes || []
    });
  }
  return result;
}
