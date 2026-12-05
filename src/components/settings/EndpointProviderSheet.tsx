import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { OpenClawEndpointProviderConfig, OpenClawModelSpec } from '../../api';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

const REDACTED_SENTINEL = '__OPENCLAW_REDACTED__';

const API_FORMATS = [
  'openai-completions',
  'openai-responses',
  'anthropic-messages',
  'google-generative-ai',
  'ollama',
  'azure-openai-responses',
] as const;

const PRESET_BASE_URLS: Record<string, string> = {
  ollama: 'http://127.0.0.1:11434',
  lmstudio: 'http://127.0.0.1:1234/v1',
  vllm: 'http://127.0.0.1:8000/v1',
  sglang: 'http://127.0.0.1:30000/v1',
  litellm: 'http://127.0.0.1:4000/v1',
  'copilot-proxy': 'http://127.0.0.1:3000/v1',
  minimax: 'https://api.minimax.io/anthropic',
};

const DEFAULT_API_BY_PROVIDER: Record<string, string> = {
  minimax: 'anthropic-messages',
  ollama: 'ollama',
  google: 'google-generative-ai',
};

interface Props {
  visible: boolean;
  targetId: string | null;
  initialConfig?: OpenClawEndpointProviderConfig;
  isExistingEndpoint: boolean;
  onClose: () => void;
}

export default function EndpointProviderSheet({
  visible,
  targetId,
  initialConfig,
  isExistingEndpoint,
  onClose,
}: Props) {
  const upsertEndpointProvider = useStore((s) => s.openclawProviders.upsertEndpointProvider);
  const deleteEndpointProvider = useStore((s) => s.openclawProviders.deleteEndpointProvider);
  const probeProvider = useStore((s) => s.openclawProviders.probeProvider);
  const saving = useStore((s) => s.openclawProviders.saving);

  const [providerId, setProviderId] = useState('');
  const [apiType, setApiType] = useState<string>('openai-completions');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [modelsText, setModelsText] = useState('');
  const [probing, setProbing] = useState(false);

  const hasRedactedKey = initialConfig?.apiKey === REDACTED_SENTINEL;

  useEffect(() => {
    if (!visible) return;
    const id = (targetId ?? '').toLowerCase();
    setProviderId(id);
    setApiType(initialConfig?.api || DEFAULT_API_BY_PROVIDER[id] || 'openai-completions');
    setBaseUrl(initialConfig?.baseUrl || PRESET_BASE_URLS[id] || '');
    setApiKey(
      initialConfig?.apiKey && initialConfig.apiKey !== REDACTED_SENTINEL
        ? initialConfig.apiKey
        : '',
    );
    const ids = Array.isArray(initialConfig?.models)
      ? initialConfig.models.map((m) => m.id).filter(Boolean).join('\n')
      : '';
    setModelsText(ids);
  }, [visible, targetId, initialConfig]);

  const parseModels = (): OpenClawModelSpec[] => {
    const existingMap = new Map((initialConfig?.models ?? []).map((m) => [m.id, m]));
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
      const payload: OpenClawEndpointProviderConfig = {
        ...initialConfig,
        api: apiType,
        models: parseModels(),
      };
      if (baseUrl.trim()) {
        payload.baseUrl = baseUrl.trim();
      } else {
        delete payload.baseUrl;
      }
      if (apiKey.trim()) {
        payload.apiKey = apiKey.trim();
      } else if (hasRedactedKey) {
        payload.apiKey = REDACTED_SENTINEL;
      } else {
        delete payload.apiKey;
      }
      await upsertEndpointProvider(cleanId, payload);
      onClose();
    } catch (err: unknown) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = () => {
    if (!targetId) return;
    Alert.alert('Hapus Konfigurasi Endpoint', `Hapus konfigurasi endpoint "${targetId}" dari openclaw.json?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteEndpointProvider(targetId);
            onClose();
          } catch (err: unknown) {
            Alert.alert('Gagal Menghapus', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  };

  const handleProbe = async () => {
    const target = (targetId || providerId).trim();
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
        <Text style={styles.title}>
          {targetId ? `Endpoint & Models: ${targetId}` : 'Tambah Endpoint Provider'}
        </Text>
        <AppInput
          label="Provider ID"
          variant="card"
          value={providerId}
          editable={!targetId}
          onChangeText={setProviderId}
          placeholder="mis. ollama, openrouter, deepseek"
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
          placeholder="http://127.0.0.1:11434/v1"
          autoCapitalize="none"
        />
        <AppInput
          label="API Key / SecretRef (Opsional)"
          variant="card"
          value={apiKey}
          onChangeText={setApiKey}
          placeholder={
            hasRedactedKey
              ? 'Sudah tersimpan (kosongkan jika tidak mengubah)'
              : 'sk-... atau $ENV_VAR'
          }
          secureTextEntry={!apiKey.startsWith('$')}
          autoCapitalize="none"
        />
        <AppInput
          label="Model IDs (1 per baris atau koma)"
          variant="mono"
          multiline
          numberOfLines={4}
          style={styles.monoArea}
          value={modelsText}
          onChangeText={setModelsText}
          placeholder={'qwen-3.5-plus\nllama3.3'}
          autoCapitalize="none"
        />
        <AppButton label="Simpan Endpoint" variant="magenta" loading={saving} onPress={handleSave} />
        {isExistingEndpoint ? (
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
