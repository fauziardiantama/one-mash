import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { OpenClawPluginRecord } from '../../api';
import { useStore } from '../../store';
import { COLORS, FONTS, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

interface Props {
  visible: boolean;
  plugin: OpenClawPluginRecord | null;
  entryConfig?: { enabled?: boolean; config?: Record<string, unknown> };
  onClose: () => void;
}

export default function OpenClawPluginSheet({
  visible,
  plugin,
  entryConfig,
  onClose,
}: Props) {
  const togglePlugin = useStore((s) => s.openclawProviders.togglePlugin);
  const updatePluginConfig = useStore((s) => s.openclawProviders.updatePluginConfig);
  const uninstallPlugin = useStore((s) => s.openclawProviders.uninstallPlugin);

  const [configJson, setConfigJson] = useState('{}');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible || !plugin) return;
    setConfigJson(JSON.stringify(entryConfig?.config ?? {}, null, 2));
  }, [visible, plugin, entryConfig]);

  if (!plugin) return null;

  const isEnabled = plugin.enabled === true || entryConfig?.enabled === true;

  const handleToggle = async () => {
    setBusy(true);
    try {
      await togglePlugin(plugin.id, !isEnabled);
      onClose();
    } catch (err: unknown) {
      Alert.alert('Gagal Mengubah Status', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async () => {
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(configJson || '{}');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('Config harus berupa JSON object');
      }
      parsed = raw as Record<string, unknown>;
    } catch (err: unknown) {
      Alert.alert('JSON Tidak Valid', err instanceof Error ? err.message : String(err));
      return;
    }

    setBusy(true);
    try {
      await updatePluginConfig(plugin.id, { enabled: isEnabled, config: parsed });
      onClose();
    } catch (err: unknown) {
      Alert.alert('Gagal Menyimpan Config', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUninstall = () => {
    Alert.alert('Uninstall Plugin', `Hapus plugin "${plugin.name || plugin.id}"?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Uninstall',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await uninstallPlugin(plugin.id);
            onClose();
          } catch (err: unknown) {
            Alert.alert('Gagal Uninstall', err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <InTreeBottomSheet visible={visible} onClose={onClose}>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{plugin.name || plugin.id}</Text>
        <Text style={styles.meta}>
          ID: {plugin.id} · v{plugin.version || '?'} · {plugin.runtime?.state || plugin.state || 'unknown'}
        </Text>
        {plugin.description ? <Text style={styles.desc}>{plugin.description}</Text> : null}

        <AppInput
          label="Plugin Config (JSON)"
          variant="mono"
          multiline
          numberOfLines={6}
          style={styles.monoArea}
          value={configJson}
          onChangeText={setConfigJson}
          autoCapitalize="none"
        />

        <AppButton label="Simpan Config" variant="magenta" loading={busy} onPress={handleSaveConfig} />
        <View style={styles.actionRow}>
          <AppButton
            label={isEnabled ? 'Disable' : 'Enable'}
            variant="secondary"
            loading={busy}
            onPress={handleToggle}
            style={styles.halfBtn}
          />
          {plugin.origin !== 'bundled' ? (
            <AppButton
              label="Uninstall"
              variant="danger"
              loading={busy}
              onPress={handleUninstall}
              style={styles.halfBtn}
            />
          ) : null}
        </View>
      </ScrollView>
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 500 },
  title: { color: COLORS.textPrimary, fontSize: 19, fontFamily: FONTS.bold },
  meta: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginTop: 2, marginBottom: SPACING.sm },
  desc: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONTS.regular, marginBottom: SPACING.md },
  monoArea: { minHeight: 120, maxHeight: 200 },
  actionRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
  halfBtn: { flex: 1 },
});
