import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  RotateCcw,
  X,
  Sparkles,
  KeyRound,
  AudioLines,
  Clock,
  Timer,
  Play,
  Scissors,
} from 'lucide-react';
import { db, getSettings, getPipelineJob, deletePipelineJob } from '../../db/database';
import type { Meeting, PipelineJob, PipelineStep } from '../../types';
import { initialSteps, runPipeline, type ChunkState } from '../../services/pipeline';
import type { PipelineActivity } from '../../services/pipeline/logger';
import {
  estimatePipelineSeconds,
  estimateRemainingSeconds,
  estimateRemainingFromChunks,
  estimateChunkCount,
  formatEta,
} from '../../services/pipeline/estimate';
import { needsFfmpegForSummary } from '../../services/audio/chunker';
import { PIPELINE_CONFIG } from '../../services/pipeline/config';
import { ProgressSteps } from '../../components/ui/ProgressSteps';
import { PipelineActivityFeed } from '../../components/ui/PipelineActivityFeed';
import { GlowButton } from '../../components/ui/GlowButton';
import { AIError } from '../../services/ai/provider';
import { toast } from '../../store/useToast';
import { useUI } from '../../store/useUI';
import { cn, formatDuration, hasAiCredentials, uid } from '../../lib/utils';
import {
  buildStepsFromJob,
  buildChunkStatusesFromJob,
  describeFailure,
  overallProgressFromJob,
  STAGE_LABELS,
} from './processingHelpers';

const MAX_ACTIVITY = 200;

type StartMode = 'fresh' | 'resume' | 'retryChunk';

function CircularProgress({ value, running }: { value: number; running: boolean }) {
  const size = 112;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative h-[112px] w-[112px] shrink-0">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#progressGradient)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
        <defs>
          <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#e90868" />
            <stop offset="100%" stopColor="#39ca7d" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <p className="text-2xl font-bold tabular-nums text-slate-900">{value}%</p>
          {running && (
            <p className="text-[10px] font-medium uppercase tracking-wide text-primary-600">
              Đang xử lý
            </p>
          )}
        </div>
      </div>
      {running && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-400 opacity-50" />
          <span className="relative inline-flex h-4 w-4 rounded-full bg-primary-500 ring-2 ring-white" />
        </span>
      )}
    </div>
  );
}

function ChunkProgressGrid({
  statuses,
  plan,
}: {
  statuses: ChunkState[];
  plan: PipelineJob['chunkPlan'];
}) {
  if (statuses.length <= 1) return null;

  const doneCount = statuses.filter((s) => s === 'done').length;

  const stateLabel: Record<ChunkState, string> = {
    pending: 'Chờ',
    extracting: 'Đang cắt',
    analyzing: 'Đang phân tích',
    done: 'Xong',
    error: 'Lỗi',
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Tiến độ theo đoạn ({doneCount}/{statuses.length})
      </p>
      <div className="flex flex-wrap gap-1.5">
        {statuses.map((status, i) => {
          const entry = plan[i];
          const range = entry
            ? `${formatDuration(entry.offsetSec)} – ${formatDuration(entry.endSec)}`
            : '';
          const title = `Đoạn ${i + 1}${range ? `: ${range}` : ''} — ${stateLabel[status]}`;
          return (
            <div
              key={i}
              title={title}
              className={cn(
                'flex h-8 min-w-[2rem] flex-1 items-center justify-center rounded-lg text-[10px] font-semibold tabular-nums transition-colors sm:max-w-[3rem]',
                status === 'done' && 'bg-accent-100 text-accent-800 ring-1 ring-accent-300/60',
                status === 'analyzing' &&
                  'animate-pulse bg-primary-100 text-primary-700 ring-2 ring-primary-400/50',
                status === 'extracting' &&
                  'bg-sky-100 text-sky-700 ring-2 ring-sky-400/50',
                status === 'error' && 'bg-rose-100 text-rose-700 ring-2 ring-rose-400/60',
                status === 'pending' && 'bg-white text-slate-400 ring-1 ring-slate-200',
              )}
            >
              {status === 'extracting' ? <Scissors size={11} /> : i + 1}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-500">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-accent-200 ring-1 ring-accent-300/60" /> Xong
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-primary-200 ring-2 ring-primary-400/50" /> Đang
          phân tích
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-sky-200 ring-2 ring-sky-400/50" /> Đang cắt
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-rose-200 ring-2 ring-rose-400/60" /> Lỗi
        </span>
      </div>
    </div>
  );
}

function RetryPanel({
  error,
  job,
  onResume,
  onRetryChunk,
  onRestart,
  onSettings,
}: {
  error: { message: string; hint?: string };
  job: PipelineJob | null;
  onResume: () => void;
  onRetryChunk: (idx: number) => void;
  onRestart: () => void;
  onSettings: () => void;
}) {
  const lastErr = job?.lastError;
  const failedChunk = lastErr?.chunkIndex;
  const failureStage = lastErr ? describeFailure(lastErr) : null;
  const completedChunks = job?.chunksCompleted.length ?? 0;
  const totalChunks = job?.chunkPlan.length ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="card border-rose-200 bg-gradient-to-br from-rose-50/80 to-white p-5"
    >
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-500">
          <AlertTriangle size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-rose-800">{error.message}</p>
          {failureStage && (
            <p className="mt-1 text-sm font-medium text-rose-700">{failureStage}</p>
          )}
          {error.hint && <p className="mt-1 text-sm text-rose-600">{error.hint}</p>}
          {lastErr?.message && lastErr.message !== error.message && (
            <p className="mt-1 text-xs text-rose-500">{lastErr.message}</p>
          )}
          {totalChunks > 0 && lastErr?.stage === 'analyze' && (
            <p className="mt-1 text-xs text-rose-600">
              Đã xử lý {completedChunks}/{totalChunks} đoạn — có thể tiếp tục hoặc thử lại đoạn lỗi.
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 sm:ml-[52px]">
        <GlowButton size="sm" icon={<Play size={14} />} onClick={onResume}>
          Tiếp tục phân tích
        </GlowButton>
        {failedChunk !== undefined && (
          <GlowButton
            size="sm"
            variant="secondary"
            icon={<RotateCcw size={14} />}
            onClick={() => onRetryChunk(failedChunk)}
          >
            Thử lại đoạn {failedChunk + 1}
          </GlowButton>
        )}
        <GlowButton size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={onRestart}>
          Chạy lại từ đầu
        </GlowButton>
        <GlowButton size="sm" variant="ghost" icon={<KeyRound size={14} />} onClick={onSettings}>
          Cài đặt
        </GlowButton>
      </div>
    </motion.div>
  );
}

export function ProcessingPanel({ meetingId }: { meetingId: string }) {
  const { openResults, openModal, newMeeting } = useUI();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [pipelineJob, setPipelineJob] = useState<PipelineJob | null>(null);
  const [steps, setSteps] = useState<PipelineStep[]>(initialSteps());
  const [activity, setActivity] = useState<PipelineActivity[]>([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [estimatedTotalSec, setEstimatedTotalSec] = useState<number | null>(null);
  const [chunkStates, setChunkStates] = useState<Record<number, ChunkState>>({});
  const [tick, setTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const userCancelledRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const autoStartedRef = useRef(false);
  // Theo dõi throughput phase phân tích để tính ETA thực tế.
  const analyzeStartRef = useRef<{ at: number; baseCompleted: number; total: number } | null>(
    null,
  );
  const completedCountRef = useRef(0);

  const pushActivity = useCallback((entry: PipelineActivity) => {
    setActivity((prev) => [...prev.slice(-(MAX_ACTIVITY - 1)), entry]);
  }, []);

  const onChunkState = useCallback((index: number, state: ChunkState) => {
    setChunkStates((prev) => {
      if (prev[index] === state) return prev;
      // Chỉ đếm đoạn hoàn tất mới trong phiên chạy hiện tại (tránh lệch ETA khi resume).
      if (state === 'done' && prev[index] !== 'done' && analyzeStartRef.current) {
        completedCountRef.current += 1;
      }
      return { ...prev, [index]: state };
    });
  }, []);

  const updateStep = useCallback((key: string, patch: Partial<PipelineStep>) => {
    if (typeof patch.overallProgress === 'number') {
      setOverallProgress(patch.overallProgress);
    }

    let activityToPush: PipelineActivity | null = null;

    setSteps((prev) => {
      const step = prev.find((s) => s.key === key);
      const label = step?.label ?? key;

      if (patch.status === 'done' && step?.status !== 'done') {
        activityToPush = {
          id: uid('act'),
          ts: Date.now(),
          level: 'info',
          stage: key,
          message: `✓ ${label}${patch.detail ? ` — ${patch.detail}` : ''}`,
        };
      } else if (patch.status === 'error' && step?.status !== 'error') {
        activityToPush = {
          id: uid('act'),
          ts: Date.now(),
          level: 'error',
          stage: key,
          message: patch.detail ?? `Lỗi tại ${label}`,
        };
      } else if (patch.detail && patch.status === 'running') {
        activityToPush = {
          id: uid('act'),
          ts: Date.now(),
          level: 'info',
          stage: key,
          message: patch.detail,
          data: patch.subProgress
            ? { current: patch.subProgress.current, total: patch.subProgress.total }
            : undefined,
        };
      }

      // Ghi lại mốc bắt đầu phase phân tích cho ETA.
      if (key === 'analyze' && patch.status === 'running' && !analyzeStartRef.current) {
        completedCountRef.current = 0;
        analyzeStartRef.current = {
          at: Date.now(),
          baseCompleted: patch.subProgress?.current ?? 0,
          total: patch.subProgress?.total ?? 0,
        };
      }
      if (key === 'analyze' && patch.subProgress && analyzeStartRef.current) {
        analyzeStartRef.current.total = patch.subProgress.total;
      }

      return prev.map((s) => (s.key === key ? { ...s, ...patch } : s));
    });

    if (activityToPush) pushActivity(activityToPush);
  }, [pushActivity]);

  const restoreFromJob = useCallback(
    (job: PipelineJob | null, meetingErr?: string) => {
      if (!job) return;
      const restored = buildStepsFromJob(job, job.lastError);
      setSteps(restored);
      setOverallProgress(overallProgressFromJob(job));
      const statuses = buildChunkStatusesFromJob(job, job.lastError?.chunkIndex);
      setChunkStates(Object.fromEntries(statuses.map((s, i) => [i, s])));
      if (job.lastError || meetingErr) {
        setError({
          message: meetingErr ?? job.lastError?.message ?? 'Phân tích bị gián đoạn',
          hint: job.lastError?.stage
            ? `Dừng tại: ${STAGE_LABELS[job.lastError.stage] ?? job.lastError.stage}.`
            : 'Nhấn Tiếp tục để xử lý các bước còn lại.',
        });
      }
    },
    [],
  );

  const start = useCallback(
    async (
      retryChunkIndex?: number,
      opts?: { isStale?: () => boolean; mode?: StartMode },
    ) => {
      const isStale = opts?.isStale ?? (() => false);
      const mode: StartMode =
        opts?.mode ?? (retryChunkIndex !== undefined ? 'retryChunk' : 'fresh');

      const settings = await getSettings();
      if (isStale()) return;

      if (!hasAiCredentials(settings)) {
        setError({
          message: 'Chưa cấu hình API key.',
          hint: 'Mở Cài đặt để nhập Gemini API key trước khi phân tích.',
        });
        return;
      }

      setError(null);
      analyzeStartRef.current = null;
      completedCountRef.current = 0;

      if (mode === 'fresh') {
        setSteps(initialSteps());
        setActivity([]);
        setOverallProgress(0);
        setChunkStates({});
      } else if (mode === 'resume') {
        const job = await getPipelineJob(meetingId);
        if (job && !isStale()) {
          setPipelineJob(job);
          restoreFromJob(job);
        }
      }

      setRunning(true);
      startedAtRef.current = Date.now();

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await runPipeline(meetingId, {
          signal: controller.signal,
          onStep: updateStep,
          onActivity: pushActivity,
          onChunkState,
          retryChunkIndex,
        });
        if (isStale()) return;
        toast.success('Phân tích hoàn tất');
        openResults(meetingId);
      } catch (e: any) {
        if (isStale()) return;

        if (e?.name === 'AbortError') {
          if (userCancelledRef.current) {
            toast.info('Đã hủy xử lý');
            await db.meetings.update(meetingId, { status: 'draft' });
            newMeeting();
          } else {
            const job = await getPipelineJob(meetingId);
            if (job) {
              setPipelineJob(job);
              restoreFromJob(job, 'Xử lý bị dừng giữa chừng');
            } else {
              setError({
                message: 'Xử lý bị dừng giữa chừng',
                hint: 'Nhấn Tiếp tục phân tích để xử lý các bước còn lại.',
              });
            }
          }
          return;
        }

        pushActivity({
          id: uid('act'),
          ts: Date.now(),
          level: 'error',
          stage: 'fatal',
          message: e?.message ?? 'Pipeline thất bại',
          data: e instanceof AIError ? { code: e.code, hint: e.hint } : undefined,
        });

        const hint = e instanceof AIError ? e.hint : undefined;
        setError({ message: e?.message ?? 'Đã xảy ra lỗi.', hint });
        await db.meetings.update(meetingId, { status: 'error', error: e?.message });
        toast.error('Phân tích thất bại', e?.message);

        const job = await getPipelineJob(meetingId);
        if (job) {
          setPipelineJob(job);
          restoreFromJob(job, e?.message);
        }
      } finally {
        if (!isStale()) {
          setRunning(false);
          abortRef.current = null;
          startedAtRef.current = null;
        }
      }
    },
    [meetingId, newMeeting, onChunkState, openResults, pushActivity, restoreFromJob, updateStep],
  );

  const restartFromScratch = useCallback(async () => {
    await deletePipelineJob(meetingId);
    setPipelineJob(null);
    void start(undefined, { mode: 'fresh' });
  }, [meetingId, start]);

  useEffect(() => {
    userCancelledRef.current = false;
    autoStartedRef.current = false;
    let disposed = false;

    (async () => {
      const [m, j, settings] = await Promise.all([
        db.meetings.get(meetingId),
        getPipelineJob(meetingId),
        getSettings(),
      ]);
      if (disposed) return;

      if (m) setMeeting(m);
      if (j) setPipelineJob(j);

      const fastMode = settings.mode === 'speed';
      const audioRec = await db.audioBlobs.get(meetingId);
      const durationSec = m?.audioDurationSec ?? j?.durationSec ?? 0;
      if (durationSec > 0) {
        const chunkDur = fastMode
          ? PIPELINE_CONFIG.audio.geminiSummaryChunkDurationFastSec
          : PIPELINE_CONFIG.audio.geminiSummaryChunkDurationSec;
        setEstimatedTotalSec(
          estimatePipelineSeconds(durationSec, {
            fastMode,
            chunkCount: j?.chunkPlan.length || estimateChunkCount(durationSec, fastMode),
            useFfmpeg:
              j?.useFfmpeg ??
              needsFfmpegForSummary(durationSec, audioRec?.blob.size ?? 0, chunkDur),
          }),
        );
      }

      const shouldAutoStart =
        m?.status !== 'error' && !j?.lastError && !autoStartedRef.current;

      if (j?.lastError || m?.status === 'error') {
        restoreFromJob(j ?? null, m?.error);
        return;
      }

      if (shouldAutoStart) {
        autoStartedRef.current = true;
        const mode: StartMode =
          j && j.stage !== 'preprocess' && (j.durationSec || j.chunkPlan.length > 0)
            ? 'resume'
            : 'fresh';
        void start(undefined, { isStale: () => disposed, mode });
      }
    })();

    return () => {
      disposed = true;
      abortRef.current?.abort();
    };
  }, [meetingId, restoreFromJob, start]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const activeStep = steps.find((s) => s.status === 'running');
  const doneCount = steps.filter((s) => s.status === 'done').length;

  const totalChunks =
    pipelineJob?.chunkPlan.length ?? activeStep?.subProgress?.total ?? 0;

  const chunkStatuses = useMemo(() => {
    const total =
      totalChunks || Math.max(0, ...Object.keys(chunkStates).map((k) => Number(k) + 1));
    if (total <= 0) return [];
    return Array.from({ length: total }, (_, i) => chunkStates[i] ?? 'pending');
  }, [totalChunks, chunkStates]);

  const elapsedSec =
    running && startedAtRef.current
      ? Math.floor((Date.now() - startedAtRef.current) / 1000)
      : null;

  const remainingSec = useMemo(() => {
    if (!running || !startedAtRef.current) return null;

    // Ưu tiên ETA theo throughput thực tế của phase phân tích.
    const az = analyzeStartRef.current;
    if (az && az.total > 0) {
      const completedSinceStart = completedCountRef.current;
      const totalSinceStart = az.total - az.baseCompleted;
      const byChunks = estimateRemainingFromChunks({
        analyzeStartedAt: az.at,
        completedSinceStart,
        totalSinceStart,
        reduceSec: 30 + az.total * 3,
      });
      if (byChunks !== null) return byChunks;
    }

    const elapsed = (Date.now() - startedAtRef.current) / 1000;
    return estimateRemainingSeconds(overallProgress, elapsed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, overallProgress, tick]);

  const etaLabel = running
    ? remainingSec
      ? `Còn ${formatEta(remainingSec)}`
      : estimatedTotalSec
        ? `Ước tính ${formatEta(estimatedTotalSec)}`
        : null
    : estimatedTotalSec
      ? `Ước tính ${formatEta(estimatedTotalSec)}`
      : null;

  const audioDuration = meeting?.audioDurationSec ?? pipelineJob?.durationSec;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-start justify-between gap-4"
      >
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={cn(
              'grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-500/12 text-primary-600',
              running && 'shadow-glow',
            )}
          >
            <Sparkles size={20} className={running ? 'animate-pulse' : ''} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {running ? 'Đang phân tích cuộc họp' : error ? 'Phân tích bị gián đoạn' : 'Phân tích cuộc họp'}
            </h1>
            {meeting && (
              <p className="mt-0.5 truncate text-sm text-slate-500">{meeting.title}</p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
              {meeting?.audioFileName && (
                <span className="flex items-center gap-1">
                  <AudioLines size={12} />
                  {meeting.audioFileName}
                </span>
              )}
              {audioDuration && (
                <span>Dài {formatDuration(audioDuration)}</span>
              )}
              {totalChunks > 1 && (
                <span>{totalChunks} đoạn</span>
              )}
            </div>
          </div>
        </div>

        {running ? (
          <GlowButton
            variant="ghost"
            size="sm"
            icon={<X size={14} />}
            onClick={() => {
              userCancelledRef.current = true;
              abortRef.current?.abort();
            }}
          >
            Hủy xử lý
          </GlowButton>
        ) : error ? (
          <GlowButton
            size="sm"
            icon={<Play size={14} />}
            onClick={() => start(undefined, { mode: 'resume' })}
          >
            Retry
          </GlowButton>
        ) : null}
      </motion.div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:items-start">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="card p-5 sm:p-6 lg:col-span-3"
        >
          <div className="mb-6 flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-8">
            <CircularProgress value={overallProgress} running={running} />
            <div className="min-w-0 flex-1 text-center sm:text-left">
              {activeStep && running ? (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary-600">
                    Đang thực hiện
                  </p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{activeStep.label}</p>
                  {activeStep.detail && (
                    <p className="mt-1 text-sm text-slate-500">{activeStep.detail}</p>
                  )}
                </>
              ) : running ? (
                <p className="text-sm text-slate-500">Khởi tạo pipeline…</p>
              ) : error ? (
                <>
                  <p className="text-sm font-medium text-rose-600">Xử lý bị gián đoạn</p>
                  {pipelineJob?.lastError && (
                    <p className="mt-1 text-xs text-slate-500">
                      {describeFailure(pipelineJob.lastError)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">Sẵn sàng</p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="chip bg-slate-100 text-slate-600">
                  <Clock size={11} />
                  {doneCount}/{steps.length} bước
                </span>
                {activeStep?.subProgress && (
                  <span className="chip bg-primary-100 text-primary-700">
                    {activeStep.subProgress.label}{' '}
                    {activeStep.subProgress.current}/{activeStep.subProgress.total}
                  </span>
                )}
                {elapsedSec !== null && (
                  <span className="chip bg-slate-100 text-slate-600 tabular-nums">
                    <Clock size={11} />
                    Đã chạy {formatDuration(elapsedSec)}
                  </span>
                )}
                {etaLabel && (
                  <span className="chip bg-sky-50 text-sky-700">
                    <Timer size={11} />
                    {etaLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          <ProgressSteps steps={steps} variant="auto" />

          {chunkStatuses.length > 1 && (running || error) && (
            <ChunkProgressGrid
              statuses={chunkStatuses}
              plan={pipelineJob?.chunkPlan ?? []}
            />
          )}
        </motion.section>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="lg:col-span-2 lg:sticky lg:top-6"
        >
          <PipelineActivityFeed entries={activity} running={running} />
        </motion.div>
      </div>

      {error && !running && (
        <RetryPanel
          error={error}
          job={pipelineJob}
          onResume={() => start(undefined, { mode: 'resume' })}
          onRetryChunk={(idx) => start(idx, { mode: 'retryChunk' })}
          onRestart={() => void restartFromScratch()}
          onSettings={() => openModal('settings')}
        />
      )}
    </div>
  );
}
