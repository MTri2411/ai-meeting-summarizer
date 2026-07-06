import { jsonrepair } from 'jsonrepair';
import { AIError } from '../services/ai/provider';

/** Gỡ markdown fence và parse JSON từ phản hồi LLM. */
export function parseAiJson<T = unknown>(content: string, label = 'AI'): T {
  let jsonStr = content.trim();
  const fence = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) jsonStr = fence[1].trim();

  const brace = jsonStr.match(/\{[\s\S]*\}/);
  if (brace && brace[0] !== jsonStr) jsonStr = brace[0];

  try {
    return JSON.parse(jsonStr) as T;
  } catch {
    try {
      return JSON.parse(jsonrepair(jsonStr)) as T;
    } catch {
      throw new AIError(
        'parse',
        `Không đọc được JSON từ ${label}.`,
        'Thử lại đoạn — hệ thống sẽ tự retry khi phản hồi lỗi định dạng.',
      );
    }
  }
}
