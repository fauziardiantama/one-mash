import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { OpenClawCustomProviderConfig, OpenClawModelSpec } from '../../api';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

const API_FORMATS = ['openai-completions', 'anthropic-messages', 'google-generative-ai'] as const;

interface Props {
  visible: boolean;
  editingId: string | null;
  initialConfig?: OpenClawCustomProviderConfig;
  onClose: () => void;
}

export default function OpenClawProviderSheet({
  visible,
  editingId,
  initialConfig,
  onClose,
}: Props) {
  const upsertCustomProvider = useStore((s) => s.openclawProviders.upsertCustomProvider);
  const deleteCustomProvider = useStore((s) => s.openclawProviders.deleteCustomProvider);
  const probeProvider = useStore((s) => s.openclawProviders.probeProvider);
  const saving = useStore((s) => s.openclawProviders.saving);

  const [providerId, setProviderId] = useState('');
  const [apiType, setApiType] = useState<string>('openai-completions');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [modelsText, setModelsText] = useState('');
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setProviderId(editingId ?? '');
    setApiType(initialConfig?.api || 'openai-completions');
    setBaseUrl(initialConfig?.baseUrl || '');
    setApiKey(initialConfig?.apiKey || '');
    const ids = Array.isArray(initialConfig?.models)
      ? initialConfig.models.map((m) => m.id).filter(Boolean).join('\n')
      : '';
    setModelsText(ids);
  }, [visible, editingId, initialConfig]);

  const parseModels = (): OpenClawModelSpec[] => {
    const existingMap = new Map(
      (initialConfig?.models ?? []).map((m) => [m.id, m]),
    );
    return modelsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((id) => {
        const prev = existingMap.get(id);
        return {
          ...prev,
          id,
          name: prev?.name || id,
          input: prev?.input ?? ['text'],
          contextWindow: prev?.contextWindow ?? 65536,
          maxTokens: prev?.maxTokens ?? 4096,
        };
      });
  };

  const handleSave = async () => {
    const cleanId = providerId.trim().toLowerCase();
    if (!cleanId) {
      Alert.alert('Input Kurang', 'Provider ID wajib diisi.');
      return;
    }
    try {
      const payload: OpenClawCustomProviderConfig = {
        ...initialConfig,
        api: apiType,
        ...(baseUrl.trim() ? { baseUrl: baseUrl.trim() } : {}),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        models: parseModels(),
      };
      await upsertCustomProvider(cleanId, payload);
      onClose();
    } catch (err: unknown) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = () => {
    if (!editingId) return;
    Alert.alert('Hapus Provider', `Hapus custom provider "${editingId}" dari OpenClaw?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCustomProvider(editingId);
            onClose();
          } catch (err: unknown) {
            Alert.alert('Gagal Menghapus', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  };

  const handleProbe = async () => {
    const target = (editingId || providerId).trim();
    if (!target) return;
    setProbing(true);
    try {
      const res = await probeProvider(target);
      Alert.alert('Hasil Probe', JSON.stringify(res, null, 2));
    } catch (err: unknown) {
      Alert.alert('Probe Gagal', err instanceof Error ? err.message : String(err));
    } finally {
      setProbing(false);
    }
  };

  return (
    <InTreeBottomSheet visible={visible} onClose={onClose}>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{editingId ? `Edit Provider: ${editingId}` : 'Tambah Custom Provider'}</Text>
        <AppInput
          label="Provider ID"
          variant="card"
          value={providerId}
          editable={!editingId}
          onChangeText={setProviderId}
          placeholder="mis. openrouter, deepseek, litellm"
          autoCapitalize="none"
        />
        <Text style={styles.label}>API Dialect</Text>
        <View style={styles.chipRow}>
          {API_FORMATS.map((fmt) => {
            const active = apiType === fmt;
            return (
              <TouchableOpacity
                key={fmt}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setApiType(fmt)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{fmt}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <AppInput
          label="Base URL"
          variant="card"
          value={baseUrl}
          onChangeText={setBaseUrl}
          placeholder="https://api.example.com/v1"
          autoCapitalize="none"
        />
        <AppInput
          label="API Key / SecretRef"
          variant="card"
          value={apiKey}
          onChangeText={setApiKey}
          placeholder="sk-... atau $SECRET_NAME"
          autoCapitalize="none"
          secureTextEntry={false}
        />
        <AppInput
          label="Model IDs (1 per baris atau koma)"
          variant="mono"
          multiline
          numberOfLines={4}
          style={styles.monoArea}
          value={modelsText}
          onChangeText={setModelsText}
          placeholder={'qwen-3.5-plus\ngemini-2.5-flash'}
          autoCapitalize="none"
        />
        <AppButton label="Simpan Provider" variant="magenta" loading={saving} onPress={handleSave} />
        {editingId ? (
          <View style={styles.actionRow}>
            <AppButton label="Probe" variant="secondary" loading={probing} onPress={handleProbe} style={styles.halfBtn} />
            <AppButton label="Hapus" variant="danger" onPress={handleDelete} style={styles.halfBtn} />
          </View>
        ) : null}
      </ScrollView>
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 520 },
  title: { color: COLORS.textPrimary, fontSize: 19, fontFamily: FONTS.bold, marginBottom: SPACING.md },
  label: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.bold, marginBottom: 6, marginLeft: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs, marginBottom: SPACING.md },
  chip: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.pill, paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  chipActive: { backgroundColor: COLORS.brandMagenta },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.medium },
  chipTextActive: { color: COLORS.textPrimary },
  monoArea: { minHeight: 88, maxHeight: 140 },
  actionRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
  halfBtn: { flex: 1 },
});
