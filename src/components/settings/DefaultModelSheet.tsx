import { useStore } from '../../store';
import ModelPickerModal from '../ui/ModelPickerModal';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function DefaultModelSheet({ visible, onClose }: Props) {
  const currentPrimary = useStore((s) => s.openclawProviders.defaultPrimaryModel);
  const currentFallbacks = useStore((s) => s.openclawProviders.defaultFallbacks);
  const setDefaultModel = useStore((s) => s.openclawProviders.setDefaultModel);
  const saving = useStore((s) => s.openclawProviders.saving);

  return (
    <ModelPickerModal
      visible={visible}
      onClose={onClose}
      mode="defaults"
      title="Default Primary & Fallback Models"
      subtitle="Pilih provider dulu, ketuk model untuk Primary atau + Fallback, atau ketik Model ID manual."
      selectedModel={currentPrimary}
      selectedModels={currentFallbacks}
      saving={saving}
      onConfirmDefaults={setDefaultModel}
    />
  );
}
