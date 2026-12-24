import { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import Icon from '../ui/Icon';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';
import ModelPickerModal from '../ui/ModelPickerModal';

export function DreamingSettingsCard({ onPress }: { onPress: () => void }) {
  const dreamingEnabled = useStore((s) => s.openclawProviders.dreamingEnabled);
  const dreamingModel = useStore((s) => s.openclawProviders.dreamingModel);

  const subtitle = !dreamingEnabled
    ? 'Nonaktif'
    : dreamingModel
      ? `Model khusus: ${dreamingModel}`
      : 'Ikut model default agen';

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <Icon name="clock" size={18} color={COLORS.brandPinkSoft} />
      <View style={styles.info}>
        <Text style={styles.cardTitle}>Memory Dreaming (memory-core)</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Icon name="edit-2" size={16} color={COLORS.textMuted} />
    </TouchableOpacity>
  );
}

interface SheetProps {
  visible: boolean;
  onClose: () => void;
}

export default function DreamingSettingsSheet({ visible, onClose }: SheetProps) {
  const dreamingEnabled = useStore((s) => s.openclawProviders.dreamingEnabled);
  const dreamingModel = useStore((s) => s.openclawProviders.dreamingModel);
  const saving = useStore((s) => s.openclawProviders.saving);
  const setDreamingConfig = useStore((s) => s.openclawProviders.setDreamingConfig);

  const [pickerOpen, setPickerOpen] = useState(false);

  const save = async (nextEnabled: boolean, nextModel: string) => {
    try {
      await setDreamingConfig(nextEnabled, nextModel);
    } catch (err: unknown) {
      Alert.alert('Gagal Simpan Dreaming', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <InTreeBottomSheet visible={visible && !pickerOpen} onClose={onClose}>
        <Text style={styles.sheetTitle}>Memory Dreaming (memory-core)</Text>

        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.label}>Aktifkan Dreaming</Text>
            <Text style={styles.meta}>Ringkas memori & DREAMS.md otomatis di latar belakang.</Text>
          </View>
          <Switch
            value={dreamingEnabled}
            disabled={saving}
            onValueChange={(val) => {
              save(val, dreamingModel).catch(() => {});
            }}
            trackColor={{ false: COLORS.surfaceControl, true: COLORS.brandPinkSoft }}
            thumbColor={COLORS.textPrimary}
          />
        </View>

        <Text style={[styles.label, styles.sectionGap]}>Model Dreaming</Text>
        <Text style={styles.meta}>
          Saat ini: {dreamingModel || 'Ikut model default agen'}
        </Text>

        <View style={styles.btnCol}>
          <AppButton
            label={dreamingModel ? 'Ganti Model Khusus' : 'Pilih Model Khusus'}
            variant="magenta"
            loading={saving}
            onPress={() => setPickerOpen(true)}
          />
          <AppButton
            label="Ikut Model Default Agen"
            variant="secondary"
            disabled={saving || !dreamingModel}
            onPress={() => {
              save(dreamingEnabled, '').catch(() => {});
            }}
          />
        </View>
      </InTreeBottomSheet>

      <ModelPickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        mode="single"
        title="Pilih Model Dreaming"
        subtitle="Pilih provider & model khusus untuk memory-core dreaming."
        selectedModel={dreamingModel}
        allowClear
        clearLabel="Ikut Model Default Agen"
        saving={saving}
        onConfirmSingle={(modelRef) => {
          setPickerOpen(false);
          save(dreamingEnabled, modelRef ?? '').catch(() => {});
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADII.xl,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  info: { flex: 1, marginLeft: SPACING.md },
  cardTitle: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.bold },
  meta: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 18, fontFamily: FONTS.bold, marginBottom: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md },
  rowText: { flex: 1, marginRight: SPACING.md },
  label: { color: COLORS.textPrimary, fontSize: 14, fontFamily: FONTS.bold },
  sectionGap: { marginTop: SPACING.xs },
  btnCol: { gap: SPACING.sm, marginTop: SPACING.md },
});
