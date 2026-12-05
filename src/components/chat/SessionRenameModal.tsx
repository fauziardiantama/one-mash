import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { SessionSummary } from '../../store/types';
import { COLORS, FONTS, RADII, SHADOWS, SPACING } from '../../theme';
import Icon from '../ui/Icon';

interface SessionRenameModalProps {
  visible: boolean;
  session: SessionSummary | null;
  onClose: () => void;
  onSave: (sessionKey: string, nextLabel: string) => Promise<void>;
}

export default function SessionRenameModal({
  visible,
  session,
  onClose,
  onSave,
}: SessionRenameModalProps) {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && session) {
      setValue(session.label || session.title || '');
      setError(null);
      setSaving(false);
    }
  }, [visible, session]);

  if (!visible || !session) return null;

  const trimmed = value.trim();
  const canSave = trimmed.length > 0 && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(session.key, trimmed);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah nama sesi');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.dialog} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.title}>Ubah nama sesi</Text>

            <View style={styles.inputPill}>
              <TextInput
                style={styles.input}
                value={value}
                onChangeText={setValue}
                placeholder="Nama sesi"
                placeholderTextColor={COLORS.textMuted}
                autoFocus
                selectTextOnFocus
                returnKeyType="done"
                onSubmitEditing={handleSave}
                editable={!saving}
              />
              {value.length > 0 && !saving && (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.clearBtn}
                  onPress={() => setValue('')}>
                  <Icon name="x" size={13} color={COLORS.surfaceCard} />
                </TouchableOpacity>
              )}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <View style={styles.buttonsRow}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.cancelBtn}
                disabled={saving}
                onPress={onClose}>
                <Text style={styles.cancelText}>Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
                disabled={!canSave}
                onPress={handleSave}>
                {saving ? (
                  <ActivityIndicator size="small" color={COLORS.textDark} />
                ) : (
                  <Text style={styles.saveText}>Simpan</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboardWrap: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayScrimHeavy,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADII.xxl,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.lg,
    ...SHADOWS.floating,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontFamily: FONTS.bold,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  inputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceControl,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: Platform.OS === 'ios' ? 12 : 4,
    marginBottom: SPACING.lg,
  },
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontFamily: FONTS.regular,
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: SPACING.sm,
  },
  errorText: {
    color: COLORS.statusDanger,
    fontSize: 12,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    marginTop: -SPACING.sm,
    marginBottom: SPACING.md,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.pill,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  saveText: {
    color: COLORS.textDark,
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
});
