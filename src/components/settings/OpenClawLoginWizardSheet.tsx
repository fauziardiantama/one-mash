import { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStore } from '../../store';
import { COLORS, FONTS, RADII, SPACING } from '../../theme';
import AppButton from '../ui/AppButton';
import AppInput from '../ui/AppInput';
import Icon from '../ui/Icon';
import InTreeBottomSheet from '../ui/InTreeBottomSheet';

export default function OpenClawLoginWizardSheet() {
  const wizard = useStore((s) => s.openclawProviders.wizard);
  const startAuthLogin = useStore((s) => s.openclawProviders.startAuthLogin);
  const advanceWizard = useStore((s) => s.openclawProviders.advanceWizard);
  const reconcileWizard = useStore((s) => s.openclawProviders.reconcileWizardAfterForeground);
  const cancelWizard = useStore((s) => s.openclawProviders.cancelWizard);

  const [textValue, setTextValue] = useState('');
  const [multiValues, setMultiValues] = useState<unknown[]>([]);

  const step = wizard.step;

  useEffect(() => {
    if (!step) return;
    setTextValue(typeof step.initialValue === 'string' ? step.initialValue : '');
    setMultiValues(Array.isArray(step.initialValue) ? step.initialValue : []);
  }, [step]);

  useEffect(() => {
    if (!wizard.active || wizard.done || wizard.busy || wizard.error || !step) return;
    const isAutoPoll = step.type === 'progress' || step.executor === 'gateway';
    if (!isAutoPoll) return;
    const timer = setTimeout(() => {
      advanceWizard().catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [wizard.active, wizard.done, wizard.busy, wizard.error, step, advanceWizard]);

  useEffect(() => {
    if (!wizard.active || wizard.done) return;
    let prevState = AppState.currentState;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (prevState !== 'active' && nextState === 'active') {
        setTimeout(() => {
          reconcileWizard().catch(() => {});
        }, 1200);
      }
      prevState = nextState;
    });
    return () => sub.remove();
  }, [wizard.active, wizard.done, reconcileWizard]);

  if (!wizard.active) return null;

  const isAutoPolling = Boolean(
    !wizard.done && !wizard.error && step && (step.type === 'progress' || step.executor === 'gateway'),
  );
  const displayUrl = step?.externalUrl || wizard.lastExternalUrl;
  const toggleMulti = (val: unknown) => {
    setMultiValues((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val],
    );
  };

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
            {wizard.status === 'error' && wizard.authChoice ? (
              <AppButton
                label="Coba Lagi"
                variant="magenta"
                onPress={() =>
                  startAuthLogin(
                    wizard.authChoice!,
                    wizard.title ?? undefined,
                    wizard.authKind ?? undefined,
                  )
                }
              />
            ) : null}
            <AppButton
              label={wizard.status === 'error' ? 'Tutup' : 'Selesai'}
              variant={wizard.status === 'error' ? 'secondary' : 'magenta'}
              onPress={() => cancelWizard()}
            />
          </View>
        ) : step ? (
          <View>
            {step.title ? <Text style={styles.stepTitle}>{step.title}</Text> : null}
            {step.message ? <Text style={styles.message}>{step.message}</Text> : null}
            {step.type === 'text' && !step.message && wizard.notes.length > 0 ? (
              <Text style={styles.message}>{wizard.notes.join('\n\n')}</Text>
            ) : null}
            {wizard.stepValidationError ? (
              <Text style={styles.errorText}>{wizard.stepValidationError}</Text>
            ) : null}

            {step.deviceCode?.code ? (
              <View style={styles.codeBox}>
                <Text style={styles.codeLabel}>Device Code (tahan untuk salin):</Text>
                <Text selectable style={styles.codeValue}>
                  {step.deviceCode.code}
                </Text>
              </View>
            ) : null}

            {displayUrl ? (
              <View style={styles.urlBox}>
                <Text selectable style={styles.urlText}>
                  {displayUrl}
                </Text>
                <AppButton
                  label="Buka URL di Browser"
                  variant="secondary"
                  onPress={() => Linking.openURL(displayUrl).catch(() => {})}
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

            {step.type === 'multiselect' && Array.isArray(step.options) ? (
              <View style={styles.optionsCol}>
                {step.options.map((opt, idx) => {
                  const checked = multiValues.includes(opt.value);
                  return (
                    <TouchableOpacity
                      key={`${step.id}-m-${idx}`}
                      style={[styles.optionRow, styles.multiRow, checked && styles.multiRowActive]}
                      disabled={wizard.busy}
                      onPress={() => toggleMulti(opt.value)}>
                      <Icon
                        name={checked ? 'check-square' : 'square'}
                        size={16}
                        color={checked ? COLORS.brandPinkSoft : COLORS.textMuted}
                      />
                      <View style={styles.multiTextWrap}>
                        <Text style={styles.optionLabel}>{opt.label}</Text>
                        {opt.hint ? <Text style={styles.optionHint}>{opt.hint}</Text> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
                <AppButton
                  label={`Kirim Pilihan (${multiValues.length})`}
                  variant="magenta"
                  loading={wizard.busy}
                  onPress={() => advanceWizard({ stepId: step.id, value: multiValues })}
                />
              </View>
            ) : null}

            {step.type === 'confirm' ? (
              <View style={styles.confirmRow}>
                <AppButton
                  label="Tidak"
                  variant="secondary"
                  loading={wizard.busy}
                  onPress={() => advanceWizard({ stepId: step.id, value: false })}
                  style={styles.halfBtn}
                />
                <AppButton
                  label="Ya, Lanjutkan"
                  variant="magenta"
                  loading={wizard.busy}
                  onPress={() => advanceWizard({ stepId: step.id, value: true })}
                  style={styles.halfBtn}
                />
              </View>
            ) : null}

            {!isAutoPolling && (step.type === 'note' || step.type === 'action') ? (
              <AppButton
                label="Lanjutkan"
                variant="magenta"
                loading={wizard.busy}
                onPress={() => advanceWizard({ stepId: step.id })}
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
          <View>
            <Text style={styles.waitingText}>Memulai sesi login dengan Gateway...</Text>
            <AppButton
              label="Batal"
              variant="secondary"
              onPress={() => cancelWizard()}
              style={styles.cancelBtn}
            />
          </View>
        )}
      </ScrollView>
    </InTreeBottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 500 },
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
  multiRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  multiRowActive: { borderWidth: 1, borderColor: COLORS.brandPinkSoft },
  multiTextWrap: { flex: 1 },
  optionLabel: { color: COLORS.textPrimary, fontSize: 14, fontFamily: FONTS.bold },
  optionHint: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONTS.regular, marginTop: 2 },
  confirmRow: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.xs },
  halfBtn: { flex: 1 },
  waitingText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.medium, textAlign: 'center', marginVertical: SPACING.md },
  cancelBtn: { marginTop: SPACING.sm },
  doneBox: { gap: SPACING.md },
  doneText: { color: COLORS.textPrimary, fontSize: 14, fontFamily: FONTS.medium },
});
