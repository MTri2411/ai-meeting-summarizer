import { AnimatePresence, motion } from 'framer-motion';
import { Menu } from 'lucide-react';
import { useUI } from '../../store/useUI';
import { ComposePanel } from './ComposePanel';
import { ProcessingPanel } from './ProcessingPanel';
import { ResultsPanel } from './ResultsPanel';

export function Workspace() {
  const { phase, currentMeetingId, setSidebar } = useUI();

  return (
    <div className="flex min-h-screen w-full flex-col">
      {/* Header mobile */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur-xl lg:hidden">
        <button
          onClick={() => setSidebar(true)}
          title="Menu"
          className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200"
        >
          <Menu size={18} />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">Biên bản Cuộc họp</span>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={phase + (currentMeetingId ?? '')}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            {phase === 'compose' && <ComposePanel />}
            {phase === 'processing' && currentMeetingId && (
              <ProcessingPanel meetingId={currentMeetingId} />
            )}
            {phase === 'results' && currentMeetingId && (
              <ResultsPanel meetingId={currentMeetingId} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
