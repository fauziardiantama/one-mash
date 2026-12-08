import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { ImportedCharacterRecord } from '../../api';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';

interface AgentCharacterCardProps {
  characterMeta: ImportedCharacterRecord | null;
  saving: boolean;
  onSave: (patch: {
    firstMessage: string;
    alternateGreetings: string[];
    postHistoryInstructions: string;
  }) => Promise<void>;
}

function extractGreetings(meta: ImportedCharacterRecord | null) {
  const list = meta?.firstMessages ?? [];
  const primary = list.find((m) => m.isPrimary)?.message ?? meta?.firstMes ?? '';
  const alternates = list.filter((m) => !m.isPrimary).map((m) => m.message);
  return { primary, alternates };
}

export default function AgentCharacterCard({
  characterMeta,
  saving,
  onSave,
}: AgentCharacterCardProps) {
  const initial = extractGreetings(characterMeta);
  const [firstMessage, setFirstMessage] = useState(initial.primary);
  const [alternateGreetings, setAlternateGreetings] = useState<string[]>(initial.alternates);
  const [postHistoryInstructions, setPostHistoryInstructions] = useState(
    characterMeta?.postHistoryInstructions ?? '',
  );

  useEffect(() => {
    const next = extractGreetings(characterMeta);
    setFirstMessage(next.primary);
    setAlternateGreetings(next.alternates);
    setPostHistoryInstructions(characterMeta?.postHistoryInstructions ?? '');
  }, [characterMeta]);

  const handleUpdateAlternate = (index: number, value: string) => {
    setAlternateGreetings((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleRemoveAlternate = (index: number) => {
    setAlternateGreetings((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddAlternate = () => {
    setAlternateGreetings((prev) => [...prev, '']);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Pengaturan Character v2</Text>
      <Text style={styles.cardSubtitle}>
        Ubah pesan pembuka, daftar alternate greetings, dan post-history instructions untuk karakter ini.
      </Text>

      <AppInput
        label="First Message (Utama)"
        variant="card"
        multiline
        numberOfLines={5}
        textAlignVertical="top"
        style={styles.multilineInput}
        value={firstMessage}
        onChangeText={setFirstMessage}
        placeholder="Tulis pesan pembuka utama karakter..."
      />

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>Alternate Greetings ({alternateGreetings.length})</Text>
        <TouchableOpacity
          activeOpacity={0.75}
          style={styles.addBtn}
          onPress={handleAddAlternate}>
          <Text style={styles.addBtnText}>+ Tambah</Text>
        </TouchableOpacity>
      </View>

      {alternateGreetings.length === 0 ? (
        <Text style={styles.emptyText}>Belum ada alternate greeting. Tekan "+ Tambah" untuk membuat.</Text>
      ) : (
        alternateGreetings.map((greeting, index) => (
          <View key={`alt-${index}`} style={styles.altCard}>
            <View style={styles.altHeader}>
              <Text style={styles.altTitle}>Alternate #{index + 1}</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.removeBtn}
                onPress={() => handleRemoveAlternate(index)}>
                <Text style={styles.removeBtnText}>Hapus</Text>
              </TouchableOpacity>
            </View>
            <AppInput
              variant="card"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              containerStyle={styles.altInputWrap}
              style={styles.altInput}
              value={greeting}
              onChangeText={(text) => handleUpdateAlternate(index, text)}
              placeholder={`Tulis alternate greeting #${index + 1}...`}
            />
          </View>
        ))
      )}

      <AppInput
        label="Post-History Instructions"
        hint="Disuntikkan per turn sebagai instruksi out-of-band dan tidak disimpan permanen di histori chat."
        variant="card"
        multiline
        numberOfLines={4}
        textAlignVertical="top"
        style={styles.multilineInput}
        value={postHistoryInstructions}
        onChangeText={setPostHistoryInstructions}
        placeholder="Opsional: instruksi akhir setelah histori chat..."
      />

      <AppButton
        label="Simpan Perubahan"
        variant="magenta"
        loading={saving}
        onPress={() =>
          onSave({
            firstMessage,
            alternateGreetings,
            postHistoryInstructions,
          })
        }
        style={styles.saveBtn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontFamily: FONTS.bold,
    marginBottom: 4,
  },
  cardSubtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.regular,
    marginBottom: SPACING.lg,
    lineHeight: 17,
  },
  multilineInput: {
    minHeight: 110,
    paddingTop: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONTS.bold,
  },
  addBtn: {
    backgroundColor: COLORS.surfaceControl,
    borderWidth: 1,
    borderColor: COLORS.brandPinkSoft,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  addBtnText: {
    color: COLORS.brandPinkSoft,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.regular,
    marginBottom: SPACING.lg,
    fontStyle: 'italic',
  },
  altCard: {
    backgroundColor: COLORS.surfaceControl,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  altHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  altTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  removeBtn: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.statusDanger,
  },
  removeBtnText: {
    color: COLORS.statusDanger,
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
  altInputWrap: {
    marginBottom: 0,
  },
  altInput: {
    minHeight: 88,
    paddingTop: SPACING.sm,
  },
  saveBtn: {
    marginTop: SPACING.xs,
  },
});
