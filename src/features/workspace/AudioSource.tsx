import { useEffect, useRef, useState } from 'react';
import { Mic, Upload, Square, FileAudio, Trash2, Radio, Headphones } from 'lucide-react';
import type { AudioSource } from '../../types';
import { GlowButton } from '../../components/ui/GlowButton';
import { formatTimestamp, formatBytes, cn } from '../../lib/utils';
import { toast } from '../../store/useToast';
import { MeetingRecorder, listMicrophones, type MicDevice } from '../../services/audio/recorder';
import { isSupportedMediaFile, probeBlobDuration, shouldUseFfmpeg } from '../../services/audio/chunker';
import { PIPELINE_CONFIG } from '../../services/pipeline/config';
import { AudioWaveform } from '../../components/ui/AudioWaveform';

function MicDeviceSelect({
  deviceId,
  onChange,
  disabled,
  compact,
}: {
  deviceId: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [devices, setDevices] = useState<MicDevice[]>([]);

  useEffect(() => {
    listMicrophones().then(setDevices).catch(() => {});
  }, []);

  return (
    <div>
      <label className={cn('label flex items-center gap-1', compact && 'text-xs')}>
        <Headphones size={11} /> Micro
      </label>
      <select
        className={cn('input', compact && 'text-xs py-1.5')}
        title="Chọn thiết bị thu âm"
        value={deviceId}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        <option value="">Mặc định</option>
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function AudioSourcePicker({
  source,
  setSource,
  audioBlob,
  audioName,
  onAudio,
  onClear,
  layout = 'default',
}: {
  source: AudioSource;
  setSource: (s: AudioSource) => void;
  audioBlob: Blob | null;
  audioName: string;
  onAudio: (blob: Blob, name: string) => void;
  onClear: () => void;
  layout?: 'default' | 'horizontal';
}) {
  const horizontal = layout === 'horizontal';
  const [deviceId, setDeviceId] = useState('');

  return (
    <div className={cn(horizontal && 'lg:grid lg:grid-cols-[minmax(140px,180px)_minmax(0,1fr)] lg:gap-4 lg:items-start')}>
      <div className={cn(horizontal ? 'space-y-2.5' : '')}>
        <div
          className={cn(
            'grid gap-1.5 rounded-xl bg-slate-100 p-1',
            horizontal ? 'grid-cols-1' : 'grid-cols-2 mb-4',
          )}
        >
          <button
            onClick={() => setSource('record')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition',
              source === 'record' ? 'bg-white text-primary-600 shadow-soft' : 'text-slate-500',
            )}
          >
            <Mic size={15} /> Thu trực tiếp
          </button>
          <button
            onClick={() => setSource('upload')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition',
              source === 'upload' ? 'bg-white text-primary-600 shadow-soft' : 'text-slate-500',
            )}
          >
            <Upload size={15} /> Tải lên
          </button>
        </div>

        {horizontal && source === 'record' && !audioBlob && (
          <MicDeviceSelect
            deviceId={deviceId}
            onChange={setDeviceId}
            compact
          />
        )}

        {horizontal && source === 'upload' && !audioBlob && (
          <p className="text-xs leading-relaxed text-slate-500">
            Kéo thả hoặc chọn file âm thanh / video (mp3, wav, m4a, mp4…).
          </p>
        )}
        {horizontal && source === 'record' && !audioBlob && (
          <p className="text-xs leading-relaxed text-slate-500">
            Chọn micro, bắt đầu ghi và kết thúc khi họp xong.
          </p>
        )}
      </div>

      <div>
        {audioBlob ? (
          <AudioReadyBar blob={audioBlob} name={audioName} onClear={onClear} horizontal={horizontal} />
        ) : source === 'record' ? (
          <RecorderPanel
            deviceId={deviceId}
            hideDeviceSelect={horizontal}
            onDone={(blob) => onAudio(blob, 'Bản ghi âm.webm')}
            horizontal={horizontal}
          />
        ) : (
          <UploadPanel onFile={(file) => onAudio(file, file.name)} horizontal={horizontal} />
        )}
      </div>
    </div>
  );
}

function AudioReadyBar({
  blob,
  name,
  onClear,
  horizontal,
}: {
  blob: Blob;
  name: string;
  onClear: () => void;
  horizontal: boolean;
}) {
  const [src] = useState(() => URL.createObjectURL(blob));
  const [longFileWarning, setLongFileWarning] = useState(false);
  useEffect(() => () => URL.revokeObjectURL(src), [src]);

  useEffect(() => {
    probeBlobDuration(blob)
      .then((sec) => {
        if (shouldUseFfmpeg(sec, blob.size)) setLongFileWarning(true);
      })
      .catch(() => {});
  }, [blob]);

  const softMin = PIPELINE_CONFIG.audio.softDurationLimitSec / 60;

  return (
    <div
      className={cn(
        'rounded-xl border border-accent-300 bg-accent-50 p-4',
        horizontal ? 'flex flex-wrap items-center gap-4' : 'flex flex-wrap items-center gap-3',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-400/20 text-accent-700">
          <FileAudio size={22} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800">{name || 'Bản ghi âm'}</p>
          <p className="text-xs text-accent-700">Sẵn sàng phân tích · {formatBytes(blob.size)}</p>
          {longFileWarning && (
            <p className="mt-1 text-xs text-amber-700">
              File dài (&gt;{softMin} phút hoặc rất lớn) — sẽ dùng ffmpeg, lần đầu có thể tải thêm
              ~25MB.
            </p>
          )}
        </div>
      </div>
      <audio controls src={src} className="h-9 min-w-[200px] max-w-full flex-1 sm:max-w-[280px]" />
      <button
        onClick={onClear}
        title="Xóa và chọn lại"
        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}

function RecorderPanel({
  onDone,
  horizontal,
  deviceId,
  hideDeviceSelect,
}: {
  onDone: (blob: Blob) => void;
  horizontal: boolean;
  deviceId: string;
  hideDeviceSelect?: boolean;
}) {
  const [localDeviceId, setLocalDeviceId] = useState('');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | undefined>(undefined);
  const recorderRef = useRef<MeetingRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeDeviceId = hideDeviceSelect ? deviceId : localDeviceId;

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.cancel();
    };
  }, []);

  const start = async () => {
    const rec = new MeetingRecorder();
    try {
      await rec.start(activeDeviceId || undefined);
      recorderRef.current = rec;
      setRecording(true);
      setElapsed(0);
      setAnalyser(rec.analyser);
      timerRef.current = window.setInterval(() => setElapsed(rec.elapsedSec), 250);
    } catch (e: any) {
      toast.error('Không thể thu âm', e?.message);
    }
  };

  const stop = async () => {
    if (!recorderRef.current) return;
    if (timerRef.current) window.clearInterval(timerRef.current);
    try {
      const blob = await recorderRef.current.stop();
      setRecording(false);
      setAnalyser(undefined);
      onDone(blob);
    } catch (e: any) {
      toast.error('Lỗi khi dừng thu', e?.message);
    }
  };

  if (horizontal) {
    return (
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3',
          recording && 'border-rose-200 bg-rose-50/50',
        )}
      >
        <div className="flex items-center gap-3">
          {recording ? (
            <div className="relative">
              <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40" />
              <div className="relative grid h-11 w-11 place-items-center rounded-full bg-rose-500 text-white">
                <Radio size={20} />
              </div>
            </div>
          ) : (
            <div className="grid h-11 w-11 place-items-center rounded-full bg-primary-500/12 text-primary-600">
              <Mic size={20} />
            </div>
          )}
          <div>
            {recording ? (
              <>
                <p className="text-lg font-semibold tabular-nums text-slate-900">
                  {formatTimestamp(elapsed, false)}
                </p>
                <p className="text-xs text-rose-600">Đang ghi âm…</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-800">Chưa bắt đầu ghi</p>
                <p className="text-xs text-slate-500">Nhấn Bắt đầu</p>
              </>
            )}
          </div>
        </div>
        {recording && (
          <div className="order-last h-9 w-full min-w-[120px] flex-1 sm:order-none sm:w-auto">
            <AudioWaveform analyser={analyser} />
          </div>
        )}
        {recording ? (
          <GlowButton variant="danger" size="sm" icon={<Square size={14} />} onClick={stop}>
            Kết thúc
          </GlowButton>
        ) : (
          <GlowButton size="sm" icon={<Mic size={14} />} onClick={start}>
            Bắt đầu
          </GlowButton>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hideDeviceSelect && (
        <MicDeviceSelect
          deviceId={localDeviceId}
          onChange={setLocalDeviceId}
          disabled={recording}
        />
      )}

      <div className="grid place-items-center rounded-2xl border border-slate-200 bg-slate-50 py-10">
        {recording ? (
          <>
            <div className="relative mb-4">
              <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40" />
              <div className="relative grid h-20 w-20 place-items-center rounded-full bg-rose-500 text-white">
                <Radio size={28} />
              </div>
            </div>
            <p className="text-2xl font-semibold tabular-nums text-slate-900">
              {formatTimestamp(elapsed, false)}
            </p>
            <p className="mb-3 text-xs text-slate-500">Đang ghi âm cuộc họp...</p>
            <div className="mb-4 h-12 w-full max-w-xs px-4">
              <AudioWaveform analyser={analyser} />
            </div>
            <GlowButton variant="danger" icon={<Square size={16} />} onClick={stop}>
              Kết thúc
            </GlowButton>
          </>
        ) : (
          <>
            <div className="mb-4 grid h-20 w-20 place-items-center rounded-full bg-primary-500/12 text-primary-600">
              <Mic size={28} />
            </div>
            <p className="mb-4 text-sm text-slate-500">Nhấn để bắt đầu cuộc họp</p>
            <GlowButton icon={<Mic size={16} />} onClick={start}>
              Bắt đầu cuộc họp
            </GlowButton>
          </>
        )}
      </div>
    </div>
  );
}

function UploadPanel({
  onFile,
  horizontal,
}: {
  onFile: (file: File) => void;
  horizontal: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  const handle = (file?: File) => {
    if (!file) return;
    if (!isSupportedMediaFile(file)) {
      toast.error('Định dạng không hỗ trợ', 'Vui lòng chọn file âm thanh hoặc video hợp lệ.');
      return;
    }
    onFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        handle(e.dataTransfer.files?.[0]);
      }}
      onClick={() => inputRef.current?.click()}
      className={cn(
        'grid cursor-pointer place-items-center rounded-xl border-2 border-dashed text-center transition',
        horizontal ? 'px-6 py-8' : 'rounded-2xl py-12',
        drag ? 'border-primary-400 bg-primary-50' : 'border-slate-300 hover:border-primary-400',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        title="Chọn file âm thanh"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(e) => handle(e.target.files?.[0])}
      />
      <Upload size={horizontal ? 24 : 28} className="mb-2 text-primary-600" />
      <p className="font-medium text-slate-800">
        {horizontal ? 'Kéo thả file vào đây hoặc nhấn để chọn' : 'Kéo thả hoặc nhấn để chọn file'}
      </p>
      <p className="mt-1 text-xs text-slate-500">mp3, wav, m4a, mp4 và các định dạng phổ biến</p>
    </div>
  );
}
