import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Circle, CircleDot, CheckCircle2, UserPlus } from 'lucide-react';
import type { ActionItemStatus, Member } from '../../types';
import { cn } from '../../lib/utils';
import { ACTION_STATUS_LABEL, nextStatus } from '../../lib/actionItems';
import { formatMemberDisplayName } from '../../lib/memberFormat';
import { MemberAvatar } from '../../components/ui/MemberAvatar';

export const STATUS_STYLES: Record<
  ActionItemStatus,
  { chip: string; icon: typeof Circle }
> = {
  todo: {
    chip: 'border-slate-300 bg-white text-slate-600 hover:border-slate-400',
    icon: Circle,
  },
  in_progress: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 hover:border-amber-400',
    icon: CircleDot,
  },
  done: {
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-emerald-400',
    icon: CheckCircle2,
  },
};

interface TaskStatusButtonProps {
  status: ActionItemStatus;
  onChange: (next: ActionItemStatus) => void;
  size?: 'sm' | 'md';
}

/** Nút chuyển trạng thái 3 mức: Chưa làm → Đang làm → Hoàn thành. */
export function TaskStatusButton({ status, onChange, size = 'md' }: TaskStatusButtonProps) {
  const s = STATUS_STYLES[status];
  const Icon = s.icon;
  return (
    <button
      type="button"
      title={`${ACTION_STATUS_LABEL[status]} — bấm để chuyển trạng thái`}
      onClick={() => onChange(nextStatus(status))}
      className={cn(
        'flex shrink-0 items-center gap-1.5 rounded-full border font-medium transition',
        size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]',
        s.chip,
      )}
    >
      <Icon size={size === 'md' ? 14 : 12} />
      {ACTION_STATUS_LABEL[status]}
    </button>
  );
}

interface AssigneePopoverProps {
  members: Member[];
  assignedIds: string[];
  onToggle: (memberId: string) => void;
}

/** Chip các thành viên đã gán + popover chọn thêm/bỏ. */
export function AssigneePopover({ members, assignedIds, onToggle }: AssigneePopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const assigned = members.filter((m) => assignedIds.includes(m.id));

  return (
    <div ref={ref} className="relative flex flex-wrap items-center gap-1.5">
      {assigned.map((m) => (
        <span
          key={m.id}
          className="flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50 py-0.5 pl-0.5 pr-2 text-[11px] text-primary-800"
        >
          <MemberAvatar name={m.name} size="xs" />
          {m.name}
        </span>
      ))}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-[11px] transition',
          open
            ? 'border-primary-400 text-primary-600'
            : 'border-slate-300 text-slate-500 hover:border-primary-300 hover:text-primary-600',
        )}
      >
        <UserPlus size={12} />
        {assigned.length === 0 ? 'Gán người' : ''}
        <ChevronDown size={11} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 max-h-56 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {members.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-slate-500">Chưa có thành viên.</p>
          ) : (
            members.map((m) => {
              const checked = assignedIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onToggle(m.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-slate-50',
                    checked && 'bg-primary-50/60',
                  )}
                >
                  <MemberAvatar name={m.name} size="xs" />
                  <span className="min-w-0 flex-1 truncate">
                    {formatMemberDisplayName(m)}
                    {m.title ? <span className="text-slate-400"> · {m.title}</span> : null}
                  </span>
                  {checked && <Check size={13} className="shrink-0 text-primary-600" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
