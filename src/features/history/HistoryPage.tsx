import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useUI } from '../../store/useUI';
import {
  History,
  Search,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  Eye,
  Play,
  AudioLines,
  Filter,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { db } from '../../db/database';
import type { Meeting, MeetingStatus } from '../../types';
import { SectionTitle } from '../../components/ui/Card';
import { GlowButton } from '../../components/ui/GlowButton';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatDateTime, formatDuration, cn } from '../../lib/utils';
import { toast } from '../../store/useToast';

const statusMeta: Record<MeetingStatus, { label: string; cls: string }> = {
  draft: { label: 'Nháp', cls: 'bg-slate-100 text-slate-600' },
  processing: { label: 'Đang xử lý', cls: 'bg-primary-500/12 text-primary-700' },
  done: { label: 'Hoàn tất', cls: 'bg-accent-400/15 text-accent-700' },
  error: { label: 'Lỗi', cls: 'bg-rose-100 text-rose-600' },
};

export function HistoryPage() {
  const { newMeeting, openResults, startProcessing } = useUI();
  const meetings = useLiveQuery(() => db.meetings.toArray(), []) ?? [];
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MeetingStatus | 'all'>('all');

  const [editTarget, setEditTarget] = useState<Meeting | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Meeting | null>(null);
  const [audioTarget, setAudioTarget] = useState<Meeting | null>(null);

  const filtered = useMemo(() => {
    let list = meetings;
    if (statusFilter !== 'all') list = list.filter((m) => m.status === statusFilter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (m) => m.title.toLowerCase().includes(q) || (m.location ?? '').toLowerCase().includes(q),
      );
    }
    return [...list].sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt,
    );
  }, [meetings, query, statusFilter]);

  const togglePin = async (m: Meeting) => {
    await db.meetings.update(m.id, { pinned: !m.pinned });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await db.meetings.delete(deleteTarget.id);
    await db.audioBlobs.delete(deleteTarget.id);
    await db.pendingSuggestions.where('meetingId').equals(deleteTarget.id).delete();
    toast.success('Đã xóa cuộc họp');
    setDeleteTarget(null);
  };

  const deleteAudio = async () => {
    if (!audioTarget) return;
    await db.audioBlobs.delete(audioTarget.id);
    await db.meetings.update(audioTarget.id, { hasAudio: false });
    toast.success('Đã xóa file âm thanh gốc', 'Bản ghi và kết quả vẫn được giữ lại.');
    setAudioTarget(null);
  };

  return (
    <div className="mx-auto max-w-4xl">
      <SectionTitle
        title="Lịch sử cuộc họp"
        subtitle="Xem lại, chỉnh sửa, ghim hoặc xóa các cuộc họp đã xử lý"
        icon={<History size={20} />}
        actions={
          <GlowButton icon={<Play size={16} />} onClick={newMeeting}>
            Cuộc họp mới
          </GlowButton>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Tìm theo tên hoặc địa điểm..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="relative">
          <Filter size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select
            title="Select status"
            name="status"
            className="input pl-9"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="done">Hoàn tất</option>
            <option value="draft">Nháp</option>
            <option value="processing">Đang xử lý</option>
            <option value="error">Lỗi</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History size={28} />}
          title={meetings.length === 0 ? 'Chưa có cuộc họp nào' : 'Không có kết quả phù hợp'}
          description={
            meetings.length === 0
              ? 'Tạo cuộc họp đầu tiên để bắt đầu lưu lịch sử.'
              : 'Thử đổi từ khóa hoặc bộ lọc trạng thái.'
          }
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={cn(
                'card flex flex-wrap items-center gap-3 p-4',
                m.pinned && 'border-amber-300 bg-amber-50/40',
              )}
            >
              <button
                onClick={() => togglePin(m)}
                className={cn(
                  'rounded-lg p-2 transition',
                  m.pinned ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-400 hover:bg-slate-100',
                )}
                title={m.pinned ? 'Bỏ ghim' : 'Ghim'}
              >
                {m.pinned ? <Pin size={16} /> : <PinOff size={16} />}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium">{m.title}</p>
                  {m.pinned && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-700">
                      Quan trọng
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  {formatDateTime(m.datetime)}
                  {m.location ? ` · ${m.location}` : ''}
                  {m.audioDurationSec ? ` · ${formatDuration(m.audioDurationSec)}` : ''}
                  {m.hasAudio ? '' : ' · (đã xóa audio)'}
                </p>
              </div>

              <span className={cn('rounded-full px-2.5 py-1 text-[11px]', statusMeta[m.status].cls)}>
                {statusMeta[m.status].label}
              </span>

              <div className="flex gap-1">
                {m.status === 'done' ? (
                  <IconBtn title="Xem lại" onClick={() => openResults(m.id)}>
                    <Eye size={16} />
                  </IconBtn>
                ) : (
                  <IconBtn title="Phân tích" onClick={() => startProcessing(m.id)}>
                    <Play size={16} />
                  </IconBtn>
                )}
                <IconBtn title="Sửa thông tin" onClick={() => setEditTarget(m)}>
                  <Pencil size={16} />
                </IconBtn>
                {m.hasAudio && (
                  <IconBtn title="Xóa file âm thanh gốc" onClick={() => setAudioTarget(m)}>
                    <AudioLines size={16} />
                  </IconBtn>
                )}
                <IconBtn title="Xóa" danger onClick={() => setDeleteTarget(m)}>
                  <Trash2 size={16} />
                </IconBtn>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {editTarget && (
        <EditMeetingModal meeting={editTarget} onClose={() => setEditTarget(null)} />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        danger
        title="Xóa cuộc họp?"
        message={
          <>
            Bạn có chắc muốn xóa <b>{deleteTarget?.title}</b>?
            {deleteTarget?.pinned && (
              <span className="mt-2 block rounded-lg bg-amber-50 p-2 text-amber-800">
                Lưu ý: đây là cuộc họp đã ghim. Mục sẽ được gỡ ghim và xóa vĩnh viễn.
              </span>
            )}
            <span className="mt-2 block text-xs text-slate-400">
              Toàn bộ bản ghi, tóm tắt và file âm thanh sẽ bị xóa.
            </span>
          </>
        }
        confirmLabel="Xóa"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={!!audioTarget}
        title="Xóa file âm thanh gốc?"
        message="File âm thanh sẽ bị xóa để tiết kiệm dung lượng. Tóm tắt và PDF vẫn được giữ lại."
        confirmLabel="Xóa âm thanh"
        onConfirm={deleteAudio}
        onCancel={() => setAudioTarget(null)}
      />
    </div>
  );
}

function IconBtn({
  children,
  title,
  danger,
  onClick,
}: {
  children: React.ReactNode;
  title: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={cn(
        'rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700',
        danger && 'hover:bg-rose-50 hover:text-rose-500',
      )}
    >
      {children}
    </button>
  );
}

function EditMeetingModal({ meeting, onClose }: { meeting: Meeting; onClose: () => void }) {
  const [title, setTitle] = useState(meeting.title);
  const [datetime, setDatetime] = useState(meeting.datetime);
  const [location, setLocation] = useState(meeting.location ?? '');

  const save = async () => {
    if (!title.trim()) {
      toast.warning('Thiếu tên cuộc họp');
      return;
    }
    await db.meetings.update(meeting.id, {
      title: title.trim(),
      datetime,
      location: location.trim() || undefined,
      updatedAt: Date.now(),
    });
    toast.success('Đã cập nhật cuộc họp');
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Sửa thông tin cuộc họp"
      footer={
        <>
          <GlowButton variant="ghost" onClick={onClose}>
            Hủy
          </GlowButton>
          <GlowButton onClick={save}>Lưu</GlowButton>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="label">Tên cuộc họp</label>
          <input title="Tên cuộc họp" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Ngày giờ</label>
            <input
              type="datetime-local"
              title="Ngày giờ"
              className="input"
              value={datetime}
              onChange={(e) => setDatetime(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Địa điểm</label>
            <input title="Địa điểm" className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
