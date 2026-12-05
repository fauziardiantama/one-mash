import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';

export interface ChipSelectorOption {
  value: string;
  text: string;
}

interface ChipSelectorProps {
  label: string;
  options: ChipSelectorOption[];
  selected: string;
  onSelect: (value: string) => void;
  wrap?: boolean;
}

export default function ChipSelector({
  label,
  options,
  selected,
  onSelect,
  wrap = false,
}: ChipSelectorProps) {
  const chips = options.map((opt) => {
    const active = selected === opt.value;
    return (
      <TouchableOpacity
        key={opt.value || '__default'}
        activeOpacity={0.75}
        style={[styles.chip, wrap && styles.chipWrap, active && styles.chipActive]}
        onPress={() => onSelect(opt.value)}>
        <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.text}</Text>
      </TouchableOpacity>
    );
  });

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {wrap ? (
        <View style={styles.wrapRow}>{chips}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
          {chips}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { marginBottom: SPACING.md },
  fieldLabel: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONTS.bold,
    marginBottom: 6,
    marginLeft: 4,
  },
  chipsScroll: { flexGrow: 0 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    marginRight: SPACING.xs,
  },
  chipWrap: { marginRight: 0 },
  chipActive: { backgroundColor: COLORS.surfaceControl, borderColor: COLORS.brandPinkSoft },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.medium },
  chipTextActive: { color: COLORS.textPrimary, fontFamily: FONTS.bold },
});
