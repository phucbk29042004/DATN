import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Mail,
  Clock,
  Save,
  Trash2,
  ShieldAlert,
  Calendar,
  Plus,
  X,
  Database,
  RotateCcw,
  RefreshCw,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { apiClient } from '../../api/client';

export default function AdminSettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const activeBlue = colors.link || colors.primary;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [anomalyThreshold, setAnomalyThreshold] = useState('0.75');
  const [alertKeywords, setAlertKeywords] = useState([]);
  const [newKeyword, setNewKeyword] = useState('');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [discordEnabled, setDiscordEnabled] = useState(false);
  const [discordCooldownSeconds, setDiscordCooldownSeconds] = useState('60');
  const [receiverEmail, setReceiverEmail] = useState('');
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailCooldownSeconds, setEmailCooldownSeconds] = useState('300');
  const [emailFatalOnly, setEmailFatalOnly] = useState(false);
  const [dailyDigestEnabled, setDailyDigestEnabled] = useState(true);
  const [autoCleanupEnabled, setAutoCleanupEnabled] = useState(true);
  const [retentionDays, setRetentionDays] = useState('30');
  const [correlationWindowMinutes, setCorrelationWindowMinutes] = useState('30');
  const [slaEscalationEnabled, setSlaEscalationEnabled] = useState(true);
  const [slaEscalationMinutes, setSlaEscalationMinutes] = useState('15');
  const [backupsList, setBackupsList] = useState([]);
  const [backingUp, setBackingUp] = useState(false);
  // Tải /config lỗi thì không cho Lưu: form đang là giá trị mặc định, lưu sẽ xóa cấu hình thật
  const [loadFailed, setLoadFailed] = useState(false);

  const loadBackups = async () => {
    try {
      const res = await apiClient('/admin/backups').catch(() => null);
      if (res?.backups) setBackupsList(res.backups);
    } catch {}
  };

  const loadConfig = async () => {
      setLoading(true);
      try {
        let config = null;
        try {
          config = await apiClient('/config');
          setLoadFailed(false);
        } catch (loadErr) {
          setLoadFailed(true);
          console.warn('Lỗi đọc cấu hình thông báo:', loadErr);
        }
        if (config) {
          setAnomalyThreshold(config.anomalyThreshold != null ? String(config.anomalyThreshold) : '0.75');
          setAlertKeywords(Array.isArray(config.alertKeywords) ? config.alertKeywords : []);
          setDiscordWebhookUrl(config.discordWebhookUrl || '');
          setDiscordEnabled(!!config.discordEnabled);
          setDiscordCooldownSeconds(config.discordCooldownSeconds ? String(config.discordCooldownSeconds) : '60');
          setReceiverEmail(config.receiverEmail || '');
          setEmailEnabled(!!config.emailEnabled);
          setEmailCooldownSeconds(config.emailCooldownSeconds ? String(config.emailCooldownSeconds) : '300');
          setEmailFatalOnly(!!config.emailFatalOnly);
          setDailyDigestEnabled(config.dailyDigestEnabled !== false);
          setAutoCleanupEnabled(config.autoCleanupEnabled !== false);
          setRetentionDays(config.retentionDays ? config.retentionDays.toString() : '30');
          setCorrelationWindowMinutes(config.correlationWindowMinutes ? String(config.correlationWindowMinutes) : '30');
          setSlaEscalationEnabled(config.slaEscalationEnabled !== false);
          setSlaEscalationMinutes(config.slaEscalationMinutes ? String(config.slaEscalationMinutes) : '15');
        }
        await loadBackups();
      } catch (err) {
        console.warn('Lỗi đọc cấu hình thông báo:', err);
      } finally {
        setLoading(false);
      }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleAddKeyword = () => {
    const kw = newKeyword.trim().toUpperCase();
    if (!kw) return;
    if (!alertKeywords.includes(kw)) {
      setAlertKeywords(prev => [...prev, kw]);
    }
    setNewKeyword('');
  };

  const handleRemoveKeyword = (kw) => {
    setAlertKeywords(prev => prev.filter(k => k !== kw));
  };

  const handleSave = async () => {
    if (loadFailed) {
      Alert.alert('Chưa tải được cấu hình', 'Không thể lưu khi chưa đọc được cấu hình hiện tại, vì sẽ ghi đè bằng giá trị mặc định. Đang tải lại...');
      loadConfig();
      return;
    }
    setSaving(true);
    try {
      const parsedThreshold = Math.min(1, Math.max(0.1, parseFloat(anomalyThreshold) || 0.75));
      await apiClient('/config', {
        method: 'POST',
        body: JSON.stringify({
          anomalyThreshold: parsedThreshold,
          alertKeywords,
          discordWebhookUrl,
          discordEnabled,
          discordCooldownSeconds: Math.max(10, parseInt(discordCooldownSeconds, 10) || 60),
          receiverEmail,
          emailEnabled,
          emailCooldownSeconds: Math.max(30, parseInt(emailCooldownSeconds, 10) || 300),
          emailFatalOnly,
          dailyDigestEnabled,
          autoCleanupEnabled,
          retentionDays: parseInt(retentionDays, 10) || 30,
          correlationWindowMinutes: Math.max(1, parseInt(correlationWindowMinutes, 10) || 30),
          slaEscalationEnabled,
          slaEscalationMinutes: Math.max(1, parseInt(slaEscalationMinutes, 10) || 15),
        }),
      });

      Alert.alert('Thành công', 'Đã lưu cấu hình thông báo, SLA và lưu trữ log!');
    } catch (err) {
      Alert.alert('Lỗi lưu cấu hình', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBackup = async () => {
    setBackingUp(true);
    try {
      const res = await apiClient('/admin/backups', { method: 'POST' });
      Alert.alert('Thành công', `Đã sao lưu SQLite: ${res.backup?.filename}`);
      await loadBackups();
    } catch (err) {
      Alert.alert('Lỗi sao lưu', err.message);
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestoreBackup = (filename) => {
    Alert.alert(
      'Phục hồi SQLite',
      `Phục hồi dữ liệu từ "${filename}"? Hệ thống tự tạo bản dự phòng trước khi ghi đè.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Phục hồi',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient(`/admin/backups/${encodeURIComponent(filename)}/restore`, { method: 'POST' });
              Alert.alert('Thành công', `Đã phục hồi dữ liệu từ ${filename}`);
              await loadBackups();
            } catch (err) {
              Alert.alert('Lỗi phục hồi', err.message);
            }
          },
        },
      ]
    );
  };

  const handleRunCleanup = () => {
    Alert.alert(
      'Dọn dẹp log cũ',
      `Bạn có chắc chắn muốn dọn dẹp các log cũ hơn ${retentionDays} ngày trên OpenSearch không?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Dọn dẹp ngay',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await apiClient('/storage/retention/cleanup', {
                method: 'POST',
                body: JSON.stringify({ days: parseInt(retentionDays, 10) || 30 }),
              });
              Alert.alert('Thành công', `Đã dọn dẹp ${res.deletedCount || 0} bản ghi log cũ!`);
            } catch (err) {
              Alert.alert('Lỗi dọn dẹp', err.message);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Cấu Hình & Báo Cáo</Text>
        <View style={{ width: 32 }} />
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: Math.max(insets.bottom, 32) }}>
          {/* Ngưỡng Anomaly Score & Từ Khóa */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.titleRow}>
              <ShieldAlert size={18} color={colors.danger} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Ngưỡng & Từ Khóa Cảnh Báo</Text>
            </View>
            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 10 }]}>
              Ngưỡng điểm bất thường kích hoạt cảnh báo (0.1 - 1.0):
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="0.75"
              placeholderTextColor={colors.textMuted}
              value={anomalyThreshold}
              onChangeText={setAnomalyThreshold}
              keyboardType="decimal-pad"
            />

            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 12 }]}>
              Từ khóa cảnh báo động:
            </Text>
            <View style={styles.keywordInputRow}>
              <TextInput
                style={[styles.input, { flex: 1, backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
                placeholder="VD: OOM, PANIC, TIMEOUT..."
                placeholderTextColor={colors.textMuted}
                value={newKeyword}
                onChangeText={setNewKeyword}
                autoCapitalize="characters"
                onSubmitEditing={handleAddKeyword}
              />
              <TouchableOpacity
                style={[styles.btnAddTag, { backgroundColor: colors.primary }]}
                onPress={handleAddKeyword}
                activeOpacity={0.8}
              >
                <Plus size={16} color="#ffffff" />
              </TouchableOpacity>
            </View>

            <View style={styles.tagsWrap}>
              {alertKeywords.length === 0 ? (
                <Text style={{ fontSize: 12, color: colors.textMuted }}>Chưa có từ khóa bổ sung.</Text>
              ) : (
                alertKeywords.map((kw) => (
                  <View
                    key={kw}
                    style={[styles.tagChip, { backgroundColor: colors.primaryLight, borderColor: colors.borderSubtle }]}
                  >
                    <Text style={[styles.tagText, { color: activeBlue }]}>{kw}</Text>
                    <TouchableOpacity onPress={() => handleRemoveKeyword(kw)}>
                      <X size={12} color={activeBlue} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          </View>

          {/* Discord Webhook */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <Bell size={18} color={activeBlue} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Discord Webhook</Text>
              </View>
              <Switch
                value={discordEnabled}
                onValueChange={setDiscordEnabled}
                trackColor={{ false: colors.borderSubtle, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Đường dẫn Webhook:</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="https://discord.com/api/webhooks/..."
              placeholderTextColor={colors.textMuted}
              value={discordWebhookUrl}
              onChangeText={setDiscordWebhookUrl}
              autoCapitalize="none"
            />
            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 10 }]}>
              Giãn cách tối thiểu Discord (giây — tự tăng 1x→2x→4x):
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="60"
              placeholderTextColor={colors.textMuted}
              value={discordCooldownSeconds}
              onChangeText={setDiscordCooldownSeconds}
              keyboardType="numeric"
            />
          </View>

          {/* Email SMTP */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <Mail size={18} color={activeBlue} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Email Cảnh Báo (SMTP)</Text>
              </View>
              <Switch
                value={emailEnabled}
                onValueChange={setEmailEnabled}
                trackColor={{ false: colors.borderSubtle, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Email người nhận cảnh báo:</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="admin@example.com"
              placeholderTextColor={colors.textMuted}
              value={receiverEmail}
              onChangeText={setReceiverEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 10 }]}>
              Giãn cách tối thiểu Email (giây — tự tăng 1x→2x→4x):
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="300"
              placeholderTextColor={colors.textMuted}
              value={emailCooldownSeconds}
              onChangeText={setEmailCooldownSeconds}
              keyboardType="numeric"
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
              <Text style={[styles.label, { color: colors.text, flex: 1, marginBottom: 0 }]}>
                Chỉ gửi Email mức Nghiêm trọng (FATAL)
              </Text>
              <Switch
                value={emailFatalOnly}
                onValueChange={setEmailFatalOnly}
                trackColor={{ false: colors.borderSubtle, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>
          </View>

          {/* Daily Digest & Retention */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <Calendar size={18} color={activeBlue} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Báo Cáo Tổng Hợp Hằng Ngày (08:00)</Text>
              </View>
              <Switch
                value={dailyDigestEnabled}
                onValueChange={setDailyDigestEnabled}
                trackColor={{ false: colors.borderSubtle, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>
          </View>

          {/* Retention Days */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <Clock size={18} color={colors.warning} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Chính Sách Lưu Giữ Log Tự Động</Text>
              </View>
              <Switch
                value={autoCleanupEnabled}
                onValueChange={setAutoCleanupEnabled}
                trackColor={{ false: colors.borderSubtle, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>
            <Text style={[styles.label, { color: colors.textSecondary, marginTop: 6 }]}>
              Số ngày lưu trữ log trên OpenSearch:
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              placeholder="30"
              placeholderTextColor={colors.textMuted}
              value={retentionDays}
              onChangeText={setRetentionDays}
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={[styles.btnCleanup, { borderColor: colors.danger }]}
              onPress={handleRunCleanup}
            >
              <Trash2 size={14} color={colors.danger} />
              <Text style={[styles.btnCleanupText, { color: colors.danger }]}>
                Dọn Dẹp Log Cũ Ngay Lập Tức
              </Text>
            </TouchableOpacity>
          </View>

          {/* Gom sự cố & Leo thang SLA */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <Clock size={18} color={activeBlue} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Gom Sự Cố & Leo Thang SLA</Text>
              </View>
              <Switch
                value={slaEscalationEnabled}
                onValueChange={setSlaEscalationEnabled}
                trackColor={{ false: colors.borderSubtle, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Cửa sổ gom log cùng sự cố (phút):</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text, marginBottom: 10 }]}
              value={correlationWindowMinutes}
              onChangeText={setCorrelationWindowMinutes}
              keyboardType="numeric"
              placeholder="30"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={[styles.label, { color: colors.textSecondary }]}>Ngưỡng leo thang SLA lên P1 (phút):</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text }]}
              value={slaEscalationMinutes}
              onChangeText={setSlaEscalationMinutes}
              keyboardType="numeric"
              placeholder="15"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          {/* Sao Lưu & Phục Hồi CSDL SQLite */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
            <View style={styles.cardHeader}>
              <View style={styles.titleRow}>
                <Database size={18} color={activeBlue} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Sao Lưu & Phục Hồi SQLite</Text>
              </View>
              <TouchableOpacity onPress={loadBackups} style={{ padding: 4 }}>
                <RefreshCw size={15} color={activeBlue} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.btnCleanup, { borderColor: activeBlue, marginBottom: 10 }]}
              onPress={handleCreateBackup}
              disabled={backingUp}
            >
              <Database size={14} color={activeBlue} />
              <Text style={[styles.btnCleanupText, { color: activeBlue }]}>
                {backingUp ? 'Đang tạo bản sao lưu...' : 'Tạo Backup SQLite Ngay'}
              </Text>
            </TouchableOpacity>
            {backupsList.slice(0, 5).map((b) => (
              <View
                key={b.filename}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 8,
                  borderTopWidth: 1,
                  borderTopColor: colors.borderSubtle,
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.text }} numberOfLines={1}>
                    {b.filename}
                  </Text>
                  <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                    {(b.sizeBytes / 1024).toFixed(1)} KB · {new Date(b.createdAt).toLocaleString('vi-VN')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleRestoreBackup(b.filename)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: '#f59e0b',
                  }}
                >
                  <RotateCcw size={12} color="#f59e0b" />
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#f59e0b' }}>Phục hồi</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>

          {/* Save Button */}
          {loadFailed && (
            <Text style={{ color: colors.danger, fontSize: 12, textAlign: 'center', marginBottom: 8 }}>
              Không tải được cấu hình hiện tại. Bấm nút dưới để tải lại trước khi lưu.
            </Text>
          )}
          <TouchableOpacity
            style={[styles.btnSave, { backgroundColor: loadFailed ? colors.warning : colors.primary }]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <View style={styles.btnSaveRow}>
                <Save size={16} color="#ffffff" />
                <Text style={styles.btnSaveText}>{loadFailed ? 'Tải Lại Cấu Hình' : 'Lưu Cấu Hình'}</Text>
              </View>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}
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
    borderBottomWidth: 1.2,
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.224,
  },
  label: {
    fontSize: 12.5,
    marginBottom: 6,
  },
  input: {
    height: 42,
    borderRadius: 11,
    borderWidth: 1.2,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  keywordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnAddTag: {
    width: 42,
    height: 42,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  tagText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  btnCleanup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9999,
    borderWidth: 1.2,
    marginTop: 12,
  },
  btnCleanupText: {
    fontSize: 12,
    fontWeight: '600',
  },
  btnSave: {
    height: 46,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  btnSaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnSaveText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
});
