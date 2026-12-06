import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { ModelOption } from '../../store/types';
import { COLORS } from '../../theme';
import AppInput from './AppInput';
import Icon from './Icon';
import { modelPickerStyles as styles } from './modelPickerStyles';
import type { ProviderModelGroup } from './modelPickerUtils';

interface ProviderDropdownSelectorProps {
  groups: ProviderModelGroup[];
  activeProvider: string;
  dropdownOpen: boolean;
  onToggleDropdown: () => void;
  onSelectProvider: (provider: string) => void;
}

export function ProviderDropdownSelector({
  groups,
  activeProvider,
  dropdownOpen,
  onToggleDropdown,
  onSelectProvider,
}: ProviderDropdownSelectorProps) {
  const currentCount = groups.find((g) => g.provider === activeProvider)?.models.length ?? 0;

  return (
    <View>
      <TouchableOpacity activeOpacity={0.75} style={styles.providerTrigger} onPress={onToggleDropdown}>
        <Icon name="layers" size={16} color={COLORS.brandPinkSoft} />
        <Text style={styles.providerTriggerText} numberOfLines={1}>
          {activeProvider ? `Provider: ${activeProvider} (${currentCount})` : 'Pilih Provider'}
        </Text>
        <Icon
          name={dropdownOpen ? 'chevron-left' : 'chevron-right'}
          size={16}
          color={COLORS.textMuted}
        />
      </TouchableOpacity>

      {dropdownOpen ? (
        <ScrollView style={styles.dropdownBox} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {groups.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada provider dengan katalog model.</Text>
          ) : (
            groups.map((g) => (
              <TouchableOpacity
                key={g.provider}
                style={[styles.dropdownItem, g.provider === activeProvider && styles.dropdownItemActive]}
                onPress={() => onSelectProvider(g.provider)}>
                <Text style={styles.dropdownItemText}>{g.provider}</Text>
                <Text style={styles.dropdownCount}>{g.models.length} model</Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      ) : null}
    </View>
  );
}

interface ModelPickerListProps {
  mode: 'single' | 'multi' | 'defaults';
  activeProvider: string;
  currentCount: number;
  search: string;
  filteredModels: ModelOption[];
  selectedModel: string;
  draftPrimary: string;
  draftMulti: string[];
  pendingRef: string | null;
  busy: boolean;
  onSearchChange: (val: string) => void;
  onPickSingle: (ref: string) => void;
  onPickPrimary: (ref: string) => void;
  onToggleMulti: (ref: string) => void;
}

export default function ModelPickerList({
  mode,
  activeProvider,
  currentCount,
  search,
  filteredModels,
  selectedModel,
  draftPrimary,
  draftMulti,
  pendingRef,
  busy,
  onSearchChange,
  onPickSingle,
  onPickPrimary,
  onToggleMulti,
}: ModelPickerListProps) {
  return (
    <View>
      {currentCount > 4 ? (
        <AppInput
          variant="pill"
          value={search}
          onChangeText={onSearchChange}
          placeholder={`Filter model ${activeProvider}...`}
          autoCapitalize="none"
        />
      ) : null}

      <ScrollView style={styles.modelScroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {filteredModels.length === 0 ? (
              <Text style={styles.emptyText}>
                Tidak ada model di daftar {activeProvider || 'provider ini'}. Ketik ID di bawah.
              </Text>
            ) : (
              filteredModels.map((item) => {
                const isPrimary =
                  mode === 'defaults'
                    ? draftPrimary === item.ref
                    : mode === 'single' && (selectedModel === item.ref || selectedModel === item.id);
                const isMultiPicked = draftMulti.includes(item.ref);
                const isSpinning = pendingRef === item.ref;
                return (
                  <View
                    key={item.ref}
                    style={[
                      styles.modelRow,
                      (isPrimary || (mode === 'multi' && isMultiPicked)) && styles.modelRowActive,
                    ]}>
                    <TouchableOpacity
                      style={styles.modelMain}
                      disabled={busy}
                      onPress={() => {
                        if (mode === 'single') onPickSingle(item.ref);
                        else if (mode === 'multi') onToggleMulti(item.ref);
                        else onPickPrimary(item.ref);
                      }}>
                      <Text style={styles.modelId} numberOfLines={1}>
                        {item.id}
                      </Text>
                      {isPrimary ? <Text style={styles.badge}>PRIMARY</Text> : null}
                    </TouchableOpacity>
                    {isSpinning ? (
                      <ActivityIndicator size="small" color={COLORS.brandPinkSoft} />
                    ) : mode === 'single' && isPrimary ? (
                      <Icon name="check" size={16} color={COLORS.brandPinkSoft} />
                    ) : mode === 'multi' ? (
                      <TouchableOpacity
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        disabled={busy}
                        onPress={() => onToggleMulti(item.ref)}>
                        <Icon
                          name={isMultiPicked ? 'check-square' : 'square'}
                          size={16}
                          color={isMultiPicked ? COLORS.brandPinkSoft : COLORS.textMuted}
                        />
                      </TouchableOpacity>
                    ) : mode === 'defaults' && !isPrimary ? (
                      <TouchableOpacity
                        style={[styles.fbChip, isMultiPicked && styles.fbChipActive]}
                        onPress={() => onToggleMulti(item.ref)}>
                        <Icon
                          name={isMultiPicked ? 'check' : 'plus'}
                          size={12}
                          color={COLORS.textPrimary}
                        />
                        <Text style={styles.fbText}>Fallback</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>
    </View>
  );
}

export function SelectedModelSummary({
  mode,
  draftPrimary,
  draftMulti,
  onToggleMulti,
}: {
  mode: 'single' | 'multi' | 'defaults';
  draftPrimary: string;
  draftMulti: string[];
  onToggleMulti: (ref: string) => void;
}) {
  if (mode === 'single' || (!draftPrimary && draftMulti.length === 0)) return null;
  return (
    <View style={styles.summaryBox}>
      {mode === 'defaults' ? (
        <Text style={styles.summaryText} numberOfLines={1}>
          Primary: {draftPrimary || '(belum diset)'}
        </Text>
      ) : null}
      {draftMulti.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
          {draftMulti.map((fb) => (
            <TouchableOpacity key={fb} style={styles.selectedChip} onPress={() => onToggleMulti(fb)}>
              <Text style={styles.selectedChipText}>{fb}</Text>
              <Icon name="x" size={12} color={COLORS.textPrimary} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
