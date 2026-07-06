import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarClock,
  MapPin,
  FileText,
  Mic,
  KeyRound,
  AudioLines,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { db, getSettings } from '../../db/database';
import type { AudioSource, Meeting } from '../../types';
import { GlowButton } from '../../components/ui/GlowButton';
import { uid, cn, hasAiCredentials } from '../../lib/utils';
import { toast } from '../../store/useToast';
import { useUI } from '../../store/useUI';
import { AudioSourcePicker } from './AudioSource';

function Block({
  step,
  icon,
  title,
  desc,
  children,
  className,
  highlight,
}: {
  step: number;
  icon: React.ReactNode;
  title: string;
  desc?: string;
  children: React.ReactNode;
  className?: string;
  highlight?: boolean;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: step * 0.05 }}
      className={cn(
        'card p-5 sm:p-6',
        highlight && 'border-primary-200 bg-gradient-to-br from-primary-50/40 to-white shadow-soft',
        className,
      )}
    >
      <div className="mb-4 flex items-center gap-3">
        <div
          className={cn(
            'grid h-9 w-9 place-items-center rounded-xl',
            highlight ? 'bg-primary-500 text-white' : 'bg-primary-500/12 text-primary-600',
          )}
        >
          {icon}
        </div>
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {desc && <p className="text-xs text-slate-500">{desc}</p>}
        </div>
      </div>
      {children}
    </motion.section>
  );
}

export function ComposePanel() {
  const { startProcessing, openModal } = useUI();
  const settings = useLiveQuery(() => getSettings(), []);

  const [title, setTitle] = useState('');
  const [datetime, setDatetime] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [location, setLocation] = useState('');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioName, setAudioName] = useState('');
  const [audioSource, setAudioSource] = useState<AudioSource>('record');
  const [saving, setSaving] = useState(false);

  const canSubmit = useMemo(
    () => title.trim().length > 0 && !!audioBlob,
    [title, audioBlob],
  );
  const needKey = settings && !hasAiCredentials(settings);

  const submit = async () => {
    if (!audioBlob || !title.trim()) return;
    setSaving(true);
    try {
      const id = uid('mtg');
      const now = Date.now();
      const meeting: Meeting = {
        id,
        title: title.trim(),
        datetime,
        location: location.trim() || undefined,
        attendees: [],
        status: 'draft',
        audioSource,
        audioFileName: audioName || undefined,
        audioMimeType: audioBlob.type,
        hasAudio: true,
        includeSignatures: true,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.meetings.add(meeting);
      await db.audioBlobs.put({
        meetingId: id,
        blob: audioBlob,
        mimeType: audioBlob.type,
        fileName: audioName || undefined,
      });
      startProcessing(id);
    } catch (e: any) {
      toast.error('Không tạo được cuộc họp', e?.message);
      setSaving(false);
    }
  };

  const steps = [
    { done: !!audioBlob, label: 'Âm thanh' },
    { done: title.trim().length > 0, label: 'Tên họp' },
    { done: canSubmit, label: 'Phân tích' },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      {needKey && (
        <button
          onClick={() => openModal('settings')}
          className="flex w-full items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-amber-800 transition hover:bg-amber-100"
        >
          <KeyRound size={18} />
          <div className="flex-1">
            <p className="text-sm font-medium">Chưa cấu hình API key</p>
            <p className="text-xs text-amber-700">
              Nhấn để mở Cài đặt và nhập Gemini API key (Google AI Studio).
            </p>
          </div>
        </button>
      )}

      <Block
        step={0}
        highlight
        icon={<AudioLines size={18} />}
        title="Bước 1 · Nguồn âm thanh"
        desc="Thu trực tiếp hoặc tải file ghi sẵn — bắt buộc trước khi phân tích"
      >
        <AudioSourcePicker
          layout="horizontal"
          source={audioSource}
          setSource={setAudioSource}
          audioBlob={audioBlob}
          audioName={audioName}
          onAudio={(blob, name) => {
            setAudioBlob(blob);
            setAudioName(name);
          }}
          onClear={() => {
            setAudioBlob(null);
            setAudioName('');
          }}
        />
      </Block>

      <Block
        step={1}
        icon={<FileText size={18} />}
        title="Bước 2 · Thông tin cuộc họp"
        desc="Tên cuộc họp là bắt buộc. Thành viên tham dự sẽ chọn sau khi có kết quả phân tích."
      >
        <div className="space-y-3">
          <div>
            <label className="label">Tên cuộc họp *</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Họp giao ban tháng 6"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">
                <CalendarClock size={12} className="mr-1 inline" /> Ngày giờ
              </label>
              <input
                title="Select date and time"
                type="datetime-local"
                className="input"
                value={datetime}
                onChange={(e) => setDatetime(e.target.value)}
              />
            </div>
            <div>
              <label className="label">
                <MapPin size={12} className="mr-1 inline" /> Địa điểm
              </label>
              <input
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Phòng họp A"
              />
            </div>
          </div>
        </div>
      </Block>

      <div className="sticky bottom-0 z-20 -mx-1 border-t border-slate-200 bg-white/95 px-1 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            {steps.map((s, i) => (
              <div key={s.label} className="flex items-center gap-1.5 text-xs">
                {s.done ? (
                  <CheckCircle2 size={15} className="text-accent-600" />
                ) : (
                  <Circle size={15} className="text-slate-300" />
                )}
                <span className={cn(s.done ? 'text-slate-700' : 'text-slate-400')}>
                  {s.label}
                </span>
                {i < steps.length - 1 && (
                  <span className="ml-2 hidden text-slate-200 sm:inline">|</span>
                )}
              </div>
            ))}
          </div>
          <GlowButton
            size="lg"
            icon={<Mic size={18} />}
            onClick={submit}
            loading={saving}
            disabled={!canSubmit}
          >
            Phân tích
          </GlowButton>
        </div>
      </div>
    </div>
  );
}
