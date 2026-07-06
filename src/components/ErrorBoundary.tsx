import { Component, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    // Không log dữ liệu nhạy cảm; chỉ thông báo lỗi để hỗ trợ chẩn đoán.
    console.warn('Lỗi giao diện:', error?.message);
  }

  render() {
    if (this.state.error) {
      const msg = this.state.error.message || String(this.state.error);
      const isDb = /indexeddb|database|dexie|not allowed|quota/i.test(msg);
      return (
        <div className="grid min-h-[60vh] place-items-center p-6">
          <div className="card max-w-lg p-6 text-center">
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-100 text-rose-500">
              <AlertTriangle size={26} />
            </div>
            <h2 className="text-lg font-semibold">Đã xảy ra lỗi hiển thị</h2>
            <p className="mt-2 break-words text-sm text-slate-500">{msg}</p>
            {isDb && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                Không truy cập được IndexedDB. Hãy đảm bảo trình duyệt không ở chế độ ẩn danh
                hạn chế lưu trữ và đang cho phép lưu dữ liệu cục bộ cho trang này.
              </p>
            )}
            <button
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 px-4 py-2.5 text-sm font-medium text-white"
            >
              <RotateCcw size={16} /> Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
