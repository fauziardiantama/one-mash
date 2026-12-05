import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import Icon from '../ui/Icon';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function DefaultModelSheet({ visible, onClose }: Props) {
  const catalogModels = useStore((s) => s.openclawProviders.catalogModels);
  const currentPrimary = useStore((s) => s.openclawProviders.defaultPrimaryModel);
  const currentFallbacks = useStore((s) => s.openclawProviders.defaultFallbacks);
  const setDefaultModel = useStore((s) => s.openclawProviders.setDefaultModel);
  const saving = useStore((s) => s.openclawProviders.saving);

  const [primary, setPrimary] = useState(currentPrimary);
  const [fallbacks, setFallbacks] = useState<string[]>(currentFallbacks);

  useEffect(() => {
    if (!visible) return;
    setPrimary(currentPrimary);
    setFallbacks(currentFallbacks);
  }, [visible, currentPrimary, currentFallbacks]);

  const fullIds = catalogModels.map((m) =>
    m.provider && !m.id.includes('/') ? `${m.provider}/${m.id}` : m.id,
  );

  const toggleFallback = (id: string) => {
    if (id === primary) return;
    setFallbacks((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    if (!primary.trim()) {
      Alert.alert('Input Kurang', 'Pilih minimal 1 Primary Model.');
      return;
    }
    try {
      await setDefaultModel(
        primary,
        fallbacks.filter((f) => f !== primary),
      );
      onClose();
    } catch (err: unknown) {
      Alert.alert('Gagal Menyimpan', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <InTreeBottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.title}>Default Primary & Fallback Models</Text>
      <Text style={styles.hint}>Ketuk model untuk set Primary; ketuk + Fallback untuk cadangan.</Text>
      <ScrollView style={styles.scroll}>
        {fullIds.length === 0 ? (
          <Text style={styles.empty}>Belum ada model aktif di models.list.</Text>
        ) : (
          fullIds.map((id) => {
            const isPrimary = primary === id;
            const isFallback = fallbacks.includes(id);
            return (
              <View key={id} style={[styles.row, isPrimary && styles.rowActive]}>
                <TouchableOpacity style={styles.mainTap} onPress={() => setPrimary(id)}>
                  <Text style={styles.modelId} numberOfLines={1}>
                    {id}
                  </Text>
                  {isPrimary ? <Text style={styles.badge}>PRIMARY</Text> : null}
                </TouchableOpacity>
                {!isPrimary ? (
                  <TouchableOpacity
                    style={[styles.fbChip, isFallback && styles.fbChipActive]}
                    onPress={() => toggleFallback(id)}>
                    <Icon
                      name={isFallback ? 'check' : 'plus'}
                      size={12}
                      color={COLORS.textPrimary}
                    />
                    <Text style={styles.fbText}>Fallback</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
      <AppButton label="Simpan Default Model" variant="magenta" loading={saving} onPress={handleSave} />
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { color: COLORS.textPrimary, fontSize: 18, fontFamily: FONTS.bold, marginBottom: 4 },
  hint: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginBottom: SPACING.sm },
  empty: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, marginVertical: SPACING.md },
  scroll: { maxHeight: 340, marginBottom: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.sm, paddingHorizontal: SPACING.sm, borderRadius: RADII.lg, marginBottom: 4 },
  rowActive: { backgroundColor: COLORS.surfaceElevated },
  mainTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  modelId: { color: COLORS.textPrimary, fontSize: 13, fontFamily: FONTS.medium, flexShrink: 1 },
  badge: { color: COLORS.brandPinkSoft, fontSize: 10, fontFamily: FONTS.bold },
  fbChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.surfaceCard, borderRadius: RADII.pill, paddingHorizontal: SPACING.sm, paddingVertical: 4 },
  fbChipActive: { backgroundColor: COLORS.brandMagenta },
  fbText: { color: COLORS.textPrimary, fontSize: 11, fontFamily: FONTS.medium },
});
