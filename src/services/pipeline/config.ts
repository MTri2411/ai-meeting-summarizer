/** Ngưỡng pipeline — chỉnh tại đây, không hard-code rải rác. */
export const PIPELINE_CONFIG = {
  audio: {
    targetSampleRate: 16000,
    /** Giới hạn Gemini inline (base64 overhead). */
    geminiMaxChunkBytes: 14 * 1024 * 1024,
    /** Đoạn tóm tắt trực tiếp — 12 phút (chế độ chính xác). */
    geminiSummaryChunkDurationSec: 720,
    /** Chế độ tốc độ — 20 phút (~7MB mp3 48k), ít request hơn. */
    geminiSummaryChunkDurationFastSec: 1200,
    geminiSummaryBitrate: '48k',
    /** Số đoạn ffmpeg cắt trước chờ Gemini xử lý (producer/consumer). */
    extractPrefetchChunks: 3,
    softDurationLimitSec: 90 * 60,
    hardDurationLimitSec: 4 * 3600, // 4 giờ từ chối
  },
  llm: {
    reduceTokenThreshold: 14000,
    /** Song song gọi Gemini phân tích audio. */
    summaryAudioConcurrency: 4,
    summaryAudioConcurrencyFast: 6,
    accumulatedKnowledgeMaxChars: 500,
  },
  retry: {
    maxRetries: 4,
    backoffBaseMs: 1500,
    backoffMaxMs: 30000,
    retryableCodes: ['rate_limit', 'network', 'too_large'] as const,
  },
  /** Trọng số tiến trình 4 bước. */
  progressWeights: {
    preprocess: 0.05,
    chunk: 0.02,
    analyze: 0.68,
    reduce: 0.25,
  },
} as const;

export function isRetryableErrorCode(code: string): boolean {
  if (PIPELINE_CONFIG.retry.retryableCodes.includes(code as any)) return true;
  if (code.startsWith('http_5')) return true;
  return false;
}
