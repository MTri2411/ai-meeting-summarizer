import type { AIProvider, SummarizeRawInput } from './provider';
import { AIError } from './provider';
import { buildAudioChunkUserPrompt } from './mapPrompt';
import { PIPELINE_CONFIG } from '../pipeline/config';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

async function toGeminiError(res: Response): Promise<AIError> {
  let detail = '';
  try {
    const data = await res.json();
    detail = data?.error?.message ?? '';
  } catch {
    /* ignore */
  }
  if (res.status === 401 || res.status === 403) {
    return new AIError(
      'auth',
      'Gemini API key không hợp lệ hoặc không có quyền truy cập.',
      'Kiểm tra lại Gemini API key trong Cài đặt (Google AI Studio).',
    );
  }
  if (res.status === 429) {
    return new AIError(
      'rate_limit',
      'Gemini: đã vượt giới hạn tần suất hoặc hết hạn mức.',
      'Chờ một lát rồi thử lại, hoặc kiểm tra hạn mức tài khoản Google AI.',
    );
  }
  return new AIError(
    'http_' + res.status,
    detail || `Lỗi máy chủ Gemini (HTTP ${res.status}).`,
  );
}

function networkError(_e: unknown): AIError {
  return new AIError(
    'network',
    'Không gọi được API Gemini (lỗi mạng hoặc CORS).',
    'Kiểm tra kết nối mạng và API key Google AI Studio.',
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1] ?? '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function normalizeMimeType(blob: Blob): string {
  const raw = blob.type.split(';')[0].trim();
  if (!raw) return 'audio/webm';
  if (raw === 'audio/webm') return 'audio/webm';
  if (raw === 'audio/wav' || raw === 'audio/x-wav') return 'audio/wav';
  if (raw === 'audio/mp3' || raw === 'audio/mpeg') return 'audio/mp3';
  if (raw === 'audio/ogg') return 'audio/ogg';
  if (raw === 'audio/flac') return 'audio/flac';
  return raw;
}

export class GeminiProvider implements AIProvider {
  id = 'gemini';
  private apiKey: string;
  private model: string;

  constructor(opts: { apiKey: string; model: string }) {
    this.apiKey = opts.apiKey;
    this.model = opts.model;
  }

  private ensureKey() {
    if (!this.apiKey?.trim()) {
      throw new AIError(
        'no_key',
        'Chưa cấu hình Gemini API key.',
        'Vào Cài đặt để nhập Gemini API key (Google AI Studio).',
      );
    }
  }

  private async generateContent(
    body: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<string> {
    this.ensureKey();
    const url = `${API_BASE}/models/${this.model}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
    } catch (e) {
      throw networkError(e);
    }
    if (!res.ok) throw await toGeminiError(res);

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!parts?.length) {
      throw new AIError('parse', 'Gemini không trả về nội dung.');
    }
    const text = parts.map((p: { text?: string }) => p.text ?? '').join('');
    if (!text.trim()) {
      throw new AIError('parse', 'Gemini trả về phản hồi rỗng.');
    }
    return text;
  }

  async summarizeAudioChunk(
    audio: Blob,
    opts: import('./provider').SummarizeAudioChunkOptions,
  ): Promise<string> {
    const maxBytes = PIPELINE_CONFIG.audio.geminiMaxChunkBytes;
    console.log(
      '[AI-Meeting Gemini] summarizeAudioChunk',
      {
        chunk: opts.chunkIndex + 1,
        total: opts.totalChunks,
        offsetSec: opts.offsetSec,
        durationSec: opts.durationSec,
        blobKB: Math.round(audio.size / 1024),
        type: audio.type,
        model: this.model,
      },
    );
    if (audio.size > maxBytes) {
      throw new AIError(
        'too_large',
        `Đoạn âm thanh ${Math.round(audio.size / 1024 / 1024)}MB vượt giới hạn Gemini inline.`,
        'Hệ thống sẽ tự chia nhỏ đoạn; nếu vẫn lỗi hãy giảm thời lượng mỗi đoạn trong cấu hình.',
      );
    }

    const base64 = await blobToBase64(audio);
    const mimeType = normalizeMimeType(audio);
    const userPrompt = buildAudioChunkUserPrompt(
      opts.chunkIndex,
      opts.totalChunks,
      opts.offsetSec,
      opts.durationSec,
    );
    const systemPrompt =
      opts.contextPromptCompact ||
      'Bạn là thư ký cuộc họp chuyên nghiệp. Trích xuất nội dung biên bản từ âm thanh.';

    const t0 = performance.now();
    const result = await this.generateContent(
      {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [
          {
            role: 'user',
            parts: [{ inlineData: { mimeType, data: base64 } }, { text: userPrompt }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.15,
          maxOutputTokens: 4096,
        },
      },
      opts.signal,
    );
    console.log('[AI-Meeting Gemini] summarizeAudioChunk OK', {
      chunk: opts.chunkIndex + 1,
      ms: Math.round(performance.now() - t0),
      chars: result.length,
    });
    return result;
  }

  async summarizeRaw(input: SummarizeRawInput): Promise<string> {
    return this.generateContent(
      {
        systemInstruction: { parts: [{ text: input.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: input.userPrompt }] }],
        generationConfig: {
          responseMimeType: input.jsonMode ? 'application/json' : undefined,
          temperature: 0.2,
        },
      },
      input.signal,
    );
  }
}
