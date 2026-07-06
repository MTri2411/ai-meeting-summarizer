import { useUI } from '../store/useUI';
import { Modal } from './ui/Modal';
import { HistoryPage } from '../features/history/HistoryPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { Members } from '../features/members/Members';
import { CompanyContextPage } from '../features/context/CompanyContextPage';
import { SettingsPage } from '../features/settings/SettingsPage';

export function Modals() {
  const { activeModal, closeModal } = useUI();

  return (
    <>
      <Modal open={activeModal === 'history'} onClose={closeModal} size="xl">
        <HistoryPage />
      </Modal>
      <Modal open={activeModal === 'tasks'} onClose={closeModal} size="xl">
        <TasksPage />
      </Modal>
      <Modal open={activeModal === 'members'} onClose={closeModal} size="xl">
        <Members />
      </Modal>
      <Modal open={activeModal === 'context'} onClose={closeModal} size="lg">
        <CompanyContextPage />
      </Modal>
      <Modal open={activeModal === 'settings'} onClose={closeModal} size="lg">
        <SettingsPage />
      </Modal>
    </>
  );
}
