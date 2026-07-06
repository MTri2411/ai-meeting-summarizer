import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Sparkles,
  Check,
  X,
  UserCog,
  BookOpen,
  Repeat,
  Gavel,
  ChevronDown,
  Undo2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { db } from '../../db/database';
import { applySuggestion, revertSuggestion } from '../../services/learning/applySuggestion';
import type { PendingSuggestion, SuggestionType } from '../../types';
import { toast } from '../../store/useToast';
import { cn } from '../../lib/utils';

const typeMeta: Record<
  SuggestionType,
  { label: string; shortLabel: string; icon: JSX.Element; badge: string }
> = {
  member_update: {
    label: 'Cập nhật hồ sơ thành viên',
    shortLabel: 'Thành viên',
    icon: <UserCog size={12} />,
    badge: 'bg-sky-50 text-sky-700 ring-sky-200/80',
  },
  new_knowledge: {
    label: 'Tri thức mới',
    shortLabel: 'Tri thức',
    icon: <BookOpen size={12} />,
    badge: 'bg-accent-50 text-accent-700 ring-accent-200/80',
  },
  recurring_topic: {
    label: 'Chủ đề lặp lại',
    shortLabel: 'Chủ đề',
    icon: <Repeat size={12} />,
    badge: 'bg-amber-50 text-amber-700 ring-amber-200/80',
  },
  decision: {
    label: 'Quyết định',
    shortLabel: 'Quyết định',
    icon: <Gavel size={12} />,
    badge: 'bg-primary-50 text-primary-700 ring-primary-200/80',
  },
};

const typeAccent: Record<SuggestionType, string> = {
  member_update: 'border-l-sky-400',
  new_knowledge: 'border-l-accent-400',
  recurring_topic: 'border-l-amber-400',
  decision: 'border-l-primary-400',
};

interface SuggestionsBannerProps {
  meetingId: string;
  variant?: 'inline' | 'sidebar';
}

function SuggestionCard({
  suggestion,
  variant,
  onAccept,
  onReject,
  onRevert,
}: {
  suggestion: PendingSuggestion;
  variant: 'inline' | 'sidebar';
  onAccept: (s: PendingSuggestion) => void;
  onReject: (s: PendingSuggestion) => void;
  onRevert: (s: PendingSuggestion) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const meta = typeMeta[suggestion.type];
  const isSidebar = variant === 'sidebar';
  const isLong = suggestion.content.length > 160;
  const title = suggestion.description || meta.label;
  const applied = suggestion.status === 'accepted';

  return (
    <motion.div
      layout
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-soft',
        isSidebar && 'border-l-[3px]',
        isSidebar && typeAccent[suggestion.type],
      )}
    >
      <div className={cn('p-3.5', isSidebar && 'space-y-3')}>
        {/* Header: badge + actions */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
              meta.badge,
            )}
          >
            {meta.icon}
            {isSidebar ? meta.shortLabel : meta.label}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {applied ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-lg bg-accent-400/12 px-2 py-1 text-[11px] font-medium text-accent-600">
                  <Check size={12} />
                  Đã cập nhật
                </span>
                <button
                  onClick={() => onRevert(suggestion)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-xs text-slate-500 transition hover:bg-rose-50 hover:text-rose-500"
                  title="Hoàn tác — gỡ nội dung này khỏi hồ sơ"
                >
                  <Undo2 size={13} />
                  {isSidebar ? null : 'Hoàn tác'}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onAccept(suggestion)}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent-400/12 px-2 py-1.5 text-xs font-medium text-accent-600 transition hover:bg-accent-400/22"
                  title="Duyệt"
                >
                  <Check size={14} />
                  {isSidebar ? null : 'Duyệt'}
                </button>
                <button
                  onClick={() => onReject(suggestion)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-xs text-slate-400 transition hover:bg-rose-50 hover:text-rose-500"
                  title="Bỏ qua"
                >
                  <X size={14} />
                  {isSidebar ? null : 'Bỏ qua'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Content — full width below header */}
        <div className="min-w-0">
          <p className="text-sm font-medium leading-snug text-slate-800">{title}</p>
          <p
            className={cn(
              'mt-1.5 text-xs leading-relaxed text-slate-500',
              !expanded && isLong && 'line-clamp-4',
            )}
          >
            {suggestion.content}
          </p>
          {isLong && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-primary-600 hover:text-primary-700"
            >
              {expanded ? 'Thu gọn' : 'Xem thêm'}
              <ChevronDown
                size={12}
                className={cn('transition-transform', expanded && 'rotate-180')}
              />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function SuggestionsBanner({ meetingId, variant = 'inline' }: SuggestionsBannerProps) {
  const suggestions =
    useLiveQuery(
      () =>
        db.pendingSuggestions
          .where('meetingId')
          .equals(meetingId)
          .filter((s) => s.status === 'pending' || s.status === 'accepted')
          .toArray(),
      [meetingId],
    ) ?? [];

  const meeting = useLiveQuery(() => db.meetings.get(meetingId), [meetingId]);

  const pendingCount = suggestions.filter((s) => s.status === 'pending').length;
  const appliedCount = suggestions.length - pendingCount;

  const accept = async (s: PendingSuggestion) => {
    try {
      await applySuggestion(s, meeting?.title);
      toast.success('Đã cập nhật hồ sơ', 'Nội dung đã được ghi vào ngữ cảnh công ty.');
    } catch (e: any) {
      toast.error('Không thể cập nhật', e?.message);
    }
  };

  const reject = async (s: PendingSuggestion) => {
    await db.pendingSuggestions.update(s.id, { status: 'rejected' });
  };

  const revert = async (s: PendingSuggestion) => {
    try {
      await revertSuggestion(s);
      toast.success('Đã hoàn tác', 'Nội dung đã được gỡ khỏi ngữ cảnh công ty.');
    } catch (e: any) {
      toast.error('Không thể hoàn tác', e?.message);
    }
  };

  const isSidebar = variant === 'sidebar';
  const isEmpty = suggestions.length === 0;

  if (!isSidebar && isEmpty) return null;

  return (
    <motion.aside
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'rounded-2xl border border-primary-200/70 bg-gradient-to-b from-primary-50/80 to-white',
        isSidebar
          ? 'sticky top-4 max-h-[calc(100vh-8rem)] overflow-y-auto p-4'
          : 'mb-5 p-4',
      )}
    >
      {/* Header */}
      <div className="mb-4 flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-500/12 text-primary-600">
          <Sparkles size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900">
            Tri thức tích lũy từ cuộc họp
          </h3>
          {!isEmpty && (
            <p className="mt-0.5 text-xs font-medium text-primary-600">
              {appliedCount > 0 && `${appliedCount} mục đã tự cập nhật`}
              {appliedCount > 0 && pendingCount > 0 && ' · '}
              {pendingCount > 0 && `${pendingCount} mục chờ duyệt`}
            </p>
          )}
        </div>
      </div>

      {isEmpty ? (
        <p className="text-xs leading-relaxed text-slate-500">
          Chưa có cập nhật nào. Khi phát hiện thông tin quan trọng từ cuộc họp, AI sẽ tự
          động bổ sung vào ngữ cảnh công ty và liệt kê tại đây.
        </p>
      ) : (
        <>
          <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
            AI đã tự động bổ sung các nội dung dưới đây vào ngữ cảnh công ty. Bấm
            &quot;Hoàn tác&quot; để gỡ mục không phù hợp.
          </p>
          <div className="space-y-2.5">
            <AnimatePresence mode="popLayout">
              {suggestions.map((s) => (
                <SuggestionCard
                  key={s.id}
                  suggestion={s}
                  variant={variant}
                  onAccept={accept}
                  onReject={reject}
                  onRevert={revert}
                />
              ))}
            </AnimatePresence>
          </div>
        </>
      )}
    </motion.aside>
  );
}
