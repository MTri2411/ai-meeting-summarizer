import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useToast, type ToastKind } from '../../store/useToast';

const icons: Record<ToastKind, JSX.Element> = {
  success: <CheckCircle2 size={18} className="text-accent-500" />,
  error: <AlertCircle size={18} className="text-rose-500" />,
  info: <Info size={18} className="text-primary-500" />,
  warning: <AlertTriangle size={18} className="text-amber-500" />,
};

export function Toaster() {
  const { toasts, dismiss } = useToast();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, x: 40, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="card pointer-events-auto flex items-start gap-3 p-3.5"
          >
            <div className="mt-0.5">{icons[t.kind]}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">{t.title}</p>
              {t.message && (
                <p className="mt-0.5 break-words text-xs text-slate-500">{t.message}</p>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              title="Close"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
