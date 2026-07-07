import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Users, Search, X, Check, Plus, Network, Pencil, ChevronUp } from 'lucide-react';
import { db } from '../../db/database';
import type { Meeting, MeetingAttendee, Member } from '../../types';
import { cn } from '../../lib/utils';
import { asText, normalizeMeetingSummary } from '../../lib/summaryNormalize';
import { formatAttendeeLine, formatMemberDisplayName } from '../../lib/memberFormat';
import { getDeptIcon } from '../../data/deptIcons';
import { Card } from '../../components/ui/Card';
import { MemberAvatar } from '../../components/ui/MemberAvatar';
import { GlowButton } from '../../components/ui/GlowButton';
import { useUI } from '../../store/useUI';

export function buildAttendeesSummaryText(
  attendees: MeetingAttendee[],
  members: Member[],
): string {
  const byId = new Map(members.map((m) => [m.id, m]));
  const lines = attendees
    .map((a) => {
      const m = byId.get(a.memberId);
      if (!m) return null;
      return `- ${formatAttendeeLine(m)}`;
    })
    .filter(Boolean) as string[];
  return lines.join('\n');
}

/** Bỏ dấu tiếng Việt để tìm kiếm dễ hơn. */
function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

interface AttendeeSelectorProps {
  meeting: Meeting;
  members: Member[];
}

export function AttendeeSelector({ meeting, members }: AttendeeSelectorProps) {
  const { openModal } = useUI();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);

  const departments = useLiveQuery(() => db.departments.toArray(), []) ?? [];
  const deptIconByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) if (d.icon) map.set(d.name, d.icon);
    return map;
  }, [departments]);

  // Gỡ nội dung thành phần tham dự do AI tự suy đoán (cuộc họp cũ hoặc lỗi pipeline).
  useEffect(() => {
    if (meeting.noAttendees || meeting.attendees.length > 0) return;
    if (!asText(meeting.summary?.attendees).trim()) return;
    void db.meetings.update(meeting.id, {
      summary: normalizeMeetingSummary({ ...meeting.summary, attendees: '' }),
      updatedAt: Date.now(),
    });
  }, [meeting.id, meeting.attendees.length, meeting.noAttendees, meeting.summary?.attendees]);

  const selectedIds = useMemo(
    () => new Set(meeting.attendees.map((a) => a.memberId)),
    [meeting.attendees],
  );

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const filteredMembers = useMemo(() => {
    const q = normalizeSearch(query.trim());
    if (!q) return members;
    return members.filter((m) =>
      normalizeSearch(`${m.name} ${m.title ?? ''} ${m.department ?? ''}`).includes(q),
    );
  }, [members, query]);

  const membersByDept = useMemo(() => {
    const groups = new Map<string, Member[]>();
    for (const m of filteredMembers) {
      const dept = m.department?.trim() || 'Chưa phân phòng';
      if (!groups.has(dept)) groups.set(dept, []);
      groups.get(dept)!.push(m);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => {
        if (a === 'Chưa phân phòng') return 1;
        if (b === 'Chưa phân phòng') return -1;
        return a.localeCompare(b, 'vi');
      })
      .map(([dept, list]) => ({
        dept,
        list: [...list].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
      }));
  }, [filteredMembers]);

  const persist = async (
    attendees: MeetingAttendee[],
    patch: Partial<Meeting> = {},
  ) => {
    const attendeesText =
      patch.noAttendees || attendees.length === 0
        ? patch.noAttendees
          ? '(Không có thành viên tham dự)'
          : '' // Chưa chọn thành viên → để trống, nhắc thư ký thêm ở phần Tóm tắt
        : buildAttendeesSummaryText(attendees, members);

    const summary = meeting.summary
      ? normalizeMeetingSummary({ ...meeting.summary, attendees: attendeesText })
      : undefined;

    await db.meetings.update(meeting.id, {
      attendees,
      summary,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  // Giám đốc không được tự động tính; thư ký chủ động chọn thành viên tham dự.

  const toggleMember = async (memberId: string) => {
    const next = selectedIds.has(memberId)
      ? meeting.attendees.filter((a) => a.memberId !== memberId)
      : [...meeting.attendees, { memberId, sessionNote: '' }];
    await persist(next, { noAttendees: false });
  };

  /** Chọn/bỏ chọn cả một phòng ban. */
  const toggleDept = async (list: Member[]) => {
    const allSelected = list.every((m) => selectedIds.has(m.id));
    let next: MeetingAttendee[];
    if (allSelected) {
      const ids = new Set(list.map((m) => m.id));
      next = meeting.attendees.filter((a) => !ids.has(a.memberId));
    } else {
      const missing = list
        .filter((m) => !selectedIds.has(m.id))
        .map((m) => ({ memberId: m.id, sessionNote: '' }));
      next = [...meeting.attendees, ...missing];
    }
    await persist(next, { noAttendees: false });
  };

  const toggleNoAttendees = async (checked: boolean) => {
    if (checked) {
      await persist([], { noAttendees: true });
    } else {
      await persist(meeting.attendees, { noAttendees: false });
    }
  };

  const selectedCount = meeting.attendees.length;
  const attendeesReady = meeting.noAttendees || selectedCount > 0;
  const selectedMembers = meeting.attendees
    .map((a) => memberById.get(a.memberId))
    .filter((m): m is Member => Boolean(m));

  // Thu gọn: nếu đã chọn xong (hoặc đánh dấu không có), ẩn phần chọn cho gọn;
  // chưa chọn ai thì bung sẵn để thao tác.
  const showPicker = !meeting.noAttendees && (expanded || selectedCount === 0);

  return (
    <Card className="mb-4 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-primary-500" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Thành viên tham dự</h3>
            <p className="text-xs text-slate-500">
              Đã chọn{' '}
              <span className="font-semibold text-primary-600">
                {selectedCount}/{members.length}
              </span>{' '}
              thành viên
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {!meeting.noAttendees && members.length > 0 && selectedCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-primary-300 hover:text-primary-600"
            >
              {showPicker ? (
                <>
                  <ChevronUp size={13} /> Thu gọn
                </>
              ) : (
                <>
                  <Pencil size={13} /> Chỉnh sửa danh sách
                </>
              )}
            </button>
          )}
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={!!meeting.noAttendees}
              onChange={(e) => toggleNoAttendees(e.target.checked)}
              className="h-4 w-4 accent-primary-500"
            />
            Không có thành viên tham dự
          </label>
        </div>
      </div>

      {!attendeesReady && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
          <p className="font-medium">Chưa có thành viên tham dự</p>
          <p className="mt-1">
            Hãy chọn thành viên tham gia cuộc họp bên dưới (Giám đốc mặc định không được tính),
            hoặc tích &quot;Không có thành viên tham dự&quot; trước khi xuất PDF.
          </p>
        </div>
      )}

      {selectedMembers.length > 0 && !meeting.noAttendees && (
        <div className="mb-3 flex flex-wrap gap-1.5 rounded-xl border border-primary-100 bg-primary-50/50 p-2">
          {selectedMembers.map((m) => (
            <span
              key={m.id}
              className="flex items-center gap-1.5 rounded-full border border-primary-200 bg-white py-0.5 pl-0.5 pr-1 text-xs text-primary-800"
            >
              <MemberAvatar name={m.name} size="xs" />
              {formatMemberDisplayName(m)}
              <button
                type="button"
                title={`Bỏ ${m.name}`}
                onClick={() => toggleMember(m.id)}
                className="rounded-full p-0.5 text-primary-400 transition hover:bg-primary-100 hover:text-primary-700"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {members.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-5 text-center">
          <Network size={24} className="mx-auto mb-2 text-slate-400" />
          <p className="text-sm font-medium text-slate-700">Chưa có thành viên trong danh bạ</p>
          <p className="mt-1 text-xs text-slate-500">
            Thêm nhân sự vào mục Tổ chức công ty để chọn nhanh khi lập biên bản.
          </p>
          <div className="mt-3">
            <GlowButton
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => openModal('members')}
              disabled={!!meeting.noAttendees}
            >
              Thêm thành viên
            </GlowButton>
          </div>
        </div>
      ) : showPicker ? (
        <>
          <div className="relative mb-3">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm nhanh theo tên, chức vụ, phòng ban…"
              className="input py-1.5 pl-9 text-sm"
              disabled={!!meeting.noAttendees}
            />
            {query && (
              <button
                type="button"
                title="Xóa tìm kiếm"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div
            className={cn(
              'max-h-[260px] space-y-3 overflow-y-auto pr-1',
              meeting.noAttendees && 'pointer-events-none opacity-50',
            )}
          >
            {membersByDept.length === 0 && (
              <p className="py-4 text-center text-sm text-slate-400">
                Không tìm thấy thành viên phù hợp.
              </p>
            )}
            {membersByDept.map(({ dept, list }) => {
              const allSelected = list.every((m) => selectedIds.has(m.id));
              const DeptIcon = getDeptIcon(deptIconByName.get(dept));
              return (
                <div key={dept}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <DeptIcon size={12} className="text-primary-500" />
                      {dept}
                      <span className="font-normal normal-case text-slate-400">
                        ({list.filter((m) => selectedIds.has(m.id)).length}/{list.length})
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleDept(list)}
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[11px] font-medium transition',
                        allSelected
                          ? 'text-slate-500 hover:bg-slate-100'
                          : 'text-primary-600 hover:bg-primary-50',
                      )}
                    >
                      {allSelected ? 'Bỏ chọn cả phòng' : 'Chọn cả phòng'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {list.map((m) => {
                      const checked = selectedIds.has(m.id);
                      return (
                        <button
                          type="button"
                          key={m.id}
                          onClick={() => toggleMember(m.id)}
                          className={cn(
                            'flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition',
                            checked
                              ? 'border-primary-400 bg-primary-500 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-primary-300 hover:bg-primary-50/40',
                          )}
                        >
                          <MemberAvatar name={m.name} size="sm" />
                          <span>
                            {formatMemberDisplayName(m)}
                            {m.title ? (
                              <span className={checked ? 'text-white/75' : 'text-slate-400'}>
                                {' '}
                                · {m.title}
                              </span>
                            ) : null}
                          </span>
                          {checked && <Check size={14} className="text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </Card>
  );
}

export function isAttendeesReadyForPdf(meeting: Meeting): boolean {
  return !!meeting.noAttendees || meeting.attendees.length > 0;
}
