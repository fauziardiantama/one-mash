import { useStore } from '../../store';
import ModelPickerModal from '../ui/ModelPickerModal';

interface ModelPickerSheetProps {
  visible: boolean;
  onClose: () => void;
}

export default function ModelPickerSheet({ visible, onClose }: ModelPickerSheetProps) {
  const activeAgentId = useStore((s) => s.agents.activeAgentId);
  const agentsList = useStore((s) => s.agents.list);
  const activeSessionModel = useStore((s) => s.chat.activeSessionModel);
  const activeSessionModelOverridden = useStore((s) => s.chat.activeSessionModelOverridden);
  const switchingModel = useStore((s) => s.chat.switchingModel);
  const setSessionModel = useStore((s) => s.chat.setSessionModel);

  const activeAgent = agentsList.find((a) => a.id === activeAgentId);
  const currentModel = activeSessionModel || activeAgent?.modelPrimary || '';

  return (
    <ModelPickerModal
      visible={visible}
      onClose={onClose}
      mode="single"
      title="Ubah Model Sesi"
      subtitle={`Hanya berlaku untuk sesi aktif ini (${activeAgent?.name || activeAgentId}), tidak mengubah model default agen.`}
      selectedModel={currentModel}
      allowClear={activeSessionModelOverridden}
      clearLabel="Kembalikan ke Default Agen"
      saving={switchingModel}
      onConfirmSingle={setSessionModel}
    />
  );
}
