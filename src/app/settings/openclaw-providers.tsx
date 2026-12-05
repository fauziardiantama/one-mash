import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { OpenClawPluginRecord } from '../../api';
import OpenClawPluginSheet from '../../components/settings/OpenClawPluginSheet';
import OpenClawPluginsSection from '../../components/settings/OpenClawPluginsSection';
import OpenClawProviderSheet from '../../components/settings/OpenClawProviderSheet';
import OpenClawSecretSheet from '../../components/settings/OpenClawSecretSheet';
import OpenClawSecretsSection from '../../components/settings/OpenClawSecretsSection';
import AppButton from '../../components/ui/AppButton';
import AppInput from '../../components/ui/AppInput';
import FloatingHeader from '../../components/ui/FloatingHeader';
import Icon from '../../components/ui/Icon';
import InTreeBottomSheet from '../../components/ui/InTreeBottomSheet';
import ScreenShell from '../../components/ui/ScreenShell';
import { useStore } from '../../store';
import { COLORS, FONTS, LAYOUT, RADII, SPACING } from '../../theme';

type TabKey = 'providers' | 'plugins' | 'secrets';

export default function OpenClawProvidersScreen() {
  const router = useRouter();
  const [headerHeight, setHeaderHeight] = useState<number>(LAYOUT.headerDefaultHeight);
  const [tab, setTab] = useState<TabKey>('providers');
  const [providerSheetOpen, setProviderSheetOpen] = useState(false);
  const [editingProviderId, setEditingProviderId] = useState<string | null>(null);
  const [apiKeyTarget, setApiKeyTarget] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [defaultSheetOpen, setDefaultSheetOpen] = useState(false);
  const [selectedPlugin, setSelectedPlugin] = useState<OpenClawPluginRecord | null>(null);
  const [secretSheetOpen, setSecretSheetOpen] = useState(false);

  const customProviders = useStore((s) => s.openclawProviders.customProviders);
  const pluginEntries = useStore((s) => s.openclawProviders.pluginEntries);
  const authProviders = useStore((s) => s.openclawProviders.authProviders);
  const catalogModels = useStore((s) => s.openclawProviders.catalogModels);
  const defaultPrimary = useStore((s) => s.openclawProviders.defaultPrimaryModel);
  const defaultFallbacks = useStore((s) => s.openclawProviders.defaultFallbacks);
  const loading = useStore((s) => s.openclawProviders.loading);
  const error = useStore((s) => s.openclawProviders.error);
  const loadAll = useStore((s) => s.openclawProviders.loadAll);
  const setApiKey = useStore((s) => s.openclawProviders.setApiKey);
  const setDefaultModel = useStore((s) => s.openclawProviders.setDefaultModel);
  const probeProvider = useStore((s) => s.openclawProviders.probeProvider);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const customIds = Object.keys(customProviders);

  const handleSaveApiKey = async () => {
    if (!apiKeyTarget || !apiKeyInput.trim()) return;
    try {
      await setApiKey(apiKeyTarget, apiKeyInput.trim());
      setApiKeyTarget(null);
      setApiKeyInput('');
    } catch (err: unknown) {
      Alert.alert('Gagal Set API Key', err instanceof Error ? err.message : String(err));
    }
  };

  const handleProbe = async (provider: string) => {
    try {
      const res = await probeProvider(provider);
      Alert.alert(`Probe: ${provider}`, JSON.stringify(res, null, 2));
    } catch (err: unknown) {
      Alert.alert(`Probe Gagal: ${provider}`, err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickPrimary = async (modelId: string) => {
    try {
      await setDefaultModel(modelId, defaultFallbacks.filter((f) => f !== modelId));
      setDefaultSheetOpen(false);
    } catch (err: unknown) {
      Alert.alert('Gagal Mengatur Model Default', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <ScreenShell>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: headerHeight }]}>
        <View style={styles.tabRow}>
          {(['providers', 'plugins', 'secrets'] as const).map((key) => {
            const active = tab === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => setTab(key)}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {key === 'providers' ? 'Providers' : key === 'plugins' ? 'Plugins' : 'Secrets'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {tab === 'providers' ? (
          <View>
            <TouchableOpacity style={styles.defaultCard} onPress={() => setDefaultSheetOpen(true)}>
              <Icon name="zap" size={18} color={COLORS.brandPinkSoft} />
              <View style={styles.info}>
                <Text style={styles.cardTitle}>Default Model</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  Primary: {defaultPrimary || '(belum diset)'}
                </Text>
              </View>
              <Icon name="edit-2" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>

            <AppButton
              label="Tambah Custom Provider"
              variant="magenta"
              loading={loading}
              onPress={() => {
                setEditingProviderId(null);
                setProviderSheetOpen(true);
              }}
              style={styles.addBtn}
            />

            <Text style={styles.sectionTitle}>Custom Providers ({customIds.length})</Text>
            {customIds.length === 0 ? (
              <Text style={styles.empty}>Belum ada custom provider di models.providers.</Text>
            ) : (
              customIds.map((id) => {
                const cfg = customProviders[id];
                const count = Array.isArray(cfg?.models) ? cfg.models.length : 0;
                return (
                  <TouchableOpacity
                    key={id}
                    style={styles.card}
                    onPress={() => {
                      setEditingProviderId(id);
                      setProviderSheetOpen(true);
                    }}>
                    <Icon name="cpu" size={18} color={COLORS.brandPinkSoft} />
                    <View style={styles.info}>
                      <Text style={styles.cardTitle}>{id}</Text>
                      <Text style={styles.meta} numberOfLines={1}>
                        {cfg?.api || 'openai-completions'} · {count} model · {cfg?.baseUrl || '-'}
                      </Text>
                    </View>
                    <Icon name="chevron-right" size={18} color={COLORS.textMuted} />
                  </TouchableOpacity>
                );
              })
            )}

            <Text style={styles.sectionTitle}>Auth & Built-in Providers ({authProviders.length})</Text>
            {authProviders.map((ap) => (
              <View key={ap.provider} style={styles.card}>
                <Icon name="key" size={18} color={COLORS.textSecondary} />
                <View style={styles.info}>
                  <Text style={styles.cardTitle}>{ap.displayName || ap.provider}</Text>
                  <Text style={styles.meta}>
                    Status: {ap.status || 'unknown'} · Source: {ap.apiKey?.source || '-'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.iconBtn} onPress={() => handleProbe(ap.provider)}>
                  <Icon name="activity" size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => {
                    setApiKeyTarget(ap.provider);
                    setApiKeyInput('');
                  }}>
                  <Icon name="edit-2" size={16} color={COLORS.brandPinkSoft} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : null}

        {tab === 'plugins' ? <OpenClawPluginsSection onSelectPlugin={setSelectedPlugin} /> : null}
        {tab === 'secrets' ? <OpenClawSecretsSection onOpenAdd={() => setSecretSheetOpen(true)} /> : null}
      </ScrollView>

      <FloatingHeader
        title="OpenClaw Providers"
        leftIcon="chevron-left"
        onLeftPress={() => router.back()}
        onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
      />

      <OpenClawProviderSheet
        visible={providerSheetOpen}
        editingId={editingProviderId}
        initialConfig={editingProviderId ? customProviders[editingProviderId] : undefined}
        onClose={() => setProviderSheetOpen(false)}
      />

      <OpenClawPluginSheet
        visible={selectedPlugin !== null}
        plugin={selectedPlugin}
        entryConfig={selectedPlugin ? pluginEntries[selectedPlugin.id] : undefined}
        onClose={() => setSelectedPlugin(null)}
      />

      <OpenClawSecretSheet
        visible={secretSheetOpen}
        onClose={() => setSecretSheetOpen(false)}
      />

      <InTreeBottomSheet visible={apiKeyTarget !== null} onClose={() => setApiKeyTarget(null)}>
        <Text style={styles.sheetTitle}>Set API Key: {apiKeyTarget}</Text>
        <AppInput
          label="API Key"
          variant="card"
          value={apiKeyInput}
          onChangeText={setApiKeyInput}
          placeholder="sk-..."
          secureTextEntry
          autoCapitalize="none"
        />
        <AppButton label="Simpan Key" variant="magenta" onPress={handleSaveApiKey} />
      </InTreeBottomSheet>

      <InTreeBottomSheet visible={defaultSheetOpen} onClose={() => setDefaultSheetOpen(false)}>
        <Text style={styles.sheetTitle}>Pilih Default Primary Model</Text>
        <ScrollView style={styles.modelScroll}>
          {catalogModels.map((m) => {
            const fullId = m.provider && !m.id.includes('/') ? `${m.provider}/${m.id}` : m.id;
            const active = defaultPrimary === fullId;
            return (
              <TouchableOpacity
                key={fullId}
                style={[styles.modelRow, active && styles.modelRowActive]}
                onPress={() => handlePickPrimary(fullId)}>
                <Text style={styles.cardTitle}>{fullId}</Text>
                {active ? <Icon name="check" size={16} color={COLORS.brandPinkSoft} /> : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </InTreeBottomSheet>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxxl },
  tabRow: { flexDirection: 'row', backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.pill, padding: 4, marginBottom: SPACING.md },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: SPACING.sm, borderRadius: RADII.pill },
  tabBtnActive: { backgroundColor: COLORS.brandMagenta },
  tabText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.bold },
  tabTextActive: { color: COLORS.textPrimary },
  errorText: { color: COLORS.statusDangerAlt, fontSize: 13, fontFamily: FONTS.medium, marginBottom: SPACING.sm },
  defaultCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceCard, borderRadius: RADII.xl, padding: SPACING.md, marginBottom: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  addBtn: { marginBottom: SPACING.lg },
  sectionTitle: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.bold, textTransform: 'uppercase', marginBottom: SPACING.sm, marginTop: SPACING.sm },
  empty: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, marginBottom: SPACING.md },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.xl, padding: SPACING.md, marginBottom: SPACING.sm },
  info: { flex: 1, marginLeft: SPACING.md },
  cardTitle: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.bold },
  meta: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
  iconBtn: { padding: SPACING.xs, marginLeft: SPACING.xs },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 18, fontFamily: FONTS.bold, marginBottom: SPACING.md },
  modelScroll: { maxHeight: 360 },
  modelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACING.md, paddingHorizontal: SPACING.sm, borderRadius: RADII.md },
  modelRowActive: { backgroundColor: COLORS.surfaceElevated },
});
