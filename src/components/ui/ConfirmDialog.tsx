import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { GlowButton } from './GlowButton';
import type { ReactNode } from 'react';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      size="sm"
      footer={
        <>
          <GlowButton variant="ghost" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </GlowButton>
          <GlowButton
            variant={danger ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </GlowButton>
        </>
      }
    >
      <div className="flex gap-3">
        {danger && (
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-500/15 text-rose-400">
            <AlertTriangle size={20} />
          </div>
        )}
        <div>
          <h3 className="font-semibold">{title}</h3>
          <div className="mt-1 text-sm text-slate-400">{message}</div>
        </div>
      </div>
    </Modal>
  );
}
