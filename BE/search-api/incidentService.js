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
export function updateIncidentStatus(id, status, user = {}, noteText = '', meta = {}) {
  if (!id) throw new Error('Thiếu mã sự cố');
  const validStatuses = ['NEW', 'ACKNOWLEDGED', 'RESOLVED'];
  if (!validStatuses.includes(status)) {
    throw new Error(`Trạng thái không hợp lệ: ${status}`);
  }

  const existing = getIncidentStmt.get(id);
  const role = String(user.role || '').toLowerCase();
  if (role !== 'admin') {
    const assignedTo = String(existing?.nguoi_phu_trach || '').trim().toLowerCase();
    const actorUsername = String(user.username || '').trim().toLowerCase();
    const canViewerAck = status === 'ACKNOWLEDGED' && assignedTo && actorUsername && assignedTo === actorUsername;
    if (!canViewerAck) {
      throw new Error('Chỉ Quản trị viên hoặc người được phân công (khi tiếp nhận) mới có quyền cập nhật trạng thái');
    }
  }
  if (existing && existing.trang_thai === 'RESOLVED' && status === 'NEW') {
    throw new Error('Không thể chuyển ngược sự cố ĐÃ XỬ LÝ về trạng thái MỚI');
  }

  const now = new Date().toISOString();
  const userName = user.displayName || user.username || 'Quản trị viên hệ thống';

  const priority = meta.priority || (existing ? existing.muc_do_uu_tien : 'P2');
  const root_cause = meta.root_cause !== undefined ? meta.root_cause : (existing ? existing.nguyen_nhan_goc : null);
  const action_taken = meta.action_taken !== undefined ? meta.action_taken : (existing ? existing.bien_phap_xu_ly : null);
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
export function correlateAnomalyToIncident(logEntry = {}, { windowMinutes = 30 } = {}) {
  const logId = String(logEntry?.id || logEntry?.hash_id || logEntry?._id || '').trim();
  if (!logId) return null;

  const groupKey = buildIncidentGroupKey(logEntry);
  const nowIso = new Date().toISOString();
  const seenIso = logEntry.timestamp ? new Date(logEntry.timestamp).toISOString() : nowIso;
  const seenMs = Number.isNaN(Date.parse(seenIso)) ? Date.now() : Date.parse(seenIso);
  const windowMs = Math.max(1, parseInt(windowMinutes, 10) || 30) * 60 * 1000;

  const existingByGroup = db.prepare(`
    SELECT * FROM su_co
    WHERE group_key = ? AND trang_thai IN ('NEW', 'ACKNOWLEDGED')
    ORDER BY COALESCE(last_seen, ngay_cap_nhat) DESC
    LIMIT 1
  `).get(groupKey);

  if (existingByGroup) {
    const refMs = Date.parse(existingByGroup.last_seen || existingByGroup.ngay_cap_nhat || '') || 0;
    if (seenMs - refMs <= windowMs) {
      const related = parseRelatedIds(existingByGroup.related_log_ids);
      if (existingByGroup.id === logId || related.includes(logId)) {
        return { incidentId: existingByGroup.id, grouped: true, state: getIncidentState(existingByGroup.id) };
      }
      const updatedRelated = [...related, logId].slice(-50);
      db.prepare(`
        UPDATE su_co
        SET occurrence_count = COALESCE(occurrence_count, 1) + 1,
            related_log_ids = ?,
            last_seen = ?,
            ngay_cap_nhat = ?
        WHERE id = ?
      `).run(JSON.stringify(updatedRelated), seenIso, nowIso, existingByGroup.id);
      return { incidentId: existingByGroup.id, grouped: true, state: getIncidentState(existingByGroup.id) };
    }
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
      group_key, occurrence_count, related_log_ids, first_seen, last_seen, escalated
    ) VALUES (?, 'NEW', ?, ?, ?, ?, 1, ?, ?, ?, 0)
  `).run(logId, priority, nowIso, snapshotJson, groupKey, JSON.stringify([logId]), seenIso, seenIso);

  return { incidentId: logId, grouped: false, state: getIncidentState(logId) };
}

/**
 * Kiểm tra và tự động leo thang SLA lên P1 cho các sự cố NEW chưa được tiếp nhận quá hạn.
 */
export async function checkAndEscalateOverdueIncidents({ escalateMinutes = 15, nowMs = Date.now(), onEscalate = null } = {}) {
  const thresholdMin = Math.max(1, parseInt(escalateMinutes, 10) || 15);
  const cutoffMs = thresholdMin * 60 * 1000;

  const openNewRows = db.prepare(`
    SELECT * FROM su_co
    WHERE trang_thai = 'NEW' AND COALESCE(escalated, 0) = 0
  `).all();

  const escalatedList = [];
  for (const row of openNewRows) {
    const createdMs = Date.parse(row.first_seen || row.ngay_cap_nhat || '') || 0;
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

  const seenIncidentIds = new Set();
  const result = [];
  for (const item of anomalies) {
    const rawKey = String(item.id || item.hash_id || item._id || '');
    const parentId = childToParentId.get(rawKey) || rawKey;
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
