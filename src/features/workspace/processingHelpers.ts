import type { PipelineJob, PipelineJobError, PipelineStage, PipelineStep } from '../../types';
import { initialSteps, type ChunkState } from '../../services/pipeline';
import { computeOverallProgress } from '../../services/pipeline/progress';

export const STAGE_LABELS: Record<PipelineStage, string> = {
  preprocess: 'Chuẩn bị âm thanh',
  chunk_plan: 'Chia đoạn',
  analyze: 'Phân tích từng đoạn',
  reduce: 'Tạo biên bản',
  done: 'Hoàn tất',
};

function stepIndex(key: string): number {
  const order = ['preprocess', 'chunk', 'analyze', 'summarize'];
  return order.indexOf(key);
}

function stageToStepKey(stage: PipelineStage): string {
  if (stage === 'chunk_plan') return 'chunk';
  if (stage === 'reduce' || stage === 'done') return 'summarize';
  return stage;
}

export function describeFailure(err: PipelineJobError): string {
  const stageLabel = STAGE_LABELS[err.stage] ?? err.stage;
  if (err.stage === 'analyze' && err.chunkIndex !== undefined) {
    return `${stageLabel} — lỗi tại đoạn ${err.chunkIndex + 1}`;
  }
  return stageLabel;
}

export function buildStepsFromJob(
  job: PipelineJob | null,
  lastError?: PipelineJobError,
): PipelineStep[] {
  if (!job || (job.stage === 'preprocess' && !job.durationSec)) {
    return initialSteps();
  }

  const steps = initialSteps();
  const totalChunks = job.chunkPlan.length;
  const analyzeFinished =
    totalChunks > 0 &&
    job.chunksCompleted.length >= totalChunks &&
    ['reduce', 'done'].includes(job.stage);
  const errorStepKey = lastError ? stageToStepKey(lastError.stage) : null;

  const apply = (key: string, patch: Partial<PipelineStep>) => {
    const idx = steps.findIndex((s) => s.key === key);
    if (idx >= 0) steps[idx] = { ...steps[idx]!, ...patch };
  };

  if (job.durationSec) {
    apply('preprocess', {
      status: 'done',
      detail: `Thời lượng ~${Math.round(job.durationSec)}s.`,
      overallProgress: computeOverallProgress('preprocess', 100),
    });
  }

  if (job.chunkPlan.length > 0) {
    apply('chunk', {
      status: 'done',
      detail:
        job.chunkPlan.length > 1
          ? `${job.chunkPlan.length} đoạn.`
          : 'Gửi một lần.',
      overallProgress: computeOverallProgress('chunk', 100),
    });
  }

  const analyzePct = totalChunks
    ? (job.chunksCompleted.length / totalChunks) * 100
    : 0;

  if (errorStepKey === 'analyze') {
    apply('analyze', {
      status: 'error',
      detail: lastError?.message ?? 'Lỗi phân tích',
      subProgress:
        totalChunks > 0
          ? { current: job.chunksCompleted.length, total: totalChunks, label: 'Đoạn' }
          : undefined,
      overallProgress: computeOverallProgress('analyze', analyzePct),
    });
  } else if (analyzeFinished) {
    apply('analyze', {
      status: 'done',
      progress: 100,
      detail: `Đã phân tích ${job.chunksCompleted.length} đoạn.`,
      overallProgress: computeOverallProgress('analyze', 100),
    });
  } else if (job.chunksCompleted.length > 0 || job.stage === 'analyze') {
    apply('analyze', {
      status: 'running',
      progress: analyzePct,
      detail: `Phân tích ${job.chunksCompleted.length}/${totalChunks} đoạn`,
      subProgress:
        totalChunks > 0
          ? { current: job.chunksCompleted.length, total: totalChunks, label: 'Đoạn' }
          : undefined,
      overallProgress: computeOverallProgress('analyze', analyzePct),
    });
  }

  if (errorStepKey === 'summarize') {
    apply('summarize', {
      status: 'error',
      detail: lastError?.message ?? 'Lỗi tạo biên bản',
    });
  } else if (job.stage === 'done') {
    apply('summarize', { status: 'done', detail: 'Đã tạo biên bản.' });
  } else if (analyzeFinished && job.stage === 'reduce') {
    apply('summarize', { status: 'running', detail: 'Đang tổng hợp biên bản…' });
  }

  if (lastError && errorStepKey) {
    for (const s of steps) {
      if (stepIndex(s.key) < stepIndex(errorStepKey) && s.status === 'pending') {
        apply(s.key, { status: 'done' });
      }
    }
  }

  return steps;
}

export function overallProgressFromJob(job: PipelineJob): number {
  const totalChunks = job.chunkPlan.length || 1;
  const analyzePct = Math.min(100, (job.chunksCompleted.length / totalChunks) * 100);

  if (job.lastError?.stage === 'analyze') {
    return computeOverallProgress('analyze', analyzePct);
  }
  if (job.lastError?.stage === 'reduce') {
    return computeOverallProgress('reduce', 40);
  }
  if (job.stage === 'reduce') {
    return computeOverallProgress('reduce', 50);
  }
  if (job.stage === 'analyze' || job.chunksCompleted.length > 0) {
    return computeOverallProgress('analyze', analyzePct);
  }
  if (job.durationSec) {
    return computeOverallProgress('preprocess', 100);
  }
  return 0;
}

export type ChunkStatus = ChunkState;

/** Trạng thái lưới đoạn khi khôi phục từ job (không có thông tin cắt/phân tích realtime). */
export function buildChunkStatusesFromJob(
  job: PipelineJob | null,
  failedIndex?: number,
): ChunkStatus[] {
  if (!job || job.chunkPlan.length === 0) return [];
  return job.chunkPlan.map((entry) => {
    if (failedIndex === entry.index) return 'error';
    return job.chunksCompleted.includes(entry.index) ? 'done' : 'pending';
  });
}
