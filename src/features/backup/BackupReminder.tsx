import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldAlert } from 'lucide-react';
import { motion } from 'framer-motion';
import { getSettings } from '../../db/database';
import { useUI } from '../../store/useUI';

export function BackupReminder() {
  const openModal = useUI((s) => s.openModal);
  const settings = useLiveQuery(() => getSettings(), []);
  if (!settings) return null;

  const days = settings.backupReminderDays ?? 7;
  const last = settings.lastBackupAt ?? 0;
  const elapsedDays = last ? (Date.now() - last) / 86400000 : Infinity;
  const overdue = elapsedDays >= days;
  if (!overdue) return null;

  return (
    <motion.button
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={() => openModal('settings')}
      className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-amber-800 transition hover:bg-amber-100"
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        <ShieldAlert size={16} /> Nên sao lưu dữ liệu
      </div>
      <p className="mt-1 text-xs text-amber-700">
        {last
          ? `Đã ${Math.floor(elapsedDays)} ngày chưa sao lưu. Nhấn để xuất bản sao lưu.`
          : 'Bạn chưa từng sao lưu. Dữ liệu chỉ nằm trên máy này.'}
      </p>
    </motion.button>
  );
}
