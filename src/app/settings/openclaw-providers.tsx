import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { UnifiedOpenClawProvider } from '../../api';
import AddOpenClawProviderSheet from '../../components/settings/AddOpenClawProviderSheet';
import DefaultModelSheet from '../../components/settings/DefaultModelSheet';
import EndpointProviderSheet from '../../components/settings/EndpointProviderSheet';
import OpenClawLoginWizardSheet from '../../components/settings/OpenClawLoginWizardSheet';
import AppButton from '../../components/ui/AppButton';
import AppInput from '../../components/ui/AppInput';
import FloatingHeader from '../../components/ui/FloatingHeader';
import Icon from '../../components/ui/Icon';
import InTreeBottomSheet from '../../components/ui/InTreeBottomSheet';
import ScreenShell from '../../components/ui/ScreenShell';
import { useStore } from '../../store';
import { COLORS, FONTS, LAYOUT, RADII, SPACING } from '../../theme';

function formatProviderSubtitle(item: UnifiedOpenClawProvider): string {
  const parts: string[] = [];
  if (item.authStatus?.status) {
    parts.push(`Auth: ${item.authStatus.status}`);
  }
  const modelTotal = item.modelCount || item.endpointConfig?.models?.length || 0;
  if (modelTotal > 0) {
    parts.push(`${modelTotal} model`);
  }
  if (item.endpointConfig?.baseUrl) {
    parts.push(item.endpointConfig.baseUrl);
  }
  return parts.join(' · ') || 'Configured';
}

export default function OpenClawProvidersScreen() {
  const router = useRouter();
  const [headerHeight, setHeaderHeight] = useState<number>(LAYOUT.headerDefaultHeight);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [endpointSheetOpen, setEndpointSheetOpen] = useState(false);
  const [endpointTargetId, setEndpointTargetId] = useState<string | null>(null);
  const [apiKeyTarget, setApiKeyTarget] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [defaultSheetOpen, setDefaultSheetOpen] = useState(false);

  const configuredProviders = useStore((s) => s.openclawProviders.configuredProviders);
  const endpointProviders = useStore((s) => s.openclawProviders.endpointProviders);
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

  const openEndpointEditor = (id: string | null) => {
    setEndpointTargetId(id);
    setEndpointSheetOpen(true);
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
          label="+ Tambah Provider"
          variant="magenta"
          loading={loading}
          onPress={() => setAddSheetOpen(true)}
          style={styles.addBtn}
        />

        <Text style={styles.sectionTitle}>
          Configured Providers ({configuredProviders.length})
        </Text>
        {configuredProviders.length === 0 ? (
          <Text style={styles.empty}>Belum ada provider terkonfigurasi. Ketuk + Tambah Provider.</Text>
        ) : (
          configuredProviders.map((item) => {
            const hasOAuth = (item.capability?.loginOptions?.length ?? 0) > 0;
            const canApiKey = item.capability?.apiKeySupported !== false;
            const canLogout =
              Boolean(item.authStatus) &&
              item.authStatus?.status !== 'static' &&
              (item.authStatus?.profiles?.length ?? 0) > 0;
            return (
              <View key={item.id} style={styles.card}>
                <Icon
                  name={item.endpointConfig ? 'cpu' : 'key'}
                  size={18}
                  color={COLORS.brandPinkSoft}
                />
                <View style={styles.info}>
                  <Text style={styles.cardTitle}>{item.displayName}</Text>
                  <Text style={styles.meta} numberOfLines={2}>
                    {formatProviderSubtitle(item)}
                  </Text>
                </View>
                <TouchableOpacity style={styles.iconBtn} onPress={() => handleProbe(item.id)}>
                  <Icon name="activity" size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
                {hasOAuth ? (
                  <TouchableOpacity style={styles.iconBtn} onPress={() => handleRefresh(item.id)}>
                    <Icon name="refresh-cw" size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                ) : null}
                {canApiKey && !item.endpointConfig ? (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => {
                      setApiKeyTarget(item.id);
                      setApiKeyInput('');
                    }}>
                    <Icon name="key" size={16} color={COLORS.brandPinkSoft} />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.iconBtn} onPress={() => openEndpointEditor(item.id)}>
                  <Icon name="sliders" size={16} color={COLORS.brandPinkSoft} />
                </TouchableOpacity>
                {canLogout ? (
                  <TouchableOpacity style={styles.iconBtn} onPress={() => handleLogout(item.id)}>
                    <Icon name="trash-2" size={16} color={COLORS.statusDangerAlt} />
                  </TouchableOpacity>
                ) : null}
              </View>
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
        onPickEndpoint={openEndpointEditor}
        onPickApiKey={(provider) => {
          setApiKeyTarget(provider);
          setApiKeyInput('');
        }}
        onPickLogin={(opt) => startAuthLogin(opt.id, opt.label)}
      />

      <EndpointProviderSheet
        visible={endpointSheetOpen}
        targetId={endpointTargetId}
        initialConfig={endpointTargetId ? endpointProviders[endpointTargetId] : undefined}
        isExistingEndpoint={Boolean(endpointTargetId && endpointProviders[endpointTargetId])}
        onClose={() => setEndpointSheetOpen(false)}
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
