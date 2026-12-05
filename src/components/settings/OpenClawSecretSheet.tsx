import { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function OpenClawSecretSheet({ visible, onClose }: Props) {
  const setSecret = useStore((s) => s.openclawProviders.setSecret);
  const [secretName, setSecretName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!secretName.trim() || !secretValue.trim()) {
      Alert.alert('Input Kurang', 'Nama dan nilai secret wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await setSecret(secretName.trim(), secretValue.trim());
      setSecretName('');
      setSecretValue('');
      onClose();
    } catch (err: unknown) {
      Alert.alert('Gagal Menyimpan Secret', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <InTreeBottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Simpan Secret OpenClaw</Text>
      <AppInput
        label="Nama Secret"
        variant="card"
        value={secretName}
        onChangeText={setSecretName}
        placeholder="OPENROUTER_API_KEY"
        autoCapitalize="characters"
      />
      <AppInput
        label="Nilai Secret"
        variant="card"
        value={secretValue}
        onChangeText={setSecretValue}
        placeholder="sk-..."
        secureTextEntry
        autoCapitalize="none"
      />
      <AppButton label="Simpan Secret" variant="magenta" loading={saving} onPress={handleSave} />
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetTitle: { color: COLORS.textPrimary, fontSize: 19, fontFamily: FONTS.bold, marginBottom: SPACING.md },
});
