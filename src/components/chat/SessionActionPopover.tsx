import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionSummary } from '../../store/types';
import { COLORS, FONTS, LAYOUT, RADII, SHADOWS, SPACING } from '../../theme';
import Icon from '../ui/Icon';

export interface SessionPopoverAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SessionActionPopoverProps {
  visible: boolean;
  session: SessionSummary | null;
  anchor: SessionPopoverAnchor | null;
  onClose: () => void;
  onRename: (session: SessionSummary) => void;
  onDelete: (session: SessionSummary) => void;
}

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatSessionDateTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '-';
  const d = new Date(ts);
  const dd = d.getDate();
  const month = MONTHS_ID[d.getMonth()] ?? '';
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd} ${month} ${yyyy} ${hh}.${min}`;
}

const DEFAULT_POPOVER_HEIGHT = 152;
const POPOVER_WIDTH = 224;

export default function SessionActionPopover({
  visible,
  session,
  anchor,
  onClose,
  onRename,
  onDelete,
}: SessionActionPopoverProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [popoverHeight, setPopoverHeight] = useState(DEFAULT_POPOVER_HEIGHT);

  if (!visible || !session || !anchor) return null;

  const sidebarMaxX = Math.round(windowWidth * LAYOUT.sidebarWidthRatio);
  const left = Math.max(
    SPACING.md,
    Math.min(anchor.x, Math.max(SPACING.md, sidebarMaxX - POPOVER_WIDTH - SPACING.sm)),
  );

  const belowTop = anchor.y + anchor.height + 6;
  const maxBottom = windowHeight - insets.bottom - 12;
  const fitsBelow = belowTop + popoverHeight <= maxBottom;
  const top = fitsBelow
    ? belowTop
    : Math.max(insets.top + 8, anchor.y - popoverHeight - 6);

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.card, { top, left, width: POPOVER_WIDTH }]}
          onPress={(e) => e.stopPropagation()}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (h > 0 && Math.abs(h - popoverHeight) > 2) {
              setPopoverHeight(h);
            }
          }}>
          <Text style={styles.dateText} numberOfLines={1}>
            {formatSessionDateTime(session.updatedAt ?? session.createdAt)}
          </Text>

          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.actionRow}
            onPress={() => {
              onClose();
              onRename(session);
            }}>
            <Icon name="edit-2" size={18} color={COLORS.textPrimary} style={styles.actionIcon} />
            <Text style={styles.actionLabel}>Ubah nama</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.actionRow}
            onPress={() => {
              onClose();
              Alert.alert(
                'Hapus Sesi',
                `Hapus sesi "${session.title}"?`,
                [
                  { text: 'Batal', style: 'cancel' },
                  {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: () => onDelete(session),
                  },
                ],
              );
            }}>
            <Icon name="trash-2" size={18} color={COLORS.statusDanger} style={styles.actionIcon} />
            <Text style={[styles.actionLabel, styles.deleteLabel]}>Hapus</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayScrimLight,
  },
  card: {
    position: 'absolute',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.xxl,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    ...SHADOWS.floating,
  },
  dateText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONTS.regular,
    marginBottom: SPACING.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  actionIcon: {
    marginRight: SPACING.md,
  },
  actionLabel: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontFamily: FONTS.medium,
  },
  deleteLabel: {
    color: COLORS.statusDanger,
  },
});
