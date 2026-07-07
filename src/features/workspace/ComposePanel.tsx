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
  Sparkles,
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
  stepLabel,
  icon,
  title,
  desc,
  children,
  className,
  highlight,
  done,
}: {
  step: number;
  stepLabel: string;
  icon: React.ReactNode;
  title: string;
  desc?: string;
  children: React.ReactNode;
  className?: string;
  highlight?: boolean;
  done?: boolean;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: step * 0.05 }}
      className={cn(
        'card p-5 sm:p-6',
        highlight && 'border-primary-200 bg-gradient-to-br from-primary-50/50 to-white shadow-soft',
        className,
      )}
    >
      <div className="mb-4 flex items-center gap-3">
        <div className="relative">
          <div
            className={cn(
              'grid h-10 w-10 place-items-center rounded-xl transition-colors',
              highlight ? 'bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-glow' : 'bg-primary-500/12 text-primary-600',
            )}
          >
            {icon}
          </div>
          {done && (
            <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-accent-500 text-white ring-2 ring-white">
              <CheckCircle2 size={11} />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary-500">
            {stepLabel}
          </p>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-slate-500">{desc}</p>}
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
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-center gap-3"
      >
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-glow">
          <Sparkles size={22} />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tạo biên bản cuộc họp
          </h1>
          <p className="text-sm text-slate-500">
            Thu âm hoặc tải file, AI sẽ tự động tạo tóm tắt và biên bản chuyên nghiệp.
          </p>
        </div>
      </motion.div>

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
        done={!!audioBlob}
        stepLabel="Bước 1"
        icon={<AudioLines size={20} />}
        title="Nguồn âm thanh"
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
        done={title.trim().length > 0}
        stepLabel="Bước 2"
        icon={<FileText size={20} />}
        title="Thông tin cuộc họp"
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

      <div className="sticky bottom-0 z-20 -mx-1 border-t border-slate-200 bg-white/90 px-1 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/80 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {steps.map((s, i) => (
              <div key={s.label} className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs">
                  {s.done ? (
                    <CheckCircle2 size={16} className="text-accent-600" />
                  ) : (
                    <Circle size={16} className="text-slate-300" />
                  )}
                  <span className={cn('font-medium', s.done ? 'text-slate-700' : 'text-slate-400')}>
                    {s.label}
                  </span>
                </div>
                {i < steps.length - 1 && (
                  <span className="hidden h-px w-6 bg-slate-200 sm:inline-block" />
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
