import { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import Icon from '../ui/Icon';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

export default function OpenClawSecretsSection() {
  const secrets = useStore((s) => s.openclawProviders.secrets);
  const setSecret = useStore((s) => s.openclawProviders.setSecret);
  const deleteSecret = useStore((s) => s.openclawProviders.deleteSecret);

  const [sheetOpen, setSheetOpen] = useState(false);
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
      setSheetOpen(false);
    } catch (err: unknown) {
      Alert.alert('Gagal Menyimpan Secret', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (name: string) => {
    Alert.alert('Hapus Secret', `Hapus secret "${name}" dari OpenClaw store?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSecret(name);
          } catch (err: unknown) {
            Alert.alert('Gagal Menghapus', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  };

  return (
    <View>
      <AppButton
        label="Tambah / Perbarui Secret"
        variant="magenta"
        onPress={() => setSheetOpen(true)}
        style={styles.addBtn}
      />

      {secrets.length === 0 ? (
        <Text style={styles.empty}>Belum ada secret tersimpan di OpenClaw Secrets Store.</Text>
      ) : (
        secrets.map((entry) => (
          <View key={entry.name} style={styles.card}>
            <Icon name="lock" size={18} color={COLORS.brandPinkSoft} />
            <View style={styles.info}>
              <Text style={styles.name}>{entry.name}</Text>
              <Text style={styles.meta}>
                {entry.kind || 'secret'} · {entry.valueSource || 'store'}
              </Text>
            </View>
            <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(entry.name)}>
              <Icon name="trash-2" size={18} color={COLORS.statusDangerAlt} />
            </TouchableOpacity>
          </View>
        ))
      )}

      <InTreeBottomSheet visible={sheetOpen} onClose={() => setSheetOpen(false)}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  addBtn: { marginBottom: SPACING.md },
  empty: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.regular, textAlign: 'center', marginTop: SPACING.xl },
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
  delBtn: { padding: SPACING.xs },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 19, fontFamily: FONTS.bold, marginBottom: SPACING.md },
});
