import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useKeyboardHeight from '../../hooks/useKeyboardHeight';
import {
  ArrowLeft,
  Clock,
  Server,
  AlertCircle,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Send,
  Eye,
  Check,
  Wrench,
  X,
  MessageSquare,
  UserCheck,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import { onRealtime } from '../../services/realtime';
import SreMessengerModal from '../../components/SreMessengerModal';
import UserAvatar from '../../components/UserAvatar';

const ROOT_CAUSES = [
  'Lỗi mã nguồn / Ứng dụng',
  'Lỗi cơ sở dữ liệu',
  'Lỗi kết nối mạng / Hết thời gian chờ',
  'Quá tải tài nguyên hệ thống (CPU / Bộ nhớ)',
  'Sai lệch cấu hình hệ thống',
  'Cảnh báo giả',
];

const ACTIONS_TAKEN = [
  'Đã khởi động lại dịch vụ',
  'Đã khôi phục phiên bản trước đó',
  'Đã mở rộng tài nguyên (CPU / Bộ nhớ)',
  'Đã cập nhật bản vá lỗi khẩn cấp',
  'Đã thêm ngoại lệ bỏ qua cảnh báo',
];

const PRIORITIES = [
  { id: 'P1', label: 'P1 - Khẩn cấp', color: '#ef4444' },
  { id: 'P2', label: 'P2 - Nghiêm trọng', color: '#f59e0b' },
  { id: 'P3', label: 'P3 - Trung bình', color: '#3b82f6' },
];

export default function IncidentDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { currentUser, isAdmin } = useAuth();
  const { showToast } = useToast();

  const initialAnomaly = route.params?.anomaly || {};
  const [anomaly, setAnomaly] = useState(initialAnomaly);
  const [notes, setNotes] = useState(initialAnomaly.incident_notes || []);

  // Add Note state
  const [newNoteText, setNewNoteText] = useState('');
  const scrollRef = useRef(null);
  const noteFocusedRef = useRef(false);
  const keyboardHeight = useKeyboardHeight();

  // Bàn phím vừa mở khi đang gõ ghi chú: cuộn xuống cuối để ô nhập nằm ngay trên bàn phím
  useEffect(() => {
    if (keyboardHeight > 0 && noteFocusedRef.current) {
      const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [keyboardHeight]);

  // Người khác đổi trạng thái/phân công trên Web hay máy khác: cập nhật ngay, tránh bấm "Tiếp nhận" trên dữ liệu cũ
  const liveIncidentId = initialAnomaly.id || initialAnomaly.hash_id || initialAnomaly._id;
  useEffect(() => {
    if (!liveIncidentId) return undefined;
    return onRealtime('incident_updated', (payload) => {
      if (payload?.incidentId !== liveIncidentId || !payload?.incident) return;
      const inc = payload.incident;
      setAnomaly((prev) => ({
        ...prev,
        incident_status: inc.status || prev.incident_status,
        incident_priority: inc.priority || prev.incident_priority,
        assigned_to: inc.assignedTo !== undefined ? inc.assignedTo : prev.assigned_to,
        root_cause: inc.root_cause !== undefined ? inc.root_cause : prev.root_cause,
        action_taken: inc.action_taken !== undefined ? inc.action_taken : prev.action_taken,
        acknowledged_by: inc.acknowledgedBy !== undefined ? inc.acknowledgedBy : prev.acknowledged_by,
        acknowledged_at: inc.acknowledgedAt !== undefined ? inc.acknowledgedAt : prev.acknowledged_at,
        resolved_by: inc.resolvedBy !== undefined ? inc.resolvedBy : prev.resolved_by,
        resolved_at: inc.resolvedAt !== undefined ? inc.resolvedAt : prev.resolved_at,
        escalated: inc.escalated !== undefined ? inc.escalated : prev.escalated,
      }));
      if (Array.isArray(inc.notes)) setNotes(inc.notes);
    });
  }, [liveIncidentId]);
  const [submittingNote, setSubmittingNote] = useState(false);

  // Admin Resolve Modal state
  const [resolveModalOpen, setResolveModalOpen] = useState(
    Boolean(route.params?.openResolve) && isAdmin && (initialAnomaly.incident_status || 'NEW') !== 'RESOLVED'
  );
  const [selectedRootCause, setSelectedRootCause] = useState(ROOT_CAUSES[0]);
  const [selectedActionTaken, setSelectedActionTaken] = useState(ACTIONS_TAKEN[0]);
  const [resolutionNote, setResolutionNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [messengerOpen, setMessengerOpen] = useState(false);

  // Assign Incident Modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignUsers, setAssignUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  if (!anomaly || !anomaly.timestamp) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <Text style={{ color: colors.text, padding: 20 }}>Không tìm thấy thông tin sự cố.</Text>
      </View>
    );
  }

  const incidentId = anomaly.id || anomaly.hash_id || anomaly._id;
  const status = anomaly.incident_status || 'NEW';
  const priority = anomaly.incident_priority || 'P2';
  const scorePercent = anomaly.anomaly_score ? `${(anomaly.anomaly_score * 100).toFixed(0)}%` : '0%';
  const priorityObj = PRIORITIES.find((p) => p.id === priority) || PRIORITIES[1];
  // Snapshot gửi kèm để thông báo cho admin hiện đúng dịch vụ & nội dung log
  const buildSnapshot = () => ({
    id: incidentId,
    timestamp: anomaly.timestamp || null,
    service: anomaly.service || anomaly.service_name || 'unknown-service',
    level: anomaly.level || 'ERROR',
    message: anomaly.message || anomaly.content || '',
    anomaly_score: anomaly.anomaly_score ?? 0.5,
  });

  const openAssignModal = async () => {
    setAssignModalOpen(true);
    setLoadingUsers(true);
    try {
      const data = await apiClient('/chat/users');
      setAssignUsers(data.users || []);
    } catch (err) {
      showToast(err.message || 'Không tải được danh sách thành viên', 'error');
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleAssignUser = async (assigneeUsername) => {
    if (updatingStatus) return;
    if (assigneeUsername && anomaly.assigned_to && String(assigneeUsername).toLowerCase() === String(anomaly.assigned_to).toLowerCase()) {
      setAssignModalOpen(false);
      return;
    }
    if (!assigneeUsername && !anomaly.assigned_to) {
      setAssignModalOpen(false);
      return;
    }
    setUpdatingStatus(true);
    try {
      const res = await apiClient(`/anomalies/${incidentId}/assignee`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignee: assigneeUsername || null,
          snapshot: {
            id: incidentId,
            timestamp: anomaly.timestamp || null,
            service: anomaly.service || anomaly.service_name || 'unknown-service',
            level: anomaly.level || 'ERROR',
            message: anomaly.message || anomaly.content || '',
            anomaly_score: anomaly.anomaly_score ?? 0.5,
          },
        }),
      });
      const updated = res.incident || {};
      setAnomaly((prev) => ({
        ...prev,
        assigned_to: updated.assignedTo || null,
      }));
      if (Array.isArray(updated.notes)) {
        setNotes(updated.notes);
      }
      setAssignModalOpen(false);
      showToast(
        updated.assignedTo ? `Đã giao sự cố cho @${updated.assignedTo}` : 'Đã gỡ phân công sự cố',
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Không thể giao xử lý sự cố', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Submit Note (Admin or Viewer)
  const handleAddNote = async () => {
    if (!newNoteText.trim() || submittingNote) return;
    setSubmittingNote(true);
    try {
      const res = await apiClient(`/anomalies/${incidentId}/notes`, {
        method: 'POST',
        body: JSON.stringify({
          note: newNoteText.trim(),
          type: isAdmin ? 'ADMIN_NOTE' : 'INVESTIGATION',
          snapshot: {
            id: incidentId,
            timestamp: anomaly.timestamp || null,
            service: anomaly.service || anomaly.service_name || 'unknown-service',
            level: anomaly.level || 'ERROR',
            message: anomaly.message || anomaly.content || '',
            anomaly_score: anomaly.anomaly_score ?? 0.5,
          },
        }),
      });

      const savedNote = res.note || {
        author: currentUser?.displayName || currentUser?.username || 'Người dùng',
        role: currentUser?.role || 'viewer',
        text: newNoteText.trim(),
        createdAt: new Date().toISOString(),
      };

      // Socket incident_updated có thể về trước HTTP và đã chứa ghi chú này: bỏ trùng theo id
      setNotes((prev) => (savedNote.id && prev.some((n) => n.id === savedNote.id) ? prev : [...prev, savedNote]));
      setNewNoteText('');
      showToast('Đã thêm ghi chú điều tra sự cố', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi gửi ghi chú', 'error');
    } finally {
      setSubmittingNote(false);
    }
  };

  // Admin Acknowledge Incident
  const handleAcknowledge = async () => {
    setUpdatingStatus(true);
    try {
      const res = await apiClient(`/anomalies/${incidentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'ACKNOWLEDGED',
          note: 'Tiếp nhận xử lý sự cố trên Mobile',
          snapshot: buildSnapshot(),
        }),
      });

      setAnomaly((prev) => ({
        ...prev,
        incident_status: 'ACKNOWLEDGED',
        acknowledged_by: currentUser?.displayName || currentUser?.username,
      }));
      showToast('Đã tiếp nhận xử lý sự cố', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi tiếp nhận', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Admin Confirm Resolve Incident
  const handleConfirmResolve = async () => {
    setUpdatingStatus(true);
    try {
      const res = await apiClient(`/anomalies/${incidentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'RESOLVED',
          root_cause: selectedRootCause,
          action_taken: selectedActionTaken,
          priority,
          note: resolutionNote.trim() || `Xử lý xong: ${selectedActionTaken}`,
          snapshot: buildSnapshot(),
        }),
      });

      setAnomaly((prev) => ({
        ...prev,
        incident_status: 'RESOLVED',
        root_cause: selectedRootCause,
        action_taken: selectedActionTaken,
        resolved_by: currentUser?.displayName || currentUser?.username,
        resolved_at: new Date().toISOString(),
      }));

      setResolveModalOpen(false);
      showToast('Đã nghiệm thu và giải quyết sự cố', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi giải quyết', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Header Bar */}
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <ArrowLeft size={18} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Biên Bản Chi Tiết Sự Cố</Text>
        <View style={{ width: 32 }} />
      </View>

      {/* Chừa chỗ bằng chiều cao bàn phím để ô ghi chú cuối trang không bị che (cả Admin lẫn kỹ sư trực) */}
      <View style={{ flex: 1, paddingBottom: keyboardHeight }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Status Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Trạng thái hiện tại:</Text>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    status === 'RESOLVED'
                      ? 'rgba(16,185,129,0.15)'
                      : status === 'ACKNOWLEDGED'
                      ? 'rgba(245,158,11,0.15)'
                      : 'rgba(239,68,68,0.15)',
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      status === 'RESOLVED'
                        ? '#10b981'
                        : status === 'ACKNOWLEDGED'
                        ? '#f59e0b'
                        : '#ef4444',
                  },
                ]}
              >
                {status === 'RESOLVED' ? 'ĐÃ XỬ LÝ' : status === 'ACKNOWLEDGED' ? 'ĐÃ TIẾP NHẬN' : 'MỚI'}
              </Text>
            </View>
          </View>

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Độ ưu tiên:</Text>
            <View style={[styles.statusBadge, { backgroundColor: `${priorityObj.color}18` }]}>
              <Text style={[styles.statusText, { color: priorityObj.color }]}>{priorityObj.label}</Text>
            </View>
          </View>

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Điểm bất thường:</Text>
            <Text style={[styles.value, { color: colors.danger, fontWeight: '800' }]}>{scorePercent}</Text>
          </View>

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Dịch vụ:</Text>
            <Text style={[styles.value, { color: colors.secondary, fontWeight: '700' }]}>
              {anomaly.service || anomaly.service_name || 'Hệ thống'}
            </Text>
          </View>

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Môi trường:</Text>
            <Text style={[styles.value, { color: colors.primary, fontWeight: '700' }]}>
              {String(anomaly.environment || 'production').toUpperCase()}
            </Text>
          </View>

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Gom cụm sự cố:</Text>
            <Text style={[styles.value, { color: colors.text, fontWeight: '700' }]}>
              {`${anomaly.occurrence_count || 1} bản ghi log${anomaly.escalated ? ' · ĐÃ LEO THANG SLA' : ''}`}
            </Text>
          </View>

          {anomaly.escalated_at && (
            <View style={styles.cardRow}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Thời điểm leo thang:</Text>
              <Text style={[styles.value, { color: '#dc2626', fontWeight: '600' }]}>
                {new Date(anomaly.escalated_at).toLocaleString('vi-VN')}
              </Text>
            </View>
          )}

          {Array.isArray(anomaly.related_log_ids) && anomaly.related_log_ids.length > 1 && (
            <View style={{ marginTop: 6, marginBottom: 4 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Log liên kết ({anomaly.related_log_ids.length}):
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
                {anomaly.related_log_ids.slice(0, 5).join(', ')}
                {anomaly.related_log_ids.length > 5 ? ` (+${anomaly.related_log_ids.length - 5})` : ''}
              </Text>
            </View>
          )}

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Người phụ trách:</Text>
            <Text style={[styles.value, { color: anomaly.assigned_to ? (colors.link || colors.primary) : colors.textMuted, fontWeight: '700' }]}>
              {anomaly.assigned_to ? `@${anomaly.assigned_to}` : 'Chưa phân công'}
            </Text>
          </View>

          <View style={styles.cardRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Thời gian ghi nhận:</Text>
            <Text style={[styles.value, { color: colors.text }]}>
              {anomaly.timestamp ? new Date(anomaly.timestamp).toLocaleString('vi-VN') : '—'}
            </Text>
          </View>
        </View>

        {/* BIÊN BẢN NGHIỆM THU (Hiển thị cho cả Admin và Viewer) */}
        {(anomaly.root_cause || anomaly.action_taken || status === 'RESOLVED') && (
          <View style={[styles.card, { backgroundColor: 'rgba(16,185,129,0.06)', borderColor: 'rgba(16,185,129,0.3)', marginTop: 10 }]}>
            <View style={styles.resolutionHeaderRow}>
              <ShieldCheck size={16} color="#10b981" />
              <Text style={styles.resolutionTitle}>Biên Bản Khắc Phục Sự Cố</Text>
            </View>

            <View style={styles.reportRow}>
              <Text style={[styles.reportLabel, { color: colors.textSecondary }]}>Nguyên nhân gốc:</Text>
              <Text style={[styles.reportVal, { color: colors.text }]}>{anomaly.root_cause || 'Đang cập nhật'}</Text>
            </View>
            <View style={styles.reportRow}>
              <Text style={[styles.reportLabel, { color: colors.textSecondary }]}>Biện pháp khắc phục:</Text>
              <Text style={[styles.reportVal, { color: colors.text }]}>{anomaly.action_taken || 'Đang cập nhật'}</Text>
            </View>
            <View style={styles.reportRow}>
              <Text style={[styles.reportLabel, { color: colors.textSecondary }]}>Người xử lý:</Text>
              <Text style={[styles.reportVal, { color: colors.primary, fontWeight: '700' }]}>
                {anomaly.resolved_by || anomaly.acknowledged_by || 'Quản trị viên'}
              </Text>
            </View>
            <View style={styles.reportRow}>
              <Text style={[styles.reportLabel, { color: colors.textSecondary }]}>Thời gian xử lý:</Text>
              <Text style={[styles.reportVal, { color: colors.text }]}>
                {anomaly.resolved_at ? new Date(anomaly.resolved_at).toLocaleString('vi-VN') : '—'}
              </Text>
            </View>
          </View>
        )}

        {/* ACTION BUTTONS (Admin thao tác toàn bộ; Người xem được phân công được Tiếp nhận) */}
        {(() => {
          const isAssignedViewer = Boolean(
            currentUser?.username &&
            anomaly.assigned_to &&
            String(currentUser.username).toLowerCase() === String(anomaly.assigned_to).toLowerCase()
          );
          if (status === 'RESOLVED' || (!isAdmin && !isAssignedViewer)) return null;
          return (
            <View style={[styles.actionPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {status === 'NEW' ? (
                <TouchableOpacity
                  style={[styles.btnAction, { backgroundColor: '#f59e0b' }]}
                  onPress={handleAcknowledge}
                  disabled={updatingStatus}
                  activeOpacity={0.8}
                >
                  <Eye size={15} color="#ffffff" />
                  <Text style={styles.btnActionText}>Tiếp Nhận Xử Lý Sự Cố</Text>
                </TouchableOpacity>
              ) : isAdmin ? (
                <TouchableOpacity
                  style={[styles.btnAction, { backgroundColor: '#10b981' }]}
                  onPress={() => setResolveModalOpen(true)}
                  disabled={updatingStatus}
                  activeOpacity={0.8}
                >
                  <Check size={15} color="#ffffff" />
                  <Text style={styles.btnActionText}>Hoàn Tất Biên Bản</Text>
                </TouchableOpacity>
              ) : (
                <Text style={{ fontSize: 12, color: colors.primary, fontWeight: '600', textAlign: 'center', paddingVertical: 6 }}>
                  Đã tiếp nhận — hãy thêm ghi chú tiến độ để Quản trị viên nghiệm thu
                </Text>
              )}
            </View>
          );
        })()}

        {/* Admin Giao Việc Sự Cố */}
        {isAdmin && (
          <TouchableOpacity
            style={[styles.btnAction, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }]}
            onPress={openAssignModal}
            activeOpacity={0.8}
          >
            <UserCheck size={16} color={colors.link || colors.primary} />
            <Text style={[styles.btnActionText, { color: colors.text, fontWeight: '600' }]}>
              {anomaly.assigned_to ? `Đổi người phụ trách (@${anomaly.assigned_to})` : 'Giao Người Phụ Trách'}
            </Text>
          </TouchableOpacity>
        )}

        {/* Trao đổi trong Chat SRE */}
        <TouchableOpacity
          style={[styles.btnAction, { backgroundColor: colors.primaryLight, borderColor: colors.borderSubtle, borderWidth: 1, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }]}
          onPress={() => setMessengerOpen(true)}
          activeOpacity={0.8}
        >
          <MessageSquare size={16} color={colors.link || colors.primary} />
          <Text style={[styles.btnActionText, { color: colors.link || colors.primary, fontWeight: '600' }]}>Trao Đổi Trong Chat SRE</Text>
        </TouchableOpacity>

        {/* Message Log */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 10 }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Thông Điệp Log Gốc</Text>
          <View style={[styles.codeBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.codeText, { color: colors.text }]}>
              {anomaly.message || anomaly.content || '(Trống)'}
            </Text>
          </View>
        </View>

        {/* Incident Notes History (Viewer & Admin) */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 10 }]}>
          <View style={styles.notesHeaderRow}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>
              Nhật Ký Điều Tra ({notes.length})
            </Text>
            {!isAdmin && (
              <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600' }}>
                Người xem có thể gửi ghi chú
              </Text>
            )}
          </View>

          {notes.length > 0 ? (
            notes.map((n, i) => {
              const authorName = n.author || n.user || 'Người dùng';
              const isViewer = n.role === 'viewer' || n.type === 'INVESTIGATION';
              const textContent = n.text || n.note || '';

              return (
                <View key={i} style={[styles.noteItem, { borderBottomColor: colors.borderSubtle }]}>
                  <View style={styles.noteMeta}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.noteUser, { color: isViewer ? colors.secondary : colors.primary }]}>
                        {authorName}
                      </Text>
                      <View style={[styles.roleBadgeSmall, { backgroundColor: colors.primaryLight }]}>
                        <Text style={[styles.roleBadgeSmallText, { color: colors.link || colors.primary }]}>
                          {isViewer ? 'Người xem' : 'Quản trị viên'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.noteTime, { color: colors.textMuted }]}>
                      {n.createdAt ? new Date(n.createdAt).toLocaleTimeString('vi-VN') : ''}
                    </Text>
                  </View>
                  <Text style={[styles.noteText, { color: colors.text }]}>{textContent}</Text>
                </View>
              );
            })
          ) : (
            <Text style={[styles.emptyNote, { color: colors.textMuted }]}>Chưa có ghi chú điều tra nào.</Text>
          )}

          {/* Input Add Note */}
          <View style={[styles.addNoteRow, { borderTopColor: colors.borderSubtle }]}>
            <TextInput
              style={[styles.noteInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle, color: colors.text }]}
              placeholder={isAdmin ? 'Thêm ghi chú xử lý...' : 'Ghi chú điều tra / manh mối lỗi...'}
              placeholderTextColor={colors.textMuted}
              value={newNoteText}
              onChangeText={setNewNoteText}
              onFocus={() => { noteFocusedRef.current = true; }}
              onBlur={() => { noteFocusedRef.current = false; }}
            />
            <TouchableOpacity
              style={[styles.btnSendNote, { backgroundColor: colors.primary }]}
              onPress={handleAddNote}
              disabled={submittingNote || !newNoteText.trim()}
              activeOpacity={0.8}
            >
              <Send size={14} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
      </View>

      {/* MODAL HOÀN TẤT BIÊN BẢN (ADMIN RESOLVE MODAL) */}
      <Modal visible={resolveModalOpen} transparent animationType="slide" onRequestClose={() => setResolveModalOpen(false)}>
        <View style={[styles.modalBackdrop, { paddingBottom: keyboardHeight }]}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Wrench size={16} color="#10b981" />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Hoàn Tất Biên Bản Sự Cố</Text>
              </View>
              <TouchableOpacity onPress={() => setResolveModalOpen(false)}>
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }}>
              <Text style={[styles.modalFieldLabel, { color: colors.textSecondary }]}>Nguyên nhân gốc:</Text>
              <View style={styles.radioGroup}>
                {ROOT_CAUSES.map((rc, idx) => {
                  const isSelected = selectedRootCause === rc;
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.choicePill,
                        {
                          backgroundColor: isSelected ? colors.primaryLight : colors.surfaceVariant,
                          borderColor: isSelected ? colors.primary : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setSelectedRootCause(rc)}
                    >
                      <Text style={[styles.choiceText, { color: isSelected ? colors.primary : colors.text }]}>
                        {rc}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.modalFieldLabel, { color: colors.textSecondary, marginTop: 12 }]}>
                Biện pháp khắc phục:
              </Text>
              <View style={styles.radioGroup}>
                {ACTIONS_TAKEN.map((act, idx) => {
                  const isSelected = selectedActionTaken === act;
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.choicePill,
                        {
                          backgroundColor: isSelected ? 'rgba(16,185,129,0.15)' : colors.surfaceVariant,
                          borderColor: isSelected ? '#10b981' : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setSelectedActionTaken(act)}
                    >
                      <Text style={[styles.choiceText, { color: isSelected ? '#10b981' : colors.text }]}>
                        {act}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.modalFieldLabel, { color: colors.textSecondary, marginTop: 12 }]}>
                Ghi chú nghiệm thu bổ sung:
              </Text>
              <TextInput
                style={[styles.modalTextInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle, color: colors.text }]}
                placeholder="Ghi chú chi tiết về việc khắc phục..."
                placeholderTextColor={colors.textMuted}
                value={resolutionNote}
                onChangeText={setResolutionNote}
              />

              <TouchableOpacity
                style={[styles.btnConfirmResolve, { backgroundColor: '#10b981', marginTop: 16 }]}
                onPress={handleConfirmResolve}
                disabled={updatingStatus}
                activeOpacity={0.8}
              >
                {updatingStatus ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <Check size={16} color="#ffffff" />
                    <Text style={styles.btnConfirmResolveText}>Lưu & Đóng Sự Cố</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL CHỌN NGƯỜI PHỤ TRÁCH (ADMIN) */}
      <Modal visible={assignModalOpen} transparent animationType="slide" onRequestClose={() => setAssignModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Giao Người Xử Lý Sự Cố</Text>
              <TouchableOpacity onPress={() => setAssignModalOpen(false)}>
                <X size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            {loadingUsers ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 20 }} />
            ) : (
              <ScrollView style={{ maxHeight: 320, marginBottom: 16 }}>
                {anomaly.assigned_to && (
                  <TouchableOpacity
                    style={[
                      styles.choicePill,
                      {
                        backgroundColor: colors.surfaceVariant,
                        borderColor: colors.borderSubtle,
                        marginBottom: 8,
                      },
                    ]}
                    onPress={() => handleAssignUser(null)}
                  >
                    <Text style={[styles.choiceText, { color: colors.danger || '#ef4444' }]}>-- Gỡ phân công hiện tại --</Text>
                  </TouchableOpacity>
                )}
                {assignUsers.map((u) => {
                  const selected = anomaly.assigned_to && anomaly.assigned_to.toLowerCase() === u.username.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={u.username}
                      style={[
                        styles.choicePill,
                        {
                          backgroundColor: selected ? colors.primaryLight : colors.surfaceVariant,
                          borderColor: selected ? (colors.link || colors.primary) : colors.borderSubtle,
                          marginBottom: 8,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        },
                      ]}
                      onPress={() => handleAssignUser(u.username)}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <UserAvatar
                          avatarUrl={u.avatarUrl}
                          displayName={u.displayName}
                          username={u.username}
                          role={u.role}
                          size={30}
                        />
                        <Text style={[styles.choiceText, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                          {u.displayName || u.username} (@{u.username})
                        </Text>
                      </View>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: colors.textSecondary }}>
                        {String(u.role || 'viewer').toLowerCase() === 'admin' ? 'Quản trị viên' : 'Người xem'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <SreMessengerModal
        visible={messengerOpen}
        onClose={() => setMessengerOpen(false)}
        taggedLog={anomaly}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 40,
  },
  card: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.2,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  label: {
    fontSize: 12,
  },
  value: {
    fontSize: 12.5,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  resolutionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  resolutionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#10b981',
  },
  reportRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2.5,
  },
  reportLabel: {
    fontSize: 11.5,
  },
  reportVal: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  actionPanel: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.2,
    marginTop: 10,
  },
  btnAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9999,
  },
  btnActionText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 8,
  },
  codeBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  codeText: {
    fontSize: 11.5,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 16,
  },
  notesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  noteItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  noteMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  noteUser: {
    fontSize: 12,
    fontWeight: '700',
  },
  roleBadgeSmall: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  roleBadgeSmallText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  noteTime: {
    fontSize: 10,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 16,
  },
  emptyNote: {
    fontSize: 11.5,
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  addNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  noteInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1.2,
    fontSize: 12,
  },
  btnSendNote: {
    width: 34,
    height: 34,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1.2,
    borderLeftWidth: 1.2,
    borderRightWidth: 1.2,
    padding: 16,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  modalFieldLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 6,
  },
  radioGroup: {
    gap: 5,
  },
  choicePill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.2,
  },
  choiceText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  modalTextInput: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.2,
    fontSize: 12,
  },
  btnConfirmResolve: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 9999,
    marginBottom: 20,
  },
  btnConfirmResolveText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
