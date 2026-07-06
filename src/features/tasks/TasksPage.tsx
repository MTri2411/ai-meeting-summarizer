import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, ClipboardList, Filter, Search, ExternalLink } from 'lucide-react';
import { db } from '../../db/database';
import type { ActionItem, ActionItemStatus, Meeting, Member } from '../../types';
import { useUI } from '../../store/useUI';
import { SectionTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn, formatDateTime } from '../../lib/utils';
import {
  ACTION_STATUS_LABEL,
  ACTION_STATUS_ORDER,
  isOverdue,
  normalizeActionItems,
} from '../../lib/actionItems';
import { AssigneePopover, TaskStatusButton } from './taskControls';

interface TaskRow {
  meeting: Meeting;
  item: ActionItem;
  index: number; // vị trí trong meeting.summary.actionItems
}

export function TasksPage() {
  const { openResults } = useUI();
  const meetings = useLiveQuery(() => db.meetings.toArray(), []) ?? [];
  const members = useLiveQuery(() => db.members.toArray(), []) ?? [];

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ActionItemStatus | 'all' | 'overdue'>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [meetingFilter, setMeetingFilter] = useState<string>('all');

  const allRows = useMemo<TaskRow[]>(() => {
    const rows: TaskRow[] = [];
    for (const meeting of meetings) {
      const items = meeting.summary?.actionItems;
      if (!items?.length) continue;
      items.forEach((raw, index) => {
        rows.push({ meeting, item: { status: 'todo', ...raw }, index });
      });
    }
    return rows.sort((a, b) => b.meeting.createdAt - a.meeting.createdAt);
  }, [meetings]);

  const meetingsWithTasks = useMemo(
    () =>
      [...new Map(allRows.map((r) => [r.meeting.id, r.meeting])).values()].sort(
        (a, b) => b.createdAt - a.createdAt,
      ),
    [allRows],
  );

  const filtered = useMemo(() => {
    let rows = allRows;
    if (statusFilter === 'overdue') {
      rows = rows.filter((r) => isOverdue(r.item));
    } else if (statusFilter !== 'all') {
      rows = rows.filter((r) => (r.item.status ?? 'todo') === statusFilter);
    }
    if (assigneeFilter !== 'all') {
      rows = rows.filter((r) => (r.item.assignedMemberIds ?? []).includes(assigneeFilter));
    }
    if (meetingFilter !== 'all') {
      rows = rows.filter((r) => r.meeting.id === meetingFilter);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.item.task.toLowerCase().includes(q) ||
          (r.item.owner ?? '').toLowerCase().includes(q),
      );
    }
    return rows;
  }, [allRows, statusFilter, assigneeFilter, meetingFilter, query]);

  const stats = useMemo(() => {
    const total = allRows.length;
    const done = allRows.filter((r) => r.item.status === 'done').length;
    const inProgress = allRows.filter((r) => r.item.status === 'in_progress').length;
    const overdue = allRows.filter((r) => isOverdue(r.item)).length;
    return { total, done, inProgress, overdue };
  }, [allRows]);

  /** Cập nhật 1 item và ghi ngược vào meeting.summary.actionItems. */
  const patchItem = async (row: TaskRow, patch: Partial<ActionItem>) => {
    const meeting = await db.meetings.get(row.meeting.id);
    if (!meeting?.summary) return;
    // Chuẩn hóa để item cũ có id/status ổn định từ lần cập nhật đầu tiên
    const items = normalizeActionItems(meeting.summary.actionItems);
    if (!items[row.index]) return;
    items[row.index] = { ...items[row.index], ...patch };
    await db.meetings.update(meeting.id, {
      summary: { ...meeting.summary, actionItems: items },
      updatedAt: Date.now(),
    });
  };

  const toggleAssign = async (row: TaskRow, memberId: string) => {
    const current = row.item.assignedMemberIds ?? [];
    const next = current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId];
    await patchItem(row, { assignedMemberIds: next });
  };

  const grouped = useMemo(
    () =>
      ACTION_STATUS_ORDER.map((status) => ({
        status,
        rows: filtered.filter((r) => (r.item.status ?? 'todo') === status),
      })).filter((g) => g.rows.length > 0),
    [filtered],
  );

  return (
    <div className="mx-auto max-w-4xl">
      <SectionTitle
        title="Công việc"
        subtitle="Theo dõi, phân công và cập nhật tiến độ công việc từ tất cả cuộc họp"
        icon={<ClipboardList size={20} />}
      />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard label="Tổng công việc" value={stats.total} cls="text-slate-700" />
        <StatCard label="Đang làm" value={stats.inProgress} cls="text-amber-600" />
        <StatCard label="Hoàn thành" value={stats.done} cls="text-emerald-600" />
        <StatCard label="Quá hạn" value={stats.overdue} cls="text-rose-600" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Tìm công việc..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="relative">
          <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            title="Lọc theo trạng thái"
            className="input pl-9"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="todo">Chưa làm</option>
            <option value="in_progress">Đang làm</option>
            <option value="done">Hoàn thành</option>
            <option value="overdue">Quá hạn</option>
          </select>
        </div>
        <select
          title="Lọc theo người được gán"
          className="input max-w-[180px]"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
        >
          <option value="all">Mọi thành viên</option>
          {members.map((m: Member) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          title="Lọc theo cuộc họp"
          className="input max-w-[200px]"
          value={meetingFilter}
          onChange={(e) => setMeetingFilter(e.target.value)}
        >
          <option value="all">Mọi cuộc họp</option>
          {meetingsWithTasks.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </div>

      {allRows.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={28} />}
          title="Chưa có công việc nào"
          description="Công việc sẽ xuất hiện tại đây sau khi AI phân tích các cuộc họp."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={28} />}
          title="Không có kết quả phù hợp"
          description="Thử đổi từ khóa hoặc bộ lọc."
        />
      ) : (
        <div className="space-y-5">
          {grouped.map(({ status, rows }) => (
            <div key={status}>
              <h3
                className={cn(
                  'mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide',
                  status === 'todo' && 'text-slate-500',
                  status === 'in_progress' && 'text-amber-600',
                  status === 'done' && 'text-emerald-600',
                )}
              >
                {ACTION_STATUS_LABEL[status]}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                  {rows.length}
                </span>
              </h3>
              <div className="space-y-2">
                {rows.map((row) => {
                  const overdue = isOverdue(row.item);
                  const done = row.item.status === 'done';
                  return (
                    <div
                      key={row.item.id ?? `${row.meeting.id}-${row.index}`}
                      className={cn(
                        'card p-3',
                        done && 'border-emerald-200 bg-emerald-50/40',
                        overdue && 'border-rose-200 bg-rose-50/40',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <TaskStatusButton
                          status={row.item.status ?? 'todo'}
                          onChange={(next) => patchItem(row, { status: next })}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              'text-sm font-medium',
                              done ? 'text-slate-400 line-through' : 'text-slate-800',
                            )}
                          >
                            {row.item.task}
                          </p>
                          <button
                            type="button"
                            onClick={() => openResults(row.meeting.id)}
                            title="Mở cuộc họp"
                            className="mt-0.5 flex items-center gap-1 text-xs text-slate-400 transition hover:text-primary-600"
                          >
                            <ExternalLink size={11} />
                            <span className="truncate">
                              {row.meeting.title} · {formatDateTime(row.meeting.datetime)}
                            </span>
                          </button>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200/70 pt-2">
                        <AssigneePopover
                          members={members}
                          assignedIds={row.item.assignedMemberIds ?? []}
                          onToggle={(memberId) => toggleAssign(row, memberId)}
                        />
                        <label
                          className={cn(
                            'flex items-center gap-1.5 text-xs',
                            overdue ? 'font-medium text-rose-600' : 'text-slate-500',
                          )}
                        >
                          <CalendarDays size={13} />
                          <input
                            type="date"
                            title="Thời hạn"
                            value={row.item.dueDate ?? ''}
                            onChange={(e) =>
                              patchItem(row, { dueDate: e.target.value || undefined })
                            }
                            className={cn(
                              'rounded-md border bg-white px-1.5 py-0.5 text-xs outline-none transition',
                              overdue
                                ? 'border-rose-300 text-rose-600'
                                : 'border-slate-200 text-slate-600 focus:border-primary-300',
                            )}
                          />
                          {overdue && <span>Quá hạn</span>}
                          {!row.item.dueDate && row.item.deadline && (
                            <span className="text-slate-400">({row.item.deadline})</span>
                          )}
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, cls }: { label: string; value: number; cls: string }) {
  return (
    <div className="card p-3">
      <p className={cn('text-xl font-bold', cls)}>{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
