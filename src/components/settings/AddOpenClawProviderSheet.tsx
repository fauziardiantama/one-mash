import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { OpenClawLoginOption } from '../../api';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import Icon from '../ui/Icon';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

export const ENDPOINT_CAPABLE_PROVIDERS = new Set([
  'ollama',
  'lmstudio',
  'vllm',
  'sglang',
  'litellm',
  'copilot-proxy',
  'minimax',
]);

interface Props {
  visible: boolean;
  initialQuery?: string;
  onClose: () => void;
  onPickEndpoint: (providerId: string | null) => void;
  onPickApiKey: (provider: string) => void;
  onPickLogin: (option: OpenClawLoginOption) => void;
}

export default function AddOpenClawProviderSheet({
  visible,
  initialQuery,
  onClose,
  onPickEndpoint,
  onPickApiKey,
  onPickLogin,
}: Props) {
  const capabilities = useStore((s) => s.openclawProviders.providerCapabilities);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setQuery(initialQuery ?? '');
    }
  }, [visible, initialQuery]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return capabilities.filter((cap) => {
      if (!q) return true;
      if (cap.provider.toLowerCase().includes(q)) return true;
      return (cap.loginOptions ?? []).some(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          (opt.groupLabel || '').toLowerCase().includes(q),
      );
    });
  }, [capabilities, query]);

  return (
    <InTreeBottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Tambah / Hubungkan Provider</Text>
      <AppButton
        label="+ Endpoint Baru (Custom ID / OpenAI-compatible)"
        variant="secondary"
        onPress={() => {
          onClose();
          onPickEndpoint(null);
        }}
        style={styles.customBtn}
      />

      <AppInput
        variant="pill"
        value={query}
        onChangeText={setQuery}
        placeholder="Cari provider (copilot, openai, ollama, anthropic...)"
        autoCapitalize="none"
      />

      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        {filtered.map((cap) => {
          const showEndpoint =
            ENDPOINT_CAPABLE_PROVIDERS.has(cap.provider) ||
            (!cap.apiKeySupported && (!cap.loginOptions || cap.loginOptions.length === 0));
          return (
            <View key={cap.provider} style={styles.capCard}>
              <View style={styles.capHeader}>
                <Icon name="cpu" size={16} color={COLORS.brandPinkSoft} />
                <Text style={styles.capTitle}>{cap.provider}</Text>
              </View>
              <View style={styles.btnWrap}>
                {(cap.loginOptions ?? []).map((opt) => (
                  <TouchableOpacity
                    key={opt.id}
                    style={styles.loginChip}
                    onPress={() => {
                      onClose();
                      onPickLogin(opt);
                    }}>
                    <Text style={styles.loginChipText}>{opt.label}</Text>
                    <Text style={styles.loginChipKind}>
                      {opt.kind === 'device-code' ? 'Device Login' : 'OAuth'}
                    </Text>
                  </TouchableOpacity>
                ))}
                {cap.apiKeySupported ? (
                  <TouchableOpacity
                    style={styles.keyChip}
                    onPress={() => {
                      onClose();
                      onPickApiKey(cap.provider);
                    }}>
                    <Icon name="key" size={13} color={COLORS.textPrimary} />
                    <Text style={styles.keyChipText}>API Key</Text>
                  </TouchableOpacity>
                ) : null}
                {showEndpoint ? (
                  <TouchableOpacity
                    style={styles.keyChip}
                    onPress={() => {
                      onClose();
                      onPickEndpoint(cap.provider);
                    }}>
                    <Icon name="globe" size={13} color={COLORS.textPrimary} />
                    <Text style={styles.keyChipText}>Endpoint URL</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { color: COLORS.textPrimary, fontSize: 19, fontFamily: FONTS.bold, marginBottom: SPACING.sm },
  customBtn: { marginBottom: SPACING.md },
  scroll: { maxHeight: 360 },
  capCard: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.xl, padding: SPACING.md, marginBottom: SPACING.sm },
  capHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  capTitle: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.bold, marginLeft: SPACING.sm },
  btnWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  loginChip: { backgroundColor: COLORS.brandMagenta, borderRadius: RADII.pill, paddingHorizontal: SPACING.md, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  loginChipText: { color: COLORS.textPrimary, fontSize: 12, fontFamily: FONTS.bold, flexShrink: 1 },
  loginChipKind: { color: COLORS.textSecondary, fontSize: 10, fontFamily: FONTS.medium },
  keyChip: { backgroundColor: COLORS.surfaceCard, borderRadius: RADII.pill, paddingHorizontal: SPACING.md, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: COLORS.border, maxWidth: '100%' },
  keyChipText: { color: COLORS.textPrimary, fontSize: 12, fontFamily: FONTS.medium, flexShrink: 1 },
});
