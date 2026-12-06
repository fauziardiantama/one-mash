import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../store';
import { SPACING } from '../../theme';
import AppButton from './AppButton';
import AppInput from './AppInput';
import ModelPickerList, { ProviderDropdownSelector, SelectedModelSummary } from './ModelPickerList';
import { modelPickerStyles as styles } from './modelPickerStyles';
import {
  buildProviderModelGroups,
  extractProviderFromRef,
  resolveManualModelRef,
} from './modelPickerUtils';

const EMPTY_MODELS: string[] = [];

export interface ModelPickerModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  mode?: 'single' | 'multi' | 'defaults';
  selectedModel?: string;
  selectedModels?: string[];
  allowClear?: boolean;
  clearLabel?: string;
  saving?: boolean;
  onConfirmSingle?: (modelRef: string | null) => void | Promise<void>;
  onConfirmMulti?: (models: string[]) => void | Promise<void>;
  onConfirmDefaults?: (primary: string, fallbacks: string[]) => void | Promise<void>;
}

export default function ModelPickerModal({
  visible,
  onClose,
  title = 'Pilih Model',
  subtitle,
  mode = 'single',
  selectedModel = '',
  selectedModels = EMPTY_MODELS,
  allowClear = false,
  clearLabel = 'Inherit Default',
  saving = false,
  onConfirmSingle,
  onConfirmMulti,
  onConfirmDefaults,
}: ModelPickerModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const catalogModels = useStore((s) => s.openclawProviders.catalogModels);
  const configuredProviders = useStore((s) => s.openclawProviders.configuredProviders);
  const loadOpenClawProviders = useStore((s) => s.openclawProviders.loadAll);
  const agentModels = useStore((s) => s.agents.models);
  const loadAgentModels = useStore((s) => s.agents.loadModels);

  const [activeProvider, setActiveProvider] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [draftPrimary, setDraftPrimary] = useState(selectedModel);
  const [draftMulti, setDraftMulti] = useState<string[]>(selectedModels);
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const wasVisibleRef = useRef(false);
  const bodyScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollManualToView = () =>
    requestAnimationFrame(() => bodyScrollRef.current?.scrollToEnd({ animated: true }));

  const groups = useMemo(
    () => (visible ? buildProviderModelGroups({ catalogModels, agentModels, configuredProviders }) : []),
    [visible, catalogModels, agentModels, configuredProviders],
  );

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened) return;

    setDropdownOpen(false);
    setSearch('');
    setManualInput('');
    setDraftPrimary(selectedModel);
    setDraftMulti(selectedModels);
    setPendingRef(null);

    const initialGroups = buildProviderModelGroups({ catalogModels, agentModels, configuredProviders });
    const fromSelected = extractProviderFromRef(selectedModel);
    const matched = initialGroups.find((g) => g.provider === fromSelected);
    setActiveProvider(matched?.provider || initialGroups[0]?.provider || '');

    if (catalogModels.length === 0 && agentModels.length === 0) {
      loadAgentModels().catch(() => {});
      loadOpenClawProviders().catch(() => {});
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || groups.length === 0) return;
    if (!activeProvider || !groups.some((g) => g.provider === activeProvider)) {
      const fromSelected = extractProviderFromRef(draftPrimary);
      const matched = groups.find((g) => g.provider === fromSelected);
      setActiveProvider(matched?.provider || groups[0].provider);
    }
  }, [visible, groups, activeProvider, draftPrimary]);

  const activeGroupCount = groups.find((g) => g.provider === activeProvider)?.models.length ?? 0;

  const filteredModels = useMemo(() => {
    const list = groups.find((g) => g.provider === activeProvider)?.models ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
    );
  }, [groups, activeProvider, search]);

  const busy = saving || pendingRef !== null;
  const resolvedManual = resolveManualModelRef(manualInput, activeProvider);

  const runConfirm = async (key: string, errTitle: string, task: () => void | Promise<void>) => {
    if (busy) return;
    setPendingRef(key);
    try {
      await task();
      onClose();
    } catch (err: unknown) {
      Alert.alert(errTitle, err instanceof Error ? err.message : String(err));
    } finally {
      setPendingRef(null);
    }
  };

  const handleSinglePick = (ref: string | null) =>
    onConfirmSingle ? runConfirm(ref ?? '__clear__', 'Gagal Memilih Model', () => onConfirmSingle(ref)) : undefined;

  const toggleFallback = (ref: string) => {
    if (mode === 'defaults' && ref === draftPrimary) return;
    setDraftMulti((prev) =>
      prev.includes(ref) ? prev.filter((item) => item !== ref) : [...prev, ref],
    );
  };

  const handleManualAction = async (target: 'single' | 'primary' | 'fallback') => {
    if (!resolvedManual || busy) return;
    if (target === 'single') {
      await handleSinglePick(resolvedManual);
      return;
    }
    if (target === 'primary') {
      setDraftPrimary(resolvedManual);
      setDraftMulti((prev) => prev.filter((item) => item !== resolvedManual));
      setManualInput('');
      return;
    }
    if (!draftMulti.includes(resolvedManual) && resolvedManual !== draftPrimary) {
      setDraftMulti((prev) => [...prev, resolvedManual]);
    }
    setManualInput('');
  };

  const handleSaveMultiOrDefaults = async () => {
    if (mode === 'multi' && onConfirmMulti) {
      await runConfirm('__save__', 'Gagal Menyimpan', () => onConfirmMulti(draftMulti));
    } else if (mode === 'defaults' && onConfirmDefaults) {
      const trimmed = draftPrimary.trim();
      if (!trimmed) {
        Alert.alert('Input Kurang', 'Pilih minimal 1 Primary Model.');
        return;
      }
      await runConfirm('__save__', 'Gagal Menyimpan', () =>
        onConfirmDefaults(trimmed, draftMulti.filter((f) => f !== trimmed)),
      );
    }
  };

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable
            style={[
              styles.sheet,
              {
                paddingBottom: Math.max(insets.bottom, SPACING.md) + SPACING.md,
                maxHeight: Math.round(windowHeight - insets.top - SPACING.md),
              },
            ]}
            onPress={(e) => e.stopPropagation()}>
            <View style={styles.grabber} />
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

            <ProviderDropdownSelector
              groups={groups}
              activeProvider={activeProvider}
              dropdownOpen={dropdownOpen}
              onToggleDropdown={() => setDropdownOpen((v) => !v)}
              onSelectProvider={(provider) => {
                setActiveProvider(provider);
                setDropdownOpen(false);
                setSearch('');
              }}
            />

            <ScrollView
              ref={bodyScrollRef}
              style={styles.bodyScroll}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}>
              {!dropdownOpen ? (
                <ModelPickerList
                  mode={mode}
                  activeProvider={activeProvider}
                  currentCount={activeGroupCount}
                  search={search}
                  filteredModels={filteredModels}
                  selectedModel={selectedModel}
                  draftPrimary={draftPrimary}
                  draftMulti={draftMulti}
                  pendingRef={pendingRef}
                  busy={busy}
                  onSearchChange={setSearch}
                  onPickSingle={handleSinglePick}
                  onPickPrimary={setDraftPrimary}
                  onToggleMulti={toggleFallback}
                />
              ) : null}

              <View style={styles.manualSection}>
                <AppInput
                  label={
                    activeProvider && activeProvider !== 'default'
                      ? `Input Manual Model ID (${activeProvider}/...)`
                      : 'Input Manual Model ID'
                  }
                  variant="card"
                  value={manualInput}
                  onFocus={scrollManualToView}
                  onChangeText={(txt) => {
                    setManualInput(txt);
                    if (txt.trim()) scrollManualToView();
                  }}
                  placeholder={
                    activeProvider && activeProvider !== 'default'
                      ? 'mis. gpt-4.1'
                      : 'mis. github-copilot/gpt-4.1'
                  }
                  autoCapitalize="none"
                />
                {resolvedManual ? (
                  <View style={styles.manualActions}>
                    {mode === 'single' ? (
                      <AppButton
                        label={`Gunakan ${resolvedManual}`}
                        variant="secondary"
                        loading={pendingRef === resolvedManual}
                        onPress={() => handleManualAction('single')}
                      />
                    ) : mode === 'multi' ? (
                      <AppButton
                        label={`+ Tambah ${resolvedManual}`}
                        variant="secondary"
                        onPress={() => handleManualAction('fallback')}
                      />
                    ) : (
                      <View style={styles.rowGap}>
                        <AppButton
                          label="Set Primary"
                          variant="secondary"
                          onPress={() => handleManualAction('primary')}
                          style={styles.flexBtn}
                          singleLine
                        />
                        <AppButton
                          label="+ Fallback"
                          variant="secondary"
                          onPress={() => handleManualAction('fallback')}
                          style={styles.flexBtn}
                          singleLine
                        />
                      </View>
                    )}
                  </View>
                ) : null}
              </View>

              <SelectedModelSummary
                mode={mode}
                draftPrimary={draftPrimary}
                draftMulti={draftMulti}
                onToggleMulti={toggleFallback}
              />
            </ScrollView>

            <View style={styles.footer}>
              {mode === 'single' && allowClear ? (
                <AppButton
                  label={clearLabel}
                  variant="secondary"
                  loading={pendingRef === '__clear__'}
                  onPress={() => handleSinglePick(null)}
                  style={styles.flexBtn}
                  singleLine
                />
              ) : null}
              {mode !== 'single' ? (
                <AppButton
                  label={mode === 'defaults' ? 'Simpan Default Model' : `Terapkan (${draftMulti.length})`}
                  variant="magenta"
                  loading={busy}
                  onPress={handleSaveMultiOrDefaults}
                  style={styles.flexBtn}
                  singleLine
                />
              ) : (
                <AppButton
                  label="Tutup"
                  variant="secondary"
                  onPress={onClose}
                  style={styles.flexBtn}
                  singleLine
                />
              )}
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
