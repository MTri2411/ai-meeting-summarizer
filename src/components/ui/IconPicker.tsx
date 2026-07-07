import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { DEPT_ICONS, getDeptIcon } from '../../data/deptIcons';
import { cn } from '../../lib/utils';

interface IconPickerProps {
  value?: string;
  onChange: (name: string) => void;
  /** Kích thước nút kích hoạt */
  size?: 'sm' | 'md';
  title?: string;
}

/** Nút chọn icon dạng popover lưới (dùng cho phòng ban). */
export function IconPicker({ value, onChange, size = 'md', title = 'Chọn icon' }: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const Current = getDeptIcon(value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const btnSize = size === 'md' ? 'h-8 w-8' : 'h-7 w-7';
  const iconSize = size === 'md' ? 16 : 14;

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        title={title}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'grid place-items-center rounded-lg border border-slate-200 bg-white text-primary-600 transition hover:border-primary-300 hover:bg-primary-50',
          btnSize,
          open && 'border-primary-400 ring-2 ring-primary-100',
        )}
      >
        <Current size={iconSize} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="mb-1.5 flex items-center gap-1 px-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">
            <ChevronDown size={11} /> Chọn icon phòng ban
          </div>
          <div className="grid max-h-56 grid-cols-6 gap-1 overflow-y-auto">
            {DEPT_ICONS.map(({ value: name, label, Icon }) => {
              const active = value === name;
              return (
                <button
                  key={name}
                  type="button"
                  title={label}
                  onClick={() => {
                    onChange(name);
                    setOpen(false);
                  }}
                  className={cn(
                    'grid aspect-square place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-primary-600',
                    active && 'bg-primary-500 text-white hover:bg-primary-500 hover:text-white',
                  )}
                >
                  <Icon size={16} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
