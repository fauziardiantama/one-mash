import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { OpenClawPluginRecord } from '../../api';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import Icon from '../ui/Icon';
import OpenClawPluginSheet from './OpenClawPluginSheet';

export default function OpenClawPluginsSection() {
  const plugins = useStore((s) => s.openclawProviders.plugins);
  const pluginEntries = useStore((s) => s.openclawProviders.pluginEntries);
  const installPlugin = useStore((s) => s.openclawProviders.installPlugin);
  const reloadPlugins = useStore((s) => s.openclawProviders.reloadPlugins);
  const restartGateway = useStore((s) => s.openclawProviders.restartGateway);

  const [specInput, setSpecInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCatalog, setShowCatalog] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [selectedPlugin, setSelectedPlugin] = useState<OpenClawPluginRecord | null>(null);

  const visiblePlugins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plugins
      .filter((p) => {
        const isInstalled = p.installed === true || p.state !== 'not-installed';
        if (!showCatalog && !isInstalled) return false;
        if (!q) return true;
        return (
          p.id.toLowerCase().includes(q) ||
          (p.name || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [plugins, showCatalog, searchQuery]);

  const handleInstall = async () => {
    if (!specInput.trim()) {
      Alert.alert('Input Kurang', 'Masukkan nama paket npm / plugin spec (mis. @cavi-ai/antigravity).');
      return;
    }
    setInstalling(true);
    try {
      await installPlugin(specInput.trim());
      setSpecInput('');
      Alert.alert('Berhasil', 'Plugin berhasil di-install.');
    } catch (err: unknown) {
      Alert.alert('Gagal Install', err instanceof Error ? err.message : String(err));
    } finally {
      setInstalling(false);
    }
  };

  const handleReload = async () => {
    try {
      await reloadPlugins();
      Alert.alert('Berhasil', 'Plugin OpenClaw telah di-reload.');
    } catch (err: unknown) {
      Alert.alert('Gagal Reload', err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestartGateway = () => {
    Alert.alert('Restart Gateway', 'Restart OpenClaw Gateway sekarang?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Restart',
        onPress: async () => {
          try {
            await restartGateway();
            Alert.alert('Dikirim', 'Permintaan restart Gateway telah dikirim.');
          } catch (err: unknown) {
            Alert.alert('Gagal Restart', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  };

  return (
    <View>
      <AppInput
        label="Install Plugin Baru (npm / ClawHub)"
        variant="card"
        value={specInput}
        onChangeText={setSpecInput}
        placeholder="@cavi-ai/antigravity"
        autoCapitalize="none"
      />
      <View style={styles.topBtns}>
        <AppButton label="Install" variant="magenta" loading={installing} onPress={handleInstall} style={styles.flexBtn} />
        <AppButton label="Reload" variant="secondary" onPress={handleReload} style={styles.flexBtn} />
        <AppButton label="Restart" variant="secondary" onPress={handleRestartGateway} style={styles.flexBtn} />
      </View>

      <AppInput
        variant="pill"
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Cari plugin..."
        autoCapitalize="none"
      />

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, !showCatalog && styles.filterActive]}
          onPress={() => setShowCatalog(false)}>
          <Text style={[styles.filterText, !showCatalog && styles.filterTextActive]}>Terpasang</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, showCatalog && styles.filterActive]}
          onPress={() => setShowCatalog(true)}>
          <Text style={[styles.filterText, showCatalog && styles.filterTextActive]}>Semua Katalog</Text>
        </TouchableOpacity>
      </View>

      {visiblePlugins.map((pl) => {
        const entry = pluginEntries[pl.id];
        const enabled = pl.enabled === true || entry?.enabled === true;
        return (
          <TouchableOpacity
            key={pl.id}
            style={styles.card}
            activeOpacity={0.75}
            onPress={() => setSelectedPlugin(pl)}>
            <Icon name="layers" size={18} color={enabled ? COLORS.statusSuccess : COLORS.textMuted} />
            <View style={styles.info}>
              <Text style={styles.name}>{pl.name || pl.id}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {pl.id} · {enabled ? 'Aktif' : 'Nonaktif'} · {pl.runtime?.state || pl.state || ''}
              </Text>
            </View>
            <Icon name="chevron-right" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        );
      })}

      <OpenClawPluginSheet
        visible={selectedPlugin !== null}
        plugin={selectedPlugin}
        entryConfig={selectedPlugin ? pluginEntries[selectedPlugin.id] : undefined}
        onClose={() => setSelectedPlugin(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topBtns: { flexDirection: 'row', gap: SPACING.xs, marginBottom: SPACING.md },
  flexBtn: { flex: 1 },
  filterRow: { flexDirection: 'row', gap: SPACING.xs, marginBottom: SPACING.md },
  filterChip: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.pill, paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs },
  filterActive: { backgroundColor: COLORS.brandMagenta },
  filterText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.medium },
  filterTextActive: { color: COLORS.textPrimary },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.xl,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  info: { flex: 1, marginLeft: SPACING.md },
  name: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.bold },
  meta: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
});
