/**
 * Cắt file âm thanh dài bằng ffmpeg.wasm — không giữ toàn bộ PCM trong RAM.
 */

import type { FFmpeg } from '@ffmpeg/ffmpeg';
import type { ChunkPlanEntry } from '../../types';
import { PIPELINE_CONFIG } from '../pipeline/config';

export interface FfmpegChunk {
  blob: Blob;
  offsetSec: number;
  index: number;
}

export interface FfmpegExtractOptions {
  bitrate?: string;
  /** Thời lượng file gốc — dùng ước tính bitrate để quyết định stream-copy. */
  durationSec?: number;
  /** Giới hạn kích thước mỗi đoạn (Gemini inline). */
  maxChunkBytes?: number;
}

export type FfmpegLogFn = (message: string, data?: unknown) => void;

const FFMPEG_LOAD_TIMEOUT_MS = 120_000;
const CORE_VERSION = '0.12.6';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<{
  ffmpeg: FFmpeg;
  fetchFile: (data: Blob | string) => Promise<Uint8Array>;
}> | null = null;

async function withLoadTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `${label} quá ${Math.round(ms / 1000)}s. Kiểm tra mạng, tắt extension chặn script, hoặc thử file ngắn hơn.`,
            ),
          );
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function resolveCoreUrls(
  toBlobURL: (url: string, mime: string) => Promise<string>,
  onLog?: FfmpegLogFn,
): Promise<{ coreURL: string; wasmURL: string }> {
  try {
    const coreJs = (await import('@ffmpeg/core?url')).default;
    const coreWasm = (await import('@ffmpeg/core/wasm?url')).default;
    onLog?.('Dùng ffmpeg core bundled (local)');
    return {
      coreURL: await toBlobURL(coreJs, 'text/javascript'),
      wasmURL: await toBlobURL(coreWasm, 'application/wasm'),
    };
  } catch (e: any) {
    onLog?.('Bundled core không load được — thử CDN', { message: e?.message });
  }

  const cdns = [
    `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${CORE_VERSION}/dist/esm`,
    `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/esm`,
  ];
  let lastError: unknown;
  for (const baseURL of cdns) {
    try {
      onLog?.('Đang tải ffmpeg core từ CDN…', { baseURL });
      return {
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      };
    } catch (e) {
      lastError = e;
      onLog?.('CDN thất bại', { baseURL, message: (e as Error)?.message });
    }
  }
  throw new Error(
    `Không tải được ffmpeg.wasm. ${(lastError as Error)?.message ?? 'Kiểm tra kết nối mạng.'}`,
  );
}

async function loadFfmpegCore(onLog?: FfmpegLogFn): Promise<{
  ffmpeg: FFmpeg;
  fetchFile: (data: Blob | string) => Promise<Uint8Array>;
}> {
  if (ffmpegInstance) {
    const { fetchFile } = await import('@ffmpeg/util');
    return { ffmpeg: ffmpegInstance, fetchFile };
  }
  if (ffmpegLoadPromise) return ffmpegLoadPromise;

  ffmpegLoadPromise = (async () => {
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const { fetchFile, toBlobURL } = await import('@ffmpeg/util');
    onLog?.('Đang tải ffmpeg.wasm core…');
    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => {
      if (message?.trim()) onLog?.('ffmpeg log', message.trim());
    });

    const { coreURL, wasmURL } = await resolveCoreUrls(toBlobURL, onLog);
    await withLoadTimeout(
      ffmpeg.load({ coreURL, wasmURL }),
      FFMPEG_LOAD_TIMEOUT_MS,
      'Tải ffmpeg.wasm',
    );
    ffmpegInstance = ffmpeg;
    onLog?.('ffmpeg.wasm đã load');
    return { ffmpeg: ffmpegInstance, fetchFile };
  })();

  try {
    return await ffmpegLoadPromise;
  } catch (e) {
    ffmpegLoadPromise = null;
    throw e;
  }
}

/** Tải trước ffmpeg core (song song với các bước khác) — lỗi sẽ báo khi mở session. */
export function preloadFfmpegCore(onLog?: FfmpegLogFn): void {
  void loadFfmpegCore(onLog).catch(() => {
    /* sẽ thử lại và báo lỗi khi FfmpegSession.open */
  });
}

/** Session giữ file input — cắt từng đoạn, seek nhanh (-ss trước -i). */
export class FfmpegSession {
  private ffmpeg!: FFmpeg;
  private inputName = 'input.bin';
  private disposed = false;
  private bitrate: string = PIPELINE_CONFIG.audio.geminiSummaryBitrate;
  private onLog?: FfmpegLogFn;
  /** MP3 nguồn đủ nhẹ → cắt bằng stream-copy (không re-encode, gần như tức thì). */
  private canStreamCopy = false;
  private bytesPerSec = 0;
  private maxChunkBytes = Number.POSITIVE_INFINITY;

  static async open(
    blob: Blob,
    opts?: FfmpegExtractOptions,
    onLog?: FfmpegLogFn,
  ): Promise<FfmpegSession> {
    const session = new FfmpegSession();
    session.onLog = onLog;
    if (opts?.bitrate) session.bitrate = opts.bitrate;
    if (opts?.maxChunkBytes) session.maxChunkBytes = opts.maxChunkBytes;
    if (opts?.durationSec && opts.durationSec > 0) {
      session.bytesPerSec = blob.size / opts.durationSec;
    }
    const mime = blob.type.split(';')[0].trim();
    session.canStreamCopy =
      (mime === 'audio/mpeg' || mime === 'audio/mp3') && session.bytesPerSec > 0;
    if (session.canStreamCopy) {
      onLog?.('MP3 nguồn — sẽ cắt bằng stream-copy khi kích thước cho phép', {
        kbps: Math.round((session.bytesPerSec * 8) / 1000),
      });
    }
    const { ffmpeg, fetchFile } = await loadFfmpegCore(onLog);
    session.ffmpeg = ffmpeg;
    try {
      onLog?.('writeFile bắt đầu', { sizeMB: Math.round(blob.size / 1024 / 1024) });
      const t0 = performance.now();
      await session.ffmpeg.writeFile(session.inputName, await fetchFile(blob));
      onLog?.('writeFile hoàn tất', { ms: Math.round(performance.now() - t0) });
    } catch (e: any) {
      onLog?.('writeFile THẤT BẠI', { message: e?.message });
      throw new Error(
        `Không nạp file vào ffmpeg (${Math.round(blob.size / 1024 / 1024)}MB). ` +
          (e?.message ?? 'Thử file mp3/m4a đã nén hoặc ngắn hơn.'),
      );
    }
    return session;
  }

  async extractChunk(entry: ChunkPlanEntry): Promise<FfmpegChunk> {
    if (this.disposed) throw new Error('Ffmpeg session đã đóng.');
    const duration = entry.endSec - entry.offsetSec;
    const estBytes = this.bytesPerSec * duration * 1.05;
    const useCopy = this.canStreamCopy && estBytes < this.maxChunkBytes;

    let blob = await this.runExtract(entry, useCopy);
    if (useCopy && blob.size > this.maxChunkBytes) {
      this.onLog?.(`đoạn ${entry.index} stream-copy vượt giới hạn — re-encode`, {
        copyKB: Math.round(blob.size / 1024),
      });
      blob = await this.runExtract(entry, false);
    }
    return { blob, offsetSec: entry.offsetSec, index: entry.index };
  }

  private async runExtract(entry: ChunkPlanEntry, streamCopy: boolean): Promise<Blob> {
    const outName = `chunk_${entry.index}.mp3`;
    const duration = entry.endSec - entry.offsetSec;
    this.onLog?.(`exec cắt đoạn ${entry.index}`, {
      offsetSec: entry.offsetSec,
      durationSec: duration,
      mode: streamCopy ? 'stream-copy' : `re-encode ${this.bitrate}`,
    });
    const t0 = performance.now();
    const args = streamCopy
      ? [
          '-ss',
          String(entry.offsetSec),
          '-i',
          this.inputName,
          '-t',
          String(duration),
          '-c:a',
          'copy',
          outName,
        ]
      : [
          '-ss',
          String(entry.offsetSec),
          '-i',
          this.inputName,
          '-t',
          String(duration),
          '-ac',
          '1',
          '-ar',
          String(PIPELINE_CONFIG.audio.targetSampleRate),
          '-b:a',
          this.bitrate,
          outName,
        ];
    await this.ffmpeg.exec(args);
    const data = await this.ffmpeg.readFile(outName);
    const bytes =
      data instanceof Uint8Array ? data : new TextEncoder().encode(data as string);
    const copy = new Uint8Array(bytes);
    await this.ffmpeg.deleteFile(outName);
    this.onLog?.(`exec đoạn ${entry.index} xong`, {
      ms: Math.round(performance.now() - t0),
      outKB: Math.round(copy.byteLength / 1024),
    });
    return new Blob([copy], { type: 'audio/mpeg' });
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    try {
      await this.ffmpeg.deleteFile(this.inputName);
      this.onLog?.('dispose — đã xóa input');
    } catch {
      /* ignore */
    }
  }
}

