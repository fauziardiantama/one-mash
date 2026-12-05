import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import Icon from '../ui/Icon';

interface Props {
  onOpenAdd: () => void;
}

export default function OpenClawSecretsSection({ onOpenAdd }: Props) {
  const secrets = useStore((s) => s.openclawProviders.secrets);
  const deleteSecret = useStore((s) => s.openclawProviders.deleteSecret);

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
        onPress={onOpenAdd}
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
});
