import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

export default function OpenClawLoginWizardSheet() {
  const wizard = useStore((s) => s.openclawProviders.wizard);
  const advanceWizard = useStore((s) => s.openclawProviders.advanceWizard);
  const cancelWizard = useStore((s) => s.openclawProviders.cancelWizard);

  const [textValue, setTextValue] = useState('');

  const step = wizard.step;

  useEffect(() => {
    if (!step) return;
    setTextValue(typeof step.initialValue === 'string' ? step.initialValue : '');
  }, [step]);

  useEffect(() => {
    if (!wizard.active || wizard.done || wizard.busy || !step) return;
    const isAutoPoll = step.type === 'progress' || step.executor === 'gateway';
    if (!isAutoPoll) return;
    const timer = setTimeout(() => {
      advanceWizard().catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [wizard.active, wizard.done, wizard.busy, step, advanceWizard]);

  if (!wizard.active) return null;

  const isAutoPolling = Boolean(
    !wizard.done && step && (step.type === 'progress' || step.executor === 'gateway'),
  );

  return (
    <InTreeBottomSheet visible={wizard.active} onClose={() => cancelWizard()}>
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{wizard.title || 'Login Provider'}</Text>

        {wizard.error ? <Text style={styles.errorText}>{wizard.error}</Text> : null}

        {wizard.done ? (
          <View style={styles.doneBox}>
            <Text style={styles.doneText}>
              {wizard.status === 'error'
                ? wizard.error || 'Login provider gagal.'
                : wizard.status === 'cancelled'
                  ? 'Sesi login dibatalkan.'
                  : 'Provider berhasil terhubung ke OpenClaw.'}
            </Text>
            <AppButton label="Selesai" variant="magenta" onPress={() => cancelWizard()} />
          </View>
        ) : step ? (
          <View>
            {step.title ? <Text style={styles.stepTitle}>{step.title}</Text> : null}
            {step.message ? <Text style={styles.message}>{step.message}</Text> : null}

            {step.deviceCode?.code ? (
              <View style={styles.codeBox}>
                <Text style={styles.codeLabel}>Device Code (tahan untuk salin):</Text>
                <Text selectable style={styles.codeValue}>
                  {step.deviceCode.code}
                </Text>
              </View>
            ) : null}

            {step.externalUrl ? (
              <View style={styles.urlBox}>
                <Text selectable style={styles.urlText}>
                  {step.externalUrl}
                </Text>
                <AppButton
                  label="Buka URL di Browser"
                  variant="secondary"
                  onPress={() => Linking.openURL(step.externalUrl!).catch(() => {})}
                  style={styles.urlBtn}
                />
              </View>
            ) : null}

            {step.type === 'text' ? (
              <View>
                <AppInput
                  variant="card"
                  value={textValue}
                  onChangeText={setTextValue}
                  placeholder={step.placeholder || 'Masukkan nilai...'}
                  secureTextEntry={step.sensitive === true}
                  autoCapitalize="none"
                />
                <AppButton
                  label="Kirim"
                  variant="magenta"
                  loading={wizard.busy}
                  onPress={() => advanceWizard({ stepId: step.id, value: textValue })}
                />
              </View>
            ) : null}

            {step.type === 'select' && Array.isArray(step.options) ? (
              <View style={styles.optionsCol}>
                {step.options.map((opt, idx) => (
                  <TouchableOpacity
                    key={`${step.id}-${idx}`}
                    style={styles.optionRow}
                    disabled={wizard.busy}
                    onPress={() => advanceWizard({ stepId: step.id, value: opt.value })}>
                    <Text style={styles.optionLabel}>{opt.label}</Text>
                    {opt.hint ? <Text style={styles.optionHint}>{opt.hint}</Text> : null}
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {!isAutoPolling && (step.type === 'note' || step.type === 'confirm' || step.type === 'action') ? (
              <AppButton
                label="Lanjutkan"
                variant="magenta"
                loading={wizard.busy}
                onPress={() =>
                  advanceWizard({
                    stepId: step.id,
                    ...(step.type === 'confirm' ? { value: true } : {}),
                  })
                }
              />
            ) : null}

            {isAutoPolling ? (
              <Text style={styles.waitingText}>Menunggu otorisasi di browser...</Text>
            ) : null}

            <AppButton
              label="Batal"
              variant="secondary"
              onPress={() => cancelWizard()}
              style={styles.cancelBtn}
            />
          </View>
        ) : (
          <Text style={styles.waitingText}>Memulai sesi login dengan Gateway...</Text>
        )}
      </ScrollView>
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 520 },
  title: { color: COLORS.textPrimary, fontSize: 19, fontFamily: FONTS.bold, marginBottom: SPACING.sm },
  stepTitle: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.bold, marginBottom: 4 },
  message: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONTS.regular, marginBottom: SPACING.md },
  errorText: { color: COLORS.statusDangerAlt, fontSize: 13, fontFamily: FONTS.medium, marginBottom: SPACING.sm },
  codeBox: { backgroundColor: COLORS.surfaceCard, borderRadius: RADII.lg, padding: SPACING.md, marginBottom: SPACING.md, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  codeLabel: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.medium, marginBottom: 4 },
  codeValue: { color: COLORS.brandPinkSoft, fontSize: 24, fontFamily: FONTS.mono, letterSpacing: 2 },
  urlBox: { marginBottom: SPACING.md },
  urlText: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.mono, marginBottom: SPACING.xs },
  urlBtn: { marginTop: 4 },
  optionsCol: { gap: SPACING.xs, marginBottom: SPACING.md },
  optionRow: { backgroundColor: COLORS.surfaceElevated, borderRadius: RADII.lg, padding: SPACING.md },
  optionLabel: { color: COLORS.textPrimary, fontSize: 14, fontFamily: FONTS.bold },
  optionHint: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
  waitingText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.medium, textAlign: 'center', marginVertical: SPACING.md },
  cancelBtn: { marginTop: SPACING.sm },
  doneBox: { gap: SPACING.md },
  doneText: { color: COLORS.textPrimary, fontSize: 14, fontFamily: FONTS.medium },
});
