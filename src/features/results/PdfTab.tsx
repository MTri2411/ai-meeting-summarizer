import { useEffect, useState } from 'react';
import { Download, FileText, PenLine } from 'lucide-react';
import { db } from '../../db/database';
import type { Meeting, Member } from '../../types';
import { downloadMinutes, getMinutesBlob } from '../../services/pdf/generateMinutes';
import { GlowButton } from '../../components/ui/GlowButton';
import { isAttendeesReadyForPdf } from './AttendeeSelector';

export function PdfTab({ meeting, members }: { meeting: Meeting; members: Member[] }) {
  const [url, setUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeSignatures, setIncludeSignatures] = useState(meeting.includeSignatures ?? true);

  const attendeesReady = isAttendeesReadyForPdf(meeting);

  useEffect(() => {
    if (!attendeesReady) {
      setLoading(false);
      setUrl('');
      setError(null);
      return;
    }

    let revoke = '';
    let active = true;
    setLoading(true);
    setError(null);
    const m = { ...meeting, includeSignatures };
    getMinutesBlob(m, members)
      .then((blob) => {
        if (!active) return;
        const u = URL.createObjectURL(blob);
        revoke = u;
        setUrl(u);
        setLoading(false);
      })
      .catch((e: Error) => {
        if (!active) return;
        setError(e?.message ?? 'Không tạo được PDF.');
        setLoading(false);
      });
    return () => {
      active = false;
      if (revoke) URL.revokeObjectURL(revoke);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    meeting.id,
    meeting.summary,
    meeting.attendees,
    meeting.noAttendees,
    includeSignatures,
    attendeesReady,
  ]);

  const toggleSignature = async (v: boolean) => {
    setIncludeSignatures(v);
    await db.meetings.update(meeting.id, { includeSignatures: v });
  };

  if (!attendeesReady) {
    return (
      <div className="grid min-h-[400px] place-items-center px-6 text-center">
        <div>
          <FileText size={32} className="mx-auto mb-3 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">
            Chọn thành viên hoặc tích &quot;Không có thành viên tham dự&quot;
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Thư ký cần xác nhận thành phần tham dự ở phần phía trên trước khi xuất PDF.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={includeSignatures}
            onChange={(e) => toggleSignature(e.target.checked)}
            className="h-4 w-4 accent-primary-500"
          />
          <PenLine size={15} /> Kèm phần ký tên cuối biên bản
        </label>
        <GlowButton
          icon={<Download size={16} />}
          onClick={() => downloadMinutes({ ...meeting, includeSignatures }, members)}
        >
          Tải PDF
        </GlowButton>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="grid h-[600px] place-items-center text-slate-400">
            <div className="flex flex-col items-center gap-3">
              <FileText size={28} className="animate-pulse" />
              <p className="text-sm">Đang tạo bản xem trước PDF...</p>
            </div>
          </div>
        ) : error ? (
          <div className="grid h-[600px] place-items-center px-6 text-center">
            <p className="text-sm text-rose-600">{error}</p>
          </div>
        ) : (
          <iframe title="Biên bản PDF" src={url} className="h-[640px] w-full" />
        )}
      </div>
      <p className="mt-2 text-center text-xs text-slate-400">
        PDF nhúng font Unicode (Roboto), hiển thị đúng dấu tiếng Việt.
      </p>
    </div>
  );
}
