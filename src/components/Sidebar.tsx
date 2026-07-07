import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  History,
  ClipboardList,
  Network,
  Building2,
  Settings as SettingsIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from 'lucide-react';
import { useUI, type ModalKey } from '../store/useUI';
import { BackupReminder } from '../features/backup/BackupReminder';
import { cn } from '../lib/utils';

interface Item {
  key: Exclude<ModalKey, null>;
  label: string;
  icon: typeof History;
}

const items: Item[] = [
  { key: 'history', label: 'Lịch sử cuộc họp', icon: History },
  { key: 'tasks', label: 'Công việc', icon: ClipboardList },
  { key: 'members', label: 'Tổ chức công ty', icon: Network },
  { key: 'context', label: 'Ngữ cảnh công ty', icon: Building2 },
  { key: 'settings', label: 'Cài đặt', icon: SettingsIcon },
];

function Brand({ open }: { open: boolean }) {
  return (
    <div className="flex items-center gap-3 px-1">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-glow">
        <Mic size={20} />
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            className="overflow-hidden whitespace-nowrap leading-tight"
          >
            <p className="text-sm font-semibold text-slate-900">Biên bản Cuộc họp</p>
            <p className="text-[11px] text-slate-500">Trợ lý AI · cục bộ</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SidebarBody({ open, compact }: { open: boolean; compact: boolean }) {
  const { activeModal, openModal, newMeeting, phase } = useUI();
  const showLabels = open || !compact;

  return (
    <div className="flex h-full flex-col gap-6">
      <Brand open={showLabels} />

      <button
        onClick={newMeeting}
        className={cn(
          'group relative flex items-center gap-3 overflow-hidden rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 px-3 py-2.5 text-sm font-medium text-white shadow-glow transition hover:shadow-glow-lg',
          !showLabels && 'justify-center',
        )}
      >
        <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer" />
        <Plus size={18} className="shrink-0" />
        {showLabels && <span className="whitespace-nowrap">Cuộc họp mới</span>}
      </button>

      <nav className="flex flex-col gap-1">
        {items.map((item) => {
          const active = activeModal === item.key;
          return (
            <button
              key={item.key}
              onClick={() => openModal(item.key)}
              title={item.label}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                !showLabels && 'justify-center',
                active
                  ? 'bg-primary-500/12 text-primary-700'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800',
              )}
            >
              <item.icon size={18} className="shrink-0" />
              {showLabels && <span className="whitespace-nowrap">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {phase === 'results' && showLabels && (
        <button
          onClick={newMeeting}
          className="rounded-xl border border-accent-300 bg-accent-50 px-3 py-2 text-left text-xs font-medium text-accent-700 transition hover:bg-accent-100"
        >
          + Tạo cuộc họp khác
        </button>
      )}

      {showLabels && (
        <div className="mt-auto">
          <BackupReminder />
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  const { sidebarOpen, toggleSidebar, setSidebar } = useUI();

  return (
    <>
      {/* Desktop: rail co gian */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 256 : 80 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white/70 p-3 backdrop-blur-xl lg:flex"
      >
        <div className="mb-3 flex justify-end">
          <button
            onClick={toggleSidebar}
            title={sidebarOpen ? 'Thu gọn' : 'Mở rộng'}
            className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <SidebarBody open={sidebarOpen} compact />
        </div>
      </motion.aside>

      {/* Mobile: drawer overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setSidebar(false)}
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="absolute left-0 top-0 h-full w-72 border-r border-slate-200 bg-white p-4"
            >
              <SidebarBody open compact={false} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
