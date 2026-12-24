import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import ChipSelector from '../ui/ChipSelector';
import Icon from '../ui/Icon';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';
import ModelPickerModal from '../ui/ModelPickerModal';

export function SystemRuntimeSettingsCard({ onPress }: { onPress: () => void }) {
  const hbModel = useStore((s) => s.openclawProviders.heartbeatModel);
  const sysAgent = useStore((s) => s.openclawProviders.systemAgentId);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <Icon name="activity" size={18} color={COLORS.brandPinkSoft} />
      <View style={styles.info}>
        <Text style={styles.cardTitle}>Heartbeat & System Agent</Text>
        <Text style={styles.meta} numberOfLines={1}>
          HB: {hbModel || 'ikut default'} · Sys: {sysAgent || 'main'}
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

export default function SystemRuntimeSettingsSheet({ visible, onClose }: SheetProps) {
  const hbAgentId = useStore((s) => s.openclawProviders.heartbeatAgentId);
  const hbModel = useStore((s) => s.openclawProviders.heartbeatModel);
  const hbEvery = useStore((s) => s.openclawProviders.heartbeatEvery);
  const sysAgentId = useStore((s) => s.openclawProviders.systemAgentId);
  const saving = useStore((s) => s.openclawProviders.saving);
  const setHeartbeatConfig = useStore((s) => s.openclawProviders.setHeartbeatConfig);
  const setSystemAgentId = useStore((s) => s.openclawProviders.setSystemAgentId);
  const agents = useStore((s) => s.agents.list);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [everyInput, setEveryInput] = useState(hbEvery);

  useEffect(() => {
    setEveryInput(hbEvery);
  }, [hbEvery, visible]);

  const agentOptions = agents.length > 0
    ? agents.map((a) => ({ value: a.id, text: a.name || a.id }))
    : [
        { value: 'main', text: 'main' },
        { value: 'system-modal', text: 'System Agent (Modal)' },
      ];

  const saveHb = async (patch: { agentId?: string; model?: string; every?: string }) => {
    try {
      await setHeartbeatConfig(patch);
    } catch (err: unknown) {
      Alert.alert('Gagal Simpan Heartbeat', err instanceof Error ? err.message : String(err));
    }
  };

  const saveSys = async (agentId: string) => {
    try {
      await setSystemAgentId(agentId);
    } catch (err: unknown) {
      Alert.alert('Gagal Simpan System Agent', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <InTreeBottomSheet visible={visible && !pickerOpen} onClose={onClose}>
        <Text style={styles.sheetTitle}>Heartbeat & System Agent</Text>

        <Text style={styles.label}>Heartbeat Model</Text>
        <Text style={styles.meta}>
          Agen: {hbAgentId} · Model: {hbModel || 'Ikut model default agen'}
        </Text>
        <View style={styles.btnRow}>
          <AppButton
            label={hbModel ? 'Ganti Model' : 'Pilih Model'}
            variant="magenta"
            loading={saving}
            onPress={() => setPickerOpen(true)}
            style={styles.flex1}
          />
          <AppButton
            label="Ikut Default"
            variant="secondary"
            disabled={saving || !hbModel}
            onPress={() => {
              saveHb({ model: '' }).catch(() => {});
            }}
            style={styles.flex1}
          />
        </View>

        <View style={styles.sectionGap}>
          <AppInput
            label="Interval Heartbeat (opsional, mis. 30m)"
            variant="card"
            value={everyInput}
            onChangeText={setEveryInput}
            placeholder="Kosongkan untuk default"
            autoCapitalize="none"
          />
          <AppButton
            label="Simpan Interval"
            variant="secondary"
            loading={saving}
            onPress={() => {
              saveHb({ every: everyInput }).catch(() => {});
            }}
          />
        </View>

        <View style={styles.sectionGap}>
          <ChipSelector
            label="System Agent (hanya mendukung agentId)"
            options={agentOptions}
            selected={sysAgentId}
            onSelect={(id) => {
              saveSys(id).catch(() => {});
            }}
          />
          <Text style={styles.meta}>
            Untuk mengubah model System Agent, ubah model agen yang dipilih (mis. system-modal) di Agents & Characters.
          </Text>
        </View>
      </InTreeBottomSheet>

      <ModelPickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        mode="single"
        title="Pilih Model Heartbeat"
        subtitle="Pilih provider & model khusus untuk tugas heartbeat."
        selectedModel={hbModel}
        allowClear
        clearLabel="Ikut Model Default Agen"
        saving={saving}
        onConfirmSingle={(modelRef) => {
          setPickerOpen(false);
          saveHb({ model: modelRef ?? '' }).catch(() => {});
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
  label: { color: COLORS.textPrimary, fontSize: 14, fontFamily: FONTS.bold },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
  flex1: { flex: 1 },
  sectionGap: { marginTop: SPACING.md },
});
