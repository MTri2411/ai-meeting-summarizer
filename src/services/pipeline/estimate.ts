import { PIPELINE_CONFIG } from './config';

export function estimateChunkCount(durationSec: number, fastMode = false): number {
  if (!durationSec || durationSec <= 0) return 1;
  const chunkDur = fastMode
    ? PIPELINE_CONFIG.audio.geminiSummaryChunkDurationFastSec
    : PIPELINE_CONFIG.audio.geminiSummaryChunkDurationSec;
  if (durationSec <= chunkDur) return 1;
  return Math.max(1, Math.ceil(durationSec / chunkDur));
}

/** Ước lượng thời gian xử lý pipeline (giây) — trước khi có dữ liệu thực tế. */
export function estimatePipelineSeconds(
  durationSec: number,
  opts: {
    chunkCount?: number;
    useFfmpeg?: boolean;
    fastMode?: boolean;
  } = {},
): number {
  if (!durationSec || durationSec <= 0) return 120;

  const { useFfmpeg = false, fastMode = false } = opts;
  const chunks = opts.chunkCount ?? estimateChunkCount(durationSec, fastMode);
  const chunkDur = fastMode
    ? PIPELINE_CONFIG.audio.geminiSummaryChunkDurationFastSec
    : PIPELINE_CONFIG.audio.geminiSummaryChunkDurationSec;

  const preprocess = useFfmpeg ? 45 : 15;
  const chunkPlan = 3;
  const concurrency = fastMode
    ? PIPELINE_CONFIG.llm.summaryAudioConcurrencyFast
    : PIPELINE_CONFIG.llm.summaryAudioConcurrency;
  // Gemini nghe 1 đoạn: ~25s cố định + ~7% thời lượng đoạn.
  const analyzePerChunk = 25 + chunkDur * 0.07;
  const analyzeWall = Math.ceil(chunks / concurrency) * analyzePerChunk;
  const reduce = 30 + chunks * 3;

  return Math.round(preprocess + chunkPlan + analyzeWall + reduce);
}

export function formatEta(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 45) return `~${s} giây`;
  if (s < 3600) {
    const m = Math.max(1, Math.ceil(s / 60));
    return `~${m} phút`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.ceil((s % 3600) / 60);
  return m > 0 ? `~${h} giờ ${m} phút` : `~${h} giờ`;
}

export interface ChunkEtaInput {
  /** Thời điểm bắt đầu phase phân tích (ms epoch). */
  analyzeStartedAt: number;
  /** Số đoạn đã hoàn tất từ khi bắt đầu phase. */
  completedSinceStart: number;
  /** Tổng số đoạn còn phải xử lý từ khi bắt đầu phase. */
  totalSinceStart: number;
  /** Ước tính thời gian bước tạo biên bản (giây). */
  reduceSec: number;
}

/**
 * ETA dựa trên throughput thực tế: thời gian wall-clock trung bình cho mỗi đoạn
 * hoàn tất (đã bao hàm mức song song) nhân số đoạn còn lại, cộng bước tạo biên bản.
 */
export function estimateRemainingFromChunks(input: ChunkEtaInput): number | null {
  const { analyzeStartedAt, completedSinceStart, totalSinceStart, reduceSec } = input;
  if (completedSinceStart < 1 || totalSinceStart <= 0) return null;
  const elapsed = (Date.now() - analyzeStartedAt) / 1000;
  if (elapsed < 5) return null;
  const perChunkWall = elapsed / completedSinceStart;
  const remainingChunks = Math.max(0, totalSinceStart - completedSinceStart);
  return Math.max(5, Math.round(perChunkWall * remainingChunks + reduceSec));
}

/** Còn lại dựa trên % tổng (fallback khi chưa có dữ liệu theo đoạn). */
export function estimateRemainingSeconds(
  overallProgress: number,
  elapsedSec: number,
): number | null {
  if (overallProgress < 4 || elapsedSec < 5) return null;
  const remaining = (elapsedSec / overallProgress) * (100 - overallProgress);
  return Math.max(8, Math.round(remaining));
}
