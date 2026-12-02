import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Layers, RefreshCw, Hash, Server, ArrowLeft, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import FilterSheetModal from '../../components/FilterSheetModal';

export default function DrainTemplatesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [filterOpen, setFilterOpen] = useState(false);

  const fetchTemplates = useCallback(async (isUserAction = false) => {
    if (isUserAction) showToast('Đang làm mới danh sách mẫu log Drain...', 'info');
    try {
      const data = await apiClient('/templates');
      setTemplates(data?.templates || []);
      if (isUserAction) showToast('Đã làm mới danh sách mẫu log Drain', 'success');
    } catch (err) {
      console.warn('Lỗi tải mẫu log Drain:', err);
      if (isUserAction) showToast('Lỗi khi tải mẫu log Drain', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchTemplates(false);
  }, [fetchTemplates]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTemplates(true);
  };

  const serviceOptions = useMemo(() => {
    const uniq = [...new Set(templates.map((t) => t.service).filter(Boolean))];
    return [{ value: 'ALL', label: 'Tất cả dịch vụ' }, ...uniq.map((s) => ({ value: s, label: s }))];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((item) => {
      if (serviceFilter !== 'ALL' && item.service !== serviceFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const txt = `${item.template || item.pattern || item.message || ''} ${item.service || ''} ${item.template_id || ''}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
  }, [templates, serviceFilter, query]);

  const activeBlue = colors.link || colors.primary;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <View style={styles.titleRow}>
          {navigation?.canGoBack?.() && (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={[styles.backBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
              activeOpacity={0.75}
            >
              <ArrowLeft size={16} color={colors.text} />
            </TouchableOpacity>
          )}
          <Layers size={18} color={activeBlue} />
          <Text style={[styles.title, { color: colors.text }]}>Mẫu Log (Drain)</Text>
        </View>
        <TouchableOpacity
          style={[styles.reloadBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
          onPress={onRefresh}
        >
          <RefreshCw size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Compact Search & Filter Bar */}
      <View style={[styles.filterBarBox, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={[styles.searchInputWrap, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
          <Search size={14} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Tìm mẫu log..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')}>
              <X size={14} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          onPress={() => setFilterOpen(true)}
          activeOpacity={0.75}
          style={[
            styles.filterBtn,
            {
              backgroundColor: serviceFilter !== 'ALL' ? colors.primaryLight : colors.surfaceVariant,
              borderColor: serviceFilter !== 'ALL' ? activeBlue : colors.border,
            },
          ]}
        >
          <SlidersHorizontal size={14} color={serviceFilter !== 'ALL' ? activeBlue : colors.text} />
          <Text style={[styles.filterBtnText, { color: serviceFilter !== 'ALL' ? activeBlue : colors.text }]}>
            {serviceFilter !== 'ALL' ? serviceFilter : 'Bộ lọc'}
          </Text>
        </TouchableOpacity>
      </View>

      <FilterSheetModal
        visible={filterOpen}
        title="Lọc Mẫu Log Drain"
        values={{ service: serviceFilter }}
        sections={[
          {
            key: 'service',
            label: 'Dịch vụ nguồn',
            defaultValue: 'ALL',
            options: serviceOptions,
          },
        ]}
        onReset={() => setServiceFilter('ALL')}
        onApply={(next) => setServiceFilter(next.service || 'ALL')}
        onClose={() => setFilterOpen(false)}
      />

      {/* Content */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingLabel, { color: colors.textSecondary }]}>Đang tải mẫu log Drain...</Text>
        </View>
      ) : filteredTemplates.length === 0 ? (
        <View style={styles.centerBox}>
          <Layers size={46} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có mẫu log Drain phù hợp</Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            Parser Worker sẽ tự động bóc tách các mẫu log khi nhận dữ liệu từ pipeline.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredTemplates}
          keyExtractor={(item, idx) => item.template_id || item.cluster_id || idx.toString()}
          contentContainerStyle={{ paddingVertical: 10, paddingBottom: Math.max(insets.bottom, 28) }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          renderItem={({ item }) => {
            const count = item.count || item.size || 1;
            return (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.idRow}>
                    <Hash size={13} color={colors.link || colors.primary} />
                    <Text style={[styles.idText, { color: colors.link || colors.primary }]}>
                      {item.template_id || item.cluster_id || 'TPL'}
                    </Text>
                  </View>
                  <View style={[styles.countBadge, { backgroundColor: colors.primaryLight }]}>
                    <Text style={[styles.countText, { color: colors.link || colors.primary }]}>
                      {count} lần xuất hiện
                    </Text>
                  </View>
                </View>

                {/* Template String Pattern */}
                <View style={[styles.patternBox, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle }]}>
                  <Text style={[styles.patternText, { color: colors.text }]}>
                    {item.template || item.pattern || item.message || '-'}
                  </Text>
                </View>

                {/* Service Tag */}
                {item.service && (
                  <View style={styles.footerRow}>
                    <Server size={12} color={colors.textMuted} />
                    <Text style={[styles.footerService, { color: colors.textSecondary }]}>
                      {item.service}
                    </Text>
                  </View>
                )}
              </View>
            );
          }}
        />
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
  filterBarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.2,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  filterBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reloadBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingLabel: {
    marginTop: 10,
    fontSize: 13,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  card: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.2,
    marginHorizontal: 14,
    marginVertical: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  idText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
  },
  patternBox: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  patternText: {
    fontSize: 12,
    lineHeight: 17,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
  },
  footerService: {
    fontSize: 11,
  },
});

