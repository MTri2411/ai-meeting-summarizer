import { useEffect, useMemo, useState } from 'react';
import {
  Save,
  Pencil,
  Plus,
  Trash2,
  ListChecks,
  Copy,
  Star,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import type { ActionItem, Meeting, MeetingSummary, Member } from '../../types';
import { GlowButton } from '../../components/ui/GlowButton';
import { toast } from '../../store/useToast';
import { cn, uid } from '../../lib/utils';
import { normalizeMeetingSummary } from '../../lib/summaryNormalize';
import { formatMemberDisplayName } from '../../lib/memberFormat';
import { AssigneePopover } from '../tasks/taskControls';

type HighlightKey = 'purpose' | 'mainContent' | 'discussion' | 'agreements';

const sections: Array<{
  key: keyof Omit<MeetingSummary, 'actionItems' | 'highlights'>;
  label: string;
  editable: boolean;
}> = [
  { key: 'attendees', label: '1. Thành phần tham dự', editable: false },
  { key: 'purpose', label: '2. Mục đích cuộc họp', editable: true },
  { key: 'mainContent', label: '3. Nội dung chính', editable: true },
  { key: 'discussion', label: '4. Trao đổi giữa Ban Giám đốc và các thành viên', editable: true },
  { key: 'agreements', label: '5. Thống nhất & vấn đề cần nghiên cứu', editable: true },
];

const emptySummary: MeetingSummary = {
  attendees: '',
  purpose: '',
  mainContent: '',
  discussion: '',
  agreements: '',
  actionItems: [],
  highlights: {},
};

function formatActionForCopy(a: ActionItem, members: Member[]): string {
  const lines = [a.task];
  const memberById = new Map(members.map((m) => [m.id, m]));
  const assigned = (a.assignedMemberIds ?? [])
    .map((id) => memberById.get(id))
    .filter((m): m is Member => Boolean(m))
    .map((m) => formatMemberDisplayName(m));
  if (assigned.length) {
    lines.push(`Người phụ trách: ${assigned.join(', ')}`);
  } else if (a.owner) {
    lines.push(`Người phụ trách: ${a.owner}`);
  }
  if (a.deadline) lines.push(`Thời hạn: ${a.deadline}`);
  return lines.join('\n');
}

interface SummaryTabProps {
  meeting: Meeting;
  members: Member[];
}

export function SummaryTab({ meeting, members }: SummaryTabProps) {
  const [summary, setSummary] = useState<MeetingSummary>(() =>
    normalizeMeetingSummary(meeting.summary ?? emptySummary),
  );
  // Mục văn bản đang chỉnh sửa (null = không sửa mục nào)
  const [editingKey, setEditingKey] = useState<HighlightKey | null>(null);
  const [draft, setDraft] = useState('');
  // Chế độ chỉnh sửa danh sách công việc (thêm/xóa/sửa nội dung)
  const [editingTasks, setEditingTasks] = useState(false);
  const [taskDrafts, setTaskDrafts] = useState<ActionItem[]>([]);

  const needsAttendeeSelection = !meeting.noAttendees && meeting.attendees.length === 0;

  useEffect(() => {
    setEditingKey(null);
    setEditingTasks(false);
  }, [meeting.id]);

  // Đồng bộ bản mirror từ DB (giữ nguyên draft đang sửa vì chúng nằm state riêng).
  useEffect(() => {
    setSummary(normalizeMeetingSummary(meeting.summary ?? emptySummary));
  }, [meeting.summary, meeting.id]);

  const assignableMembers = useMemo(() => {
    if (meeting.attendees.length > 0) {
      const ids = new Set(meeting.attendees.map((a) => a.memberId));
      return members.filter((m) => ids.has(m.id));
    }
    return members;
  }, [meeting.attendees, members]);

  const persistSummary = async (next: MeetingSummary) => {
    const normalized = normalizeMeetingSummary(next);
    setSummary(normalized);
    await db.meetings.update(meeting.id, { summary: normalized, updatedAt: Date.now() });
  };

  // ===== Chỉnh sửa văn bản từng mục =====
  const startEdit = (key: HighlightKey) => {
    setDraft(summary[key] ?? '');
    setEditingKey(key);
  };

  const saveEdit = async () => {
    if (!editingKey) return;
    await persistSummary({ ...summary, [editingKey]: draft });
    setEditingKey(null);
    toast.success('Đã lưu mục');
  };

  const toggleHighlight = async (key: HighlightKey) => {
    const highlights = { ...(summary.highlights ?? {}) };
    highlights[key] = !highlights[key];
    await persistSummary({ ...summary, highlights });
  };

  // ===== Công việc cần làm =====
  const moveItem = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= summary.actionItems.length) return;
    const items = [...summary.actionItems];
    [items[idx], items[target]] = [items[target], items[idx]];
    await persistSummary({ ...summary, actionItems: items });
  };

  const toggleImportant = async (idx: number) => {
    const items = summary.actionItems.map((a, i) =>
      i === idx ? { ...a, important: !a.important } : a,
    );
    await persistSummary({ ...summary, actionItems: items });
  };

  const patchItemPersist = async (idx: number, patch: Partial<ActionItem>) => {
    const items = summary.actionItems.map((a, i) => (i === idx ? { ...a, ...patch } : a));
    await persistSummary({ ...summary, actionItems: items });
  };

  const toggleAssign = async (idx: number, memberId: string) => {
    const current = summary.actionItems[idx].assignedMemberIds ?? [];
    const nextIds = current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId];
    await patchItemPersist(idx, { assignedMemberIds: nextIds });
  };

  const copyAction = async (a: ActionItem) => {
    try {
      await navigator.clipboard.writeText(formatActionForCopy(a, members));
      toast.success('Đã sao chép nội dung công việc');
    } catch {
      toast.error('Không sao chép được');
    }
  };

  // Chỉnh sửa danh sách công việc (thêm/xóa/sửa nội dung)
  const startEditTasks = () => {
    setTaskDrafts(summary.actionItems.map((a) => ({ ...a })));
    setEditingTasks(true);
  };

  const setTaskDraft = (idx: number, patch: Partial<ActionItem>) =>
    setTaskDrafts((rows) => rows.map((a, i) => (i === idx ? { ...a, ...patch } : a)));

  const addTaskDraft = () =>
    setTaskDrafts((rows) => [
      ...rows,
      { id: uid('act'), task: '', owner: '', deadline: '', status: 'todo' },
    ]);

  const removeTaskDraft = (idx: number) =>
    setTaskDrafts((rows) => rows.filter((_, i) => i !== idx));

  const saveTasks = async () => {
    const cleaned = taskDrafts.filter((a) => a.task.trim() || a.owner?.trim() || a.deadline?.trim());
    await persistSummary({ ...summary, actionItems: cleaned });
    setEditingTasks(false);
    toast.success('Đã lưu công việc');
  };

  if (!meeting.summary) {
    return <p className="py-10 text-center text-sm text-slate-400">Chưa có bản tóm tắt.</p>;
  }

  return (
    <div className="space-y-5">
      {sections.map((sec) => {
        const showAttendeePrompt = sec.key === 'attendees' && needsAttendeeSelection;
        const highlighted =
          sec.editable && !!summary.highlights?.[sec.key as HighlightKey];
        const isEditing = editingKey === sec.key;

        return (
          <div
            key={sec.key}
            className={cn(
              highlighted && 'rounded-xl border-l-4 border-amber-400 bg-amber-50/70 py-2 pl-3 pr-2',
            )}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h3
                className={cn(
                  'flex items-center gap-1.5 text-sm font-semibold',
                  highlighted ? 'text-amber-700' : 'text-primary-600',
                )}
              >
                {highlighted && <Star size={14} className="fill-amber-400 text-amber-400" />}
                {sec.label}
              </h3>

              {sec.editable && (
                <div className="flex shrink-0 items-center gap-1">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        title="Lưu mục"
                        onClick={saveEdit}
                        className="flex items-center gap-1 rounded-lg bg-primary-500 px-2 py-1 text-xs font-medium text-white transition hover:bg-primary-600"
                      >
                        <Save size={13} /> Lưu
                      </button>
                      <button
                        type="button"
                        title="Hủy"
                        onClick={() => setEditingKey(null)}
                        className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X size={15} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        title={highlighted ? 'Bỏ đánh dấu quan trọng' : 'Đánh dấu quan trọng'}
                        onClick={() => toggleHighlight(sec.key as HighlightKey)}
                        className={cn(
                          'grid h-7 w-7 place-items-center rounded-lg transition',
                          highlighted
                            ? 'text-amber-500 hover:bg-amber-100'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-amber-500',
                        )}
                      >
                        <Star size={15} className={cn(highlighted && 'fill-amber-400')} />
                      </button>
                      <button
                        type="button"
                        title="Chỉnh sửa mục"
                        onClick={() => startEdit(sec.key as HighlightKey)}
                        className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-primary-600"
                      >
                        <Pencil size={14} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {showAttendeePrompt ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                Chưa có thành viên tham dự. Hãy thêm thành viên cuộc họp ở mục{' '}
                <b>Thành viên tham dự</b> phía trên (Giám đốc mặc định không được tính).
              </div>
            ) : isEditing ? (
              <textarea
                title="Chỉnh sửa mục"
                autoFocus
                className="input min-h-[100px] resize-y text-sm"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            ) : (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {summary[sec.key] || <span className="italic text-slate-500">(Không có)</span>}
              </p>
            )}
          </div>
        );
      })}

      {/* Công việc cần làm */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-primary-600">
            <ListChecks size={15} /> Công việc cần làm
          </h3>
          {editingTasks ? (
            <div className="flex items-center gap-1">
              <GlowButton size="sm" variant="ghost" icon={<Plus size={14} />} onClick={addTaskDraft}>
                Thêm
              </GlowButton>
              <GlowButton size="sm" icon={<Save size={14} />} onClick={saveTasks}>
                Lưu
              </GlowButton>
              <button
                type="button"
                title="Hủy"
                onClick={() => setEditingTasks(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            summary.actionItems.length > 0 && (
              <GlowButton
                size="sm"
                variant="secondary"
                icon={<Pencil size={14} />}
                onClick={startEditTasks}
              >
                Chỉnh sửa
              </GlowButton>
            )
          )}
        </div>

        {!editingTasks && summary.actionItems.length > 0 && (
          <p className="mb-2 text-xs text-slate-400">
            Dùng mũi tên để sắp xếp, biểu tượng sao để đánh dấu việc quan trọng. Theo dõi tiến độ tại
            mục &quot;Công việc&quot; trên thanh bên.
          </p>
        )}

        {summary.actionItems.length === 0 && !editingTasks ? (
          <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-300 px-3 py-3">
            <p className="text-sm italic text-slate-500">(Không có công việc nào)</p>
            <GlowButton size="sm" variant="ghost" icon={<Plus size={14} />} onClick={startEditTasks}>
              Thêm công việc
            </GlowButton>
          </div>
        ) : editingTasks ? (
          <div className="space-y-2">
            {taskDrafts.map((a, i) => (
              <div key={a.id ?? i} className="grid grid-cols-12 gap-2">
                <input
                  className="input col-span-6 text-sm"
                  placeholder="Công việc"
                  value={a.task}
                  onChange={(e) => setTaskDraft(i, { task: e.target.value })}
                />
                <input
                  className="input col-span-3 text-sm"
                  placeholder="Người phụ trách"
                  value={a.owner ?? ''}
                  onChange={(e) => setTaskDraft(i, { owner: e.target.value })}
                />
                <input
                  className="input col-span-2 text-sm"
                  placeholder="Thời hạn"
                  value={a.deadline ?? ''}
                  onChange={(e) => setTaskDraft(i, { deadline: e.target.value })}
                />
                <button
                  title="Xóa công việc"
                  onClick={() => removeTaskDraft(i)}
                  className="col-span-1 grid place-items-center rounded-lg text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-500"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {taskDrafts.length === 0 && (
              <p className="text-sm italic text-slate-500">
                Bấm &quot;Thêm&quot; để tạo công việc mới.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {summary.actionItems.map((a, i) => (
              <div
                key={a.id ?? i}
                className={cn(
                  'rounded-xl border p-3 transition',
                  a.important
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50/50',
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="flex flex-col gap-0.5 pt-0.5">
                    <button
                      type="button"
                      title="Lên"
                      disabled={i === 0}
                      onClick={() => moveItem(i, -1)}
                      className="grid h-5 w-5 place-items-center rounded text-slate-400 transition hover:bg-white hover:text-primary-600 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      title="Xuống"
                      disabled={i === summary.actionItems.length - 1}
                      onClick={() => moveItem(i, 1)}
                      className="grid h-5 w-5 place-items-center rounded text-slate-400 transition hover:bg-white hover:text-primary-600 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800">{a.task}</p>
                    {a.owner && (
                      <p className="mt-0.5 text-xs text-slate-500">Người phụ trách (AI): {a.owner}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title={a.important ? 'Bỏ đánh dấu quan trọng' : 'Đánh dấu quan trọng'}
                      onClick={() => toggleImportant(i)}
                      className={cn(
                        'grid h-7 w-7 place-items-center rounded-lg transition',
                        a.important
                          ? 'text-amber-500 hover:bg-amber-100'
                          : 'text-slate-400 hover:bg-white hover:text-amber-500',
                      )}
                    >
                      <Star size={14} className={cn(a.important && 'fill-amber-400')} />
                    </button>
                    <button
                      type="button"
                      title="Sao chép nội dung"
                      onClick={() => copyAction(a)}
                      className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-white hover:text-primary-600"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 border-t border-slate-200/70 pt-2">
                  <AssigneePopover
                    members={assignableMembers}
                    assignedIds={a.assignedMemberIds ?? []}
                    onToggle={(memberId) => toggleAssign(i, memberId)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
