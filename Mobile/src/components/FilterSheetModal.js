import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SlidersHorizontal, X, RotateCcw, Check } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';

/**
 * Bottom-Sheet Bộ lọc dùng chung cho Mobile theo chuẩn tối giản desgin.md.
 * sections: [{ key, label, options: [{ value, label, color? }] }]
 */
export default function FilterSheetModal({
  visible,
  title = 'Bộ lọc dữ liệu',
  sections = [],
  values = {},
  onApply,
  onReset,
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const activeBlue = colors.link || colors.primary;
  const [draft, setDraft] = useState(values || {});

  useEffect(() => {
    if (visible) {
      setDraft(values || {});
    }
  }, [visible, values]);

  const handleSelect = (sectionKey, val) => {
    setDraft((prev) => ({ ...prev, [sectionKey]: val }));
  };

  const handleReset = () => {
    if (onReset) {
      onReset();
    } else {
      const cleared = {};
      sections.forEach((s) => {
        if (s.defaultValue !== undefined) cleared[s.key] = s.defaultValue;
        else if (s.options?.length > 0) cleared[s.key] = s.options[0].value;
      });
      setDraft(cleared);
      if (onApply) onApply(cleared);
    }
    if (onClose) onClose();
  };

  const handleApply = () => {
    if (onApply) onApply(draft);
    if (onClose) onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropDismiss} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.titleRow}>
              <View style={[styles.iconBox, { backgroundColor: colors.primaryLight }]}>
                <SlidersHorizontal size={16} color={activeBlue} />
              </View>
              <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.borderSubtle }]}
            >
              <X size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {sections.map((sec) => {
              const currentVal = draft[sec.key];
              return (
                <View key={sec.key} style={styles.sectionBlock}>
                  <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                    {sec.label}
                  </Text>
                  <View style={styles.optionsWrap}>
                    {(sec.options || []).map((opt) => {
                      const selected = String(currentVal) === String(opt.value);
                      const tone = opt.color || activeBlue;
                      return (
                        <TouchableOpacity
                          key={String(opt.value)}
                          onPress={() => handleSelect(sec.key, opt.value)}
                          activeOpacity={0.75}
                          style={[
                            styles.optionPill,
                            {
                              backgroundColor: selected ? tone : colors.surfaceVariant,
                              borderColor: selected ? tone : colors.border,
                            },
                          ]}
                        >
                          {selected && <Check size={12} color="#ffffff" />}
                          <Text
                            style={[
                              styles.optionText,
                              {
                                color: selected ? '#ffffff' : colors.text,
                                fontWeight: selected ? '700' : '500',
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.borderSubtle }]}>
            <TouchableOpacity
              onPress={handleReset}
              activeOpacity={0.75}
              style={[styles.resetBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}
            >
              <RotateCcw size={14} color={colors.textSecondary} />
              <Text style={[styles.resetText, { color: colors.text }]}>Đặt lại</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleApply}
              activeOpacity={0.85}
              style={[styles.applyBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.applyText}>Áp dụng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.2,
    borderLeftWidth: 1.2,
    borderRightWidth: 1.2,
    maxHeight: '78%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 9999,
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  sectionBlock: {
    marginBottom: 18,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  optionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  optionText: {
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 9999,
    borderWidth: 1.2,
  },
  resetText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  applyBtn: {
    flex: 1,
    height: 44,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '700',
  },
});

