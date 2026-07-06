import { create } from 'zustand';
import { uid } from '../lib/utils';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  kind: ToastKind;
  title: string;
  message?: string;
}

interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: string) => void;
}

export const useToast = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = uid('toast');
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    const ttl = t.kind === 'error' ? 7000 : 4000;
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
    }, ttl);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

/** Helper ngoài React component. */
export const toast = {
  success: (title: string, message?: string) =>
    useToast.getState().push({ kind: 'success', title, message }),
  error: (title: string, message?: string) =>
    useToast.getState().push({ kind: 'error', title, message }),
  info: (title: string, message?: string) =>
    useToast.getState().push({ kind: 'info', title, message }),
  warning: (title: string, message?: string) =>
    useToast.getState().push({ kind: 'warning', title, message }),
};
