import { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { KenariModel } from '../../api';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppInput from '../ui/AppInput';

function formatIdr(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 'Rp 0';
  const rounded = num >= 100 || num === 0 ? Math.round(num) : Number(num.toFixed(2));
  return `Rp ${rounded.toLocaleString('id-ID')}`;
}

interface KenariModelsCardProps {
  models: KenariModel[];
  totalCount: number;
  freeCount: number;
}

export default function KenariModelsCard({ models, totalCount, freeCount }: KenariModelsCardProps) {
  const [modelFilter, setModelFilter] = useState<'all' | 'free'>('all');
  const [modelQuery, setModelQuery] = useState('');
  const [showAllModels, setShowAllModels] = useState(false);

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (modelFilter === 'free' && !m.pricing.free) return false;
      if (!q) return true;
      return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.ownedBy.toLowerCase().includes(q);
    });
  }, [models, modelFilter, modelQuery]);

  const visibleModels = showAllModels ? filteredModels : filteredModels.slice(0, 8);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>
        Model ({totalCount}) • Gratis ({freeCount})
      </Text>

      <View style={styles.filterRow}>
        {(['all', 'free'] as const).map((f) => {
          const active = modelFilter === f;
          return (
            <TouchableOpacity
              key={f}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setModelFilter(f)}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f === 'all' ? 'Semua' : ':free'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <AppInput
        variant="card"
        placeholder="Cari model (mis. qwen, claude, glm)..."
        value={modelQuery}
        onChangeText={setModelQuery}
        autoCapitalize="none"
      />

      {visibleModels.map((m) => (
        <View key={m.id} style={styles.listRow}>
          <View style={styles.flex1}>
            <Text style={styles.listTitle}>{m.name}</Text>
            <Text style={styles.urlText}>{m.id}</Text>
            <Text style={styles.metaText}>
              {m.pricing.free
                ? 'Gratis (Rp 0)'
                : `In ${formatIdr(m.pricing.inputIdrPer1M)} • Out ${formatIdr(m.pricing.outputIdrPer1M)} / 1M`}
              {m.pricing.cacheReadIdrPer1M != null ? ` • Cache ${formatIdr(m.pricing.cacheReadIdrPer1M)}` : ''}
            </Text>
          </View>
        </View>
      ))}

      {filteredModels.length > 8 ? (
        <TouchableOpacity style={styles.moreBtn} onPress={() => setShowAllModels((v) => !v)}>
          <Text style={styles.linkText}>
            {showAllModels ? 'Tampilkan lebih sedikit' : `Lihat semua (${filteredModels.length} model)`}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.xxl,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  cardTitle: { color: COLORS.textPrimary, fontSize: 16, fontFamily: FONTS.bold, marginBottom: SPACING.sm },
  metaText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginBottom: 3 },
  urlText: { color: COLORS.statusInfo, fontSize: 11, fontFamily: FONTS.mono, marginTop: 2 },
  linkText: { color: COLORS.brandPinkSoft, fontSize: 12, fontFamily: FONTS.bold },
  flex1: { flex: 1 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  listTitle: { color: COLORS.textPrimary, fontSize: 13, fontFamily: FONTS.medium },
  filterRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.sm },
  filterPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceCard,
  },
  filterPillActive: { backgroundColor: COLORS.surfaceControl },
  filterText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.bold },
  filterTextActive: { color: COLORS.textPrimary },
  moreBtn: { alignItems: 'center', paddingTop: SPACING.md },
});
