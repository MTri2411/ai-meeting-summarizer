import type { MeetingSummary } from '../../types';

export interface SummaryResult {
  summary: MeetingSummary;
  /** đề xuất cập nhật hồ sơ (Lớp 4 - chờ duyệt) */
  suggestions: Array<{
    type: 'member_update' | 'new_knowledge' | 'recurring_topic' | 'decision';
    description: string;
    content: string;
    targetMemberName?: string;
  }>;
}

export interface SummarizeRawInput {
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
  jsonMode?: boolean;
}

export interface SummarizeAudioChunkOptions {
  signal?: AbortSignal;
  /** Thời điểm bắt đầu đoạn trong file gốc (giây). */
  offsetSec: number;
  /** Thời lượng đoạn (giây). */
  durationSec: number;
  chunkIndex: number;
  totalChunks: number;
  language?: string;
  contextPromptCompact?: string;
}

/**
 * Lớp trừu tượng nhà cung cấp AI (hiện tại: Gemini).
 */
export interface AIProvider {
  id: string;
  summarizeRaw(input: SummarizeRawInput): Promise<string>;
  /** Tóm tắt trực tiếp từ đoạn âm thanh — không transcript đầy đủ. */
  summarizeAudioChunk(
    audio: Blob,
    opts: SummarizeAudioChunkOptions,
  ): Promise<string>;
}

export class AIError extends Error {
  code: string;
  hint?: string;
  constructor(code: string, message: string, hint?: string) {
    super(message);
    this.name = 'AIError';
    this.code = code;
    this.hint = hint;
  }
}
