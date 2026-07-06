import { create } from 'zustand';

export type ModalKey = 'history' | 'tasks' | 'members' | 'context' | 'settings' | null;
export type Phase = 'compose' | 'processing' | 'results';

interface UIState {
  sidebarOpen: boolean;
  activeModal: ModalKey;
  phase: Phase;
  currentMeetingId: string | null;
  toggleSidebar: () => void;
  setSidebar: (open: boolean) => void;
  openModal: (m: Exclude<ModalKey, null>) => void;
  closeModal: () => void;
  /** Quay về trang tạo cuộc họp mới (xóa cuộc họp hiện tại khỏi workspace). */
  newMeeting: () => void;
  /** Bắt đầu pipeline xử lý cho một cuộc họp. */
  startProcessing: (id: string) => void;
  /** Mở màn kết quả inline cho một cuộc họp đã xong. */
  openResults: (id: string) => void;
}

const initialSidebar =
  typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;

export const useUI = create<UIState>((set) => ({
  sidebarOpen: initialSidebar,
  activeModal: null,
  phase: 'compose',
  currentMeetingId: null,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebar: (open) => set({ sidebarOpen: open }),
  openModal: (m) => set({ activeModal: m }),
  closeModal: () => set({ activeModal: null }),
  newMeeting: () => set({ phase: 'compose', currentMeetingId: null, activeModal: null }),
  startProcessing: (id) =>
    set({ phase: 'processing', currentMeetingId: id, activeModal: null }),
  openResults: (id) => set({ phase: 'results', currentMeetingId: id, activeModal: null }),
}));
