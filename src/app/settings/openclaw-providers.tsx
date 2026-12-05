import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AddOpenClawProviderSheet from '../../components/settings/AddOpenClawProviderSheet';
import CustomProviderSheet from '../../components/settings/CustomProviderSheet';
import DefaultModelSheet from '../../components/settings/DefaultModelSheet';
import OpenClawLoginWizardSheet from '../../components/settings/OpenClawLoginWizardSheet';
import AppButton from '../../components/ui/AppButton';
import AppInput from '../../components/ui/AppInput';
import FloatingHeader from '../../components/ui/FloatingHeader';
import Icon from '../../components/ui/Icon';
import InTreeBottomSheet from '../../components/ui/InTreeBottomSheet';
import ScreenShell from '../../components/ui/ScreenShell';
import { useStore } from '../../store';
import { COLORS, FONTS, LAYOUT, RADII, SPACING } from '../../theme';

export default function OpenClawProvidersScreen() {
  const router = useRouter();
  const [headerHeight, setHeaderHeight] = useState<number>(LAYOUT.headerDefaultHeight);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [apiKeyTarget, setApiKeyTarget] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [defaultSheetOpen, setDefaultSheetOpen] = useState(false);

  const customProviders = useStore((s) => s.openclawProviders.customProviders);
  const authProviders = useStore((s) => s.openclawProviders.authProviders);
  const capabilities = useStore((s) => s.openclawProviders.providerCapabilities);
  const catalogModels = useStore((s) => s.openclawProviders.catalogModels);
  const defaultPrimary = useStore((s) => s.openclawProviders.defaultPrimaryModel);
  const defaultFallbacks = useStore((s) => s.openclawProviders.defaultFallbacks);
  const loading = useStore((s) => s.openclawProviders.loading);
  const error = useStore((s) => s.openclawProviders.error);
  const loadAll = useStore((s) => s.openclawProviders.loadAll);
  const setApiKey = useStore((s) => s.openclawProviders.setApiKey);
  const refreshAuth = useStore((s) => s.openclawProviders.refreshAuth);
  const logoutAuth = useStore((s) => s.openclawProviders.logoutAuth);
  const probeProvider = useStore((s) => s.openclawProviders.probeProvider);
  const startAuthLogin = useStore((s) => s.openclawProviders.startAuthLogin);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const customIds = Object.keys(customProviders);
  const capabilityMap = new Map(capabilities.map((c) => [c.provider, c]));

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

  const handleRefresh = async (provider: string) => {
    try {
      await refreshAuth(provider);
      Alert.alert('Berhasil', `Auth ${provider} diperbarui.`);
    } catch (err: unknown) {
      Alert.alert('Gagal Refresh', err instanceof Error ? err.message : String(err));
    }
  };

  const handleLogout = (provider: string) => {
    Alert.alert('Logout Provider', `Hapus autentikasi aktif untuk "${provider}"?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            await logoutAuth(provider);
          } catch (err: unknown) {
            Alert.alert('Gagal Logout', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  };

  return (
    <ScreenShell>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: headerHeight }]}>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity style={styles.defaultCard} onPress={() => setDefaultSheetOpen(true)}>
          <Icon name="zap" size={18} color={COLORS.brandPinkSoft} />
          <View style={styles.info}>
            <Text style={styles.cardTitle}>Default Model ({catalogModels.length} tersedia)</Text>
            <Text style={styles.meta} numberOfLines={1}>
              Primary: {defaultPrimary || '(belum diset)'}
              {defaultFallbacks.length > 0 ? ` · +${defaultFallbacks.length} fallback` : ''}
            </Text>
          </View>
          <Icon name="edit-2" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>

        <AppButton
          label="+ Tambah Provider (Built-in / Copilot / Custom)"
          variant="magenta"
          loading={loading}
          onPress={() => setAddSheetOpen(true)}
          style={styles.addBtn}
        />

        <Text style={styles.sectionTitle}>Active Built-in & Auth Providers ({authProviders.length})</Text>
        {authProviders.length === 0 ? (
          <Text style={styles.empty}>Belum ada provider auth aktif. Ketuk + Tambah Provider.</Text>
        ) : (
          authProviders.map((ap) => {
            const cap = capabilityMap.get(ap.provider);
            const hasOAuth = (cap?.loginOptions?.length ?? 0) > 0;
            return (
              <View key={ap.provider} style={styles.card}>
                <Icon name="key" size={18} color={COLORS.brandPinkSoft} />
                <View style={styles.info}>
                  <Text style={styles.cardTitle}>{ap.displayName || ap.provider}</Text>
                  <Text style={styles.meta}>
                    Status: {ap.status || 'unknown'} · Source: {ap.apiKey?.source || 'profile'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.iconBtn} onPress={() => handleProbe(ap.provider)}>
                  <Icon name="activity" size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
                {hasOAuth ? (
                  <TouchableOpacity style={styles.iconBtn} onPress={() => handleRefresh(ap.provider)}>
                    <Icon name="refresh-cw" size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                ) : null}
                {cap?.apiKeySupported !== false ? (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => {
                      setApiKeyTarget(ap.provider);
                      setApiKeyInput('');
                    }}>
                    <Icon name="edit-2" size={16} color={COLORS.brandPinkSoft} />
                  </TouchableOpacity>
                ) : null}
                {ap.status !== 'static' ? (
                  <TouchableOpacity style={styles.iconBtn} onPress={() => handleLogout(ap.provider)}>
                    <Icon name="trash-2" size={16} color={COLORS.statusDangerAlt} />
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          })
        )}

        <Text style={styles.sectionTitle}>Custom Endpoint Providers ({customIds.length})</Text>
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
                  setEditingCustomId(id);
                  setCustomSheetOpen(true);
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
      </ScrollView>

      <FloatingHeader
        title="OpenClaw Providers"
        leftIcon="chevron-left"
        onLeftPress={() => router.back()}
        onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
      />

      <AddOpenClawProviderSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        onPickCustom={() => {
          setEditingCustomId(null);
          setCustomSheetOpen(true);
        }}
        onPickApiKey={(provider) => {
          setApiKeyTarget(provider);
          setApiKeyInput('');
        }}
        onPickLogin={(opt) => startAuthLogin(opt.id, opt.label)}
      />

      <CustomProviderSheet
        visible={customSheetOpen}
        editingId={editingCustomId}
        initialConfig={editingCustomId ? customProviders[editingCustomId] : undefined}
        onClose={() => setCustomSheetOpen(false)}
      />

      <OpenClawLoginWizardSheet />

      <DefaultModelSheet
        visible={defaultSheetOpen}
        onClose={() => setDefaultSheetOpen(false)}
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
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxxl },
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
});
