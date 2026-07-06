/**
 * Tiện ích âm thanh: đọc thời lượng và lập kế hoạch chia đoạn cho Gemini.
 */

import { PIPELINE_CONFIG } from '../pipeline/config';
import type { ChunkPlanEntry } from '../../types';

/** Đọc thời lượng từ metadata — không decode PCM toàn file. */
export function probeBlobDuration(blob: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    audio.onloadedmetadata = () => {
      const d = audio.duration;
      cleanup();
      resolve(Number.isFinite(d) && d > 0 ? d : 0);
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error('Không đọc được thời lượng file.'));
    };
    audio.src = url;
  });
}

/** Lập kế hoạch chia đoạn đều nhau (không overlap — chỉ tóm tắt). */
export function buildChunkPlan(
  durationSec: number,
  chunkDurationSec: number,
): ChunkPlanEntry[] {
  if (durationSec <= chunkDurationSec) {
    return [{ index: 0, offsetSec: 0, endSec: durationSec }];
  }
  const plan: ChunkPlanEntry[] = [];
  let index = 0;
  let startSec = 0;
  while (startSec < durationSec) {
    const endSec = Math.min(startSec + chunkDurationSec, durationSec);
    plan.push({ index, offsetSec: startSec, endSec });
    startSec = endSec;
    index++;
  }
  return plan;
}

const SUPPORTED_PREFIXES = ['audio/', 'video/'];

export function isSupportedMediaFile(file: File): boolean {
  if (file.type) {
    return SUPPORTED_PREFIXES.some((p) => file.type.startsWith(p));
  }
  return /\.(mp3|wav|m4a|aac|ogg|webm|flac|mp4|mov|mkv|wma)$/i.test(file.name);
}

export function shouldUseFfmpeg(durationSec: number, fileSizeBytes: number): boolean {
  const { softDurationLimitSec } = PIPELINE_CONFIG.audio;
  return durationSec > softDurationLimitSec || fileSizeBytes > 80 * 1024 * 1024;
}

/** Cần ffmpeg khi phải cắt đoạn hoặc file vượt giới hạn Gemini inline. */
export function needsFfmpegForSummary(
  durationSec: number,
  fileSizeBytes: number,
  chunkDurationSec: number,
): boolean {
  if (!durationSec || durationSec <= 0) return true;
  const { geminiMaxChunkBytes } = PIPELINE_CONFIG.audio;
  if (fileSizeBytes > geminiMaxChunkBytes) return true;
  if (durationSec > chunkDurationSec) return true;
  return shouldUseFfmpeg(durationSec, fileSizeBytes);
}
