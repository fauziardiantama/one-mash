import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import Icon, { type IconName } from './Icon';

interface SelectorButtonProps {
  label?: string;
  valueText?: string;
  placeholder?: string;
  icon?: IconName;
  actionLabel?: string;
  onPress: () => void;
  onClear?: () => void;
}

export default function SelectorButton({
  label,
  valueText,
  placeholder = 'Pilih...',
  icon = 'cpu',
  actionLabel = 'Pilih',
  onPress,
  onClear,
}: SelectorButtonProps) {
  const hasValue = Boolean(valueText?.trim());
  return (
    <View style={styles.group}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity activeOpacity={0.75} style={styles.row} onPress={onPress}>
        <Icon
          name={icon}
          size={16}
          color={hasValue ? COLORS.brandPinkSoft : COLORS.textMuted}
        />
        <Text
          style={[styles.value, !hasValue && styles.placeholder]}
          numberOfLines={1}>
          {hasValue ? valueText : placeholder}
        </Text>
        {hasValue && onClear ? (
          <TouchableOpacity
            hitSlop={8}
            style={styles.clearBtn}
            onPress={onClear}>
            <Icon name="x" size={14} color={COLORS.textMuted} />
          </TouchableOpacity>
        ) : null}
        <View style={styles.pill}>
          <Text style={styles.pillText}>{actionLabel}</Text>
          <Icon name="chevron-right" size={14} color={COLORS.textPrimary} />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginBottom: SPACING.md },
  label: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONTS.bold,
    marginBottom: 6,
    marginLeft: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    gap: SPACING.sm,
  },
  value: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13,
    fontFamily: FONTS.medium,
  },
  placeholder: {
    color: COLORS.textMuted,
  },
  clearBtn: {
    padding: 4,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    gap: 2,
  },
  pillText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
});
