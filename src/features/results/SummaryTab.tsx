import { useMemo, useState } from 'react';
import { Save, Pencil, Plus, Trash2, ListChecks, Copy } from 'lucide-react';
import { db } from '../../db/database';
import type { ActionItem, Meeting, MeetingSummary, Member } from '../../types';
import { GlowButton } from '../../components/ui/GlowButton';
import { toast } from '../../store/useToast';
import { uid } from '../../lib/utils';
import { normalizeActionItems } from '../../lib/actionItems';
import { formatMemberDisplayName } from '../../lib/memberFormat';
import { AssigneePopover } from '../tasks/taskControls';

const sections: Array<{ key: keyof Omit<MeetingSummary, 'actionItems'>; label: string }> = [
  { key: 'attendees', label: '1. Thành phần tham dự' },
  { key: 'purpose', label: '2. Mục đích cuộc họp' },
  { key: 'mainContent', label: '3. Nội dung chính' },
  { key: 'discussion', label: '4. Trao đổi giữa Ban Giám đốc và các thành viên' },
  { key: 'agreements', label: '5. Thống nhất & vấn đề cần nghiên cứu' },
];

const emptySummary: MeetingSummary = {
  attendees: '',
  purpose: '',
  mainContent: '',
  discussion: '',
  agreements: '',
  actionItems: [],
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
  const [summary, setSummary] = useState<MeetingSummary>(() => {
    const base = meeting.summary ?? emptySummary;
    return { ...base, actionItems: normalizeActionItems(base.actionItems) };
  });
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);

  const assignableMembers = useMemo(() => {
    if (meeting.attendees.length > 0) {
      const ids = new Set(meeting.attendees.map((a) => a.memberId));
      return members.filter((m) => ids.has(m.id));
    }
    return members;
  }, [meeting.attendees, members]);

  const set = (patch: Partial<MeetingSummary>) => {
    setSummary((s) => ({ ...s, ...patch }));
    setDirty(true);
  };

  const setItem = (idx: number, patch: Partial<ActionItem>) => {
    set({ actionItems: summary.actionItems.map((a, i) => (i === idx ? { ...a, ...patch } : a)) });
  };

  const addItem = () =>
    set({
      actionItems: [
        ...summary.actionItems,
        { id: uid('act'), task: '', owner: '', deadline: '', status: 'todo' },
      ],
    });

  const removeItem = (idx: number) =>
    set({ actionItems: summary.actionItems.filter((_, i) => i !== idx) });

  const save = async () => {
    await db.meetings.update(meeting.id, { summary, updatedAt: Date.now() });
    setDirty(false);
    setEditing(false);
    toast.success('Đã lưu tóm tắt');
  };

  const persistSummary = async (next: MeetingSummary) => {
    setSummary(next);
    await db.meetings.update(meeting.id, { summary: next, updatedAt: Date.now() });
  };

  /** Cập nhật 1 action item và lưu ngay (không cần vào chế độ chỉnh sửa). */
  const patchItemPersist = async (idx: number, patch: Partial<ActionItem>) => {
    const nextItems = summary.actionItems.map((a, i) => (i === idx ? { ...a, ...patch } : a));
    await persistSummary({ ...summary, actionItems: nextItems });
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

  if (!meeting.summary && !editing) {
    return <p className="py-10 text-center text-sm text-slate-400">Chưa có bản tóm tắt.</p>;
  }

  return (
    <div>
      <div className="mb-4 flex justify-end">
        {editing ? (
          <GlowButton size="sm" icon={<Save size={14} />} onClick={save} disabled={!dirty}>
            Lưu
          </GlowButton>
        ) : (
          <GlowButton size="sm" variant="secondary" icon={<Pencil size={14} />} onClick={() => setEditing(true)}>
            Chỉnh sửa
          </GlowButton>
        )}
      </div>

      <div className="space-y-5">
        {sections.map((sec) => (
          <div key={sec.key}>
            <h3 className="mb-1.5 text-sm font-semibold text-primary-600">{sec.label}</h3>
            {editing ? (
              <textarea
                title="Chỉnh sửa tóm tắt"
                className="input min-h-[80px] resize-y text-sm"
                value={summary[sec.key]}
                onChange={(e) => set({ [sec.key]: e.target.value } as Partial<MeetingSummary>)}
              />
            ) : (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {summary[sec.key] || <span className="italic text-slate-500">(Không có)</span>}
              </p>
            )}
          </div>
        ))}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-primary-600">
              <ListChecks size={15} /> Công việc cần làm
            </h3>
            {editing && (
              <GlowButton size="sm" variant="ghost" icon={<Plus size={14} />} onClick={addItem}>
                Thêm
              </GlowButton>
            )}
          </div>

          {!editing && summary.actionItems.length > 0 && (
            <p className="mb-2 text-xs text-slate-400">
              Theo dõi tiến độ và thời hạn tại mục &quot;Công việc&quot; trên thanh bên.
            </p>
          )}

          {summary.actionItems.length === 0 ? (
            <p className="text-sm italic text-slate-500">(Không có công việc nào)</p>
          ) : editing ? (
            <div className="space-y-2">
              {summary.actionItems.map((a, i) => (
                <div key={i} className="grid grid-cols-12 gap-2">
                  <input
                    className="input col-span-6 text-sm"
                    placeholder="Công việc"
                    value={a.task}
                    onChange={(e) => setItem(i, { task: e.target.value })}
                  />
                  <input
                    className="input col-span-3 text-sm"
                    placeholder="Người phụ trách"
                    value={a.owner ?? ''}
                    onChange={(e) => setItem(i, { owner: e.target.value })}
                  />
                  <input
                    className="input col-span-2 text-sm"
                    placeholder="Thời hạn"
                    value={a.deadline ?? ''}
                    onChange={(e) => setItem(i, { deadline: e.target.value })}
                  />
                  <button
                    title="Xóa công việc"
                    onClick={() => removeItem(i)}
                    className="col-span-1 grid place-items-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {summary.actionItems.map((a, i) => (
                <div
                  key={a.id ?? i}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{a.task}</p>
                      {a.owner && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          Người phụ trách (AI): {a.owner}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      title="Sao chép nội dung"
                      onClick={() => copyAction(a)}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-primary-600"
                    >
                      <Copy size={14} />
                    </button>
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
    </div>
  );
}
