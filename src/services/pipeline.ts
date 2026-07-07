import {
  db,
  getCompanyContext,
  getSettings,
  getPipelineJob,
  savePipelineJob,
  deletePipelineJob,
} from '../db/database';
import type {
  ChunkPlanEntry,
  Member,
  PendingSuggestion,
  PipelineJob,
  PipelineStep,
} from '../types';
import { createProvider } from './ai/factory';
import { buildContextPrompt } from './ai/promptBuilder';
import { buildChunkPlan, probeBlobDuration, needsFfmpegForSummary } from './audio/chunker';
import { FfmpegSession, preloadFfmpegCore } from './audio/ffmpegSegmenter';
import { uid } from '../lib/utils';
import { normalizeMeetingSummary } from '../lib/summaryNormalize';
import { withRetry } from '../lib/retry';
import { PIPELINE_CONFIG, isRetryableErrorCode } from './pipeline/config';
import { reduceFromPartialSummaries } from './pipeline/summarizeMapReduce';
import { applySuggestion } from './learning/applySuggestion';
import { consolidateKnowledgeIfNeeded } from './learning/consolidateKnowledge';
import { computeOverallProgress, type StepUpdater } from './pipeline/progress';
import { createPipelineLogger, logPipelineBanner, type PipelineActivity } from './pipeline/logger';
import { AIError } from './ai/provider';

export const PIPELINE_STEPS: Array<Pick<PipelineStep, 'key' | 'label'>> = [
  { key: 'preprocess', label: 'Chuẩn bị âm thanh' },
  { key: 'chunk', label: 'Chia đoạn' },
  { key: 'analyze', label: 'Phân tích từng đoạn (Gemini)' },
  { key: 'summarize', label: 'Tạo biên bản' },
];

export function initialSteps(): PipelineStep[] {
  return PIPELINE_STEPS.map((s) => ({ ...s, status: 'pending' as const }));
}

function resolveChunkDurationSec(settings: import('../types').AppSettings): number {
  if (settings.mode === 'speed') {
    return PIPELINE_CONFIG.audio.geminiSummaryChunkDurationFastSec;
  }
  return PIPELINE_CONFIG.audio.geminiSummaryChunkDurationSec;
}

function resolveConcurrency(settings: import('../types').AppSettings): number {
  const configured = Math.max(1, settings.maxConcurrentChunks);
  const cap =
    settings.mode === 'speed'
      ? PIPELINE_CONFIG.llm.summaryAudioConcurrencyFast
      : PIPELINE_CONFIG.llm.summaryAudioConcurrency;
  return Math.min(configured, cap);
}

/** Trạng thái từng đoạn — hiển thị lưới tiến độ trên UI. */
export type ChunkState = 'pending' | 'extracting' | 'analyzing' | 'done' | 'error';

export interface RunOptions {
  signal?: AbortSignal;
  onStep: StepUpdater;
  /** Dòng log trực tiếp lên UI (giống console pipeline). */
  onActivity?: (entry: PipelineActivity) => void;
  /** Trạng thái chi tiết từng đoạn (cắt / phân tích / xong). */
  onChunkState?: (index: number, state: ChunkState) => void;
  /** Chỉ thử lại một đoạn (sau lỗi). */
  retryChunkIndex?: number;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Đã hủy xử lý.', 'AbortError');
}

function emptyJob(meetingId: string): PipelineJob {
  return {
    meetingId,
    version: 2,
    stage: 'preprocess',
    chunkPlan: [],
    chunksCompleted: [],
    partialSummaries: {},
    updatedAt: Date.now(),
  };
}

interface PreparedChunk {
  entry: ChunkPlanEntry;
  blob: Blob;
}

/**
 * Hàng đợi giới hạn: ffmpeg (producer) cắt tuần tự và luôn chạy trước vài đoạn,
 * các worker Gemini (consumer) lấy đoạn đã cắt — hai việc chạy song song.
 */
class BoundedChunkQueue {
  private items: PreparedChunk[] = [];
  private done = false;
  private error: unknown = null;
  private waiters: Array<() => void> = [];

  constructor(private capacity: number) {}

  private notifyAll() {
    const w = this.waiters;
    this.waiters = [];
    for (const fn of w) fn();
  }

  private wait(): Promise<void> {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  get hasSpace(): boolean {
    return this.items.length < this.capacity;
  }

  async push(item: PreparedChunk): Promise<void> {
    while (!this.hasSpace && !this.error) {
      await this.wait();
    }
    if (this.error) return;
    this.items.push(item);
    this.notifyAll();
  }

  /** Producer báo đã cắt xong toàn bộ. */
  close() {
    this.done = true;
    this.notifyAll();
  }

  /** Bên nào lỗi cũng dừng cả hai phía. */
  fail(e: unknown) {
    this.error = e;
    this.done = true;
    this.notifyAll();
  }

  get failure(): unknown {
    return this.error;
  }

  async take(): Promise<PreparedChunk | null> {
    while (true) {
      if (this.error) return null;
      const item = this.items.shift();
      if (item) {
        this.notifyAll();
        return item;
      }
      if (this.done) return null;
      await this.wait();
    }
  }
}

/** Chạy toàn bộ pipeline cho một cuộc họp. Hỗ trợ resume từ pipelineJobs. */
export async function runPipeline(meetingId: string, opts: RunOptions): Promise<void> {
  const { onStep, onActivity, onChunkState, signal, retryChunkIndex } = opts;
  logPipelineBanner(meetingId, onActivity);
  const plog = createPipelineLogger(meetingId, onActivity);

  try {
    const settings = await getSettings();
    const meeting = await db.meetings.get(meetingId);
    if (!meeting) throw new Error('Không tìm thấy cuộc họp.');

    const provider = createProvider(settings);
    plog.log('init', 'Provider & settings', {
      providerId: provider.id,
      mode: settings.mode,
      maxConcurrentChunks: settings.maxConcurrentChunks,
      geminiModel: settings.geminiModel,
      hasGeminiKey: Boolean(settings.geminiApiKey?.trim()),
    });

    let job = await getPipelineJob(meetingId);
    if (!job) job = emptyJob(meetingId);
    plog.log('job', 'Pipeline job', {
      stage: job.stage,
      useFfmpeg: job.useFfmpeg,
      durationSec: job.durationSec,
      chunkPlanLen: job.chunkPlan.length,
      chunksCompleted: job.chunksCompleted.length,
      partialSummaries: Object.keys(job.partialSummaries).length,
      retryChunkIndex,
    });

    if (retryChunkIndex !== undefined) {
      job.chunksCompleted = job.chunksCompleted.filter((i) => i !== retryChunkIndex);
      delete job.partialSummaries[retryChunkIndex];
      job.lastError = undefined;
      job.stage = 'analyze';
      await savePipelineJob(job);
    }

    await db.meetings.update(meetingId, { status: 'processing', error: undefined });

    const audioRec = await db.audioBlobs.get(meetingId);
    if (!audioRec) {
      onStep('preprocess', { status: 'error', detail: 'Thiếu file âm thanh.' });
      throw new Error('Cuộc họp chưa có file âm thanh để xử lý.');
    }

    const chunkDurationSec = resolveChunkDurationSec(settings);

    // Warm-up ffmpeg.wasm sớm khi chắc chắn sẽ cần (file lớn hơn giới hạn Gemini inline).
    if (audioRec.blob.size > PIPELINE_CONFIG.audio.geminiMaxChunkBytes) {
      preloadFfmpegCore((msg, data) => plog.log('ffmpeg', msg, data));
    }

    let durationHint = meeting.audioDurationSec ?? job.durationSec ?? 0;
    if (!durationHint) {
      try {
        durationHint = await probeBlobDuration(audioRec.blob);
      } catch {
        /* metadata không đọc được — báo lỗi ở preprocess */
      }
    }

    const useFfmpeg = needsFfmpegForSummary(
      durationHint,
      audioRec.blob.size,
      chunkDurationSec,
    );
    job.useFfmpeg = useFfmpeg;

    plog.log('audio', 'File âm thanh', {
      fileName: audioRec.fileName,
      mimeType: audioRec.mimeType,
      sizeMB: Math.round((audioRec.blob.size / 1024 / 1024) * 10) / 10,
      durationHintSec: durationHint,
      useFfmpeg,
    });

    // --- Preprocess ---
    if (job.stage === 'preprocess' || !job.durationSec) {
      plog.log('preprocess', 'Bắt đầu', { useFfmpeg });
      onStep('preprocess', {
        status: 'running',
        detail: useFfmpeg
          ? 'Chuẩn bị bộ cắt âm thanh (ffmpeg)…'
          : 'Đang chuẩn bị file âm thanh…',
        overallProgress: computeOverallProgress('preprocess', 10),
      });
      throwIfAborted(signal);

      if (!durationHint || durationHint <= 0) {
        throw new Error(
          'Không đọc được thời lượng file. Thử định dạng mp3/m4a hoặc file ngắn hơn.',
        );
      }
      if (durationHint > PIPELINE_CONFIG.audio.hardDurationLimitSec) {
        throw new Error(
          `File quá dài (${Math.round(durationHint / 3600)}h). Giới hạn ${PIPELINE_CONFIG.audio.hardDurationLimitSec / 3600}h.`,
        );
      }
      job.durationSec = durationHint;

      // Bắt đầu tải ffmpeg core ngay (song song với các bước sau).
      if (useFfmpeg) {
        preloadFfmpegCore((msg, data) => plog.log('ffmpeg', msg, data));
      }

      await db.meetings.update(meetingId, { audioDurationSec: job.durationSec });
      job.stage = 'chunk_plan';
      await savePipelineJob(job);
      plog.log('preprocess', 'Hoàn tất', { durationSec: job.durationSec, useFfmpeg });
      onStep('preprocess', {
        status: 'done',
        detail: `Thời lượng ~${Math.round(job.durationSec)}s.`,
        overallProgress: computeOverallProgress('preprocess', 100),
      });
    }

    throwIfAborted(signal);

    // --- Chunk plan ---
    if (job.stage === 'chunk_plan' || job.chunkPlan.length === 0) {
      plog.log('chunk', 'Lập kế hoạch chia đoạn…');
      onStep('chunk', { status: 'running' });
      const duration = job.durationSec ?? 0;
      const plan = buildChunkPlan(duration, chunkDurationSec);
      job.chunkPlan = plan;
      job.stage = 'analyze';
      await savePipelineJob(job);
      const chunkMin = Math.round(chunkDurationSec / 60);
      plog.log('chunk', 'Hoàn tất', {
        totalChunks: plan.length,
        chunkDurationSec,
        first: plan[0],
        last: plan[plan.length - 1],
      });
      onStep('chunk', {
        status: 'done',
        detail:
          plan.length > 1
            ? `Chia ${plan.length} đoạn (~${chunkMin} phút/đoạn).`
            : 'Gửi một lần.',
        overallProgress: computeOverallProgress('chunk', 100),
      });
    } else {
      onStep('chunk', {
        status: 'done',
        detail:
          job.chunkPlan.length > 1 ? `${job.chunkPlan.length} đoạn.` : 'Gửi một lần.',
      });
    }

    throwIfAborted(signal);

    // --- Analyze (Gemini nghe từng đoạn) ---
    const plan = job.chunkPlan;
    const totalChunks = plan.length;
    const chunksToRun =
      retryChunkIndex !== undefined
        ? plan.filter((e) => e.index === retryChunkIndex)
        : plan.filter((e) => !job.chunksCompleted.includes(e.index));

    for (const entry of plan) {
      onChunkState?.(
        entry.index,
        job.chunksCompleted.includes(entry.index) ? 'done' : 'pending',
      );
    }

    onStep('analyze', {
      status: 'running',
      progress: (job.chunksCompleted.length / totalChunks) * 100,
      detail: `Phân tích ${job.chunksCompleted.length}/${totalChunks} đoạn`,
      subProgress: {
        current: job.chunksCompleted.length,
        total: totalChunks,
        label: 'Đoạn',
      },
      overallProgress: computeOverallProgress(
        'analyze',
        (job.chunksCompleted.length / totalChunks) * 100,
      ),
    });

    const company = await getCompanyContext();
    const members = await db.members.toArray();
    const attendeeMembers = members.filter((m) =>
      meeting.attendees.some((a) => a.memberId === m.id),
    );
    const contextPrompt = buildContextPrompt({ company, meeting, members: attendeeMembers });
    const contextCompact = buildContextPrompt(
      { company, meeting, members: attendeeMembers },
      { compact: true },
    );

    const analyzeAlreadyDone =
      job.stage === 'reduce' ||
      job.stage === 'done' ||
      (job.chunksCompleted.length >= totalChunks && totalChunks > 0);

    const concurrency = resolveConcurrency(settings);
    plog.log('analyze', 'Bắt đầu phase', {
      totalChunks,
      chunksToRun: chunksToRun.length,
      analyzeAlreadyDone,
      concurrency,
    });

    if (!analyzeAlreadyDone && chunksToRun.length > 0) {
      let ffmpegSession: FfmpegSession | null = null;
      try {
        if (useFfmpeg) {
          plog.log('ffmpeg', 'Mở session & nạp file…', {
            sizeMB: Math.round((audioRec.blob.size / 1024 / 1024) * 10) / 10,
          });
          ffmpegSession = await FfmpegSession.open(
            audioRec.blob,
            {
              bitrate: PIPELINE_CONFIG.audio.geminiSummaryBitrate,
              durationSec: job.durationSec,
              maxChunkBytes: PIPELINE_CONFIG.audio.geminiMaxChunkBytes,
            },
            (msg, data) => plog.log('ffmpeg', msg, data),
          );
          plog.log('ffmpeg', 'Session sẵn sàng');
        }

        // Producer: cắt tuần tự, luôn chạy trước tối đa N đoạn.
        const queue = new BoundedChunkQueue(PIPELINE_CONFIG.audio.extractPrefetchChunks);

        const producer = (async () => {
          try {
            for (const entry of chunksToRun) {
              throwIfAborted(signal);
              if (queue.failure) return;
              const chunkLabel = entry.index + 1;
              let blob: Blob;
              if (ffmpegSession) {
                onChunkState?.(entry.index, 'extracting');
                const extracted = await ffmpegSession.extractChunk(entry);
                blob = extracted.blob;
                plog.log('chunk', `Đoạn ${chunkLabel}/${totalChunks} — cắt xong`, {
                  blobKB: Math.round(blob.size / 1024),
                  type: blob.type,
                });
              } else {
                blob = audioRec.blob;
                plog.log('chunk', `Đoạn ${chunkLabel} — dùng file gốc (không cần cắt)`, {
                  blobKB: Math.round(blob.size / 1024),
                });
              }
              await queue.push({ entry, blob });
            }
            queue.close();
          } catch (e) {
            queue.fail(e);
          }
        })();

        // Consumers: các worker Gemini lấy đoạn đã cắt.
        const analyzeChunk = async ({ entry, blob }: PreparedChunk) => {
          throwIfAborted(signal);
          const chunkLabel = entry.index + 1;
          onChunkState?.(entry.index, 'analyzing');
          plog.log('gemini', `Đoạn ${chunkLabel} — gọi Gemini…`, {
            blobKB: Math.round(blob.size / 1024),
          });
          const raw = await withRetry(
            () =>
              provider.summarizeAudioChunk(blob, {
                signal,
                offsetSec: entry.offsetSec,
                durationSec: entry.endSec - entry.offsetSec,
                chunkIndex: entry.index,
                totalChunks,
                language: settings.sttLanguage || undefined,
                contextPromptCompact: contextCompact,
              }),
            {
              signal,
              isRetryable: (e) =>
                e instanceof AIError &&
                (e.code === 'parse' || isRetryableErrorCode(e.code)),
              onRetry: (attempt, e) =>
                plog.warn('gemini', `Đoạn ${chunkLabel} — retry #${attempt}`, {
                  code: e instanceof AIError ? e.code : (e as Error)?.message,
                }),
            },
          );
          plog.log('gemini', `Đoạn ${chunkLabel} — OK`, {
            responseChars: raw.length,
            preview: raw.slice(0, 120) + (raw.length > 120 ? '…' : ''),
          });

          job.partialSummaries[entry.index] = raw;
          if (!job.chunksCompleted.includes(entry.index)) {
            job.chunksCompleted.push(entry.index);
          }
          job.stage = 'analyze';
          job.lastError = undefined;
          await savePipelineJob(job);
          onChunkState?.(entry.index, 'done');

          const done = job.chunksCompleted.length;
          onStep('analyze', {
            progress: (done / totalChunks) * 100,
            detail: `Phân tích đoạn ${done}/${totalChunks}`,
            subProgress: { current: done, total: totalChunks, label: 'Đoạn' },
            overallProgress: computeOverallProgress(
              'analyze',
              (done / totalChunks) * 100,
            ),
          });
        };

        const worker = async () => {
          while (true) {
            const item = await queue.take();
            if (!item) return;
            try {
              await analyzeChunk(item);
            } catch (e) {
              onChunkState?.(item.entry.index, 'error');
              queue.fail(e);
              return;
            }
          }
        };

        const workers = Array.from(
          { length: Math.min(concurrency, chunksToRun.length) },
          () => worker(),
        );

        await Promise.all([producer, ...workers]);

        if (queue.failure) throw queue.failure;
      } catch (e: any) {
        plog.error('analyze', 'Phase thất bại', {
          message: e?.message,
          code: e instanceof AIError ? e.code : undefined,
          hint: e instanceof AIError ? e.hint : undefined,
          stack: e?.stack,
        });
        const failedIdx = chunksToRun.find(
          (c) => !job.chunksCompleted.includes(c.index),
        )?.index;
        job.lastError = {
          stage: 'analyze',
          chunkIndex: failedIdx,
          message: e?.message ?? 'Phân tích thất bại',
          code: e instanceof AIError ? e.code : undefined,
        };
        await savePipelineJob(job);
        throw e;
      } finally {
        if (ffmpegSession) {
          plog.log('ffmpeg', 'Đóng session');
          await ffmpegSession.dispose();
        }
      }
    } else {
      plog.log('analyze', 'Bỏ qua — đã hoàn tất trước đó');
    }

    const analyzed = Object.keys(job.partialSummaries).length;
    if (analyzed === 0) {
      onStep('analyze', { status: 'error', detail: 'Không nhận được nội dung từ âm thanh.' });
      throw new Error('Phân tích âm thanh không trả về nội dung.');
    }
    onStep('analyze', {
      status: 'done',
      progress: 100,
      detail: `Đã phân tích ${analyzed} đoạn.`,
      overallProgress: computeOverallProgress('analyze', 100),
    });
    throwIfAborted(signal);

    // --- Summarize (reduce) ---
    plog.log('summarize', 'Bắt đầu tạo biên bản');
    onStep('summarize', {
      status: 'running',
      detail: 'Đang tổng hợp biên bản…',
      overallProgress: computeOverallProgress('reduce', 10),
    });

    const summaryResult = await reduceFromPartialSummaries({
      provider,
      contextPrompt,
      contextPromptCompact: contextCompact,
      partialSummaries: job.partialSummaries,
      job,
      signal,
      onProgress: (detail) => {
        plog.log('summarize', detail);
        onStep('summarize', {
          detail,
          overallProgress: computeOverallProgress('reduce', 50),
        });
      },
    });
    plog.log('summarize', 'Hoàn tất', {
      purpose: summaryResult.summary?.purpose?.slice(0, 80),
      actionItems: summaryResult.summary?.actionItems?.length,
    });

    const suggestionRecords = await saveSuggestions(
      meetingId,
      members,
      summaryResult.suggestions,
    );

    // Tự động tích lũy ngữ cảnh: áp dụng từng đề xuất vào hồ sơ công ty ngay,
    // kèm dữ liệu hoàn tác (thư ký có thể gỡ từng mục trong phần kết quả).
    for (const record of suggestionRecords) {
      try {
        await applySuggestion(record, meeting.title);
      } catch (e: any) {
        plog.error('learning', 'Không áp dụng được đề xuất', {
          id: record.id,
          message: e?.message,
        });
      }
    }
    if (suggestionRecords.length) {
      plog.log('learning', `Đã tích lũy ${suggestionRecords.length} đề xuất vào ngữ cảnh công ty`);
    }

    // Tri thức tích lũy phình quá ngưỡng → AI tự cô đọng (có snapshot khôi phục).
    try {
      const consolidated = await consolidateKnowledgeIfNeeded(provider, signal);
      if (consolidated) plog.log('learning', 'Đã cô đọng tri thức tích lũy');
    } catch (e: any) {
      plog.error('learning', 'Cô đọng tri thức thất bại (bỏ qua)', { message: e?.message });
    }

    await db.meetings.update(meetingId, {
      summary: normalizeMeetingSummary({ ...summaryResult.summary, attendees: '' }),
      status: 'done',
      updatedAt: Date.now(),
    });

    onStep('summarize', {
      status: 'done',
      detail: 'Đã tạo biên bản 5 mục.',
      overallProgress: computeOverallProgress('reduce', 100),
    });

    job.stage = 'done';
    await savePipelineJob(job);
    await deletePipelineJob(meetingId);
    plog.log('done', '✓ Pipeline hoàn tất thành công');
  } catch (e: any) {
    plog.error('fatal', '✗ Pipeline thất bại', {
      message: e?.message,
      name: e?.name,
      code: e instanceof AIError ? e.code : undefined,
      hint: e instanceof AIError ? e.hint : undefined,
      stack: e?.stack,
    });
    throw e;
  }
}

async function saveSuggestions(
  meetingId: string,
  members: Member[],
  suggestions: { type: string; description: string; content: string; targetMemberName?: string }[],
): Promise<PendingSuggestion[]> {
  if (!suggestions?.length) return [];
  const records: PendingSuggestion[] = suggestions
    .filter((s) => s.content?.trim() || s.description?.trim())
    .map((s) => {
      const target = s.targetMemberName
        ? members.find((m) => m.name.toLowerCase() === s.targetMemberName!.toLowerCase())
        : undefined;
      return {
        id: uid('sug'),
        meetingId,
        type: (s.type as PendingSuggestion['type']) ?? 'new_knowledge',
        description: s.description || s.content.slice(0, 80),
        content: s.content,
        targetMemberId: target?.id,
        status: 'pending' as const,
        createdAt: Date.now(),
      };
    });
  if (records.length) await db.pendingSuggestions.bulkPut(records);
  return records;
}

export { getPipelineJob };
