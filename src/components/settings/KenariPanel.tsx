import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import Icon from '../ui/Icon';
import KenariModelsCard from './KenariModelsCard';

function formatIdr(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 'Rp 0';
  const rounded = num >= 100 || num === 0 ? Math.round(num) : Number(num.toFixed(2));
  return `Rp ${rounded.toLocaleString('id-ID')}`;
}

export default function KenariPanel() {
  const kenari = useStore((s) => s.providers.kenari);
  const kenariKeys = useStore((s) => s.providers.kenariKeys);
  const plans = useStore((s) => s.providers.kenariPlans);
  const packs = useStore((s) => s.providers.kenariPacks);
  const models = useStore((s) => s.providers.kenariModels);
  const usageDaily = useStore((s) => s.providers.kenariUsageDaily);
  const perToolKeys = useStore((s) => s.providers.kenariPerToolKeys);
  const loading = useStore((s) => s.providers.loading);
  const loadProviders = useStore((s) => s.providers.loadProviders);
  const loadKenariDetails = useStore((s) => s.providers.loadKenariDetails);
  const addKenariKey = useStore((s) => s.providers.addKenariKey);
  const activateKenariKey = useStore((s) => s.providers.activateKenariKey);
  const deleteKenariKey = useStore((s) => s.providers.deleteKenariKey);
  const createKenariTopup = useStore((s) => s.providers.createKenariTopup);
  const checkKenariPayment = useStore((s) => s.providers.checkKenariPayment);

  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [adding, setAdding] = useState(false);
  const [topupAmount, setTopupAmount] = useState('50000');
  const [topupBusy, setTopupBusy] = useState(false);
  const [lastPayment, setLastPayment] = useState<Record<string, unknown> | null>(null);
  const [showDaily, setShowDaily] = useState(false);

  useEffect(() => {
    loadKenariDetails().catch(() => {});
  }, [loadKenariDetails]);

  const activeDaily = usageDaily.filter((d) => d.requests > 0 || d.costIdr > 0);
  const errorEntries = Object.entries(kenari?.errors ?? {});

  const handleAddKey = async () => {
    if (!apiKey.trim()) {
      Alert.alert('Input Kurang', 'API key Kenari (kn-...) wajib diisi.');
      return;
    }
    setAdding(true);
    try {
      await addKenariKey(label.trim() || 'Kenari Key', apiKey.trim());
      setLabel('');
      setApiKey('');
    } catch (err: unknown) {
      Alert.alert('Gagal Tambah Key', err instanceof Error ? err.message : String(err));
    } finally {
      setAdding(false);
    }
  };

  const handleTopup = async () => {
    const amount = Number(topupAmount.replace(/[^\d]/g, ''));
    if (!Number.isFinite(amount) || amount < 10_000) {
      Alert.alert('Nominal Kurang', 'Minimal top-up QRIS adalah Rp 10.000.');
      return;
    }
    setTopupBusy(true);
    try {
      const res = await createKenariTopup(amount);
      setLastPayment(res);
      Alert.alert('Invoice QRIS Dibuat', `ID: ${String(res.id ?? res.payment_id ?? '-')}`);
    } catch (err: unknown) {
      Alert.alert('Top-Up Gagal', err instanceof Error ? err.message : String(err));
    } finally {
      setTopupBusy(false);
    }
  };

  const handleCheckPayment = async () => {
    const pid = String(lastPayment?.id ?? lastPayment?.payment_id ?? '');
    if (!pid) return;
    setTopupBusy(true);
    try {
      const res = await checkKenariPayment(pid);
      setLastPayment(res);
      if (String(res.status ?? '').toLowerCase() === 'paid') await loadProviders();
    } catch (err: unknown) {
      Alert.alert('Cek Pembayaran Gagal', err instanceof Error ? err.message : String(err));
    } finally {
      setTopupBusy(false);
    }
  };

  const balance = kenari?.balance;
  const quota = kenari?.quota;
  const usage = kenari?.usage;

  return (
    <View>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Saldo & Kuota Kenari</Text>
          <TouchableOpacity
            onPress={() => {
              loadProviders().catch(() => {});
              loadKenariDetails(true).catch(() => {});
            }}>
            <Icon name="refresh-cw" size={18} color={COLORS.brandPinkSoft} />
          </TouchableOpacity>
        </View>
        <Text style={styles.balanceText}>{formatIdr(balance?.availableIdr)}</Text>
        <Text style={styles.metaText}>
          Total: {formatIdr(balance?.balanceIdr)} • Ditahan: {formatIdr(balance?.reservedIdr)}
        </Text>
        <Text style={styles.metaText}>
          Key Aktif: {kenari?.activeKey ? `${kenari.activeKey.label} (${kenari.activeKey.maskedKey})` : 'Belum ada'}
        </Text>
        <Text style={styles.metaText}>
          Paket: {quota?.plan ? String(quota.plan.name ?? 'Aktif') : 'Tidak ada (PAYG / :free)'}
          {quota?.alertPct != null ? ` • Alert ${quota.alertPct}%` : ''}
        </Text>
        <Text style={styles.urlText}>{kenari?.baseUrl ?? 'https://kenari.id/v1'}</Text>

        {quota?.windows && quota.windows.length > 0 ? (
          <View style={styles.sectionBlock}>
            {quota.windows.map((w, idx) => {
              const pct = Math.min(100, Math.max(0, Number(w.pct ?? 0)));
              return (
                <View key={`${w.label}-${idx}`} style={styles.quotaRow}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.quotaLabel}>{w.label}</Text>
                    <Text style={styles.quotaLabel}>
                      {w.usedIdr != null && w.limitIdr != null ? `${formatIdr(w.usedIdr)} / ${formatIdr(w.limitIdr)}` : `${pct.toFixed(0)}%`}
                    </Text>
                  </View>
                  <View style={styles.progressBg}>
                    <View style={[styles.progressFill, { width: `${pct}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {errorEntries.length > 0 ? (
          <View style={styles.errorBanner}>
            {errorEntries.map(([k, msg]) => (
              <Text key={k} style={styles.errorBannerText}>{k}: {msg}</Text>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Pemakaian (30 Hari)</Text>
          <TouchableOpacity onPress={() => setShowDaily((v) => !v)}>
            <Text style={styles.linkText}>{showDaily ? 'Tutup Harian' : 'Lihat Harian'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.metaText}>
          Request: {usage?.total.requests ?? 0} • Biaya: {formatIdr(usage?.total.costIdr)} (Katalog: {formatIdr(usage?.total.catalogIdr)})
        </Text>
        <Text style={styles.metaText}>
          Token: {(usage?.total.promptTokens ?? 0).toLocaleString('id-ID')} in • {(usage?.total.completionTokens ?? 0).toLocaleString('id-ID')} out • {(usage?.total.cachedPromptTokens ?? 0).toLocaleString('id-ID')} cache
        </Text>
        {showDaily ? (
          <View style={styles.sectionBlock}>
            {activeDaily.length === 0 ? (
              <Text style={styles.emptyText}>Belum ada pemakaian pada periode ini.</Text>
            ) : (
              activeDaily.map((d) => (
                <View key={d.date} style={styles.listRow}>
                  <Text style={styles.listTitle}>{d.date}</Text>
                  <Text style={styles.metaText}>{d.requests} req • {formatIdr(d.costIdr)}</Text>
                </View>
              ))
            )}
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Paket Langganan ({plans.length}) & Packs ({packs.length})</Text>
        {plans.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada data paket. Pastikan key aktif.</Text>
        ) : (
          plans.map((p) => (
            <View key={p.id} style={styles.listRow}>
              <View style={styles.flex1}>
                <Text style={styles.listTitle}>{p.name} {p.current ? '• Aktif' : ''}</Text>
                <Text style={styles.metaText}>{formatIdr(p.priceIdr)}/bln</Text>
              </View>
              <Text style={styles.badgeText}>{p.current ? 'Current' : p.isUpgrade ? 'Upgrade' : 'Plan'}</Text>
            </View>
          ))
        )}
        {packs.map((pk) => (
          <View key={pk.id} style={styles.listRow}>
            <View style={styles.flex1}>
              <Text style={styles.listTitle}>{pk.name}</Text>
              <Text style={styles.metaText}>{formatIdr(pk.priceIdr)} • {pk.models.length} model • Sisa beli: {pk.canBuy}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Top-Up Saldo (QRIS)</Text>
        <AppInput variant="card" placeholder="Nominal IDR (min 10000)" keyboardType="numeric" value={topupAmount} onChangeText={setTopupAmount} />
        <View style={styles.btnRow}>
          <AppButton label="Buat Invoice QRIS" variant="magenta" loading={topupBusy} disabled={loading || !kenari?.configured} onPress={handleTopup} style={styles.flex1} />
          {lastPayment ? <AppButton label="Cek Status" variant="secondary" loading={topupBusy} onPress={handleCheckPayment} style={styles.flex1} /> : null}
        </View>
        {lastPayment ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>Status: {String(lastPayment.status ?? 'pending')} • ID: {String(lastPayment.id ?? lastPayment.payment_id ?? '-')}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Kenari API Keys ({kenariKeys.length})</Text>
        {kenariKeys.map((k) => (
          <View key={k.id} style={styles.keyRow}>
            <View style={styles.flex1}>
              <Text style={styles.listTitle}>{k.label}</Text>
              <Text style={styles.metaText}>{k.maskedKey} • {k.status}</Text>
            </View>
            <View style={styles.keyActions}>
              {k.status !== 'active' ? (
                <TouchableOpacity onPress={() => activateKenariKey(k.id).catch(() => {})}>
                  <Icon name="check-square" size={18} color={COLORS.statusInfo} />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => deleteKenariKey(k.id).catch(() => {})}>
                <Icon name="trash-2" size={18} color={COLORS.statusDangerAlt} />
              </TouchableOpacity>
            </View>
          </View>
        ))}
        <AppInput label="Tambah Kenari Key" variant="card" placeholder="Label (mis. Kenari Utama)" value={label} onChangeText={setLabel} />
        <AppInput variant="card" placeholder="kn-..." value={apiKey} onChangeText={setApiKey} autoCapitalize="none" secureTextEntry />
        <AppButton label="Simpan Key" variant="secondary" loading={adding} onPress={handleAddKey} />
        {perToolKeys && !perToolKeys.supported ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>Per-tool keys Kenari: {perToolKeys.reason ?? 'hanya tersedia via kenari login CLI'}</Text>
          </View>
        ) : null}
      </View>

      <KenariModelsCard models={models} totalCount={kenari?.modelsCount ?? models.length} freeCount={kenari?.freeModelsCount ?? 0} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.xxl, padding: SPACING.lg, marginBottom: SPACING.lg },
  cardTitle: { color: COLORS.textPrimary, fontSize: 16, fontFamily: FONTS.bold, marginBottom: SPACING.sm },
  balanceText: { color: COLORS.textPrimary, fontSize: 28, fontFamily: FONTS.bold, marginBottom: 4 },
  metaText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginBottom: 3 },
  emptyText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, fontStyle: 'italic' },
  urlText: { color: COLORS.statusInfo, fontSize: 11, fontFamily: FONTS.mono, marginTop: 2 },
  linkText: { color: COLORS.brandPinkSoft, fontSize: 12, fontFamily: FONTS.bold },
  badgeText: { color: COLORS.brandPinkSoft, fontSize: 11, fontFamily: FONTS.bold },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex1: { flex: 1 },
  sectionBlock: { marginTop: SPACING.sm },
  quotaRow: { marginBottom: SPACING.sm },
  quotaLabel: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.medium, marginBottom: 4 },
  progressBg: { height: 6, backgroundColor: COLORS.surfaceCard, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: COLORS.brandPinkSoft },
  infoBanner: { backgroundColor: COLORS.brandBlueTint, borderRadius: RADII.md, padding: SPACING.sm, marginTop: SPACING.sm },
  infoBannerText: { color: COLORS.statusInfo, fontSize: 12, fontFamily: FONTS.medium },
  errorBanner: { backgroundColor: COLORS.statusDangerBg, borderRadius: RADII.md, padding: SPACING.sm, marginTop: SPACING.sm },
  errorBannerText: { color: COLORS.statusDanger, fontSize: 12, fontFamily: FONTS.medium },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.divider },
  listTitle: { color: COLORS.textPrimary, fontSize: 13, fontFamily: FONTS.medium },
  keyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.divider, marginBottom: SPACING.sm },
  keyActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
});
