import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'framer-motion';
import { FileText, FileCheck2, Sparkles, Play, Plus } from 'lucide-react';
import { db } from '../../db/database';
import { Card } from '../../components/ui/Card';
import { GlowButton } from '../../components/ui/GlowButton';
import { formatDateTime, cn } from '../../lib/utils';
import { SummaryTab } from '../results/SummaryTab';
import { PdfTab } from '../results/PdfTab';
import { AttendeeSelector } from '../results/AttendeeSelector';
import { SuggestionsBanner } from '../learning/SuggestionsBanner';
import { useUI } from '../../store/useUI';

type Tab = 'summary' | 'pdf';

const tabs: Array<{ id: Tab; label: string; icon: JSX.Element }> = [
  { id: 'summary', label: 'Tóm tắt', icon: <FileText size={16} /> },
  { id: 'pdf', label: 'Biên bản PDF', icon: <FileCheck2 size={16} /> },
];

export function ResultsPanel({ meetingId }: { meetingId: string }) {
  const { startProcessing, newMeeting } = useUI();
  const meeting = useLiveQuery(() => db.meetings.get(meetingId), [meetingId]);
  const members = useLiveQuery(() => db.members.toArray(), []) ?? [];
  const [tab, setTab] = useState<Tab>('summary');

  if (meeting === undefined) return null;
  if (!meeting) {
    return <p className="py-10 text-center text-sm text-slate-500">Không tìm thấy cuộc họp.</p>;
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{meeting.title}</h1>
          <p className="text-sm text-slate-500">
            {formatDateTime(meeting.datetime)}
            {meeting.location ? ` · ${meeting.location}` : ''}
          </p>
        </div>
        <GlowButton variant="secondary" icon={<Plus size={16} />} onClick={newMeeting}>
          Cuộc họp mới
        </GlowButton>
      </div>

      {meeting.status !== 'done' ? (
        <Card className="p-8 text-center">
          <Sparkles size={28} className="mx-auto mb-3 text-primary-500" />
          <p className="font-medium text-slate-900">Cuộc họp chưa được phân tích xong</p>
          <p className="mt-1 text-sm text-slate-500">
            Hãy chạy phân tích để tạo tóm tắt và biên bản PDF.
          </p>
          <div className="mt-4">
            <GlowButton icon={<Play size={16} />} onClick={() => startProcessing(meeting.id)}>
              Chạy phân tích
            </GlowButton>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Tóm tắt / Biên bản — nội dung chính, hiển thị nổi bật nhất */}
          <AttendeeSelector meeting={meeting} members={members} />

          <div className="min-w-0">
            <div className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'relative flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition',
                    tab === t.id ? 'text-white' : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  {tab === t.id && (
                    <motion.span
                      layoutId="tab-active"
                      className="absolute inset-0 rounded-lg bg-gradient-to-br from-primary-500 to-primary-700 shadow-glow"
                    />
                  )}
                  <span className="relative flex items-center gap-2">
                    {t.icon} {t.label}
                  </span>
                </button>
              ))}
            </div>

            <Card>
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                {tab === 'summary' && <SummaryTab meeting={meeting} members={members} />}
                {tab === 'pdf' && <PdfTab meeting={meeting} members={members} />}
              </motion.div>
            </Card>
          </div>

          {/* Thành viên tham dự — gọn gàng, đặt dưới nội dung chính */}

          {/* Đề xuất học hỏi — dải ngang dưới cùng */}
          <SuggestionsBanner meetingId={meeting.id} variant="inline" />
        </div>
      )}
    </div>
  );
}
